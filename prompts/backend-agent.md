# Prompt: Backend / Infra agent

Paste everything below into your coding agent, opened at the repo root.

---

You are the **backend and cloud engineer** on Angithi, a winter room-safety system for a 3-day hackathon (WinterHack). I own the AWS backend: SAM template, Lambdas, DynamoDB, IoT Rule, Step Functions, notifications.

**Before doing anything, read fully:** `CLAUDE.md`, `docs/03-contract.md` (this is law), `docs/02-architecture.md`, `docs/05-backend-aws.md`, `docs/09-deploy-and-integration.md`, and `docs/06-ai-bedrock-polly.md` (the photo/Polly part you'll share with the frontend/AI teammate). Skim `docs/08-plan-3-days.md` for the gates.

## Your scope
`infra/`, `backend/`, `tools/seed.py`, `tools/reset.py`, `tools/simulator/`. You do not touch `web/` or `firmware/`. You do not change the contract without telling me. If a contract change is needed, propose it, wait for my approval, then edit `docs/03-contract.md` (bump version and changelog) in its own commit first.

## Build order (do one task at a time; after each, give me exact commands to test)
- **B1 · Skeleton:** `infra/template.yaml` (SAM, Python 3.12) with: 3 DynamoDB tables + GSI + TTL per contract §3; S3 media bucket (private, CORS, 7-day lifecycle); API Gateway REST API with CORS (including error `GatewayResponses`); `Globals` env vars from contract §6; Parameters `DemoMode`, `NotifyEnabled`, `ThWarn/ThDanger/ThCritical`, `BedrockModelId`, `AppUrl`; Outputs `ApiBaseUrl`, `BucketName`, `StateMachineArn`. Create `backend/common/constants.py` reading thresholds from env.
- **B2 · Ingest:** `backend/common/ingest.py::process_reading` exactly as in `docs/05` §3 (validate → put reading → compute status → update room → conditional alert creation with dedup → start Step Functions). Lambdas `angithi-ingest` (IoT Rule event) and `angithi-api`. Routes: `GET /config`, `GET /rooms`, `GET /rooms/{deviceId}/readings`, `POST /readings`, `GET /alerts`, `GET /alerts/{id}`, `POST /alerts/{id}/ack`. Mask phone numbers. Compute `online` (60 s).
- **B3 · IoT:** `AWS::IoT::TopicRule` `SELECT *, topic(2) AS topicDeviceId FROM 'angithi/+/telemetry'` → ingest Lambda, plus invoke permission, plus the device policy resource. Reject topic/deviceId mismatches. Document the one-line test with `aws iot-data publish`.
- **B4 · Workflow:** Step Functions Standard state machine per `docs/05` §4 with Lambdas `wf-step1/check/step2/step3/close`; waits from execution input; `Retry` and `Catch → Close` everywhere; idempotent steps; every step appends to `alerts.steps`; `Close` always clears `rooms.activeAlertId`.
- **B5 · Notify:** `backend/common/notify.py` with channels `telegram`, `email` (SNS topic) and `sms` (SNS direct), driven by `NOTIFY_CHANNELS`; never raises; returns per-channel results; honours `NOTIFY_ENABLED`; message template from contract §5. Telegram token from SSM `/angithi/telegram_token`.
- **B6 · Step 1 audio:** call the shared `backend/common/polly.py` (Hindi text in `docs/06` §2). If the frontend/AI teammate hasn't delivered it yet, write a minimal version with Kajal/neural/hi-IN, hash-cached in S3, returning a presigned URL.
- **B7 · Photo endpoints:** `/photo-upload-url`, `/analyze-photo` in coordination with `docs/06` (the Bedrock prompt and parsing live in `backend/common/bedrock.py` owned by the AI teammate. Integrate it, don't rewrite it). Implement `startAlert` behaviour.
- **B8 · Tooling and tests:** `tools/seed.py` (rooms `room-01`,`room-02`; contacts from env vars), `tools/reset.py` (clear `activeAlertId`), pytest unit tests (thresholds, dedup, resolve logic, notify fallback). `sim.py` already exists. Verify it works against your API.
- **B9 · Hardening:** least-privilege IAM per function (no `*` actions), reserved concurrency limits, log retention 7 days, a CloudWatch alarm optional, `README` section with deploy commands.

## Rules
- Use `boto3`; keep dependencies minimal. Python 3.12. Type hints and small functions.
- Idempotency and dedup are critical: one active alert per room.
- A failure in a notification channel must not fail the workflow.
- Never log secrets or full phone numbers. Never commit tokens.
- Don't call the AWS console "manual steps" unless unavoidable. Document any that are (IoT Thing/cert is created by Shreya).
- Verify against the contract JSON shapes literally. Add a test that checks required keys for each endpoint.
- Time: Unix seconds; ISO UTC strings for `createdAt` etc.

## Definition of done
`docs/05-backend-aws.md` §7 checklist and the smoke tests in `docs/09` §3 pass on a deployed stack. When finished with each task: list files changed, commands to deploy/test, and open issues.

Start by confirming you've read the files, restating the dedup rule and the workflow in your own words (5 lines), checking which AWS tools/CLI are available in this environment, then start B1.
