"""angithi-api: REST routes from contract §2 (/config, /rooms, readings, POST /readings, /alerts*; photo routes not yet)."""
import json
import os
import time
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key

from common import alerts as al
from common.constants import MAX_READING_POINTS, OFFLINE_AFTER_SEC, thresholds
from common.ingest import IngestError, process_reading

_ddb = None


def _db():
    global _ddb
    if _ddb is None:
        _ddb = boto3.resource("dynamodb")
    return _ddb


def _json_default(o):
    if isinstance(o, Decimal):
        return float(o) if o % 1 else int(o)
    raise TypeError


def _resp(code: int, body: dict):
    return {"statusCode": code, "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
            "body": json.dumps(body, default=_json_default)}


def _err(code: int, short: str, msg: str):
    return _resp(code, {"error": short, "message": msg})


def _f(v):
    return None if v is None else float(v)


def get_config():
    demo = os.environ.get("DEMO_MODE", "true").lower() == "true"
    return _resp(200, {"thresholds": {k: int(v) if v % 1 == 0 else v for k, v in thresholds().items()},
                       "demoMode": demo, "waits": {"step2Sec": 15 if demo else 120, "step3Sec": 15 if demo else 180},
                       "offlineAfterSec": OFFLINE_AFTER_SEC,
                       "notifyEnabled": os.environ.get("NOTIFY_ENABLED", "false").lower() == "true"})


def get_rooms():
    items = _db().Table(os.environ["TABLE_ROOMS"]).scan()["Items"]
    now = int(time.time())
    rooms = []
    for it in sorted(items, key=lambda i: i["deviceId"]):
        last = it.get("lastTs")
        rooms.append({
            "deviceId": it["deviceId"], "name": it.get("name", it["deviceId"]),
            "status": it.get("lastStatus", "safe"), "co_ppm": _f(it.get("lastCoPpm")),
            "temp_c": _f(it.get("lastTempC")), "humidity": _f(it.get("lastHumidity")),
            "lastTs": int(last) if last is not None else None,
            "online": last is not None and now - int(last) <= OFFLINE_AFTER_SEC,
            "source": it.get("lastSource"), "activeAlertId": it.get("activeAlertId"),
        })
    return _resp(200, {"rooms": rooms})


def get_readings(device_id: str, qs: dict):
    try:
        minutes = max(1, min(int(qs.get("minutes", 30)), 24 * 60))
    except ValueError:
        return _err(400, "bad_request", "minutes must be an integer")
    since = int(time.time()) - minutes * 60
    t = _db().Table(os.environ["TABLE_READINGS"])
    q = dict(KeyConditionExpression=Key("deviceId").eq(device_id) & Key("ts").gt(since), ScanIndexForward=True)
    items = []
    while True:
        page = t.query(**q)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            break
        q["ExclusiveStartKey"] = page["LastEvaluatedKey"]
    if len(items) > MAX_READING_POINTS:  # downsample, keep newest point
        step = -(-len(items) // MAX_READING_POINTS)
        items = items[::step][:MAX_READING_POINTS - 1] + [items[-1]]
    out = []
    for i in items:
        row = {"ts": int(i["ts"]), "co_ppm": _f(i["co_ppm"]), "source": i.get("source", "sensor")}
        if "temp_c" in i:
            row["temp_c"] = _f(i["temp_c"])
        if "humidity" in i:
            row["humidity"] = _f(i["humidity"])
        out.append(row)
    return _resp(200, {"deviceId": device_id, "readings": out})


def post_reading(body: dict):
    try:
        res = process_reading(body.get("deviceId"), body.get("ts"), body.get("co_ppm"),
                              body.get("temp_c"), body.get("humidity"), source="simulator")  # forced (contract §2.4)
    except IngestError as e:
        return _err(404 if e.code == "unknown_device" else 400, e.code, e.message)
    return _resp(200, res)


def get_alerts(qs: dict):
    try:
        limit = max(1, min(int(qs.get("limit", 20)), 100))
    except ValueError:
        return _err(400, "bad_request", "limit must be an integer")
    t = _db().Table(os.environ["TABLE_ALERTS"])
    if qs.get("deviceId"):
        items = t.query(IndexName="byDevice", KeyConditionExpression=Key("deviceId").eq(qs["deviceId"]),
                        ScanIndexForward=False, Limit=limit)["Items"]
    else:  # tiny table: scan + sort is fine for a hackathon
        items = sorted(t.scan()["Items"], key=lambda i: i["alertId"], reverse=True)[:limit]
    return _resp(200, {"alerts": [al.public_alert(i) for i in items]})


def get_alert(alert_id: str):
    item = al.get_alert(alert_id)
    return _resp(200, al.public_alert(item)) if item else _err(404, "not_found", "alert not found")


def ack_alert(alert_id: str, body: dict):
    by = str(body.get("by") or "unknown").strip()[:40] or "unknown"
    t = _db().Table(os.environ["TABLE_ALERTS"])
    try:  # idempotent: only the first ack writes; later acks (or a RESOLVED alert) return it unchanged
        t.update_item(Key={"alertId": alert_id}, UpdateExpression="SET #s=:a, ackedAt=:t, ackedBy=:b",
                      ConditionExpression="attribute_exists(alertId) AND NOT #s IN (:a, :r)",
                      ExpressionAttributeNames={"#s": "status"},
                      ExpressionAttributeValues={":a": "ACKED", ":r": "RESOLVED", ":t": al.now_iso(), ":b": by})
    except t.meta.client.exceptions.ConditionalCheckFailedException:
        pass
    return get_alert(alert_id)


def handler(event, context):
    method, path = event.get("httpMethod"), event.get("resource", "")
    try:
        if method == "GET" and path == "/config":
            return get_config()
        if method == "GET" and path == "/rooms":
            return get_rooms()
        if method == "GET" and path == "/rooms/{deviceId}/readings":
            return get_readings(event["pathParameters"]["deviceId"], event.get("queryStringParameters") or {})
        if method == "POST" and path == "/readings":
            try:
                body = json.loads(event.get("body") or "{}")
            except json.JSONDecodeError:
                return _err(400, "bad_request", "body must be JSON")
            return post_reading(body if isinstance(body, dict) else {})
        if method == "GET" and path == "/alerts":
            return get_alerts(event.get("queryStringParameters") or {})
        if method == "GET" and path == "/alerts/{alertId}":
            return get_alert(event["pathParameters"]["alertId"])
        if method == "POST" and path == "/alerts/{alertId}/ack":
            try:
                body = json.loads(event.get("body") or "{}")
            except json.JSONDecodeError:
                return _err(400, "bad_request", "body must be JSON")
            return ack_alert(event["pathParameters"]["alertId"], body if isinstance(body, dict) else {})
        return _err(404, "not_found", "route not implemented yet")
    except Exception as e:  # never leak internals
        print(json.dumps({"error": "internal", "type": type(e).__name__, "msg": str(e)}))
        return _err(500, "internal", "something went wrong")
