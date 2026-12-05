---
type: Decision
title: The CLI picks the next change, the sf-run skill runs it
description: specfold next picks the next change and records one claim; the sf-run skill runs it; branches keep run results out of the queue; water marks only hint.
status: draft
decision: accepted
change: 2026-11-30-add-queue-runner
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:50+01:00 }
sources:
  - id: brief-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/brief.md
  - id: design-2026-11-30-add-queue-runner
    resource: ../../openspec/changes/archive/2026-11-30-add-queue-runner/design.md
---

# Decision

A host works through a queue of ready changes without the user in two parts: the CLI selects, a skill runs. Decided by the maintainer on 2026-11-30 (change `add-queue-runner`, brief Q1-Q14).

- **`specfold next` only selects.** It names one action and the change it applies to: `resume` for the change this checkout claimed, then `park` for each `needs-refresh` change, then `run` for the first ready change in `status --ready` order whose `x-depends-on` are all archived, else `none`. It always exits 0, and `--json` prints `{ok, action, change, reason, queue: {ready, low, high, hint}}` with the R7 paths of a `park` in `reason` (Q4, Q7, Q13).
- **`sf-run` is the loop.** A main session fetches, asks `next`, branches `feat/<change>` from the default branch, works the change as `sf-apply` does, verifies, archives, syncs with the retro logged as skipped (unattended), then pushes, opens the PR and merges as `permissions.unattended` allows, and asks `next` again until the queue is empty or `--max <n>` changes are done (Q1, Q5, Q6, Q9). Since `add-parallel-changes`, a session starts on the default branch and works in its own worktree: `wt new` makes `feat/<change>` there and writes the claim into the worktree, so the main checkout holds none and several sessions can start in it; the change's finish goes through the merge queue (rebase, re-verify, then archive and sync), and a merged change's worktree is removed with `wt clean`, which removes its claim ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).
- **The queue lives on the default branch.** A plan joins it when its plan PR from `plan/<change>` merges; `sf-plan` and the planner offer that PR after marking a change ready, and one yes covers an `ask` for push and open-pr (Q2, Q9, Q13).
- **One claim per worktree.** The claim is now written into the change's own worktree by `wt new`; `next --claim` still writes `change`, `branch` and `started_at` into the git-ignored `.specfold/run.json`, only for a `run` action; `next --release` always deletes it. A claim always resumes, so a crashed run picks its change up again; a malformed claim exits 2. Only these two write the file, and the version-skew guard covers both. One runner per repository (Q4, Q8, Q13).
- **Branches keep run results out of the queue.** `next` skips a ready change while `feat/<change>` exists locally or on `origin`, and a `needs-refresh` change while `plan/<change>` does. A run that ends without a merge, or parks, leaves its result on that branch, so the change still reads `ready` on the default branch but is not picked again (Q12).
- **Unattended means park, not ask.** `sf-run` parks wherever an attended run would ask: an `ask` autonomy effect, an `ask` for push or open-pr (category `permissions`, before archive, because an archived change can no longer park), a stale plan, verify findings still open after two fix rounds, and a merge conflict outside generated files (category `scope`). `merge-pr` other than `allow` leaves the PR open for the user (Q6, Q13).
- **The merge method follows the repository.** `sf-run` merges with the first method the repository allows, `--rebase`, then `--squash`, then `--merge` (`gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`); with none allowed the change parks with category `permissions` before archive (Q13).
- **Water marks only hint.** `queue.low` and `queue.high` in `specfold.yaml` are non-negative integers with low at most high, defaulting to 2 and 8; anything else is a settings error that `doctor` D2 reports. `status` and `next` print a hint below `low` (plan more) and at or above `high` (stop planning), and `sf-plan` and the planner warn at `high` without stopping (Q3, Q10, Q13).
- **The planner answers a parked stale plan after plan mode.** In plan mode it reads the parked question with `git show plan/<change>:openspec/changes/<change>/questions.md` and asks it together with the refresh review; after `ExitPlanMode` it switches to `plan/<change>` and records the answer with `sf-questions`, before merging the default branch (Q14).

# Why

The CLI stays deterministic and testable when it only reads the working tree and one file it owns ([deterministic CLI](/decisions/deterministic-cli.md)); branches, agents and GitHub belong to the skill, which already knows how to run a change through `sf-apply`. Reading the queue from the default branch means only reviewed plans run, and leaving the run's result on its own branch means the default branch never changes without a merge. Hints instead of limits keep the user in charge of how much to plan.

# Considered options

- **The CLI starting agent processes itself:** out of scope; the CLI never starts agents, fetches, switches branches or calls `gh`.
- **A queue read from every branch instead of the default branch:** rejected; a plan joins the queue only once its plan PR merges (Q2).
- **Enforcing the water marks:** out of scope; a hint never changes an exit code (Q3).
- **A list of handled changes in `run.json` or session memory instead of branch skips:** rejected; the branch already holds the result, survives a crash and is visible on `origin` (Q12).
- **The claim file committed instead of git-ignored:** rejected; the claim belongs to one checkout, like `.specfold/local-state.json` (Q8).
- **Extra JSON keys for the claim and the R7 paths instead of the brief's shape:** rejected; `sf-run` asked for the claim and the action `run` says it happened, and the R7 paths fit in `reason` (Q13).
- **`--claim` claiming `park` actions too:** rejected; a stale plan is parked in one step on `plan/<change>` and holds no claim (Q13).
- **`merge-pr: ask` parking the change instead of leaving the PR open:** rejected; the change is already archived and its PR is the user's to merge (Q13).
- **An `ask` autonomy effect asked live instead of parked in an unattended run:** rejected; nobody answers, so `sf-run` parks wherever an attended run would ask (Q13).
- **One fixed merge method instead of the first the repository allows:** rejected; the repository's merge settings decide, rebase before squash before merge, because a rebase keeps every commit and its `Task:` trailers (Q13).
- **The planner answering a parked question on `plan/<change>` while still in plan mode:** rejected; plan mode allows no writes, so it only reads the question there and records the answer after `ExitPlanMode` (Q14).

# Related

- [specfold queue](/capabilities/specfold-queue.md)
- [An unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)
- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)
- [A ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md)
- [Add queue runner](/backlog/add-queue-runner.md)
- [Several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)
- [Parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)
- [specfold integrate](/capabilities/specfold-integrate.md)
