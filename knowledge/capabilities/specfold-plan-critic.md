---
type: Capability
title: specfold plan critic
description: Why the plan_critic setting exists, why the CLI only checks and reports it, and where the critic's role and review steps live.
status: draft
spec: openspec/specs/specfold-plan-critic/spec.md
resource: ../../openspec/specs/specfold-plan-critic/spec.md
change: 2026-12-01-add-plan-critic
generated: { by: omp/claude-opus-5-5, at: 2026-12-01T00:05:06+01:00 }
sources:
  - id: proposal-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/proposal.md
  - id: design-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/design.md
---

# Why

Before a change is marked ready, a read-only `plan-critic` subagent on another model reviews its plan and dry-runs its task packets, so gaps reach the user as questions instead of as guesses during an unattended run ([a read-only plan critic reviews a plan before it is marked ready](/decisions/plan-critic.md)). The review costs a second model's tokens on every plan, so a repository can switch it off with the top-level `plan_critic` setting in `specfold.yaml`. The contract for the setting lives in `openspec/specs/specfold-plan-critic/spec.md`, created by the change `add-plan-critic` (archived as `2026-12-01-add-plan-critic`).

# Choices made while specifying and building

- **The CLI only reads, checks and reports the setting.** It never starts the critic and never records its verdict: no marker, no ready rule and no gate rule. The agents do the review; the CLI tells them whether to.
- **A boolean, on by default.** `Config.planCritic` is read by `planCriticSetting` in `tools/specfold/src/repo.ts`, right after `queueSetting`. No key, or a bare `plan_critic:` line, reads as `true`; `true` and `false` read as themselves; any other value throws a settings error, `specfold.yaml: 'plan_critic' must be true or false, not <value>`, with the value as JSON prints it (`"false"`, `1`, `"yes"`). Every command exits 2 on it, and `doctor` D2 reports it without a doctor change ([specfold doctor](/capabilities/specfold-doctor.md)).
- **Reported through status.** The JSON of `status` without a change and of `status --ready` is `{ changes, queue, planCritic }`. The planner and `sf-plan` already run `status --ready --json` first for the queue warning, so they read the setting there instead of parsing YAML themselves; text output and `status <change>` are unchanged ([specfold tasks](/capabilities/specfold-tasks.md)).
- **The role is one text.** The checklist, the dry run and the final-message shape (`PASS`, or `FINDINGS` with `kind`, `evidence`, and a `fix` or a `decision` with its `category`) live in `template/.claude/agents/plan-critic.md` and its kit copy. `sf-plan` without subagents reads that file and runs it in the session instead of repeating it. With `omp` in `tools`, `agents sync` generates `.omp/agents/plan-critic.md` from it; the knowledge profile keeps only `scout` and ships no critic ([agent layer](/architecture/agent-layer.md)).
- **The review steps live in the planning roles.** The planner's section "Reviewing with the plan critic" and `sf-plan`'s "Review with the plan critic" run after the artifact checks and before marking, and again in their refresh steps. Fixes are applied, open decisions asked as interview questions and recorded in the brief's Decisions table or its `Agent latitude` ([rather ask than assume](/decisions/rather-ask-than-assume.md), [agent latitude](/decisions/agent-latitude-levels.md)), at most two critic rounds.
- **The critic checks what `tasks check` cannot.** Metadata, overlaps, cycles and size limits stay with `specfold tasks check` ([every change is broken down into task groups](/decisions/task-breakdown.md)); the critic looks for missing scenarios, hidden assumptions, hidden dependencies and the decisions a packet leaves to its implementer.

# Related

- [A read-only plan critic reviews a plan before it is marked ready](/decisions/plan-critic.md)
- [Rather ask than assume](/decisions/rather-ask-than-assume.md)
- [Agent latitude](/decisions/agent-latitude-levels.md)
- [Every change is broken down into task groups](/decisions/task-breakdown.md)
- [Agent layer](/architecture/agent-layer.md)
