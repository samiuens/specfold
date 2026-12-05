---
type: Capability
title: specfold tasks
description: Why tasks.md is a checked breakdown of task groups, and where the contract for tasks check, status and resume lives.
status: draft
change: 2026-12-05-add-parallel-changes
resource: ../../openspec/specs/specfold-tasks/spec.md
spec: openspec/specs/specfold-tasks/spec.md
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:05+01:00 }
sources:
  - id: proposal-2026-10-26-add-specfold-tasks
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-tasks/proposal.md
  - id: design-2026-10-26-add-specfold-tasks
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-tasks/design.md
  - id: proposal-2026-10-28-add-subagent-roles
    resource: ../../openspec/changes/archive/2026-10-28-add-subagent-roles/proposal.md
  - id: design-2026-10-28-add-subagent-roles
    resource: ../../openspec/changes/archive/2026-10-28-add-subagent-roles/design.md
  - id: proposal-2026-10-28-fix-parallel-run-findings
    resource: ../../openspec/changes/archive/2026-10-28-fix-parallel-run-findings/proposal.md
  - id: proposal-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/proposal.md
  - id: design-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/design.md
  - id: proposal-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/proposal.md
  - id: design-2026-11-30-add-park-and-question-inbox
    resource: ../../openspec/changes/archive/2026-11-30-add-park-and-question-inbox/design.md
  - id: proposal-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/proposal.md
  - id: design-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/design.md
  - id: proposal-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/proposal.md
  - id: design-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/design.md
  - id: proposal-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/proposal.md
  - id: design-2026-12-01-add-plan-critic
    resource: ../../openspec/changes/archive/2026-12-01-add-plan-critic/design.md
  - id: proposal-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/proposal.md
  - id: design-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# Why

Subagents do their best work on small, bounded units: a group of tasks that owns its files, where each task has a check that says when it is done ([task breakdown](/decisions/task-breakdown.md)). `specfold tasks check` makes that shape a contract rather than a habit. `specfold status` and `specfold resume` read progress from the checkboxes and the `Task:` commit trailers. A fresh session or a new subagent can therefore pick up the next task without anyone re-explaining the change.

# Choices made while specifying and building

- **Packets come from the breakdown.** `tasks packet <change> <group>` prints one group's tasks, files, dependencies, scenario text (delta specs first, so a modified scenario shows its new wording), the brief's wish and decisions and the concepts the proposal links, plus the commit rules. Ticked tasks are marked `[done]`, so a re-dispatched group starts at its first open task; an implementer needs nothing else ([agent layer](/architecture/agent-layer.md)).
- **What blocks and what warns.** Rules that make task ids or parallel work unsafe are errors: metadata, numbering, cycles, overlap, unknown scenarios. Size limits, unknown roles, a missing Knowledge group and trailer mismatches only warn.
- **Overlap without listing every path.** Two groups count as overlapping when an existing file matches both, when a plain path of one matches the other, or when one group's `dir/**` covers the other's directory.
- **The change's own `tasks.md` is exempt** from the scope and size checks, because every task commit ticks it (found while dogfooding `add-specfold-validate`).
- **Rules T10 and T11 need `--base`,** because they read git history from the merge base. Without it, the check runs on the file alone, which suits editors and hooks. They read commit files relative to the folder holding `specfold.yaml`, so `files:` globs match in a Specfold root below the repository root, and files outside it count toward neither scope nor size (found in the pattern-2 run).
- **This change archives only what it builds.** `change check` including the tasks findings belongs to `add-specfold-change-check`, and gate rule G18 to the M4 gate change.
- **Status knows change states.** Without a change, `specfold status` shows each active change as `parked`, `done`, `in-progress`, `needs-refresh`, `ready` or `planning`, and takes the first that applies in that order. A change with an open question in `questions.md`, or a malformed one, is `parked` with the number of open questions; status checks the questions before ticks and the ready check, so a parked change never pays for `openspec validate`. Only changes carrying `x-ready` run the ready check, because it calls OpenSpec. A marked change with no ticked task whose ready check has an R7 error is `needs-refresh`, whatever else fails: the stale plan is the actionable fact, and a refresh re-runs every rule anyway. A marked change that passes is `ready`; one that fails other rules shows `planning`. Both `needs-refresh` and a failing `planning` row note every failing rule id. Only parked JSON rows carry `openQuestions`: the count of open questions, or null when `questions.md` is malformed. `status --ready` lists the ready changes in dependency order, ties by name, as the queue an unattended run would take, and leaves out `needs-refresh` ([ready is an explicit marker](/decisions/explicit-ready-marker.md), [specfold questions](/capabilities/specfold-questions.md), [a ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md)).
- **Status shares its states with `next`.** The change states and the `status --ready` order live in `src/tasks/states.ts`, which `status` and `specfold next` both import, so both count the same queue; a `needs-refresh` row also keeps its R7 paths for `next`'s `park` reason. `status` without a change and `status --ready` print the water-mark hint as their last line when there is one, also after `no active changes` or `no ready changes`, and their JSON gains the `queue` object `next` prints; `status <change>` shows no hint (change `add-queue-runner`, [specfold queue](/capabilities/specfold-queue.md)).
- **Status reports the plan critic setting.** The JSON of `status` without a change and of `status --ready` is `{ changes, queue, planCritic }`, `planCritic` being the `plan_critic` setting. The planner and `sf-plan` read it there in their first step and skip the critic's review when it is false; text output and `status <change>` are unchanged (change `add-plan-critic`, [specfold plan critic](/capabilities/specfold-plan-critic.md)).
- **The packet names the change branch.** `tasks packet` and its JSON carry `base`, the change branch, and `agent`, which defaults to `implementer`. An implementer first checks that its HEAD contains the branch and, in a fresh worktree without commits, resets to it, because the docs do not say whether a nested subagent's worktree follows its parent's ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).
- **Some groups need a main session.** The reserved `agent: main-session` marks work such as a hook probe or a recorded run; `tasks check` accepts it and the orchestrator works that group itself with the user ([every change is broken down into task groups](/decisions/task-breakdown.md)).

# Related

- [specfold schema](/capabilities/specfold-schema.md)
- [specfold CLI](/architecture/specfold-cli.md)
- [Write before, sync after](/decisions/write-knowledge-before-sync-after.md)
