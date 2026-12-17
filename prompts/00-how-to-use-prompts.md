# How to use these prompts

Each person starts their coding agent (Claude Code or similar) **in the repo root** and pastes the prompt for their role. The prompt tells the agent to read `CLAUDE.md` and the contract first, so all three agents share the same facts even though you work separately.

| Person | Prompt file |
|---|---|
| Shreya (hardware) | `prompts/hardware-agent.md` |
| Backend/Infra | `prompts/backend-agent.md` |
| Frontend/AI/Demo | `prompts/frontend-ai-agent.md` |
| Anyone, at each Gate | `prompts/integration-review-agent.md` |

Tips:
- Work in small tasks. Paste one "Task" block at a time rather than the whole list.
- If the agent wants to change a route name, field, topic or env var, **stop**. Contract change = team decision (see `CLAUDE.md` rule 1).
- Ask the agent to end each task with "how I test this" commands, and actually run them.
- Commit often; branches `hw/…`, `be/…`, `fe/…`.
