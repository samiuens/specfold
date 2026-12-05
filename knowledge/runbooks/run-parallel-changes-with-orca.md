---
type: Runbook
title: Run parallel changes with Orca
description: Set the change limit, start sf-parallel, watch the change worktrees in Orca, answer parked questions and merge waiting PRs.
status: draft
stale_after: 2027-03-05T20:25:28+01:00
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:25:28+01:00 }
sources:
  - id: recorded-run
    resource: ../../examples/runs/parallel/README.md
    title: Recorded parallel run on the sample app
  - id: recorded-run-setup
    resource: ../../examples/runs/parallel/setup.md
  - id: design-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# When to use

When two or more ready changes are on the default branch and a Claude Code session in the main checkout should work them side by side, then bring them onto the default branch in order ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)). The steps follow the recorded run on the sample app, `examples/runs/parallel/`. With one slot, `sf-run` is the simpler loop.

# Steps

1. **Prepare the checkout.** Start on the default branch in the main checkout, with the toolchain loaded: `direnv allow` once, so the devShell gives the pinned Node, git and OpenSpec. Worktrees get their dependencies from `wt setup`, which a runner calls itself.
2. **Set the change limit.** `node scripts/specfold.mjs parallel set --changes <n>` writes `parallel.max_changes` to `.specfold/local.yaml`. `parallel show` prints the slots (`min(limit, floor(subagent limit / 2))`) and the implementers per runner; a subagent limit of 1 gives no slots, and the session falls back to `sf-run`. Spawn depth 2 comes with the payload's `.claude/settings.json`.
3. **Check the queue.** `node scripts/specfold.mjs wt plan --ready` shows which ready changes start together and which wait for a dependency or collide with one in flight.
4. **Start the orchestrator.** Run `/sf-parallel` in a session in the main checkout. Attended is the normal case; the runner prompts say `run: attended`, and the orchestrator asks every question. Each change runner starts in a Claude Code agent worktree, `.claude/worktrees/agent-<id>`, and claims it with `specfold wt claim <change>`, which renames the branch to `feat/<change>`.
5. **Watch the worktrees.** Orca lists Claude Code worktrees as an external source and hides them by default. Show them in Orca's settings to see the agent worktrees; during the recorded run nobody watched Orca, and afterwards it listed only `main` while the agent worktrees were on disk. `git worktree list` and `node scripts/specfold.mjs integrate list` show the same state from the terminal.
6. **Answer parked questions.** A runner that hits an open decision parks it in the change's `questions.md` and returns. The orchestrator asks it live with `sf-questions` and resumes the runner with the answer. In an unattended run, the questions wait for the user in the change folder.
7. **Let the queue merge.** Once a runner returns `DONE`, the orchestrator takes the first `ready` change, locks it with `integrate lock`, and has the runner rebase, regenerate indexes, re-verify, archive and sync, then push. A conflict in a generated file is regenerated; any other conflict aborts the rebase and parks the change. With `merge-pr: ask`, the orchestrator asks for each merge, or `/sf-integrate` merges all waiting PRs in one sitting.
8. **Restart after a stop.** If the session ends, start `/sf-parallel` again. For a change whose `feat/<change>` exists, a fresh runner gets `resume: yes` and runs `wt claim <change> --resume`. A stale agent worktree that is dirty is left alone and reported.
9. **Clean up.** After a change merged, the orchestrator runs `git worktree unlock` on that runner's agent worktree and then `wt clean`. Claude Code keeps an agent worktree locked while the session lives, and `wt clean` never removes a locked one. Afterwards `git worktree list` shows only the main checkout, and `integrate list` prints `no changes to integrate` and `lock: free`.

# Verify

- `node scripts/specfold.mjs integrate list` reports no changes to integrate and the lock free.
- Every change is archived on the default branch in queue order, and `git worktree list` shows only the main checkout.
- `node scripts/specfold.mjs validate` reports 0 errors.

# Troubleshooting

- **A runner ends `TAKEN` at once.** The branch `feat/<change>` or its folder exists already; run `wt plan --ready` again, or resume the change with `resume: yes`. In the first recorded attempt, runners ended `TAKEN` because a subagent cannot switch into a worktree with `EnterWorktree`; that is why runners claim their own agent worktree.
- **Hooks seem silent in a worktree.** Claude Code runs hook commands after a `cd` into the main checkout. The `hook claude-*` commands take the repository root from the event's `cwd`, so the worktree is the one checked.
- **A compound command is refused in a worktree session.** After a subagent's worktree switch, Claude Code's Bash guard names the first worktree and refuses `cd ... && git ...`; plain single commands work.
- **`integrate list` shows `ready` while a runner still applies.** Its tasks are ticked, but the runner has not returned `DONE`; the orchestrator waits for it.
- **`wt clean` keeps agent worktrees as `locked`.** Unlock the merged runner's worktree with `git worktree unlock <path>`, then run `wt clean` again.
- **A stale lock.** `integrate list` reports a lock older than 6 hours; `integrate unlock --stale` removes it on request.

# Related

- [Parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)
- [specfold integrate](/capabilities/specfold-integrate.md)
- [specfold wt](/capabilities/specfold-wt.md)
- [specfold parallel](/capabilities/specfold-parallel.md)
- [Claude Code reference](/references/claude-code.md)
