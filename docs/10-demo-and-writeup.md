# 10 · Demo Video and Write-up

## Video (≤ 3:00)
| Time | Shot | Voiceover (draft) |
|---|---|---|
| 0:00–0:20 | Winter street/room b-roll or title card with 2 sourced stats | "Every winter, families die from carbon monoxide: invisible, odourless. Most rooms have no detector." |
| 0:20–1:00 | Phone screen recording: upload staged photo → score ring → fixes in Hindi → press Play | "Angithi checks your room from one photo, and tells you in Hindi what to fix." |
| 1:00–2:00 | Rig close-up + dashboard split screen. Safe stimulus on sensor → graph rises → amber → red → buzzer | "A low-cost sensor reports to AWS IoT Core every five seconds. The buzzer works even with no internet." |
| 2:00–2:40 | Dashboard banner + Hindi voice → Telegram/SMS on a second phone → wait → neighbour's phone buzzes. Then take 2: "I'm safe" cancels | "If nobody responds, Angithi escalates: family first, then a neighbour. Waits are shortened for this demo." |
| 2:40–3:00 | Architecture diagram, animated build-up | "Built on AWS: IoT Core, Lambda, Step Functions, DynamoDB, Bedrock, Polly, SNS, Amplify." |
End card: URL, repo, "Not a replacement for a certified CO alarm."

**Recording tips:** record the escalation and the sensor in **separate takes** and edit them. Pre-clear state (`reset.py`, slider 0). Use phone screen-record + a second phone to film the rig. Record voiceover separately in a quiet room. Subtitles in English (Hindi audio). Use `DemoMode=true`, and say so on screen ("demo waits: 15 s").

## Write-up outline (README / submission form)
1. **Problem** (with cited stats).
2. **Solution**: three features; the one-line pitch.
3. **How it works** (architecture diagram + escalation diagram + 5-line flow).
4. **AWS services used and why** (table from `02-architecture.md`).
5. **AI**: Bedrock prompt design, JSON schema, the eval table (N photos, % correct), guardrails (never claims to measure CO).
6. **Hardware**: BOM and cost, wiring photo, calibration and honest accuracy statement.
7. **Safety, honesty and limits**: not a certified alarm; approximate sensor; the photo is a risk factor check; allow-listed notifications.
8. **Impact and next steps**: more languages, certified sensors, community/neighbour network, offline mode (LoRa), Cognito, push.
9. **Try it**: URL, "Simulator panel" instructions for judges (30 s).
10. **Team** and credits.

## Judge-friendly "Try it in 30 seconds" box (put at the top of the README)
1. Open the URL on your phone.
2. **Check my room** → upload any room photo → press ▶.
3. **Dashboard → Simulator** → tap **Danger 150** → watch the badge and banner.
4. **Family** → press **I'm safe**.
