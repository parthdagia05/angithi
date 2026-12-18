#!/usr/bin/env python3
"""Run labelled photos through the LIVE /analyze-photo and print expected vs got (docs/06 test set).
Usage: python backend/tests/run_photo_eval.py https://<id>.execute-api.us-east-1.amazonaws.com/prod
Put photos in backend/tests/photos/ and list them in backend/tests/photos/labels.csv:
    file,expected_risk        (expected_risk: high | medium | low | nonroom)
Photos are git-ignored (only labels.csv is kept). Never use photos of identifiable people."""
import csv, json, os, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PHOTOS = os.path.join(HERE, "photos")


def call(base, path, body):
    req = urllib.request.Request(base.rstrip("/") + path, data=json.dumps(body).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req, timeout=40).read())


def main(base):
    rows = list(csv.DictReader(open(os.path.join(PHOTOS, "labels.csv"))))
    ok = clear = clear_ok = fallback = 0
    print(f"{'file':28} {'expected':9} {'got':9} {'score':5} {'secs':5}  hazards")
    for r in rows:
        ct = "image/png" if r["file"].lower().endswith(".png") else "image/jpeg"
        up = call(base, "/photo-upload-url", {"contentType": ct})
        data = open(os.path.join(PHOTOS, r["file"]), "rb").read()
        urllib.request.urlopen(urllib.request.Request(up["uploadUrl"], data=data, method="PUT", headers={"Content-Type": ct}), timeout=30)
        t = time.time()
        res = call(base, "/analyze-photo", {"key": up["key"], "deviceId": "room-01"})
        got = "nonroom" if not res["isRoom"] else res["risk"]
        if res["reasoning"] == "Automatic analysis was unavailable":
            fallback += 1
        exp = r["expected_risk"]
        if exp in ("high", "low", "nonroom"):
            clear += 1
            clear_ok += got == exp
        ok += got == exp
        print(f"{r['file'][:28]:28} {exp:9} {got:9} {res['score']:<5} {time.time()-t:<5.1f}  {', '.join(res['hazards'])[:60]}")
    print(f"\nexact matches {ok}/{len(rows)} | clear cases {clear_ok}/{clear} (goal >= 80%) | fallbacks (AI unavailable): {fallback}")


if __name__ == "__main__":
    main(sys.argv[1])
