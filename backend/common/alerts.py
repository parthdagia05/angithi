"""Alert lifecycle helpers (contract §2 Alert object, §3 dedup rule, §4 workflow).

One active alert per room: claimed with a conditional update on rooms.activeAlertId."""
import json
import os
import secrets
import time
from datetime import datetime, timezone
from decimal import Decimal

import boto3
from botocore.config import Config

ACTIVE_STATUSES = ("OPEN", "STEP1_SPOKEN", "STEP2_FAMILY_NOTIFIED", "STEP3_EMERGENCY_NOTIFIED")
TERMINAL = ("ACKED", "RESOLVED")
_CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

_ddb = _sfn = _s3 = None


def _db():
    global _ddb
    if _ddb is None:
        _ddb = boto3.resource("dynamodb")
    return _ddb


def _table(env: str):
    return _db().Table(os.environ[env])


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def new_alert_id() -> str:
    """ULID: 48-bit ms timestamp + 80 random bits, Crockford base32, sorts by time."""
    n = (int(time.time() * 1000) << 80) | secrets.randbits(80)
    return "".join(_CROCKFORD[(n >> (5 * i)) & 31] for i in range(25, -1, -1))


def mask_phone(p: str) -> str:
    p = (p or "").strip()
    return p if len(p) < 7 else f"{p[:3]}*****{p[-4:]}"


def is_resolved(alert_status: str, last_co_ppm, th_warn: float) -> tuple[bool, bool]:
    """Returns (resolved, by_reading). Contract §4: ACKED/RESOLVED, or newest reading < warn."""
    if alert_status in TERMINAL:
        return True, False
    if last_co_ppm is not None and float(last_co_ppm) < th_warn:
        return True, True
    return False, False


def _native(o):
    if isinstance(o, Decimal):
        return float(o) if o % 1 else int(o)
    if isinstance(o, dict):
        return {k: _native(v) for k, v in o.items()}
    if isinstance(o, list):
        return [_native(v) for v in o]
    return o


def get_alert(alert_id: str):
    return _table("TABLE_ALERTS").get_item(Key={"alertId": alert_id}).get("Item")


def get_room(device_id: str):
    return _table("TABLE_ROOMS").get_item(Key={"deviceId": device_id}).get("Item")


def audio_url(key, expires=3600):
    if not key:
        return None
    global _s3
    if _s3 is None:
        _s3 = boto3.client("s3", config=Config(signature_version="s3v4"))
    return _s3.generate_presigned_url("get_object", ExpiresIn=expires,
                                      Params={"Bucket": os.environ["BUCKET_MEDIA"], "Key": key})


def public_alert(item: dict) -> dict:
    a = _native(item)
    return {
        "alertId": a["alertId"], "deviceId": a["deviceId"], "roomName": a.get("roomName", a["deviceId"]),
        "trigger": a.get("trigger", "sensor"), "peakCoPpm": a.get("peakCoPpm"), "status": a["status"],
        "createdAt": a["createdAt"], "audioUrl": audio_url(a.get("audioKey")), "steps": a.get("steps", []),
        "ackedAt": a.get("ackedAt"), "ackedBy": a.get("ackedBy"), "resolvedAt": a.get("resolvedAt"),
    }


def _bump_peak(alert_id: str, co_ppm: float) -> None:
    try:
        _table("TABLE_ALERTS").update_item(
            Key={"alertId": alert_id}, UpdateExpression="SET peakCoPpm=:p",
            ConditionExpression="attribute_exists(alertId) AND (attribute_not_exists(peakCoPpm) OR peakCoPpm < :p)",
            ExpressionAttributeValues={":p": Decimal(str(co_ppm))})
    except _table("TABLE_ALERTS").meta.client.exceptions.ConditionalCheckFailedException:
        pass


def _wait_secs() -> tuple[int, int]:
    demo = os.environ.get("DEMO_MODE", "true").lower() == "true"
    return (15, 15) if demo else (120, 180)


