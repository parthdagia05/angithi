#!/usr/bin/env python3
"""Angithi pre-flight check. READ-ONLY. Never prints certificate/key contents.

Usage:  python -I tools/preflight.py [firmware_dir] [--aws]
  firmware_dir  folder with sketch.ino/config.h (default: parent of tools/)
  --aws         also run read-only AWS CLI queries (needs `aws` configured, us-east-1)

Results: PASS / FAIL / NOT VERIFIED / MANUAL ACTION REQUIRED
AWS calls used (all read-only): sts get-caller-identity, iot describe-endpoint,
iot list-thing-principals, iot describe-certificate, iot list-attached-policies,
iot get-policy, iot get-topic-rule.  Nothing is created, changed or deleted.
"""
import fnmatch, json, os, re, shutil, subprocess, sys

REGION = "us-east-1"
THING = "room-01"
TOPIC = "angithi/room-01/telemetry"
RULE = "angithi_telemetry_rule"
args = [a for a in sys.argv[1:] if not a.startswith("--")]
DO_AWS = "--aws" in sys.argv
FW = os.path.abspath(args[0]) if args else os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

results = []
def rec(status, name, evidence=""):
    results.append((status, name, evidence))
    print(f"[{status:<22}] {name}" + (f"  -- {evidence}" if evidence else ""))

def read(name):
    p = os.path.join(FW, name)
    if not os.path.isfile(p):
        return None
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()

def lineno(text, pattern):
    for i, l in enumerate(text.splitlines(), 1):
        if re.search(pattern, l):
            return i
    return None

# ---------------------------------------------------------------- 1. firmware
sk, cfg = read("sketch.ino"), read("config.h")
for n in ("sketch.ino", "config.h", "logic.h", "secrets.example.h", "diagram.json"):
    rec("PASS" if read(n) is not None else "FAIL", f"file present: {n}")

if sk and cfg:
    code = "\n".join(l for l in sk.splitlines() if not l.strip().startswith("//"))
    def chk(name, ok, ev=""): rec("PASS" if ok else "FAIL", name, ev)
    chk("setInsecure() never called", "setInsecure" not in code)
    chk("no delay() in sketch", not re.search(r"\bdelay\s*\(", code))
    chk("Root CA set on TLS client", "setCACert(AWS_ROOT_CA)" in code, f"sketch.ino:{lineno(sk,'setCACert')}")
    chk("MQTT runs in FreeRTOS task on core 0",
        "xTaskCreatePinnedToCore(mqttTask" in code and re.search(r"MQTT_TASK_CORE\s+0", cfg) is not None,
        f"sketch.ino:{lineno(sk,'xTaskCreatePinnedToCore')}, config.h:{lineno(cfg,'MQTT_TASK_CORE')}")
    chk("MQTT task priority == IDLE (0): cannot starve IDLE0/watchdog", re.search(r"MQTT_TASK_PRIORITY\s+0\b", cfg) is not None,
        f"config.h:{lineno(cfg,'define MQTT_TASK_PRIORITY')}")
    chk("task watchdog not disabled", "esp_task_wdt_deinit" not in code and "disableCore0WDT" not in code)
    chk("one-slot queue + overwrite", "xQueueCreate(1," in code and "xQueueOverwrite" in code,
        f"sketch.ino:{lineno(sk,'xQueueCreate')}")
    chk("MQTT calls only inside mqttTask/setupMqtt (not loop)",
        not re.search(r"void loop\(\)[\s\S]*mqtt\.(connect|publish|loop)", code.split("void loop()")[-1] and "void loop()" + code.split("void loop()")[-1]))
    chk("TLS waits for Wi-Fi and NTP", "WiFi.status() == WL_CONNECTED && timeSynced" in code,
        f"sketch.ino:{lineno(sk,'timeSynced &&')}")
    chk("backoff 2s -> 60s", re.search(r"MQTT_BACKOFF_START\s*=\s*2000", cfg) and re.search(r"MQTT_BACKOFF_MAX\s*=\s*60000", cfg) and "min(backoff * 2, MQTT_BACKOFF_MAX)" in code)
    chk("topic angithi/<DEVICE_ID>/telemetry", '"angithi/%s/telemetry"' in code)
    chk('DEVICE_ID == "room-01"', re.search(r'DEVICE_ID\s+"room-01"', cfg) is not None)
    chk("client id == DEVICE_ID", "mqtt.connect(DEVICE_ID)" in code, f"sketch.ino:{lineno(sk,'mqtt.connect')}")
    chk("publish QoS0, not retained", re.search(r"mqtt\.publish\(mqttTopic,[^;]*false\)", code) is not None)
    chk('source == "simulator"', re.search(r'SOURCE_LABEL\s+"simulator"', cfg) is not None)
    chk("only self-check-valid payloads queued", "if (valid) mqttPublishTelemetry" in code,
        f"sketch.ino:{lineno(sk,'if .valid. mqttPublishTelemetry')}")
    chk("payload buffer <= contract 512 B", re.search(r"TELEMETRY_BUF_SIZE\s+256", cfg) is not None)
    chk("ts=0 until NTP synced", "(timeSynced && t >= MIN_VALID_TIME) ? (uint32_t)t : 0" in code)
    rec("NOT VERIFIED", "sketch compiles on ESP32 core", "no ESP32 toolchain on this PC; compile in Wokwi")

