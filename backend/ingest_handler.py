"""angithi-ingest: target of IoT Rule angithi_telemetry_rule. Thin wrapper over process_reading."""
import json

from common.ingest import IngestError, process_reading


def handler(event, context):
    topic_id = event.get("topicDeviceId")
    device_id = event.get("deviceId")
    if topic_id != device_id:  # contract §1: backend rejects topic/deviceId mismatch
        print(json.dumps({"rejected": "device_mismatch", "topicDeviceId": topic_id, "deviceId": device_id}))
        return {"ok": False, "error": "device_mismatch"}
    try:
        res = process_reading(device_id, event.get("ts"), event.get("co_ppm"),
                              event.get("temp_c"), event.get("humidity"), event.get("source", "sensor"))
    except IngestError as e:
        print(json.dumps({"rejected": e.code, "message": e.message, "deviceId": device_id}))
        return {"ok": False, "error": e.code}
    print(json.dumps({"ingested": device_id, "status": res["status"]}))
    return {"ok": True, **res}
