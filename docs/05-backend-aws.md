# 05 · Backend & AWS (owner: Backend/Infra)

Everything backend is **one SAM stack** (`infra/template.yaml`) so a single command deploys it and a single command tears it down. Only the **deploy owner** runs `sam deploy`.

## 1. Day-0 checks (do first, they can block you)
1. **AWS account/region:** `us-east-1`. Create IAM users (or Identity Center) for each teammate. Never share root. Set an **AWS Budget** alert (e.g. $10).
2. **Bedrock model access:** Console → Bedrock → *Model access* → request an Anthropic Claude model with **image input**. Note the exact **model/inference-profile ID** that works in your account → that becomes `BEDROCK_MODEL_ID`. Approval can take minutes, so do it now.
3. **Polly:** Console → Polly → Text-to-speech → choose **Hindi (India) – Kajal**, **Neural**. Listen to the sample to confirm it works.
4. **SNS SMS:** Console → SNS → Text messaging (SMS). If the account is in the SMS **sandbox**, add and verify your own Indian phone numbers. India A2P SMS also needs sender ID/DLT registration, which is often not achievable in 3 days. **Send one test SMS on Day 1.** If it fails, SMS becomes "supported in code, shown in the log", and Telegram + email carry the demo.
5. **Telegram bot (5 minutes, no approval):** In Telegram talk to `@BotFather` → `/newbot` → copy token → store in SSM `/angithi/telegram_token` (SecureString). Each recipient sends `/start` to the bot, then get chat ids via `https://api.telegram.org/bot<token>/getUpdates`. Put them in the rooms seed.
6. **Tooling:** AWS CLI v2 logged in, AWS SAM CLI, Python 3.12, Node 20+.

## 2. SAM template: required resources
- `AWS::Serverless::Function` × `angithi-ingest`, `angithi-api`, `angithi-photo`, `angithi-wf-step1`, `angithi-wf-check`, `angithi-wf-step2`, `angithi-wf-step3`, `angithi-wf-close` (Python 3.12, 256–512 MB, timeout 30 s; photo 60 s). One Lambda **layer or shared folder** for `common/`.
- 3 DynamoDB tables per `03-contract.md` §3 (+ GSI `byDevice`, TTL on readings).
- S3 bucket `BUCKET_MEDIA` (private, CORS: `PUT,GET` from `*`, lifecycle 7 days).
- API Gateway **REST** API with all routes from the contract, CORS enabled (use `Cors:` in `Globals`, and make sure error responses carry CORS headers too: use `GatewayResponses`).
- `AWS::IoT::TopicRule` `angithi_telemetry_rule` + `AWS::Lambda::Permission` for `iot.amazonaws.com`.
- **No `AWS::IoT::Policy` in the template.** The device policy `angithi-wokwi-policy` and the Thing `room-01` are created once by `tools/iot_provision.sh` (so the stack never duplicates or replaces them). The device certificate is created by hand (Shreya or the deploy owner). Certs can't live in git.
- `AWS::StepFunctions::StateMachine` (Standard) using a `DefinitionString`/ASL file.
- SNS topic for email (`angithi-alerts-email`), IAM for `sns:Publish` to phone numbers.
- Stack **Outputs:** `ApiBaseUrl`, `IotEndpoint` (via custom lookup or documented CLI command), `BucketName`, `StateMachineArn`.

Parameters (so demo ↔ prod is a flag, not a code change): `DemoMode` (`true`), `NotifyEnabled`, `ThWarn/ThDanger/ThCritical`, `BedrockModelId`, `AppUrl`.

## 3. Lambda responsibilities

### `common/ingest.py` → `process_reading(deviceId, ts, co_ppm, temp_c, humidity, source)`
1. Validate (`deviceId` known room, `co_ppm` numeric 0–5000, `ts` sane or replace with now).
2. `PutItem` into readings (with `ttl`).
3. Compute `status` via thresholds.
4. `UpdateItem` rooms: `lastTs`, `lastCoPpm`, `lastStatus`, `lastSource`, …
5. If `co_ppm >= TH_DANGER`: `create_alert_if_none(deviceId, trigger="sensor")`:
   - conditional update on `rooms.activeAlertId` (`attribute_not_exists`) → on success write the alert (`STEP1_SPOKEN` is set by workflow step1; initial create sets `status="OPEN"`), then `stepfunctions.start_execution(name=alertId, input={…waits by DEMO_MODE…})`.
   - on `ConditionalCheckFailedException` → there's already an active alert, so just return its id.
6. Return `{status, alertId}`.

`angithi-ingest` (IoT) is a 10-line wrapper around this. Reject when `event.topicDeviceId != event.deviceId`.

### `angithi-api` router (one Lambda, path switch) → routes in contract §2
Returns masked phone numbers only. `GET /rooms` computes `online` from `lastTs`. `GET /rooms/{id}/readings` uses a `Query` with `ts > now - minutes*60`.

