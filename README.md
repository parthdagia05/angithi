# Angithi (अंगीठी)

> A winter room-safety system. A cheap CO sensor and a phone photo detect dangerous rooms, speak a Hindi warning, and escalate to family if nobody responds.
> Built for WinterHack on AWS. **An early-warning aid, not a replacement for a certified CO alarm.**

## Try it in 30 seconds (for judges)
1. Open the app: https://main.d3qmmzhajwrl7l.amplifyapp.com (works on a phone, no login)
2. **Check my room** → upload any room photo → press ▶ for the Hindi advice.
3. **Rooms → Simulator** → tap **Danger 150** → watch the room turn red and the alert escalate. Simulated data is always labelled SIMULATED.
4. **Family** → press **I'm safe**.

Escalation steps 2 and 3 send Telegram / email alerts only to allow-listed contacts, and only when `NOTIFY_ENABLED=true`. With it off, the steps are still recorded and shown, never as sent.

## Start here (team)
| Read | File |
|---|---|
| The idea and scope | `docs/01-overview-and-scope.md` |
| Architecture | `docs/02-architecture.md` |
| **The contract everyone codes against** | `docs/03-contract.md` |
| Hardware guide (Shreya) | `docs/04-hardware-shreya.md` |
| Backend / AWS | `docs/05-backend-aws.md` |
| AI: Bedrock + Polly | `docs/06-ai-bedrock-polly.md` |
| Frontend | `docs/07-frontend.md` |
| 3-day plan and gates | `docs/08-plan-3-days.md` |
| Deploy and integration | `docs/09-deploy-and-integration.md` |
| Demo video and write-up | `docs/10-demo-and-writeup.md` |
| Agent prompts per person | `prompts/` |
| Shared agent context | `CLAUDE.md` (= `AGENTS.md`) |
| Everything as one PDF | `Angithi-Team-Playbook.pdf` |

## Layout
`infra/` SAM template · `backend/` Lambdas + shared modules · `web/` React app · `firmware/` ESP32 · `tools/` simulator, seed, reset, PDF build · `docs/` · `prompts/`

## Quick commands
```bash
python tools/simulator/sim.py --device room-02 --ppm 150 --via api --api $API   # fake danger reading
cd infra && sam build && sam deploy                                              # backend (deploy owner only)
cd web && npm i && npm run dev                                                   # frontend
python tools/build_pdf.py                                                        # regenerate the playbook PDF
```
