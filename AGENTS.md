# Angithi: shared context for every coding agent

Read this file first, every session. It is identical in `AGENTS.md`.

## What we're building
**Angithi**: a winter room-safety system for a 3-day hackathon (WinterHack). A photo check (Bedrock vision) and an ESP32 + CO sensor detect dangerous rooms, speak a **Hindi** warning (Polly), and **escalate** (Step Functions): warn → wait → SMS/Telegram family → wait → notify neighbour/emergency contact.

**The software is what's judged. The app must work with no hardware** (simulator panel + photo upload) so judges can try it.

## Team (two people)
- **Shreya**: hardware (ESP32, sensor, firmware, IoT Core thing, Wokwi). Works in `firmware/`. Also owns the demo video and write-up.
- **Parth**: everything else: `infra/`, `backend/`, `web/`, the Bedrock prompt, Polly, `tools/`. The only person who deploys the `angithi` stack.

## Source of truth (read before writing code)
1. `docs/03-contract.md`: MQTT payload, REST API, DynamoDB schema, workflow, env var names, thresholds. **Law.**
2. `docs/02-architecture.md`: services and data flow.
3. The doc for your area: `04` hardware · `05` backend · `06` AI · `07` frontend · `09` deploy/integration.
4. `docs/08-plan-3-days.md`: what is due at which gate.

## Hard rules
1. **Do not change the contract unilaterally.** If a task needs a different field/route/name, stop, propose the change to the human, and edit `docs/03-contract.md` (bump version + changelog) in a separate commit *before* code that depends on it.
2. **Stay in your lane**: only edit files in your area unless the human says otherwise. If you find a bug in another area, write a short note for the human instead of silently patching it.
3. **No secrets in git**: no AWS keys, device certs/keys, phone numbers, bot tokens. Use env vars / SSM / `secrets.h` (ignored). Never print secrets in logs.
4. **Be honest in product claims.** Angithi is an early-warning aid, **not** a certified CO alarm. The photo check estimates *risk factors*, never CO levels. Simulated data is always labelled `source:"simulator"` and shown as SIMULATED. Never present fake data as a real sensor reading.
5. **One ingest path.** Sensor and simulator both go through `backend/common/ingest.py`. Do not create a second way to write readings.
6. **Hackathon discipline:** smallest thing that works end to end first. No login, no mobile app, no extra languages, no new services unless the human asks. Prefer boring, well-known libraries.
7. **Everything must be runnable by a teammate**: update the relevant doc/README when you add a command, env var or step.
8. Never hard-code the API URL, thresholds, model IDs, region or account IDs. Use env/config (names in contract §6).
9. Keep notifications safe: respect `NOTIFY_ENABLED`, only allow-listed contacts, one active alert per room.
10. After finishing a task: say what you changed, how to test it (exact commands), and what's still not done.

## Fixed technical decisions
- Region `us-east-1`; stack/prefix `angithi`; one SAM stack in `infra/template.yaml`.
- Lambda: Python 3.12 + boto3. Web: React + Vite + TypeScript. Firmware: Arduino C++ (ESP32).
- Photo AI: Bedrock via **Converse API** (model id from `BEDROCK_MODEL_ID`) by default; `AI_PROVIDER=gemini` is allowed when the account has no Bedrock access (contract v1.1). Polly voice `Kajal`, neural, `hi-IN`.
- Time: Unix seconds for `ts`. Sensor JSON is snake_case, API/app JSON is camelCase (intentional).
- Thresholds: warn 35, danger 100, critical 200 ppm (from env/config, not literals).
- Demo waits: 15 s / 15 s with `DEMO_MODE=true`; real: 120 s / 180 s.

## Definition of done (any task)
Works against the contract, tested manually or by unit test, no secrets, doc updated, and the human has the commands to verify it.
