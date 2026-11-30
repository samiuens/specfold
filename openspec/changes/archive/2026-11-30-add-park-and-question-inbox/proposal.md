# Proposal

## Why

`add-agent-latitude-and-ready` gave every repository a frame of what agents may decide alone, but nothing acts on it yet: agents still stop and ask on every open decision ([rather ask than assume](/decisions/rather-ask-than-assume.md)), so a run stalls whenever the user is away. This change makes agents follow the frame: a decision inside it is taken and logged as an assumption for the PR, a decision outside it parks the change with an open question, and the user answers the parked questions of all changes in one sitting. It builds on [specfold autonomy](/capabilities/specfold-autonomy.md) and [agent latitude levels](/decisions/agent-latitude-levels.md), and on the ready state of [specfold change check](/capabilities/specfold-change-check.md), [specfold tasks](/capabilities/specfold-tasks.md) and [specfold gate](/capabilities/specfold-gate.md). No rejected decision covers the idea; the backlog item [add park and question inbox](/backlog/add-park-and-question-inbox.md) proposed it.

## What Changes

- New change files `assumptions.md` (assumptions taken inside the frame) and `questions.md` (open and answered questions), written only through the CLI and archived with the change.
- New command `specfold assumptions add <change> ...`, which refuses a category whose effect is `park` or `ask` (the CLI enforces the frame) and, past `max_assumptions`, refuses the assumption and parks the change with a review question; `specfold assumptions list <change> [--json | --markdown]`, whose `--markdown` prints the PR section.
- New command `specfold questions add <change> ...` (parks the change), `specfold questions list [<change>] [--json]` (the inbox across active changes, oldest first) and `specfold questions answer <change> <id> "<answer>"`, which stores the answer and adds a row with source `user` to the brief's Decisions table.
- `specfold status` gains the change state `parked`, ahead of `planning`, `ready` and `in-progress`, with the number of open questions.
- Ready rule R6: no open question. Gate rule G21 warns for a touched change that is parked or whose `assumptions.md` or `questions.md` is malformed.
- `sf-apply` acts on the frame: implementers decide inside it and report their assumptions, return `PARKED` outside it, and the orchestrator logs both and keeps dispatching groups that do not depend on the parked one; the PR body gains an `## Assumptions` section. A new skill `sf-questions` walks the user through the inbox.
- Rule 1 of `AGENTS.md` and the "Rather ask than assume" line of `openspec/config.yaml`, in the kit and the template, and the decision [rather ask than assume](/decisions/rather-ask-than-assume.md): ask live at level `off`; otherwise decide and log inside the frame and park outside it. The PR template gains an `Assumptions:` line. The knowledge profile's `AGENTS.md` and PR template get the same rule in that profile's terms: decisions and parked questions go into the pull request.

## Capabilities

### New Capabilities
- `specfold-questions`: the assumption log and the question inbox of a change: file formats, the `specfold assumptions` and `specfold questions` commands, frame enforcement, the `max_assumptions` review window, and answering a question.

### Modified Capabilities
- `specfold-tasks`: the change state `parked` in `specfold status`.
- `specfold-change-check`: ready rule R6, no open question.
- `specfold-gate`: rule G21 for parked changes and malformed log files.

## Impact

- Code: new `tools/specfold/src/questions/` (files, both commands, the brief row), `commands.ts`, `change/ready.ts`, `change/command.ts`, `tasks/progress-command.ts`, `gate/rules.ts`; the bundles are rebuilt, `docs/commands.md` regenerated and the template manifest refreshed.
- Agent layer: `sf-apply` and the new `sf-questions` skill in `.agents/skills/` and `template/.agents/skills/` (linked into `.claude/skills/` by `specfold agents sync`), the `implementer` role in `.claude/agents/` and `template/.claude/agents/` (and its generated omp role), `AGENTS.md`, `openspec/config.yaml` and `.github/pull_request_template.md` with their template copies, and the knowledge profile's `AGENTS.md` and PR template in `template/.specfold/profiles/knowledge/`.
- Docs: `docs/workflow.md`, the gate table in `docs/plan.md`.
- No dependency changes. Repositories at level `off` (the default) only gain the commands and warnings: every category asks live, so no assumption can be logged.
