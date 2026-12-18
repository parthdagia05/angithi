# 03 · The Contract (single source of truth)

> Everyone codes against this file. If you need to change anything here, **stop, tell the team, edit this file in its own commit, then change code**. Never let code and contract drift.
> Contract version: **v1.2** (bump the minor version on every change and list it in the changelog at the bottom).

---

## 0. Global conventions

| Thing | Value |
|---|---|
| AWS region (everything) | `us-east-1` (one region avoids cross-region Bedrock/Polly/IoT surprises. Verify model and voice access here on Day 0.) |
| Stack name / resource prefix | `angithi` / `angithi-` |
| Device IDs | `room-01` (real sensor), `room-02` (simulator only) |
| Time | `ts` = Unix **seconds** (integer, UTC). Human timestamps are ISO-8601 UTC strings (`2026-12-18T10:15:00Z`). |
| JSON | `snake_case` for sensor fields (`co_ppm`, `temp_c`), `camelCase` for API/app fields (`deviceId`, `alertId`). Yes, it is mixed on purpose: the sensor payload is fixed by the brief. Do not "fix" it. |
| Language of code | Lambdas: Python 3.12. Web: React + Vite + TypeScript. Firmware: Arduino C++ (PlatformIO or Arduino IDE). |
| Secrets | Never in git. Certificates, keys, phone numbers, API keys live in `secrets.h` (firmware, git-ignored), AWS SSM Parameter Store / Lambda env vars (backend) or `.env.local` (web, git-ignored). |

### Thresholds (shared constants)

| Status | `co_ppm` range | Meaning |
|---|---|---|
| `safe` | `< 35` | Normal |
| `warn` | `35 – 99.9` | Ventilate. Badge turns amber. No escalation. |
| `danger` | `100 – 199.9` | **Starts the escalation workflow** |
| `critical` | `>= 200` | Same workflow, red full-screen alert |

Defined in **one place** per codebase: backend `backend/common/constants.py` (reads env `TH_WARN`, `TH_DANGER`, `TH_CRITICAL`), web `GET /config` (never hard-code in the UI), firmware `config.h`. Values are approximate and demo-grade. Do not market them as safety limits.

`offline`: the API sets `online=false` when the last reading is older than **60 s**. The UI shows a grey "offline" badge. This is derived, not stored.

---

## 1. MQTT contract (Hardware → AWS IoT Core)

**Topic (device publishes):** `angithi/{deviceId}/telemetry`
Example: `angithi/room-01/telemetry`

**Payload (JSON, UTF-8, ≤ 512 bytes, QoS 0 or 1):**

```json
{
  "deviceId": "room-01",
  "ts": 1766000000,
  "co_ppm": 72.4,
  "temp_c": 9.5,
  "humidity": 61.0,
  "fw": "0.1.0",
  "source": "sensor"
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `deviceId` | string | yes | Must equal the IoT Thing name and the topic segment. Backend rejects mismatch. |
| `ts` | int | yes | Unix seconds from NTP. If NTP failed, send `0` and backend stamps its own receive time. |
| `co_ppm` | number | yes | ≥ 0, one decimal. **Already converted to ppm in firmware** (backend does no calibration). |
| `temp_c` | number | no | Omit if no DHT/BME sensor. |
| `humidity` | number | no | Omit if none. |
| `fw` | string | no | Firmware version, for debugging. |
| `source` | string | no | `"sensor"` (default) or `"simulator"`. The UI labels simulated data "SIMULATED". Never fake a real-sensor reading. |

**Publish interval:** every 5 s (demo), 10 s max. **Heartbeat:** even when the value is unchanged. The dashboard's offline detection depends on it.

**IoT Policy for each device certificate (least privilege):** allow `iot:Connect` with client id = deviceId, `iot:Publish` on `arn:aws:iot:us-east-1:<acct>:topic/angithi/<deviceId>/telemetry`. Nothing else.

**IoT Rule** (`angithi_telemetry_rule`): `SELECT *, topic(2) AS topicDeviceId FROM 'angithi/+/telemetry'` → action: invoke Lambda `angithi-ingest`. This is the **only** ingestion path from the device.

---

## 2. REST API (Frontend ↔ API Gateway)

Base URL: `https://<id>.execute-api.us-east-1.amazonaws.com/prod` (exported as stack output `ApiBaseUrl`, put in `web/.env.local` as `VITE_API_BASE`).
All requests/responses: `application/json`. CORS: `*` origin, methods `GET,POST,OPTIONS`, headers `Content-Type`. No auth in v1.
Errors always: `{"error":"short_code","message":"human text"}` with HTTP 4xx/5xx.

### 2.1 `GET /config`
```json
{ "thresholds": {"warn":35,"danger":100,"critical":200},
  "demoMode": true,
  "waits": {"step2Sec":15,"step3Sec":15},
  "offlineAfterSec": 60,
  "notifyEnabled": true }
```

