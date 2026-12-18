#!/usr/bin/env bash
# Move Gmail SMTP credentials from .env.secrets into SSM (SecureString /angithi/smtp), then blank the password in the file.
# .env.secrets needs:  SMTP_USER=you@gmail.com   SMTP_PASSWORD=<16-char Google App Password>   (optional SMTP_HOST / SMTP_PORT)
# Values are never printed. Google App Password: Google Account > Security > 2-Step Verification > App passwords.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -I - <<'PY'
import json, os, re, smtplib, subprocess
vals = {}
for l in open(".env.secrets"):
    m = re.match(r"(SMTP_(?:USER|PASSWORD|HOST|PORT))=(.*)", l.strip())
    if m:
        v = m.group(2).strip().strip("\"'")
        vals[m.group(1)] = v.replace(" ", "") if m.group(1) == "SMTP_PASSWORD" else v
if not vals.get("SMTP_USER") or not vals.get("SMTP_PASSWORD"):
    raise SystemExit("Fill SMTP_USER= and SMTP_PASSWORD= in .env.secrets first.")
cfg = {"host": vals.get("SMTP_HOST") or "smtp.gmail.com", "port": int(vals.get("SMTP_PORT") or 587),
       "user": vals["SMTP_USER"], "password": vals["SMTP_PASSWORD"]}
try:
    with smtplib.SMTP(cfg["host"], cfg["port"], timeout=15) as s:
        s.starttls(); s.login(cfg["user"], cfg["password"])
except smtplib.SMTPAuthenticationError:
    raise SystemExit("Gmail rejected the login. Use a 16-character App Password (not your normal password), with 2-Step Verification on.")
print("SMTP login OK for", cfg["user"][:1] + "***@" + cfg["user"].split("@")[-1])
subprocess.run(["aws", "ssm", "put-parameter", "--profile", os.getenv("AWS_PROFILE", "angithi"), "--region", os.getenv("AWS_REGION", "us-east-1"),
                "--name", "/angithi/smtp", "--type", "SecureString", "--overwrite", "--value", json.dumps(cfg)],
               check=True, stdout=subprocess.DEVNULL)
txt = re.sub(r"^(SMTP_PASSWORD)=.*$", r"\1=", open(".env.secrets").read(), flags=re.M)
open(".env.secrets", "w").write(txt)
print("Stored in SSM as /angithi/smtp (password removed from .env.secrets).")
PY
