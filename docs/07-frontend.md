# 07 · Frontend (owner: Frontend/AI)

Stack: **React + Vite + TypeScript**, Tailwind (or plain CSS), Recharts for the graph. No router library needed beyond `react-router-dom`. Hosted on **Amplify Hosting**. Mobile-first (judges open it on phones). Strings in a single `i18n.ts` with `en` and `hi` (language toggle in the header. The Hindi UI is a cheap win).

## Never block on the backend → mock mode
`VITE_USE_MOCK=true` swaps `api.ts` for `mockApi.ts`, which returns fixtures matching `03-contract.md` and animates a fake CO series. Build every screen against the mock first, and flip to the real API once the backend is up. The two files export the **same interface** (`api.getRooms()`, `api.getReadings()`, …). Types live in `web/src/types.ts`, copied exactly from the contract.

## Screens

### 1. Check my room (`/`) is the landing page and the demo opener
1. Big "Take / upload a photo" button (`<input type="file" accept="image/*" capture="environment">`).
2. Resize client-side to ≤ 1600 px JPEG (canvas) → `POST /photo-upload-url` → `PUT` to S3 → `POST /analyze-photo`.
3. Result card: **risk badge** (green/amber/red), **score ring**, hazards as chips, fixes list (Hindi big, English small), reasoning, the **disclaimer** line, **▶ Play Hindi advice** (audio element; fallback `speechSynthesis` `hi-IN`).
4. If `risk=="high"`: a secondary button "Alert my family (demo)" → resends with `startAlert:true`. Confirm dialog first.
5. Loading state with skeleton + "Analysing, usually 5–8 s". Error state with retry. Never show raw errors.

### 2. Dashboard (`/dashboard`)
- Room cards (`GET /rooms`, poll 3 s): name, **status badge** (safe/warn/danger/critical/offline), big ppm number, temp/humidity if present, `SIMULATED` chip when `source=="simulator"`, last-updated "x s ago".
- Click a room → line chart (`GET /rooms/{id}/readings?minutes=15`, poll 3 s) with dashed horizontal lines at 35/100/200 (read from `/config`).
- **Active alert banner** when `activeAlertId != null`: full-width red/amber, shows the room, countdown-like step text ("Step 1: warning spoken → waiting for response…"), **auto-plays the Hindi audio once** (browsers block autoplay before any user gesture, so show a one-time "Enable alert sound" button at first load, and keep the `AudioContext`/audio element unlocked. Also fall back to `speechSynthesis`), and an **"I'm safe"** button.
- Simulator panel (collapsible, bottom): see below.

### 3. Family view (`/family`)
- Alert history list (`GET /alerts?limit=20`, poll 3 s): time, room, trigger (sensor/photo), peak ppm, status chip, step timeline (spoken → family notified → emergency notified → acked).
- Active alert at top with a big **"I'm safe, acknowledge"** → `POST /alerts/{id}/ack {by}` (ask name once, store in localStorage).
- Deep link `/family?alert=<id>` (the link in the SMS) scrolls/opens that alert.

### 4. Simulator panel (component `<SimulatorPanel/>`)
- Room select (`room-02` default), slider 0–300 ppm with ticks at 35 / 100 / 200 and coloured zones, "Send once" and "Auto-send every 3 s" toggle, preset buttons: **Safe 10 · Warn 60 · Danger 150 · Critical 250**.
- Sends `POST /readings`. Shows the returned `status` and `alertId`.
- Visible label: "Simulated data. Does not come from the sensor."
- Judges' flow: press **Danger 150** → badge turns red → banner + audio → wait → notification log fills → press "I'm safe".

## Design notes
- Palette: warm winter (deep navy `#0f1b2d`, ember orange `#ff7a1a`, soft cream `#fff6ea`); status colours must be accessible and **not colour-only** (icon + text on badges).
- Big touch targets (≥ 44 px). Works at 360 px width.
- Header shows "Angithi" + language toggle + link "Not a replacement for a certified CO alarm".
- Footer disclaimer on every page.

## v2: spatial Home (in progress)
Three primary destinations only: **Home** `/`, **Rooms** `/rooms/:deviceId` (`/rooms` jumps to the room with an active alert, else the first), **Check my room** `/check`. `/family?alert=<id>` stays as the contextual incident page (the notification links point to it); the simulator opens as a sheet from Home.
- Home draws an original isometric cutaway house in SVG (`web/src/components/House.tsx`). Room status drives light, tint and glow; clicking a room zooms the camera into it, then opens `/rooms/<id>`: the same drawing, close up (`RoomView.tsx`), with CO gauge, device health, a live graph (15 min / 1 h / 6 h) and that room's timeline. Simulated data is drawn dashed.
- `web/src/houseLayout.ts` maps drawn rooms to `deviceId`s. A drawn room with no matching device shows "No sensor connected" and never a reading. `sensor` positions are optional and unset: nothing is drawn until a real position is configured.
- Presentation only: no API or contract change.

## Build/deploy
```
cd web && npm i && cp .env.example .env.local   # set VITE_API_BASE
npm run dev                                       # local
npm run build                                     # dist/
```
Amplify: Connect repo → app root `web` → build `npm ci && npm run build`, output `dist`, env vars `VITE_API_BASE`, `VITE_USE_MOCK=false`. Add a rewrite rule `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|ttf|map|json)$)([^.]+$)/>` → `/index.html` (200) for SPA routing.
HTTPS is required for camera capture and (some) audio, and Amplify provides it.

## Definition of done
- [ ] Works fully on mock with no backend.
- [ ] Works on real API on a phone over mobile data (not just localhost).
- [ ] Photo flow → audio plays (and the fallback plays when `audioUrl` is null).
- [ ] Slider → badge/graph/banner change within ~5 s.
- [ ] "I'm safe" stops the escalation and the banner disappears within ~5 s.
- [ ] No console errors. Lighthouse mobile ≥ 80. Hindi toggle works on all screens.
