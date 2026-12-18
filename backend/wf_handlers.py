"""Step Functions task Lambdas (contract §4). Every step is idempotent (see alerts.append_steps)."""
import os

import boto3

from common import alerts as al
from common import notify, polly
from common.constants import thresholds


def _ctx(event):
    alert = al.get_alert(event["alertId"])
    room = al.get_room(event["deviceId"]) or {}
    return alert, room


def step1(event, context):
    """Hindi warning: Polly -> S3, record audioKey. Polly failure is not fatal (UI uses browser speech)."""
    key = polly.synth_to_s3(polly.ALERT_TEXT_HI)
    al.append_steps(event["alertId"], [{"step": 1, "action": "HINDI_WARNING_SPOKEN", "audio": key is not None}],
                    new_status="STEP1_SPOKEN", extra_set={"audioKey": key} if key else None)
    return {"ok": True}


def check(event, context):
    alert, room = _ctx(event)
    if alert is None:
        return {"resolved": True}
    resolved, by_reading = al.is_resolved(alert["status"], room.get("lastCoPpm"), thresholds()["warn"])
    if resolved and by_reading:
        al.append_steps(event["alertId"], [{"step": 0, "action": "AUTO_RESOLVED_BY_READING"}],
                        new_status="RESOLVED", extra_set={"resolvedAt": al.now_iso()})
    return {"resolved": resolved}


def _notify(event, who: str, step_no: int, action: str, status: str):
    alert, room = _ctx(event)
    if alert is None:
        return {"ok": False}
    text = notify.build_message(alert.get("roomName", event["deviceId"]), (float(alert["peakCoPpm"]) if alert.get("peakCoPpm") is not None else None), alert["alertId"])
    results = notify.send(room, who, text)
    steps = [{"step": step_no, "action": action, **r} for r in results]
    al.append_steps(event["alertId"], steps, new_status=status)
    return {"ok": any(r["ok"] for r in results)}


def step2(event, context):
    return _notify(event, "family", 2, "FAMILY_NOTIFIED", "STEP2_FAMILY_NOTIFIED")


def step3(event, context):
    return _notify(event, "emergency", 3, "EMERGENCY_NOTIFIED", "STEP3_EMERGENCY_NOTIFIED")


def close(event, context):
    """Always clears rooms.activeAlertId (only if it is still THIS alert)."""
    al.append_steps(event["alertId"], [{"step": 99, "action": "WORKFLOW_ENDED"}])
    al.release_room(event["deviceId"], event["alertId"])
    return {"closed": True}