### 2.2 `GET /rooms`
```json
{ "rooms": [ {
  "deviceId":"room-01", "name":"Bedroom",
  "status":"safe", "co_ppm":12.0, "temp_c":9.5, "humidity":61.0,
  "lastTs":1766000000, "online":true, "source":"sensor",
  "activeAlertId": null
} ] }
```

### 2.3 `GET /rooms/{deviceId}/readings?minutes=30`
```json
{ "deviceId":"room-01",
  "readings":[ {"ts":1766000000,"co_ppm":12.0,"temp_c":9.5,"source":"sensor"} ] }
```
Sorted ascending by `ts`. Max 500 points (server downsamples).

### 2.4 `POST /readings` (simulator panel and CLI simulator)
Request: `{"deviceId":"room-02","co_ppm":150}` (`ts` optional, `source` forced to `"simulator"` by the API).
Response: `{"status":"danger","alertId":"<id or null>"}`
This calls **the same ingest code** as the IoT path (shared module `backend/common/ingest.py`). One code path means the simulator proves the real path.

### 2.5 `POST /photo-upload-url`
Request: `{"contentType":"image/jpeg"}` → Response: `{"uploadUrl":"<presigned S3 PUT>","key":"photos/2026/12/18/<uuid>.jpg"}`
Client PUTs the file bytes to `uploadUrl` with the same `Content-Type`. Max 5 MB (resize to ≤ 1600 px on the client).

### 2.6 `POST /analyze-photo`
Request: `{"key":"photos/.../x.jpg","deviceId":"room-01","startAlert":false}`
Response:
```json
{
  "isRoom": true,
  "risk": "high",
  "score": 82,
  "hazards": ["coal angithi", "sealed window"],
  "fixes_hi": ["खिड़की थोड़ी खोलें", "अंगीठी कमरे के बाहर रखें"],
  "fixes_en": ["Open a window slightly", "Keep the angithi outside the room"],
  "reasoning": "A coal angithi is burning in a small room with the window shut.",
  "audioUrl": "https://<presigned S3 GET, 1h>",
  "alertId": null,
  "disclaimer": "This is a visual risk-factor check. It does not measure carbon monoxide."
}
```
`startAlert:true` AND `risk=="high"` → backend also creates an alert (`trigger:"photo"`) and starts the escalation. Default is `false`, so judges cannot accidentally trigger SMS.
If the image is not a room: `isRoom:false`, `risk:"low"`, empty hazards, and a polite `reasoning`.

### 2.7 `GET /alerts?deviceId=room-01&limit=20`
Returns `{"alerts":[Alert, ...]}` newest first. (`deviceId` optional.)

### 2.8 `GET /alerts/{alertId}` → `Alert`

### 2.9 `POST /alerts/{alertId}/ack`
Request: `{"by":"Mom"}` → Response: updated `Alert` with `status:"ACKED"`. Idempotent.

### Alert object
```json
{
  "alertId":"01JABCDEF...",
  "deviceId":"room-01", "roomName":"Bedroom",
  "trigger":"sensor",
  "peakCoPpm":134.0,
  "status":"STEP2_FAMILY_NOTIFIED",
  "createdAt":"2026-12-18T10:15:00Z",
  "audioUrl":"https://...",
  "steps":[
    {"step":1,"action":"HINDI_WARNING_SPOKEN","at":"2026-12-18T10:15:01Z"},
    {"step":2,"action":"FAMILY_NOTIFIED","channel":"sms","to":"+91*****1234","at":"2026-12-18T10:15:16Z","ok":true}
  ],
  "ackedAt": null, "ackedBy": null, "resolvedAt": null
}
```
`status` enum: `STEP1_SPOKEN` → `STEP2_FAMILY_NOTIFIED` → `STEP3_EMERGENCY_NOTIFIED`, terminal: `ACKED`, `RESOLVED`. Phone numbers are masked in all API output.

---

## 3. DynamoDB tables (on-demand billing)

| Table | Keys | Attributes |
|---|---|---|
| `angithi-readings` | PK `deviceId` (S), SK `ts` (N) | `co_ppm` (N), `temp_c`, `humidity`, `source`, `ttl` (N, now + 7 days) |
| `angithi-rooms` | PK `deviceId` (S) | `name`, `familyPhone`, `familyEmail`, `emergencyPhone`, `emergencyEmail`, `telegramChatFamily`, `telegramChatEmergency`, `lastTs`, `lastCoPpm`, `lastTempC`, `lastStatus`, `lastSource`, `activeAlertId` (S or absent) |
| `angithi-alerts` | PK `alertId` (S, ULID so it sorts by time) | `deviceId`, `trigger`, `status`, `peakCoPpm`, `createdAt`, `audioKey`, `steps` (L), `ackedAt`, `ackedBy`, `resolvedAt`, `executionArn` · **GSI** `byDevice`: PK `deviceId`, SK `createdAt` |

**Dedup rule (important):** ingest creates an alert only if `rooms.activeAlertId` is empty, using a DynamoDB **conditional update** (`attribute_not_exists(activeAlertId)`). The workflow clears `activeAlertId` when it ends (ack or resolve). Without this, every 5-second reading would start a new workflow.

