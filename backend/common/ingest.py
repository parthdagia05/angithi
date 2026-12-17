"""The ONE ingest path (CLAUDE.md rule 5). IoT Rule and POST /readings both call process_reading.

validate -> store reading -> compute status -> update room -> (danger) create alert if none + start workflow."""
import os
import time
from decimal import Decimal

import boto3

from common import alerts
from common.constants import MAX_CO_PPM, READING_TTL_SEC, TS_SANE_WINDOW_SEC, status_for, thresholds

_ddb = None


def _db():
    global _ddb
    if _ddb is None:
        _ddb = boto3.resource("dynamodb")
    return _ddb


class IngestError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _num(value, name: str, required: bool = False):
    if value is None:
        if required:
            raise IngestError("bad_reading", f"{name} is required")
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal)):
        raise IngestError("bad_reading", f"{name} must be a number")
    return float(value)


def validate_reading(device_id, ts, co_ppm, temp_c=None, humidity=None, source=None, now=None) -> dict:
    """Pure function: returns a clean reading dict or raises IngestError."""
    now = int(now if now is not None else time.time())
    if not isinstance(device_id, str) or not device_id:
        raise IngestError("bad_reading", "deviceId is required")
    co = _num(co_ppm, "co_ppm", required=True)
    if co < 0 or co > MAX_CO_PPM:
        raise IngestError("bad_reading", f"co_ppm must be between 0 and {MAX_CO_PPM}")
    ts_n = _num(ts, "ts")
    ts_i = int(ts_n) if ts_n else 0
    if ts_i <= 0 or abs(ts_i - now) > TS_SANE_WINDOW_SEC:
        ts_i = now  # contract §1: ts 0 (NTP failed) or insane -> backend receive time
    return {
        "deviceId": device_id,
        "ts": ts_i,
        "co_ppm": round(co, 1),
        "temp_c": _num(temp_c, "temp_c"),
        "humidity": _num(humidity, "humidity"),
        "source": source if source in ("sensor", "simulator") else "sensor",
    }


def _dec(v):
    return None if v is None else Decimal(str(v))


def process_reading(device_id, ts, co_ppm, temp_c=None, humidity=None, source="sensor") -> dict:
    r = validate_reading(device_id, ts, co_ppm, temp_c, humidity, source)
    rooms = _db().Table(os.environ["TABLE_ROOMS"])
    room = rooms.get_item(Key={"deviceId": r["deviceId"]}).get("Item")
    if room is None:
        raise IngestError("unknown_device", f"unknown deviceId {r['deviceId']}")

    status = status_for(r["co_ppm"])
    item = {
        "deviceId": r["deviceId"], "ts": r["ts"], "co_ppm": _dec(r["co_ppm"]),
        "source": r["source"], "ttl": int(time.time()) + READING_TTL_SEC,
    }
    for k in ("temp_c", "humidity"):
        if r[k] is not None:
            item[k] = _dec(r[k])
    _db().Table(os.environ["TABLE_READINGS"]).put_item(Item=item)

    _update_room(rooms, r, status)
    alert_id = None
    if r["co_ppm"] >= thresholds()["danger"]:  # danger or critical: one active alert per room (dedup inside)
        alert_id = alerts.create_alert_if_none(r["deviceId"], "sensor", r["co_ppm"], room.get("name", r["deviceId"]))
    return {"status": status, "alertId": alert_id}


def _update_room(rooms, r: dict, status: str) -> None:
    names = {"#t": "lastTs", "#c": "lastCoPpm", "#s": "lastStatus", "#src": "lastSource"}
    vals = {":t": r["ts"], ":c": _dec(r["co_ppm"]), ":s": status, ":src": r["source"]}
    sets = ["#t=:t", "#c=:c", "#s=:s", "#src=:src"]
    removes = []
    for key, name, ph in (("temp_c", "#tc", ":tc"), ("humidity", "#h", ":h")):
        names[name] = "lastTempC" if key == "temp_c" else "lastHumidity"
        if r[key] is not None:
            sets.append(f"{name}={ph}")
            vals[ph] = _dec(r[key])
        else:
            removes.append(name)
    expr = "SET " + ", ".join(sets) + (" REMOVE " + ", ".join(removes) if removes else "")
    try:
        rooms.update_item(
            Key={"deviceId": r["deviceId"]}, UpdateExpression=expr,
            ExpressionAttributeNames=names, ExpressionAttributeValues=vals,
            ConditionExpression="attribute_not_exists(lastTs) OR lastTs <= :t",
        )
    except rooms.meta.client.exceptions.ConditionalCheckFailedException:
        pass  # a late, older reading is stored in readings but must not roll back "last*"
