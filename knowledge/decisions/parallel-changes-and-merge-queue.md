---
type: Decision
title: Parallel changes through a merge queue
description: One orchestrator runs ready changes in worktrees through change runners; a merge queue rebases, re-verifies and merges them one at a time.
status: draft
decision: accepted
change: 2026-12-05-add-parallel-changes
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:25:28+01:00 }
sources:
  - id: brief-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/brief.md
  - id: design-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
  - id: recorded-run
    resource: ../../examples/runs/parallel/README.md
    title: Recorded parallel run on the sample app
---

# Decision

Ready changes run side by side, each in its own git worktree, and reach the default branch one after another through a merge queue. Decided by the maintainer on 2026-12-04 and 2026-12-05 (change `add-parallel-changes`, brief Q1-Q70; the sources hold the full list).

- **One orchestrator, one runner per change.** The skill `sf-parallel` drives every slot with Claude Code's nested subagents. Each change gets a `change-runner` that owns it from claim to `DONE`; implementers, verifier and curator work under the runner. `sf-run` stays the one-change loop and the per-session fallback, and points to `sf-parallel` when the limit is above 1 (Q3, Q18).
- **Sessions start on the default branch.** Specfold creates the branch and worktree as soon as it writes something, never the user or Orca. Branch `feat/<change>` is the claim (Q4, Q31).
- **Runners claim an agent worktree.** The role has `isolation: worktree`, and `specfold wt claim <change>` renames the agent's branch to `feat/<change>`, resets it to the default branch and writes the claim. The first plan, `wt new` plus `EnterWorktree` from the runner, failed in the recorded run, because Claude Code refuses that switch from a subagent (Q60-Q65).
- **A personal slot limit.** `parallel.max_changes` sits in `.specfold/local.yaml`, default 1; slots are `min(max_changes, floor(limit / 2))`, so each runner keeps at least one implementer (Q5, Q33).
- **Attended and unattended.** Runners always work under `sf-run`'s park-never-ask rules; the orchestrator asks parked questions live in an attended run and runs the retro itself, and the runner prompt carries `run: attended` or `run: unattended` (Q6, Q67, Q69).
- **The queue lives in the CLI, the work in agents.** `specfold integrate list`, `lock` and `unlock` give a deterministic order (dependencies first, then the order changes finished) and a lock that is stale after 6 hours; rebase, regeneration, re-verify and merge are agent work ([specfold integrate](/capabilities/specfold-integrate.md)) (Q12, Q20, Q21, Q33).
- **Archive at the queue turn.** A runner ends `DONE` after verify, unarchived, so parks and fix rounds still have an active change; the queue rebases, re-verifies, then archives, syncs and pushes. Outward checks run before archive (Q20, Q34, Q38).
- **`sf-integrate` for `merge-pr: ask`.** One attended sitting merges every waiting PR in queue order (Q2).
- **Cleanup after a merge.** `sf-parallel` unlocks the merged runner's agent worktree, which Claude Code keeps locked while the session lives, then runs `wt clean`, which also deletes merged `omp/task/*` branches (Q14, Q66).

# Why

Parallelism stopped at task groups inside one change, and `sf-run` worked the queue one change at a time. Separate worktrees keep changes from touching each other's files, and the queue restores what a single line of merges had for free: every change is rebased on what merged before it and checked again, so two changes that were fine alone are checked together before the second lands. Keeping order and lock in the CLI follows [deterministic CLI](/decisions/deterministic-cli.md): the same inputs give the same queue on every machine. The recorded run in `examples/runs/parallel/` took three changes through the queue, one after a conflict in a regenerated index, and produced the three findings that became Q66-Q68.

# Rejected alternatives

- **Two changes instead of one (Q1, revised):** first answered so, then merged into one change in one PR.
- **Merging only at the end, without a queue (Q2):** a change would then be verified against a base that moved under it.
- **`sf-run` as the orchestrator (Q3):** it stays the one-change loop; a new skill keeps both simple.
- **The orchestrator runs `wt new`, the runner enters with `EnterWorktree` (Q4):** replaced by `isolation: worktree` and `wt claim` after Claude Code refused the switch from a subagent (Q60).
- **`max_changes` in the team's `specfold.yaml` (Q5):** the limit depends on a person's machine and plan, so it is personal.
- **Unattended-only parallel runs (Q6):** attended runs exist, with the orchestrator asking live.
- **A migration for old `<change>` branches (Q7):** one line in the upgrade notes; `wt clean` still handles them.
- **Trusting the nested subagent's `head` base (Q8):** the docs do not say it follows the parent's worktree, so the packet names the branch and the implementer checks.
- **Agents resolving non-generated rebase conflicts (Q9):** they abort and park with category `scope`.
- **An integrator role now (Q10):** the runner in integrate mode does the job; the role stays in the [backlog](/backlog/integrator-subagent-role.md).
- **Pushing early and force-pushing after every rebase (Q11, Q25):** branches are pushed only at their turn; a needed force-push is detected before archive.
- **Breaking stale locks automatically (Q15):** a stale lock is reported and removed only on request.
- **A pid in the lock (Q21):** agent tools' short-lived shells make it unreliable; age alone decides.
- **Parallel changes under omp (Q16) and an omp copy of `change-runner` (Q23):** dropped; omp keeps spawning in the main session.
- **A spawn depth of 3 (Q18):** depth 2 is enough, and only the orchestrator and runners spawn.
- **Archiving in the runner (Q20):** parks and fix rounds would have no active change.
- **Runners at a subagent limit of 1 (Q22):** `sf-parallel` refuses and points to `sf-run`.
- **`git cherry` alone for "merged" (Q26, Q40):** it misses squash merges; an archive folder on the default branch counts too.
- **Checking `wt new`'s change in the working tree (Q29):** the start point's tree is what the branch gets.
- **The claim in the main checkout (Q31):** it allowed one session there; the claim lives in the worktree.
- **Only the force-push check before archive (Q34):** all of `sf-run`'s outward checks run there.
- **One shared helper for the "archived on the base" test (Q35):** it would have serialized the `wt` and `integrate` task groups.
- **`next --release` as the fallback flow's release (Q41):** `wt clean` removing the worktree removes its claim.
- **Changing the settings' hook commands (Q42):** the `hook claude-*` commands read the root from the event's `cwd`, because Claude Code runs hooks in the main checkout even in an entered worktree.
- **`wt clean` removing locked worktrees itself (Q66):** it never forces; the skill unlocks first.
- **Change runners always checking the unattended permissions (Q67):** attended runners check the normal profile.
- **A CLI change for early `ready` (Q68):** a skill rule takes only a change whose runner returned `DONE`.

# Related

- [specfold integrate](/capabilities/specfold-integrate.md)
- [specfold wt](/capabilities/specfold-wt.md)
- [specfold parallel](/capabilities/specfold-parallel.md)
- [The CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)
- [An unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)
- [Run parallel changes with Orca](/runbooks/run-parallel-changes-with-orca.md)
- [Several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)
