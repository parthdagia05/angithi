# 08 · Three-Day Plan

Principles: (1) **Contract first**, (2) **vertical slice first** (ugly end-to-end beats polished halves), (3) **nobody waits on hardware**, (4) **feature freeze before the last night**, (5) record the video with a buffer.

Times are relative blocks (~10–12 working hours per day). Adjust to your actual hackathon start. Replace "H/B/F" with names: **H** = Shreya (Hardware), **B** = Backend/Infra, **F** = Frontend/AI/Demo.

## Day 0 (before the clock starts, or first 1–2 hours of Day 1) · Alignment

| Task | Who |
|---|---|
| Read `01`, `02`, `03`. Agree the contract (any change now is free) | All |
| Create GitHub repo, copy this folder in, push; add everyone | F |
| AWS: account, region us-east-1, IAM users, budget alert | B |
| Bedrock model access request + note the model ID | B/F |
| Polly Hindi voice smoke test; SNS SMS test to an Indian number; Telegram bot | B |
| Order/collect parts (see `04` §2) | H |
| Each person starts their coding agent with their `prompts/*.md` | All |

**Gate 0:** contract frozen v1.0, repo shared, AWS access for everyone, parts located.

## Day 1: Walking skeleton (everything connected, nothing pretty)

| Block | H (Shreya) | B (Backend) | F (Frontend/AI) |
|---|---|---|---|
| Morning (0–4 h) | Toolchain, R0 → **R1**: ESP32 + pot publishing to IoT test client. Create Thing/cert/policy | SAM skeleton: tables, ingest + api Lambdas, `POST /readings`, `GET /rooms`, `GET /readings`. Deploy #1 | Vite app, mock API, Dashboard + simulator UI on mock data |
| Midday | Calibrate nothing yet; make sure the loop survives Wi-Fi drops | IoT Rule → ingest. Seed rooms. Test with `sim.py` | Check-my-room screen on mock; Bedrock prompt tested in the **console playground** with 5 photos |
| Afternoon (4–9 h) | MQ-7 wiring, warm-up, start calibration | Step Functions skeleton (steps log only, no notify) + ack endpoint | Wire the web to the real API (flip `VITE_USE_MOCK=false`), Amplify deploy #1 |
| Evening | Share endpoint, flash notes | Telegram/email notify | `analyze-photo` Lambda with Bedrock + Polly (pair with B) |

**Gate 1 (end of Day 1):** the slider on the live web app changes a real DynamoDB row, and the graph moves. **A real ESP32 (pot) message** appears in `GET /rooms/room-01/readings`. Photo → JSON works (even if not pretty).

## Day 2: The real features

| Block | H | B | F |
|---|---|---|---|
| Morning | **R2**: MQ-7 + buzzer + LED real values; local alarm; log stimulus→ppm | Full escalation (Hindi audio step, notify family/emergency, ack, resolve, dedup, retry/catch). Test with simulator | Alert banner, audio unlock, family view, ack button |
| Midday | Switch firmware to `source:"sensor"`; run 30-min soak | SMS result known → decide channel plan. `reset.py`. IAM tighten | Photo UX polish, Hindi toggle, results card |
| Afternoon | Enclosure/rig for demo; DHT optional | Unit tests for thresholds/dedup; CloudWatch review | **Photo eval:** 12–15 photos, tune prompt, freeze it. Hindi speaker listens to audio |
| Evening | Dry-run the sensor demo ×3, write the "what stimulus does what" cheat-sheet | Cost/safety check (budget, kill-switch, rate limit) | Amplify deploy #2 on real API. Mobile test on 2 phones |

**Gate 2 (end of Day 2):** full demo script (below) runs end to end **twice in a row** using only the live URL. Real sensor works at least once. **Feature freeze** at this gate. Day 3 is for polish, bug fixes and video only. No new features.

## Day 3: Polish, proof, submit

| Block | Everyone |
|---|---|
| Morning (0–3 h) | Bug-bash: each person tries to break another's part; fix only real bugs. Demo-mode **ON** for the video. Tidy UI copy and disclaimers. |
| Midday | **Record the video** (see `10-demo-and-writeup.md`). Do 2–3 takes. Hardware person films the sensor segment (close-ups, phone on a tripod/stack of books). |
| Afternoon | Write-up, architecture diagram, README, repo cleanup (remove secrets, `git log` check), screenshots. Edit video. |
| Final 3 h | **Submission buffer.** Upload, confirm links open in a private browser window, confirm the live URL works on mobile data. Do not deploy after this point unless a blocker. |

**Rollback rule:** before the final recording, tag the working commit (`git tag demo-ready`) and note the SAM deploy. If something breaks in the last hours, redeploy that tag. Don't improvise.

## Demo script (the thing everything is for), ~3 min
1. **Problem (20 s):** CO deaths in winter rooms: voiceover + 2 stats from a reputable source (cite it).
2. **Photo check (40 s):** upload a staged photo → risk high → Hindi audio plays, fixes shown.
3. **Sensor (60 s):** the real rig; expose the sensor to the safe stimulus → reading climbs on the dashboard → badge amber → red → buzzer sounds.
4. **Escalation (40 s):** nobody responds → banner + Hindi voice → Telegram/SMS to family → wait → neighbour alerted → (alt take) "I'm safe" stops it. Waits shortened to 15 s.
5. **AWS (20 s):** architecture diagram, one line per service.

## Risk register
| Risk | Likelihood | Mitigation |
|---|---|---|
| Sensor or parts don't arrive / don't work | Med | R1 pot or Python simulator. Say "simulated" honestly |
| Bedrock model access delayed | Med | Request Day 0. Fallback: different available vision model via env var |
| SMS blocked for India | **High** | Telegram + email are primary. SMS is a bonus |
| Venue Wi-Fi blocks MQTT 8883 | Med | Phone hotspot |
| Two people deploy at once | Med | One deploy owner. Others use a **personal dev stack** (`sam deploy --stack-name angithi-dev-<name>`) |
| Contract drift breaks integration | High | Contract in git, changes announced, `03` is reviewed daily at stand-up |
| Polly Hindi voice unavailable | Low | Browser `speechSynthesis` fallback |
| Judges spam notifications | Med | Allow-listed contacts, one active alert per room, `NotifyEnabled` switch |
| Last-minute deploy breaks demo | Med | Freeze, tag, rollback rule |

## Stand-ups (10 min, 3×/day: start, midday, evening)
Each person: done · next · blocked · "did I change anything others depend on?" Review the **Gate** checklist for the day.
