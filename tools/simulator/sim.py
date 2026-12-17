#!/usr/bin/env python3
"""Angithi telemetry simulator.

Sends fake CO readings that follow docs/03-contract.md. Two transports:
  --via iot   publish to AWS IoT Core topic angithi/<device>/telemetry (uses your AWS creds;
              exercises IoT Rule -> ingest Lambda, i.e. the real sensor path)
  --via api   POST <API_BASE>/readings (what the web simulator panel does)

Examples:
  python sim.py --device room-02 --ppm 150 --via api --api https://xxx.execute-api.us-east-1.amazonaws.com/prod
  python sim.py --device room-01 --scenario rise --via iot        # 10 -> 250 ppm over ~2 min, then back
  python sim.py --device room-02 --ppm 0 --via api --api ...      # reset to safe
Requires: pip install boto3  (only for --via iot)
"""
import argparse, json, os, time, urllib.request

SCENARIOS = {
    "safe":  [10] * 12,
    "rise":  [10, 20, 30, 45, 70, 100, 130, 160, 200, 250, 250, 250, 200, 100, 40, 15, 10],
    "spike": [10, 10, 180, 180, 180, 180, 180, 180, 10, 10],
}


def send_iot(device, ppm, source):
    import boto3
    client = boto3.client("iot-data", region_name=os.getenv("AWS_REGION", "us-east-1"))
    payload = {"deviceId": device, "ts": int(time.time()), "co_ppm": float(ppm), "source": source}
    client.publish(topic=f"angithi/{device}/telemetry", qos=0, payload=json.dumps(payload).encode())
    return payload


def send_api(base, device, ppm):
    body = json.dumps({"deviceId": device, "co_ppm": float(ppm)}).encode()
    req = urllib.request.Request(base.rstrip("/") + "/readings", data=body,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read())


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--device", default="room-02")
    p.add_argument("--ppm", type=float, help="send a single fixed value")
    p.add_argument("--scenario", choices=SCENARIOS, help="send a series")
    p.add_argument("--via", choices=["iot", "api"], default="api")
    p.add_argument("--api", default=os.getenv("ANGITHI_API"), help="API base URL (or env ANGITHI_API)")
    p.add_argument("--interval", type=float, default=5.0)
    p.add_argument("--hold", type=int, default=0, help="repeat a single --ppm for N seconds")
    a = p.parse_args()

    if a.via == "api" and not a.api:
        p.error("--api or ANGITHI_API is required for --via api")
    values = SCENARIOS[a.scenario] if a.scenario else [a.ppm if a.ppm is not None else 10]
    if a.ppm is not None and a.hold:
        values = [a.ppm] * max(1, int(a.hold / a.interval))

    for i, v in enumerate(values):
        out = send_iot(a.device, v, "simulator") if a.via == "iot" else send_api(a.api, a.device, v)
        print(f"[{i+1}/{len(values)}] {a.device} {v} ppm -> {out}")
        if i < len(values) - 1:
            time.sleep(a.interval)


if __name__ == "__main__":
    main()