# ------------------------------------------------------------ 2. secrets/git
ex = read("secrets.example.h")
if ex:
    rec("PASS" if "SECRETS_ARE_PLACEHOLDERS 1" in ex else "FAIL", "secrets.example.h flags placeholders")
    rec("PASS" if not re.search(r"BEGIN (RSA )?PRIVATE KEY-----\s+[A-Za-z0-9+/=]{40,}", ex) else "FAIL",
        "secrets.example.h contains no real key material")

gi = read(".gitignore") or ""
for pat in ("secrets.h", "*.pem", "*.key", "*.crt"):
    rec("PASS" if pat in gi.split() else "FAIL", f".gitignore excludes {pat}")

sec = read("secrets.h")
if sec is None:
    rec("MANUAL ACTION REQUIRED", "secrets.h not in this folder",
        "expected: real credentials live only in your private Wokwi project; cannot be audited from here")
else:
    ph = re.search(r"#define\s+SECRETS_ARE_PLACEHOLDERS\s+(\d)", sec)
    rec("PASS" if ph and ph.group(1) == "0" else "FAIL", "SECRETS_ARE_PLACEHOLDERS == 0")
    ep = re.search(r'#define\s+AWS_IOT_ENDPOINT\s+"([^"]+)"', sec)
    good = bool(ep) and re.fullmatch(r"[a-z0-9]+-ats\.iot\.us-east-1\.amazonaws\.com", ep.group(1)) is not None
    rec("PASS" if good else "FAIL", "AWS_IOT_ENDPOINT looks like a us-east-1 ATS endpoint")
    for var, hdr in (("AWS_ROOT_CA", "CERTIFICATE"), ("AWS_DEVICE_CERT", "CERTIFICATE"), ("AWS_DEVICE_KEY", "PRIVATE KEY")):
        m = re.search(var + r'\[\]\s*(?:PROGMEM)?\s*=\s*R"EOF\(([\s\S]*?)\)EOF"', sec)
        body = m.group(1) if m else ""
        ok = bool(re.search(rf"-----BEGIN [A-Z ]*{hdr}-----[\s\S]+-----END [A-Z ]*{hdr}-----", body)) and "PLACEHOLDER" not in body
        rec("PASS" if ok else "FAIL", f"{var} present, PEM-framed, not placeholder")
    # Cert/key compatibility needs the `cryptography` package; values are never printed.
    try:
        from cryptography import x509
        from cryptography.hazmat.primitives import serialization
        cm = re.search(r'AWS_DEVICE_CERT\[\][^=]*=\s*R"EOF\(([\s\S]*?)\)EOF"', sec).group(1).strip().encode()
        km = re.search(r'AWS_DEVICE_KEY\[\][^=]*=\s*R"EOF\(([\s\S]*?)\)EOF"', sec).group(1).strip().encode()
        pub1 = x509.load_pem_x509_certificate(cm).public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        pub2 = serialization.load_pem_private_key(km, None).public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        rec("PASS" if pub1 == pub2 else "FAIL", "device cert matches private key")
    except ImportError:
        rec("NOT VERIFIED", "device cert matches private key", "pip install cryptography to enable")
    except Exception as e:
        rec("FAIL", "cert/key parse", type(e).__name__)

