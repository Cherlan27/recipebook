# QWEN.md

## Workflow

This repo runs the **agent-workflow** issue workflow. Load the real rules from the
files below, not from this section (it is only a pointer).

- **Rules:** [`CONTRIBUTING.md`](CONTRIBUTING.md) and the project contract
  [`.claude/workflow.yaml`](.claude/workflow.yaml). Read both before phase work.
- **Worker role:** do only the phase your session was started for, keep artifacts
  short, report in at most 5 lines, and end with exactly one line `DONE: <evidence>`,
  `BLOCKED: <blocker>` or `QUESTION: <question>`.
- **Coordinator role:** follow the plugin's `orchestrate-issue` skill exactly.
  You do not write code yourself.
- After a shipped issue, run the `adjust-workflow` retro
  (writes to [`docs/workflow-retros.md`](docs/workflow-retros.md)).
