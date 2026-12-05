---
type: Capability
title: specfold queue
description: Why specfold next only selects and a skill runs the loop, how the claim and branch skips keep one runner on track, and what the water marks signal.
status: draft
spec: openspec/specs/specfold-queue/spec.md
resource: ../../openspec/specs/specfold-queue/spec.md
change: 2026-12-05-add-parallel-changes
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:05+01:00 }
sources:
  - id: proposal-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/proposal.md
  - id: design-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/design.md
  - id: proposal-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/proposal.md
  - id: design-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# Why

Ready changes pile up on the default branch once plans are marked ready and merged ([ready is an explicit marker](/decisions/explicit-ready-marker.md)). A host should work through them while nobody watches, and the user should see when to plan more and when to stop. `specfold next` names what comes next, the `sf-run` skill runs it to the end, and the `queue` water marks hint at how full the queue is ([the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)). The contract lives in `openspec/specs/specfold-queue/spec.md`, created when the change `add-queue-runner` was archived.

# Choices made while specifying and building

- **The CLI only selects.** `next` reads the active changes in the working tree and one claim file; it never fetches, switches branches, starts agents or calls `gh`. `sf-run` fetches and fast-forwards the default branch before each pick, so the CLI's view is current without doing network work itself.
- **One order of actions.** `resume` for a claimed change, `park` for each `needs-refresh` change in name order, `run` for the first ready change in `status --ready` order whose dependencies are all archived, else `none` with a reason naming what waits. It always exits 0; the action is the answer.
- **The claim resumes a crash.** `next --claim` writes `change`, `branch` and `started_at` to the git-ignored `.specfold/run.json`, only for a `run`; while the file exists `next` answers `resume` without looking at the change's state, because the work lives on the claimed branch, which may not be checked out. `next --release` always deletes the file, malformed or not. Both are writes for the version-skew guard (`src/queue/claim.ts`).
- **Branches keep results out of the queue.** A change run without merge permission, or parked, still reads `ready` or `needs-refresh` on the default branch. `next` skips it while `feat/<change>` or `plan/<change>` exists locally or on `origin`, so the branch that holds the result also holds the change back; deleting the branch hands it back ([several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)).
- **Stale plans park, they are not re-planned.** `sf-run` commits a question with category `scope` on a new `plan/<change>` branch and moves on; the user refreshes the plan with `sf-plan` or the planner, which answer the parked question first ([a ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md), [parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)).
- **Outward actions follow the unattended profile.** `sf-run` reads `permissions show --unattended --json` once; `allow` is done, `deny` is skipped, and an `ask` for push or open-pr parks the change with category `permissions` before archive ([an unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)).
- **The JSON keeps the brief's shape.** `{ok, action, change, reason, queue: {ready, low, high, hint}}`: a claim adds no key, and a `park` carries its R7 paths in `reason`.
- **Water marks count what is planned.** The queue count is the length of `status --ready`, including changes that wait for a dependency or are skipped for a branch. `queue.low` and `queue.high` default to 2 and 8 and are checked by the settings loader (`queueSetting` in `repo.ts`), so a broken value fails every command and `doctor` D2 ([specfold doctor](/capabilities/specfold-doctor.md)). The hint is `low`, `high` or null and never changes an exit code; `queue.low: 0` turns the low hint off.
- **One computation for status and next.** The change states and the ready order live in `src/tasks/states.ts`, so both commands count the same queue ([specfold tasks](/capabilities/specfold-tasks.md)).
- **A worktree folder counts as taken.** `next` also skips a ready change while `.claude/worktrees/<change>/` exists in the main checkout, found even when `next` runs inside a linked worktree, so `sf-parallel` and `next` never start the same change. A change worktree resumes its own change, and the fallback flow of one `sf-run` session per change runs `next` without `--claim` and lets `wt new` hold the claim ([specfold wt](/capabilities/specfold-wt.md)).

# Related

- [The CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)
- [An unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)
- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)
- [specfold tasks](/capabilities/specfold-tasks.md)
- [Agent layer](/architecture/agent-layer.md)
