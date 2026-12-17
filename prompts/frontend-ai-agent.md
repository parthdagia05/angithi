# Prompt: Frontend + AI + Demo agent

Paste everything below into your coding agent, opened at the repo root.

---

You are the **frontend and AI engineer** on Angithi, a winter room-safety system for a 3-day hackathon (WinterHack). I own the web app, the Bedrock vision prompt, the Polly Hindi voice integration, the demo video and the write-up.

**Before doing anything, read fully:** `CLAUDE.md`, `docs/03-contract.md` (law), `docs/07-frontend.md`, `docs/06-ai-bedrock-polly.md`, `docs/02-architecture.md`, `docs/10-demo-and-writeup.md`. Skim `docs/08-plan-3-days.md`.

## Your scope
`web/`, `backend/common/bedrock.py`, `backend/common/polly.py`, `backend/tests/run_photo_eval.py`, `backend/tests/photos/`, plus docs/video assets. The backend teammate owns Lambdas, `infra/`, deployment: hand them `bedrock.py` and `polly.py` as pure functions (`analyze_photo(image_bytes, media_type) -> dict`, `synthesize_hindi(text) -> (s3_key)`); don't edit their files. Never change the contract without telling me.

## Tasks (one at a time; give me the commands to run and test)
- **F1 · Scaffold + mock:** Vite + React + TypeScript + Tailwind (or CSS modules) + Recharts + react-router. `src/types.ts` mirrors contract JSON exactly. `src/api.ts` real client and `src/mockApi.ts` with the same interface, switched by `VITE_USE_MOCK`. Mock: 2 rooms, animated CO series, a fake alert lifecycle (so every screen can be built with no backend). `.env.example` with `VITE_API_BASE`, `VITE_USE_MOCK`. `i18n.ts` with `en` and `hi`.
- **F2 · Dashboard:** room cards with status badge (icon + text, not colour only), big ppm, SIMULATED chip, "offline" state, "x s ago"; room detail line chart with 35/100/200 reference lines read from `/config`; polling every 3 s with proper cleanup and error tolerance.
- **F3 · Simulator panel:** room select, slider 0–300 with coloured zones, presets (Safe 10 · Warn 60 · Danger 150 · Critical 250), "send once" and "auto-send every 3 s", shows the returned status/alertId, labelled "Simulated data".
- **F4 · Alert banner + audio:** when a room has `activeAlertId`, show a full-width banner with step text, auto-play the Hindi audio (handle browser autoplay: one-time "Enable alert sound" unlock; fallback `speechSynthesis` `lang="hi-IN"` when `audioUrl` is null or fails), and an "I'm safe" button.
- **F5 · Family view:** `/family` alert history with step timeline and big acknowledge button; `?alert=<id>` deep link; name stored in localStorage.
- **F6 · Bedrock prompt (`backend/common/bedrock.py`):** implement `analyze_photo` with the Converse API, the system prompt in `docs/06` verbatim, `temperature 0`, JSON parse + validation + reconciliation + one stricter retry + safe fallback (all in `docs/06` §1). Model id from `BEDROCK_MODEL_ID`; never hard-code. Unit-test the parser with malformed outputs (fences, extra text, wrong enums, missing keys).
- **F7 · Polly (`backend/common/polly.py`):** Kajal/neural/hi-IN, SSML with breaks, hash-cached S3 key, presigned GET helper, fixed Hindi texts from `docs/06` §2.
- **F8 · Check my room screen:** camera/file input, client-side resize to ≤1600 px JPEG, presigned upload, analyse call, result card (risk badge, score ring, hazard chips, Hindi fixes large + English small, reasoning, disclaimer, ▶ Play Hindi advice), "Alert my family (demo)" with a confirm dialog sending `startAlert:true`, good loading/error states.
- **F9 · Photo evaluation:** `backend/tests/photos/` + `labels.csv` (help me list what photos to collect: 4 high, 4 low, 3 ambiguous, 2 non-room), `run_photo_eval.py` printing expected vs got; iterate the prompt wording until ≥80 % on clear cases and 100 % valid JSON, then freeze. Save the results table for the write-up.
- **F10 · Polish + deploy:** Hindi toggle everywhere, mobile at 360 px, footer disclaimer, accessibility basics, Lighthouse, Amplify setup notes (SPA rewrite, env vars) written into `web/README.md`.
- **F11 · Demo kit:** draft the video storyboard timing from `docs/10`, README with a "Try it in 30 seconds" box, and an exported architecture diagram. Help me write the submission text honestly (no claims beyond the docs).

## Rules
- Build against the mock first. Never block on the backend; flip to the real API when `ApiBaseUrl` exists.
- No hard-coded API URLs, thresholds, or model IDs. Thresholds come from `GET /config`.
- Honest copy everywhere: "risk-factor check, not a CO measurement"; "not a replacement for a certified CO alarm"; simulated data always labelled.
- Don't add login, routers beyond what's needed, extra languages, or heavy dependencies.
- Photos may contain people. Don't log or share them. Use staged/test photos.
- If the real API responds differently from `docs/03-contract.md`, tell me and the backend teammate; don't paper over it in the UI silently.

## Definition of done
`docs/07-frontend.md` and `docs/06-ai-bedrock-polly.md` checklists pass on the deployed URL from a phone. At the end of each task: files changed, how to run/test, what remains.

Start by confirming you've read the files, listing the 5 screens/components you'll build, and then start F1.