def create_alert_if_none(device_id: str, trigger: str, co_ppm, room_name: str):
    """co_ppm is None for photo-triggered alerts (no sensor reading exists)."""
    """Returns the active alertId (new or existing), or None if the workflow could not start."""
    global _sfn
    rooms, alerts = _table("TABLE_ROOMS"), _table("TABLE_ALERTS")
    alert_id = new_alert_id()
    cond_fail = rooms.meta.client.exceptions.ConditionalCheckFailedException
    try:  # claim the room: only one active alert per room (contract §3 dedup rule)
        rooms.update_item(Key={"deviceId": device_id}, UpdateExpression="SET activeAlertId=:a",
                          ConditionExpression="attribute_exists(deviceId) AND attribute_not_exists(activeAlertId)",
                          ExpressionAttributeValues={":a": alert_id})
    except cond_fail:
        existing = (get_room(device_id) or {}).get("activeAlertId")
        if existing and co_ppm is not None:
            _bump_peak(existing, co_ppm)
        return existing
    try:
        item = {"alertId": alert_id, "deviceId": device_id, "roomName": room_name,
                "trigger": trigger, "status": "OPEN", "createdAt": now_iso(), "steps": []}
        if co_ppm is not None:
            item["peakCoPpm"] = Decimal(str(co_ppm))
        alerts.put_item(Item=item)
        if _sfn is None:
            _sfn = boto3.client("stepfunctions")
        s2, s3 = _wait_secs()
        ex = _sfn.start_execution(stateMachineArn=os.environ["STATE_MACHINE_ARN"], name=alert_id,
                                  input=json.dumps({"alertId": alert_id, "deviceId": device_id, "trigger": trigger,
                                                    "step2WaitSec": s2, "step3WaitSec": s3}))
        alerts.update_item(Key={"alertId": alert_id}, UpdateExpression="SET executionArn=:e",
                           ExpressionAttributeValues={":e": ex["executionArn"]})
        return alert_id
    except Exception as e:  # never leave the room locked by an alert whose workflow never started
        print(json.dumps({"error": "alert_start_failed", "type": type(e).__name__, "msg": str(e)}))
        release_room(device_id, alert_id)
        try:
            alerts.delete_item(Key={"alertId": alert_id})
        except Exception:
            pass
        return None


def release_room(device_id: str, alert_id: str) -> None:
    rooms = _table("TABLE_ROOMS")
    try:
        rooms.update_item(Key={"deviceId": device_id}, UpdateExpression="REMOVE activeAlertId",
                          ConditionExpression="activeAlertId = :a", ExpressionAttributeValues={":a": alert_id})
    except rooms.meta.client.exceptions.ConditionalCheckFailedException:
        pass  # already cleared, or belongs to a newer alert: leave it


def append_steps(alert_id: str, steps: list, new_status=None, extra_set=None):
    """Idempotent: if the first step's action is already recorded (Step Functions retry), do nothing.
    Status only moves while the alert is not ACKED/RESOLVED."""
    alerts = _table("TABLE_ALERTS")
    a = get_alert(alert_id)
    if a is None:
        return None
    if steps and any(s.get("action") == steps[0]["action"] for s in a.get("steps", [])):
        return a
    at = now_iso()
    stamped = [{**s, "at": at} for s in steps]
    names, vals = {}, {":s": stamped, ":empty": []}
    sets = ["steps = list_append(if_not_exists(steps, :empty), :s)"]
    for k, v in (extra_set or {}).items():
        names[f"#{k}"], vals[f":{k}"] = k, v
        sets.append(f"#{k}=:{k}")
    base = dict(Key={"alertId": alert_id}, ReturnValues="ALL_NEW")
    if new_status:
        names["#st"], vals[":ns"], vals[":t1"], vals[":t2"] = "status", new_status, TERMINAL[0], TERMINAL[1]
        try:
            return alerts.update_item(**base, UpdateExpression="SET " + ", ".join(sets + ["#st=:ns"]),
                                      ConditionExpression="NOT #st IN (:t1, :t2)",
                                      ExpressionAttributeNames=names, ExpressionAttributeValues=vals)["Attributes"]
        except alerts.meta.client.exceptions.ConditionalCheckFailedException:
            vals.pop(":ns"), vals.pop(":t1"), vals.pop(":t2")
            names.pop("#st")  # terminal now (acked meanwhile): record the step, keep the status
    kw = {"ExpressionAttributeNames": names} if names else {}
    return alerts.update_item(**base, UpdateExpression="SET " + ", ".join(sets),
                              ExpressionAttributeValues=vals, **kw)["Attributes"]