### `angithi-photo`
`/photo-upload-url` (presigned PUT, `ContentType` signed), `/analyze-photo` (see `06-ai-bedrock-polly.md`). If `startAlert && risk=="high"` → `create_alert_if_none(deviceId, trigger="photo")`.

### Workflow steps
| Lambda | Job |
|---|---|
| `wf-step1` | Build Hindi text → Polly → S3 `audio/alerts/<alertId>.mp3` → set alert `STEP1_SPOKEN`, `audioKey`, append step. (The dashboard shows the on-screen alert because `rooms.activeAlertId` is set; the browser plays the audio, see frontend doc.) |
| `wf-check` | Return `{resolved: bool}` = alert ACKED **or** latest reading `< TH_WARN`. If the reading caused resolve, set `RESOLVED`. |
| `wf-step2` | `notify.send` to family → append step → status `STEP2_FAMILY_NOTIFIED`. |
| `wf-step3` | `notify.send` to emergency contact → append step → status `STEP3_EMERGENCY_NOTIFIED`. |
| `wf-close` | Clear `rooms.activeAlertId`; set final status if not already ACKED/RESOLVED; append "WORKFLOW_ENDED". |

Make every step **idempotent** (Step Functions can retry). Add `Retry` (2 attempts, backoff) and a `Catch` → `wf-close` so a failure never leaves `activeAlertId` stuck. Add a small admin script `tools/reset.py` that clears `activeAlertId` for all rooms. You will need it while testing.

## 4. State machine (ASL sketch)
```json
{
  "StartAt": "Step1",
  "States": {
    "Step1": {"Type":"Task","Resource":"${WfStep1Arn}","Next":"Wait2","Catch":[{"ErrorEquals":["States.ALL"],"Next":"Close"}]},
    "Wait2": {"Type":"Wait","SecondsPath":"$.step2WaitSec","Next":"Check2"},
    "Check2": {"Type":"Task","Resource":"${WfCheckArn}","ResultPath":"$.check","Next":"Done2?"},
    "Done2?": {"Type":"Choice","Choices":[{"Variable":"$.check.resolved","BooleanEquals":true,"Next":"Close"}],"Default":"Step2"},
    "Step2": {"Type":"Task","Resource":"${WfStep2Arn}","Next":"Wait3"},
    "Wait3": {"Type":"Wait","SecondsPath":"$.step3WaitSec","Next":"Check3"},
    "Check3": {"Type":"Task","Resource":"${WfCheckArn}","ResultPath":"$.check","Next":"Done3?"},
    "Done3?": {"Type":"Choice","Choices":[{"Variable":"$.check.resolved","BooleanEquals":true,"Next":"Close"}],"Default":"Step3"},
    "Step3": {"Type":"Task","Resource":"${WfStep3Arn}","Next":"Close"},
    "Close": {"Type":"Task","Resource":"${WfCloseArn}","End":true}
  }
}
```
(Prefer SAM `DefinitionSubstitutions` so ARNs are injected.)

> **Fix to the sketch above (found in testing):** `Step1`, `Step2`, `Step3` need `"ResultPath": null`. Without it the Lambda's
> return value replaces the state and `Wait3` fails on `$.step3WaitSec`. Every Task also needs `Retry`. The real definition is
> `infra/workflow.asl.json` and `backend/tests/test_alerts.py::Workflow` guards this.

## 5. Notify module
`send(row, who, text)`: loops `NOTIFY_CHANNELS`, returns a list of `{channel, ok, error}`; **never raises**, since a failed SMS must not kill the workflow. Honour `NOTIFY_ENABLED=false` (log only). Record masked destination in `steps`.

## 6. Local testing without AWS pain
- `pytest` unit tests for thresholds, dedup logic, notify fallback (use `moto` or plain mocks).
- `tools/simulator/sim.py` publishes through IoT (`iot-data`) or the REST endpoint: see usage inside the file.
- Step Functions console → execution graph is your live debugger. CloudWatch Logs `/aws/lambda/angithi-*` for the rest.

## 7. Backend definition of done
- [ ] `POST /readings {"deviceId":"room-02","co_ppm":150}` → response `status:"danger"`, alert created, execution visible in Step Functions.
- [ ] Second identical POST during the active alert does **not** start a second execution.
- [ ] `POST /alerts/{id}/ack` stops the workflow at the next check and clears `activeAlertId`.
- [ ] Reading below 35 resolves the alert at the next check.
- [ ] Telegram and/or email messages arrive with the right room/ppm/link. SMS attempted and result logged.
- [ ] IoT path: a message published in the IoT MQTT test client appears in `GET /rooms/room-01/readings`.
- [ ] All endpoints return the shapes in the contract, with CORS headers (test from the browser, not just curl).
