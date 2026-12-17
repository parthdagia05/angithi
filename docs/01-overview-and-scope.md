# 01 · Overview and Scope

## What Angithi is
A winter room-safety system. In winter, people burn coal in an *angithi* (a brazier) or run gas geysers in sealed rooms, and carbon monoxide (CO) kills quietly. Angithi does three things:

1. **Check my room (photo):** upload a photo, a vision model flags risk factors (coal brazier, gas geyser, sealed window), and a **Hindi voice** explains what to fix.
2. **Live sensor:** a cheap ESP32 + CO sensor reports every 5 s. The dashboard shows a live graph and a status badge. A local buzzer works with no internet.
3. **Escalation:** if a room goes dangerous and nobody responds, it speaks the Hindi warning, then messages the family, then messages a neighbour or emergency contact.

> **Rule for the team:** the software is what is judged. The sensor is a bonus that makes the demo real. The app **must work with no hardware** so judges can try it themselves (simulator panel + photo upload).

## Honest claims (put these in the write-up and on the UI)
- Angithi is a **risk-awareness and early-warning aid. It does not replace a certified CO alarm.**
- The photo check is a **risk-factor check, not a CO measurement.**
- The prototype sensor gives **approximate** ppm (MQ-7 class). Thresholds are demo-grade.

## In scope (must ship)
| # | Feature | Owner |
|---|---|---|
| 1 | Photo → risk score, hazards, Hindi fixes, Hindi audio | AI/Frontend |
| 2 | Telemetry ingest (IoT or simulator) → DynamoDB → status | Backend |
| 3 | Live dashboard with graph + safe/warn/danger badge | Frontend |
| 4 | Escalation workflow (Step Functions) with demo-shortened waits | Backend |
| 5 | Family view: alert history + "I'm safe" acknowledge | Frontend |
| 6 | Simulator panel (slider → fake reading) | Frontend/Backend |
| 7 | ESP32 → IoT Core real telemetry + local buzzer | Hardware |
| 8 | Notifications (Telegram/email guaranteed, SMS bonus) | Backend |

## Out of scope (don't touch until everything above is demoable)
Login/Cognito, a native mobile app, more languages than Hindi/English, multi-tenant users, OTA firmware updates, a real CO-calibrated sensor.

## Stretch (only after Day 3 noon, only if all green)
Cognito login · push notifications · BME280 context on dashboard · MQ-7 heating cycle · WhatsApp · CloudWatch dashboard for the write-up.

## Team and ownership
| Role | Person | Owns |
|---|---|---|
| Hardware | **Shreya** | ESP32, sensor, firmware, IoT Core thing/cert, enclosure, demo rig |
| Backend/Infra | *(assign)* | SAM template, IoT Rule, Lambdas, DynamoDB, Step Functions, SNS/Telegram |
| Frontend/AI/Demo | *(assign)* | Bedrock vision prompt, Polly, web app, demo video, write-up |

If it's two software people: Person A = Backend/Infra + deploy owner; Person B = Frontend + AI + video. **One person owns deploys** to avoid two people overwriting the stack.

## Success criteria (for the demo)
A judge with no hardware can open the URL, upload a photo, hear Hindi advice, drag the slider, watch the badge go red, see the "message sent" log appear, and press "I'm safe". A judge watching the video sees the real sensor doing the same.
