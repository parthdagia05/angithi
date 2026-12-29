# ENDPOINTS: live integration values (no secrets in this file)

Environment: **personal AWS account of the backend owner, region `us-east-1`, stack `angithi`**.
Temporary: for Shreya's Wokwi → IoT Core test (L1/L2). If the team moves to another account, redo
`sam deploy` + `tools/iot_provision.sh` there and update this file; firmware only needs new cert + endpoint.

| What | Value |
|---|---|
| API base (`VITE_API_BASE`) | `https://xj1zvc6aw0.execute-api.us-east-1.amazonaws.com/prod` |
| IoT device endpoint (port 8883) | `aewc1ovnsa3u2-ats.iot.us-east-1.amazonaws.com` |
| Thing name = MQTT client id = `deviceId` | `room-01` (`room-02` is simulator-only, no Thing) |
| Publish topic | `angithi/room-01/telemetry` (payload: contract §1) |
| Device policy | `angithi-wokwi-policy` (created by `tools/iot_provision.sh`, **not** in SAM) |
| IoT Rule | `angithi_telemetry_rule` → Lambda `angithi-ingest` |
| Web dashboard (hosted, HTTPS) | `https://main.d3qmmzhajwrl7l.amplifyapp.com` (Amplify app `ember-watch`, manual deploys) |
| Redeploy the web app | `AWS_PROFILE=angithi tools/deploy_web.sh` (builds `web/`, needs `web/.env.local` with `VITE_API_BASE`, `VITE_USE_MOCK=false`) |

The device policy only allows `iot:Connect` with client id = Thing name, and `iot:Publish` on
`angithi/<ThingName>/telemetry`. A device cannot publish for another room.

## Deployed now
Tables `angithi-readings/rooms/alerts`, ingest Lambda + IoT Rule, media bucket, SNS topic `angithi-alerts-email`,
Step Functions `angithi-escalation` (+ 5 workflow Lambdas), API:
`GET /config`, `GET /rooms`, `GET /rooms/{deviceId}/readings?minutes=30`, `POST /readings` (always `source:"simulator"`),
`GET /alerts?deviceId=&limit=`, `GET /alerts/{id}`, `POST /alerts/{id}/ack {"by":"Mom"}`.

Reading >= danger (100 ppm) → one alert per room (dedup) → Step 1 Hindi warning (Polly Kajal, mp3 in S3, `audioUrl` in the
alert) → wait → resolved? (acked, or latest reading < warn) → Step 2 family → wait → resolved? → Step 3 emergency → close.
Demo waits are 15 s / 15 s (`DemoMode=true`).

**Notifications are OFF** (`NotifyEnabled=false`). With it off, Steps 2/3 are recorded as
`{"channel":"disabled","ok":false,"note":"NOTIFY_ENABLED=false, nothing was sent"}`: they are never shown as sent.
The Telegram / SNS-SMS / email code paths exist but have **not been tested against real services**.
**Enable notifications (Telegram + email), ~10 min, all secrets stay in the git-ignored `.env.secrets`:**
1. Telegram: `@BotFather` → `/newbot` → paste the token after `TELEGRAM_BOT_TOKEN=` in `.env.secrets` → `tools/store_telegram_token.sh`
   (checks the token, prints the bot's @name, stores it in SSM, blanks the file).
2. Every person who should get alerts opens the bot and presses **Start**.
3. `python3 tools/telegram_chat_ids.py` → copy each id into `FAMILY_TELEGRAM_CHAT=` / `EMERGENCY_TELEGRAM_CHAT=` (use your own id for both while testing).
4. `set -a; source .env.secrets; set +a; python tools/seed.py` writes them onto the room rows (needs boto3 + botocore[crt]).
5. Email: `tools/subscribe_email.sh you@example.com`, then click the confirmation link AWS emails you.
6. Turn on: `sam deploy ... --parameter-overrides NotifyEnabled=true GeminiModel=gemini-3.1-flash-lite` (always repeat overrides you rely on).
7. Test: `tools/test_alert.sh` fires one danger alert on room-02, waits for the workflow, and prints which steps were really sent.
**Email via Gmail SMTP (contract v1.2, optional; default stays the SNS topic):**
1. Google Account > Security > 2-Step Verification > App passwords > create one (16 characters).
2. In `.env.secrets`: `SMTP_USER=you@gmail.com`, `SMTP_PASSWORD=<app password>`, `FAMILY_EMAIL=`, `EMERGENCY_EMAIL=`.
3. `AWS_PROFILE=angithi tools/store_smtp_credentials.sh` (tests the login, stores `/angithi/smtp` in SSM, blanks the password in the file).
4. `set -a; source .env.secrets; set +a; python tools/seed.py` writes the recipient addresses onto the room rows (the allow-list).
5. Deploy with `EmailProvider=smtp` added to your usual overrides (`NotifyEnabled=true` to actually send).
Email goes only to the room row's `familyEmail` / `emergencyEmail`; the API result shows it masked (`m***@gmail.com`).
SMS (`familyPhone`) is optional and likely blocked for India (DLT). Telegram + email are the guaranteed path.

**Photo check:** `POST /photo-upload-url` then `POST /analyze-photo`, live and verified with a real model call.
This AWS account's Bedrock returns `Operation not allowed` (free plan), so the stack runs `AiProvider=gemini`
(contract v1.1, model `gemini-3.1-flash-lite`, key in SSM `/angithi/gemini_key`, set with `tools/store_gemini_key.sh`).
Switch back with `sam deploy --parameter-overrides AiProvider=bedrock` once Bedrock works.
**Gotcha:** `sam deploy` keeps the stack's previous parameter values, so changing a template default does nothing: always
pass `--parameter-overrides GeminiModel=...`. Verified: non-room image -> `isRoom:false`, no alert. **Not yet verified:**
accuracy on real room photos (run `python backend/tests/run_photo_eval.py <ApiBaseUrl>` after adding photos, see that file).
Photos go to Google's Gemini API in this mode; say so in the app/write-up.
Stuck alert while testing? `AWS_PROFILE=... python tools/reset.py`.

## Device credentials (Shreya)
Cert, private key and Root CA are in `~/angithi-certs/room-01/` on the backend owner's machine.
Send them **privately** (never git, never a shared channel, never screenshots). Put them in the
git-ignored `firmware/secrets.h` (see `docs/04` §6). If a key leaks: deactivate the cert in IoT Core,
delete it, rerun `tools/iot_provision.sh` after deleting the Thing.

## Verify (anyone, no hardware)
```bash
API=https://xj1zvc6aw0.execute-api.us-east-1.amazonaws.com/prod
curl -s $API/config
curl -s -X POST $API/readings -H 'content-type: application/json' -d '{"deviceId":"room-02","co_ppm":20}'
# IoT path (needs AWS creds for the account):
aws iot-data publish --topic angithi/room-01/telemetry --cli-binary-format raw-in-base64-out \
  --payload '{"deviceId":"room-01","ts":'$(date +%s)',"co_ppm":42,"source":"simulator"}'
curl -s "$API/rooms/room-01/readings?minutes=5"
```
Milestones: **L1** message visible in IoT Core → MQTT test client (subscribe `angithi/+/telemetry`) ·
**L2** same reading returned by `/rooms/room-01/readings` · **L3** dashboard with SIMULATED label (frontend).

Rejections to expect: `deviceId` ≠ topic id, unknown device, `co_ppm` outside 0–5000, non-numeric `co_ppm`
(logged in CloudWatch `/aws/lambda/angithi-ingest`, nothing stored). `ts` = 0 or > 24 h off → server time.
