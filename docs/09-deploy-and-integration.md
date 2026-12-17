# 09 · Deploy and Integration: so nothing breaks when the pieces meet

## 1. Rules that prevent integration pain
1. **`docs/03-contract.md` is law.** Code that disagrees with it is the bug (or the contract needs a deliberate, announced edit).
2. **One deploy owner** runs the production stack `angithi`. Everyone else deploys a **personal stack** `angithi-dev-<name>` (unique bucket/table names come from the stack name), so nobody overwrites anyone.
3. **Small, frequent merges.** Branch per person/feature (`hw/…`, `be/…`, `fe/…`), merge to `main` at least twice a day, `main` must always deploy.
4. **Stable shared artifacts**: after the first deploy, `ApiBaseUrl` and the IoT endpoint **don't change**. Post them in the team chat and in `docs/ENDPOINTS.md` (no secrets in it).
5. **Mock ↔ real parity:** mock API in the web app and the simulator produce exactly the contract JSON. If the real API differs from the mock, fix whichever is wrong the same day.
6. **Secrets never in git** (`.gitignore` ships with certs, `secrets.h`, `.env*`, `*.pem`, `samconfig.toml` with account IDs optional).
7. **Don't edit the AWS console by hand** for anything in the stack (drift). Exceptions: IoT Thing/cert (hardware), Bedrock access, SNS sandbox verification, SSM secrets.

## 2. Environments
| Env | Stack | Who | Notes |
|---|---|---|---|
| `prod` (the demo) | `angithi` | deploy owner only | `DemoMode=true` |
| `dev-<name>` | `angithi-dev-<name>` | each software person | tear down with `sam delete` when done |

Hardware uses **prod** IoT Core (one real device) but can use the MQTT test client any time.

## 3. Deploy: backend (SAM)
```bash
# prerequisites: aws configure sso / login, sam cli, python3.12
cd infra
sam validate --lint
sam build                     # builds backend/ functions
sam deploy --guided           # first time: stack=angithi, region=us-east-1, save samconfig.toml
# afterwards:
sam deploy
aws cloudformation describe-stacks --stack-name angithi --query "Stacks[0].Outputs"
aws iot describe-endpoint --endpoint-type iot:Data-ATS     # give to Shreya (ok to share; it is not a secret)
python tools/seed.py          # rooms + demo contacts (env vars, not git)
```
Smoke tests (run after every deploy):
```bash
API=$(aws cloudformation describe-stacks --stack-name angithi --query "Stacks[0].Outputs[?OutputKey=='ApiBaseUrl'].OutputValue" --output text)
curl -s $API/config
curl -s $API/rooms
curl -s -X POST $API/readings -H 'content-type: application/json' -d '{"deviceId":"room-02","co_ppm":150}'
curl -s "$API/alerts?limit=1"
python tools/simulator/sim.py --device room-02 --ppm 10        # reset to safe
```
IoT smoke (no hardware needed):
```bash
aws iot-data publish --topic angithi/room-01/telemetry --cli-binary-format raw-in-base64-out \
  --payload '{"deviceId":"room-01","ts":'$(date +%s)',"co_ppm":42,"source":"simulator"}'
```

## 4. Deploy: web (Amplify)
Connect GitHub repo → branch `main` → app root `web` → set `VITE_API_BASE` (the `ApiBaseUrl`) and `VITE_USE_MOCK=false` → deploy. Set `APP_URL` in the SAM parameters to the Amplify URL (used in notification links), then `sam deploy` once more. If you do not want to wire git → Amplify, `npm run build` and drag `dist/` into the Amplify "deploy without Git" screen.
Test from a phone on mobile data (not Wi-Fi/VPN).

## 5. Deploy: firmware
Flash over USB from `firmware/`. Needs `secrets.h` (made from `secrets.example.h` + downloaded certs). No CI. Hardware person tags the working firmware in git (`fw-0.1.0`).

## 6. Integration checklist (run at each Gate)
| # | Check | Pass criteria |
|---|---|---|
| 1 | Contract unchanged since last Gate (or changes announced) | `git log docs/03-contract.md` |
| 2 | Sim → API → DDB → web | Slider moves graph in < 5 s |
| 3 | Device → IoT → ingest → DDB → web | Pot/sensor moves graph in < 10 s |
| 4 | Danger → workflow | Execution visible in Step Functions, steps appear in family view |
| 5 | No duplicate workflows | One execution per sustained danger |
| 6 | Ack stops it | Within one check interval |
| 7 | Notifications | At least Telegram/email reach the phones |
| 8 | Photo → Hindi audio | Plays on phone |
| 9 | Fresh browser, mobile data | All of the above works, no localhost anywhere |
| 10 | Reset | `tools/reset.py` + `sim.py --ppm 0` returns system to a clean state for the next take |

## 7. Troubleshooting map
| Symptom | Check |
|---|---|
| Web shows nothing / CORS error | API Gateway CORS + `GatewayResponses` for 4xx/5xx; correct `VITE_API_BASE` (no trailing slash) |
| Device publishes, dashboard doesn't update | IoT Rule SQL/topic, Lambda permission, CloudWatch `angithi-ingest` logs, `deviceId` ≠ topic id |
| Alert never fires | `rooms.activeAlertId` stuck → run `tools/reset.py`; threshold env vars; `STATE_MACHINE_ARN` |
| Workflow stuck/never ends | Missing `Catch`→Close; Lambda timeout; look at the execution graph |
| Bedrock `AccessDenied`/`ValidationException` | Model access not granted for that **region/model ID**; image too large (> ~5 MB) |
| Polly error | Voice/engine/region combination. Test in console first |
| No SMS | Expected in India without registration. Check SNS delivery status logs; use Telegram/email |
| Amplify blank page on refresh | Add SPA rewrite rule |
| Photo upload fails (403) | Presigned URL signed with a different `Content-Type`; S3 CORS |

## 8. Teardown (after judging)
`sam delete --stack-name angithi` · delete Amplify app · delete IoT Thing/cert (deactivate first) · empty and delete S3 buckets · delete SSM parameters. Keeps the bill at zero.