# ---------------------------------------------------------------- 3/4. AWS
def find_aws():
    w = shutil.which("aws")
    if w: return w
    c = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Amazon", "AWSCLIV2", "aws.exe")
    return c if os.path.isfile(c) else None
AWS_BIN = find_aws()

def aws(*a):
    p = subprocess.run([AWS_BIN, *a, "--region", REGION, "--output", "json"], capture_output=True, text=True, timeout=60)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.strip().splitlines()[-1] if p.stderr.strip() else "aws error")
    return json.loads(p.stdout) if p.stdout.strip() else {}

if not DO_AWS:
    rec("NOT VERIFIED", "AWS checks skipped", "re-run with --aws")
elif not AWS_BIN:
    rec("MANUAL ACTION REQUIRED", "AWS CLI not installed", "do the AWS console checks listed in the report")
else:
    try:
        ident = aws("sts", "get-caller-identity")
        rec("PASS", "AWS CLI authenticated", "account " + ident["Account"])
        ep = aws("iot", "describe-endpoint", "--endpoint-type", "iot:Data-ATS")["endpointAddress"]
        rec("PASS", "IoT data endpoint", ep)
        if sec and (m := re.search(r'AWS_IOT_ENDPOINT\s+"([^"]+)"', sec)):
            rec("PASS" if m.group(1) == ep else "FAIL", "secrets.h endpoint == account endpoint")
        prin = aws("iot", "list-thing-principals", "--thing-name", THING).get("principals", [])
        rec("PASS" if prin else "FAIL", f"Thing {THING} has attached certificate(s)", f"{len(prin)}")
        for arn in prin:
            cid = arn.split("/")[-1]
            st = aws("iot", "describe-certificate", "--certificate-id", cid)["certificateDescription"]["status"]
            rec("PASS" if st == "ACTIVE" else "FAIL", f"certificate {cid[:8]}... status", st)
            pols = [p["policyName"] for p in aws("iot", "list-attached-policies", "--target", arn).get("policies", [])]
            rec("PASS" if pols else "FAIL", "policies attached to certificate", ", ".join(pols))
            for pn in pols:
                doc = json.loads(aws("iot", "get-policy", "--policy-name", pn)["policyDocument"])
                can_conn = can_pub = False
                manual = False
                for s in doc.get("Statement", []):
                    if s.get("Effect") != "Allow":
                        continue
                    acts = s["Action"] if isinstance(s["Action"], list) else [s["Action"]]
                    res = s["Resource"] if isinstance(s["Resource"], list) else [s["Resource"]]
                    def match(action, target):
                        if not any(fnmatch.fnmatch(action, a) for a in acts): return False
                        for r in res:
                            r = r.replace("${iot:Connection.Thing.ThingName}", THING)   # cert is attached to Thing room-01
                            if "${" in r: nonlocal_manual[0] = True
                            if fnmatch.fnmatch(target, r.split(":", 5)[-1] if r.startswith("arn:") else r): return True
                        return False
                    nonlocal_manual = [False]
                    can_conn |= match("iot:Connect", f"client/{THING}")
                    can_pub |= match("iot:Publish", f"topic/{TOPIC}")
                    manual |= nonlocal_manual[0]
                rec("PASS" if can_conn else "FAIL", f"policy {pn}: Connect allowed for client id {THING}")
                rec("PASS" if can_pub else "FAIL", f"policy {pn}: Publish allowed on {TOPIC}")
                if manual:
                    rec("MANUAL ACTION REQUIRED", f"policy {pn} uses policy variables", "verify by hand")
        r = aws("iot", "get-topic-rule", "--rule-name", RULE)
        dis = r["rule"].get("ruleDisabled", False)
        rec("FAIL" if dis else "PASS", f"IoT rule {RULE} enabled", "SQL: " + r["rule"].get("sql", ""))
        acts = [list(a.keys())[0] for a in r["rule"].get("actions", [])]
        rec("PASS" if "lambda" in acts else "FAIL", "rule action targets Lambda", ", ".join(acts))

        # Backend (read-only). Your IoT-only user will probably be denied: that is NOT VERIFIED, not FAIL.
        def soft(name, fn):
            try:
                rec("PASS", name, fn())
            except Exception as e:
                m = str(e)
                if "AccessDenied" in m or "not authorized" in m or "UnauthorizedOperation" in m:
                    rec("NOT VERIFIED", name, "no permission with this IAM user (ask Parth or use ReadOnlyAccess)")
                else:
                    rec("FAIL", name, m[:120])
        def lam():
            f = aws("lambda", "get-function-configuration", "--function-name", "angithi-ingest")
            return f"state={f.get('State')} runtime={f.get('Runtime')}"
        soft("Lambda angithi-ingest exists", lam)
        def pol():
            o = aws("lambda", "get-policy", "--function-name", "angithi-ingest")
            ok = "iot.amazonaws.com" in o.get("Policy", "")
            if not ok: raise RuntimeError("no iot.amazonaws.com invoke permission")
            return "IoT may invoke the function"
        soft("Lambda allows IoT rule to invoke it", pol)
        def tbl(t):
            def f():
                d = aws("dynamodb", "describe-table", "--table-name", t)["Table"]
                return f"{d['TableStatus']}, key={[k['AttributeName'] for k in d['KeySchema']]}"
            return f
        for t in ("angithi-rooms", "angithi-readings", "angithi-alerts"):
            soft(f"DynamoDB table {t}", tbl(t))
        def seeded():
            items = aws("dynamodb", "scan", "--table-name", "angithi-rooms", "--max-items", "20").get("Items", [])
            ids = [json.dumps(i)[:0] or str(list(i.values())[0]) for i in items]
            if not any("room-01" in json.dumps(i) for i in items): raise RuntimeError("room-01 not found in first 20 rows")
            return "room-01 row present"
        soft("room-01 seeded in angithi-rooms", seeded)
    except Exception as e:
        if "NoCredentials" in str(e):
            rec("MANUAL ACTION REQUIRED", "AWS credentials not configured", "run `aws configure` yourself in a terminal (see SETUP.md)")
        else:
            rec("FAIL", "AWS query failed", str(e)[:160])

# ---------------------------------------------------------------- always-manual
rec("NOT VERIFIED", "Lambda processed message / DynamoDB record", "only observable after a real publish (Parth checks logs, or you query DynamoDB)")
rec("NOT VERIFIED", "backend accepts ts:0 & source:simulator", "Parth confirmed in writing; backend code not in the zips; proven only by a real publish")
rec("NOT VERIFIED", "end-to-end publish", "no MQTT message has been received yet")

# ---------------------------------------------------------------- summary
print()
from collections import Counter
c = Counter(s for s, _, _ in results)
print("SUMMARY:", ", ".join(f"{k}={v}" for k, v in sorted(c.items())))
sys.exit(1 if c.get("FAIL") else 0)
