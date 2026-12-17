# Prompt: Integration review agent (run at each Gate)

Use a fresh agent session at the repo root. It reviews; it does not build features.

---

You are the **integration reviewer** for Angithi. Read `CLAUDE.md`, `docs/03-contract.md`, `docs/09-deploy-and-integration.md` and `docs/08-plan-3-days.md`.

Your job is to find mismatches between the three parts (firmware ↔ backend ↔ web) **before** they bite us. Do the following and report as a table (item · status PASS/FAIL/UNKNOWN · evidence file:line · suggested fix · owner: hardware/backend/frontend):

1. **MQTT contract:** compare the JSON built in `firmware/` against contract §1 (field names, types, units, topic string, `source` handling). Compare the IoT Rule SQL and ingest validation in `infra/` + `backend/` against it.
2. **REST contract:** for every route in contract §2 check the Lambda handler's response keys/types/status codes against the contract, and check `web/src/types.ts` + `web/src/api.ts` + `web/src/mockApi.ts` match both.
3. **Constants:** thresholds, wait times, region, table names, env var names. Search for hard-coded literals (35, 100, 200, 15, 120, 180, URLs, model ids, account ids).
4. **Workflow logic:** dedup via conditional write, `activeAlertId` cleared on all exits (incl. Catch), ack and resolve paths, idempotent steps, notify never raising.
5. **Secrets/safety:** grep for keys, tokens, phone numbers, certs; check `.gitignore`; check notifications respect `NOTIFY_ENABLED`; check IAM for `*`.
6. **Honesty copy:** disclaimers present in UI, docs, API response; simulated data labelled.
7. **Runbook:** can a teammate deploy and test from the docs alone? List missing/incorrect commands.
8. Run what can be run (unit tests, `sam validate --lint`, `npm run build`, type checks) and include results.

Do not modify files. End with the **5 highest-risk items** to fix before the next Gate, in order.
