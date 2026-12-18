#!/usr/bin/env python3
"""Create Thing room-01 + certificate and attach angithi-wokwi-policy. DRY-RUN by default.

  python -I tools/aws_provision.py --account <id>            # prints the plan, changes nothing
  python -I tools/aws_provision.py --account <id> --apply    # performs it (only after the owner approves)

Safety: checks every resource first and never duplicates or overwrites anything. Creates NO policy
(angithi-wokwi-policy must already exist). The private key is written ONLY to
%USERPROFILE%\\angithi-credentials\\ (outside the repo) and is never printed.
It also assembles secrets.h there (placeholder flag 0) so you can paste it into your private Wokwi project.
"""
import json, os, subprocess, sys, shutil, urllib.request

REGION, THING, POLICY = "us-east-1", "room-01", "angithi-wokwi-policy"
ARGS = sys.argv[1:]
ACCOUNT = ARGS[ARGS.index("--account") + 1] if "--account" in ARGS else None
APPLY = "--apply" in sys.argv
OUT = os.path.join(os.path.expanduser("~"), "angithi-credentials")
AWS = shutil.which("aws") or os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Amazon", "AWSCLIV2", "aws.exe")

def aws(*a, ok_fail=False):
    p = subprocess.run([AWS, *a, "--region", REGION, "--output", "json"], capture_output=True, text=True, timeout=90)
    if p.returncode:
        if ok_fail: return None
        raise SystemExit("AWS error: " + (p.stderr.strip().splitlines() or ["?"])[-1])
    return json.loads(p.stdout) if p.stdout.strip() else {}

def step(msg): print(("DO   " if APPLY else "PLAN ") + msg)

ident = aws("sts", "get-caller-identity")
if not ACCOUNT: raise SystemExit("Pass --account <12-digit AWS account id> so this cannot run against the wrong account.")
print("Account:", ident["Account"], "(expected", ACCOUNT + ")")
if ident["Account"] != ACCOUNT: raise SystemExit("Wrong account, stopping.")
if aws("iot", "get-policy", "--policy-name", POLICY, ok_fail=True) is None:
    raise SystemExit(f"Policy {POLICY} not found/not readable. Not creating it. Stopping.")
print("Policy exists:", POLICY)

thing = aws("iot", "describe-thing", "--thing-name", THING, ok_fail=True)
if thing: print("Thing exists:", THING)
else:
    step(f"create thing {THING}")
    if APPLY: aws("iot", "create-thing", "--thing-name", THING)

princ = aws("iot", "list-thing-principals", "--thing-name", THING, ok_fail=True) or {}
if princ.get("principals"):
    print("Thing already has certificate(s):", [x.split("/")[-1][:8] + "..." for x in princ["principals"]])
    if "--add-cert" not in sys.argv:
        print("Not creating another (their private key is not ours). Re-run with --add-cert to add our own."); sys.exit(0)
    print("--add-cert: will ADD a second certificate; the existing one is left untouched.")

step("create certificate (ACTIVE), save to " + OUT + " (key never printed)")
step(f"attach policy {POLICY} to the certificate; attach certificate to thing {THING}")
if not APPLY:
    print("\nDry run only. Nothing changed."); sys.exit(0)

os.makedirs(OUT, exist_ok=True)
c = aws("iot", "create-keys-and-certificate", "--set-as-active")
arn = c["certificateArn"]
key = c["keyPair"]["PrivateKey"]; crt = c["certificatePem"]
aws("iot", "attach-policy", "--policy-name", POLICY, "--target", arn)
aws("iot", "attach-thing-principal", "--thing-name", THING, "--principal", arn)
ep = aws("iot", "describe-endpoint", "--endpoint-type", "iot:Data-ATS")["endpointAddress"]
root = urllib.request.urlopen("https://www.amazontrust.com/repository/AmazonRootCA1.pem", timeout=20).read().decode()
def wr(n, t):
    with open(os.path.join(OUT, n), "w", encoding="utf-8", newline="\n") as f: f.write(t)
wr("device.pem.crt", crt); wr("private.pem.key", key); wr("AmazonRootCA1.pem", root)
wr("secrets.h", f'''#pragma once
#define SECRETS_ARE_PLACEHOLDERS 0
#define AWS_IOT_ENDPOINT "{ep}"
#define AWS_IOT_PORT 8883
static const char AWS_ROOT_CA[] PROGMEM = R"EOF(
{root.strip()}
)EOF";
static const char AWS_DEVICE_CERT[] PROGMEM = R"EOF(
{crt.strip()}
)EOF";
static const char AWS_DEVICE_KEY[] PROGMEM = R"EOF(
{key.strip()}
)EOF";
''')
print("Done. Credentials + secrets.h saved in", OUT, "(not printed). Endpoint:", ep)
