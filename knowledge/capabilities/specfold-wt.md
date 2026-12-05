---
type: Capability
title: specfold wt
description: Why worktrees get their own commands, how wt plan batches changes, how change runners claim a worktree, and why wt clean never forces a removal.
status: draft
spec: openspec/specs/specfold-wt/spec.md
resource: ../../openspec/specs/specfold-wt/spec.md
change: 2026-12-05-add-parallel-changes
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:28:05+01:00 }
sources:
  - id: proposal-2026-10-28-add-specfold-wt
    resource: ../../openspec/changes/archive/2026-10-28-add-specfold-wt/proposal.md
  - id: design-2026-10-28-add-specfold-wt
    resource: ../../openspec/changes/archive/2026-10-28-add-specfold-wt/design.md
  - id: proposal-2026-10-28-fix-parallel-run-findings
    resource: ../../openspec/changes/archive/2026-10-28-fix-parallel-run-findings/proposal.md
  - id: proposal-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/proposal.md
  - id: design-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# Why

Parallel work follows OpenSpec's boundaries: one change per worktree, and inside a change only task groups with disjoint files at once ([task breakdown](/decisions/task-breakdown.md)). Claude Code creates worktrees for sessions and subagents, but it does not know which changes collide, how a fresh checkout gets its dependencies, or which worktrees are safe to delete, and other tools have no worktrees at all ([tool-neutral first](/decisions/tool-neutral-first.md)). `specfold wt` covers that gap with deterministic commands ([deterministic CLI](/decisions/deterministic-cli.md)).

# Choices made while specifying and building

- **Plan by capability and files.** Two active changes conflict when their delta specs touch the same capability, when their groups own overlapping globs (the tasks check's T5 test, reused), or when one has no `tasks.md` yet. Batches are greedy in name order and never exceed the personal limit ([specfold parallel](/capabilities/specfold-parallel.md)).
- **The Knowledge group does not count.** Every change's last group owns `knowledge/**`, so counting it would make every pair conflict; concept edits rarely collide, and indexes are regenerated after each merge (found while building).
- **New worktrees start from the default branch.** `wt new <change>` makes branch `feat/<change>` at `origin/HEAD` (else `origin/main`) in `.claude/worktrees/<change>`, never at the current commit: the session that runs it may sit on any commit, and the branch name is what `next`, `wt plan --ready` and the merge queue look for ([specfold integrate](/capabilities/specfold-integrate.md)). Creating the branch is the claim; a taken branch or folder is refused, and a change that is not active on the start point's tree is refused with a hint to merge its plan PR. The claim lives in the new worktree's `.specfold/run.json`, so the main checkout holds none and several sessions can start there. Inside a linked worktree the command still uses the main checkout's `.claude/worktrees/`.
- **Change runners claim, they do not enter.** `wt new` followed by `EnterWorktree` from a subagent fails, because Claude Code refuses that switch ([Claude Code](/references/claude-code.md)); the recorded run stopped on it. A `change-runner` has `isolation: worktree` instead, so Claude Code makes `.claude/worktrees/agent-<id>`, and its first command is `wt claim <change>`. The claim refuses in the main checkout and in a dirty tree, checks the change on the start point, renames the agent's branch to `feat/<change>` (refused, so `TAKEN`, when the name exists locally or on `origin`), resets it to the default branch, writes the claim, copies the included files and runs setup. `--resume` switches to an existing `feat/<change>` after an orchestrator restart and deletes the agent's left-behind branch when it holds no commits of its own ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)).
- **Setup is explicit.** `wt setup` installs from the lockfile with the package manager's shared cache and writes the worktree's position in `git worktree list` to `.specfold/wt-index`, so test configs can derive ports and database names without shared state. Implementers run it themselves, because SessionStart does not fire for subagents.
- **Clean never forces.** A worktree is removed only when it is clean, unlocked, on a branch, and `git cherry` finds no commit missing from the default branch, or from `--base <ref>`, which `sf-apply` sets to the change branch to clean merged worktrees during a run; `git cherry` also recognizes rebased commits, which matters for repositories that merge by rebase. Everything else is listed with its reason, and exit 1 says something was kept.
- **Plan can list what is ready.** `wt plan --ready` batches the ready changes with the same view as `next`, cut at the slots of the personal change limit, and lists the ones that wait for a dependency or collide with a change in flight, so plan and next never disagree about what may start ([specfold parallel](/capabilities/specfold-parallel.md)).
- **Clean also drops merged omp task branches.** `wt clean` deletes merged `omp/task/*` branches, which closes the backlog item about them ([delete merged omp task branches](/backlog/delete-merged-omp-task-branches-in-sf-apply.md)). A branch also counts as merged when the default branch holds the change's archive folder, which `git cherry` misses after a squash merge.
- **Clean protects its own ground.** It keeps, with a reason, the worktree whose branch is the base and the one it runs from, after a run of `wt clean --base` from the main checkout removed its own change's worktree. A worktree kept only by that guard does not make the exit code 1. Locked worktrees stay kept: Claude Code locks an agent worktree while its session lives, so `sf-parallel` unlocks a merged runner's worktree before cleaning.

# Related

- [specfold CLI](/architecture/specfold-cli.md)
