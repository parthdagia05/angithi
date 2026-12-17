# 02 · Architecture

![architecture](diagrams/architecture.svg)

## Data flow

**A. Sensor path**
`ESP32 → (MQTT/TLS 8883) → IoT Core → IoT Rule → Lambda angithi-ingest → DynamoDB (readings, rooms) → [if ≥ danger and no active alert] create alert + start Step Functions`

**B. Simulator path** (same code, different door)
`Web slider or tools/simulator/sim.py → API Gateway POST /readings → Lambda angithi-api → common/ingest.py` (the same function `angithi-ingest` calls).

**C. Photo path**
`Web → POST /photo-upload-url → S3 presigned PUT → POST /analyze-photo → Lambda angithi-photo → Bedrock (vision, Converse API) → Polly (Hindi) → S3 audio → response`

**D. Escalation path**
![escalation](diagrams/escalation.svg)

**E. Dashboard path**
`Web polls GET /rooms and GET /rooms/{id}/readings every 3 s; GET /alerts for the family view; POST /alerts/{id}/ack for "I'm safe".`

## AWS services and why
| Service | Role | Note |
|---|---|---|
| IoT Core | Device MQTT broker, one Thing + cert per device | Only `angithi/<id>/telemetry` allowed |
| IoT Rule | Routes telemetry to Lambda | Created by SAM |
| Lambda (Python 3.12) | ingest, api, photo, workflow steps | Small functions, one shared `common/` layer |
| DynamoDB | readings, rooms, alerts | On-demand, TTL on readings |
| Step Functions (Standard) | Escalation loop with Wait states | Demo waits via execution input |
| SNS | SMS + email | SMS to India may be blocked → fallback |
| Bedrock | Vision risk analysis | Needs model access enabled |
| Polly | Hindi TTS (Kajal, neural) | Cache by text hash in S3 |
| S3 | Photos (private) + audio (private, presigned GET) | Lifecycle: delete after 7 days |
| API Gateway (REST) | The only API the web app calls | CORS on |
| Amplify Hosting | Web app | Connect git repo, root `web/` |
| SSM Parameter Store | Secrets (Telegram token) | Not in git |
| CloudWatch | Logs, one alarm optional | First place to look when something breaks |

## Why a single ingest module
The simulator and the real sensor go through `backend/common/ingest.py`. Anything that works with the simulator works with the sensor, so backend and hardware never block each other. It also means the Step Functions logic is tested on Day 1 without a single wire.

## Repo layout (monorepo, one git repo)
```
angithi/
  CLAUDE.md  AGENTS.md          shared context for every coding agent
  README.md
  docs/                         this documentation + diagrams/
  prompts/                      per-role agent prompts
  infra/template.yaml           SAM template (ONE stack: everything backend)
  backend/
    common/ (constants.py, ingest.py, notify.py, alerts.py, polly.py, bedrock.py)
    functions/ (ingest/, api/, photo/, workflow/)
    tests/
  web/                          React + Vite + TS
  firmware/                     angithi.ino, secrets.example.h
  tools/ (simulator/sim.py, seed.py, build_pdf.py)
```

## Security posture (hackathon-appropriate)
- Public API has **no auth** (v1) → notifications go only to allow-listed demo contacts, with a **cooldown** (one alert per room at a time) and `NOTIFY_ENABLED` kill-switch.
- Photos private in S3, accessed by presigned URLs (≤ 1 h).
- Device certificates scoped to one topic.
- IAM roles per Lambda with only what they need. No `*` actions in the final template.
- AWS Budgets alert at a few dollars, and Step Functions/Lambda concurrency limits so nothing runs away.