Seed data lives in `tools/seed.py` (rooms `room-01`, `room-02` with demo contacts). Real phone numbers go in only via that script's env vars, never git.

---

## 4. Escalation workflow contract (Step Functions)

Execution input:
```json
{ "alertId":"...", "deviceId":"room-01", "trigger":"sensor",
  "step2WaitSec":15, "step3WaitSec":15 }
```
`DEMO_MODE=true` → waits 15 s / 15 s. `false` → **120 s / 180 s** (the brief's 2 min and 3 min).

```
Step1_SpeakAndShow  → Wait(step2WaitSec) → CheckResolved
   ├─ resolved/acked → CloseAlert → End
   └─ else → Step2_NotifyFamily → Wait(step3WaitSec) → CheckResolved
        ├─ resolved/acked → CloseAlert → End
        └─ else → Step3_NotifyEmergency → CloseAlert(timeout) → End
```
`CheckResolved` = alert is `ACKED` **or** newest reading of the room is `< warn` threshold.
`CloseAlert` always clears `rooms.activeAlertId`. Every step appends to `alerts.steps`.

---

## 5. Notification contract

`backend/common/notify.py::send(channel_pref, to, text)` hides the channel. Channels: `sms` (SNS direct publish), `email` (SNS topic or SES), `telegram` (Bot API over HTTPS). Env `NOTIFY_CHANNELS=telegram,email,sms` = fire all configured. SMS to Indian numbers needs sender/DLT registration and may not deliver, so **Telegram + email are the guaranteed demo path; SMS is a bonus.**

Message template (English first line, Hindi second):
```
🚨 Angithi: {roomName} CO ≈ {ppm} ppm (DANGER). Nobody has responded.
कमरे में कार्बन मोनोऑक्साइड ख़तरनाक स्तर पर है। तुरंत जाँचें।
Open: {APP_URL}/family?alert={alertId}
```

---

## 6. Environment variables (names are fixed)

| Var | Used by | Example |
|---|---|---|
| `TH_WARN`, `TH_DANGER`, `TH_CRITICAL` | all Lambdas | `35`, `100`, `200` |
| `DEMO_MODE` | trigger Lambda | `true` |
| `TABLE_READINGS`, `TABLE_ROOMS`, `TABLE_ALERTS` | Lambdas | `angithi-readings` … |
| `BUCKET_MEDIA` | Lambdas | `angithi-media-<acct>-us-east-1` |
| `STATE_MACHINE_ARN` | ingest/analyze Lambdas | from stack |
| `AI_PROVIDER` | analyze Lambda | `bedrock` (default in the contract) or `gemini` (fallback when the AWS account has no Bedrock access) |
| `BEDROCK_MODEL_ID` | analyze Lambda | set from the Bedrock console (inference profile id). Used when `AI_PROVIDER=bedrock` |
| `GEMINI_MODEL` | analyze Lambda | e.g. `gemini-3.1-flash-lite` (`gemini-2.5-flash` is closed to new users). Used when `AI_PROVIDER=gemini` |
| `GEMINI_API_KEY` | analyze Lambda | **never an env var or in git**: SSM SecureString `/angithi/gemini_key`, read at runtime |
| `POLLY_VOICE` / `POLLY_ENGINE` | alert + analyze | `Kajal` / `neural` |
| `NOTIFY_CHANNELS`, `NOTIFY_ENABLED` | notify | `telegram,email` / `true` |
| `TELEGRAM_BOT_TOKEN` | notify | SSM parameter `/angithi/telegram_token` |
| `EMAIL_PROVIDER` | notify | `sns` (default: SNS topic, confirmed subscribers) or `smtp` (Gmail SMTP to the room's `familyEmail` / `emergencyEmail`) |
| SMTP credentials | notify | **never an env var or in git**: SSM SecureString `/angithi/smtp`, JSON `{"host","port","user","password"}`, read at runtime. Only used when `EMAIL_PROVIDER=smtp` |
| `APP_URL` | notify | Amplify URL |
| `VITE_API_BASE`, `VITE_USE_MOCK` | web | API URL / `false` |

---

## 7. Changelog
- v1.0 initial contract.
- v1.1 photo analysis may use Gemini instead of Bedrock via `AI_PROVIDER` (+ `GEMINI_MODEL`, SSM `/angithi/gemini_key`). Reason: the new
  AWS account returns `Operation not allowed` for all Bedrock models (free plan). The REST response of `/analyze-photo` is unchanged.
- v1.2 optional SMTP email channel: `EMAIL_PROVIDER=smtp` + SSM `/angithi/smtp`. Recipients are the room row's `familyEmail` /
  `emergencyEmail` (the allow-list). Default stays `sns`, so nothing changes unless it is switched on. Reason: SNS email needs a
  confirmation click per address and arrives as a generic AWS notification. The Telegram and SMS channels are unchanged.
