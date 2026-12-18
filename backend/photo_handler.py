"""angithi-photo: POST /photo-upload-url and POST /analyze-photo (contract §2.5, §2.6)."""
import json
import os
import uuid
from datetime import datetime, timezone

import boto3
from botocore.config import Config

from common import alerts, bedrock, polly

TYPES = {"image/jpeg": ("jpg", "jpeg"), "image/png": ("png", "png")}
MAX_BYTES = 5 * 1024 * 1024
RISK_HI = {"high": "ऊँचा", "medium": "मध्यम", "low": "कम"}
_s3 = None


def _s3c():
    global _s3
    if _s3 is None:
        _s3 = boto3.client("s3", config=Config(signature_version="s3v4"))
    return _s3


def _resp(code, body):
    return {"statusCode": code, "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
            "body": json.dumps(body)}


def _err(code, short, msg):
    return _resp(code, {"error": short, "message": msg})


def speech_text(risk: str, fixes_hi: list) -> str:
    """docs/06 §2: risk sentence + fixes + 'this is only a check' line."""
    parts = [f"आपके कमरे का जोखिम {RISK_HI[risk]} है।"] + [f.rstrip("।. ") + "।" for f in fixes_hi]
    return " ".join(parts + ["यह केवल एक जाँच है, कार्बन मोनोऑक्साइड का माप नहीं।"])


def upload_url(body: dict):
    ct = str(body.get("contentType", "")).lower()
    if ct not in TYPES:
        return _err(400, "bad_request", "contentType must be image/jpeg or image/png")
    d = datetime.now(timezone.utc)
    key = f"photos/{d:%Y/%m/%d}/{uuid.uuid4()}.{TYPES[ct][0]}"
    url = _s3c().generate_presigned_url("put_object", ExpiresIn=300,
                                        Params={"Bucket": os.environ["BUCKET_MEDIA"], "Key": key, "ContentType": ct})
    return _resp(200, {"uploadUrl": url, "key": key})


def analyze_photo(body: dict):
    key, device_id = body.get("key"), body.get("deviceId")
    if not isinstance(key, str) or not key.startswith("photos/") or ".." in key:
        return _err(400, "bad_request", "key must be a photos/... key from /photo-upload-url")
    ext = key.rsplit(".", 1)[-1].lower()
    fmt = {"jpg": "jpeg", "jpeg": "jpeg", "png": "png"}.get(ext)
    if fmt is None:
        return _err(400, "bad_request", "only .jpg or .png photos are supported")
    s3, bucket = _s3c(), os.environ["BUCKET_MEDIA"]
    try:
        head = s3.head_object(Bucket=bucket, Key=key)
    except s3.exceptions.ClientError:
        return _err(404, "not_found", "photo not found: upload it first")
    if head["ContentLength"] > MAX_BYTES:
        return _err(413, "too_large", "photo must be 5 MB or smaller")

    res = bedrock.analyze(s3.get_object(Bucket=bucket, Key=key)["Body"].read(), fmt)
    audio_key = polly.synth_to_s3(speech_text(res["risk"], res["fixes_hi"])) if res["is_room"] and res["fixes_hi"] else None

    alert_id = None
    if body.get("startAlert") is True and res["is_room"] and res["risk"] == "high":  # default false (contract §2.6)
        room = alerts.get_room(device_id) if isinstance(device_id, str) else None
        if room:
            alert_id = alerts.create_alert_if_none(device_id, "photo", None, room.get("name", device_id))
    return _resp(200, {"isRoom": res["is_room"], "risk": res["risk"], "score": res["score"], "hazards": res["hazards"],
                       "fixes_hi": res["fixes_hi"], "fixes_en": res["fixes_en"], "reasoning": res["reasoning"],
                       "audioUrl": alerts.audio_url(audio_key), "alertId": alert_id, "disclaimer": bedrock.DISCLAIMER})


def handler(event, context):
    try:
        try:
            body = json.loads(event.get("body") or "{}")
        except json.JSONDecodeError:
            return _err(400, "bad_request", "body must be JSON")
        body = body if isinstance(body, dict) else {}
        if event.get("resource") == "/photo-upload-url":
            return upload_url(body)
        if event.get("resource") == "/analyze-photo":
            return analyze_photo(body)
        return _err(404, "not_found", "route not found")
    except Exception as e:
        print(json.dumps({"error": "internal", "type": type(e).__name__, "msg": str(e)[:200]}))
        return _err(500, "internal", "something went wrong")
