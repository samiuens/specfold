## Delta

```yaml
ops:
  - op: create
    path: decisions/parallel-changes-and-merge-queue.md
    type: Decision
    summary: One orchestrator runs ready changes in worktrees through change runners; a merge queue rebases, re-verifies and merges them one at a time.
  - op: create
    path: capabilities/specfold-integrate.md
    type: Capability
    summary: Why the merge queue's order, states and lock live in the CLI while agents rebase, verify and merge; links the specfold-integrate spec.
  - op: create
    path: runbooks/run-parallel-changes-with-orca.md
    type: Runbook
    summary: Set the change limit, start sf-parallel, watch the change worktrees in Orca, answer parked questions and merge waiting PRs with sf-integrate.
  - op: update
    path: capabilities/specfold-wt.md
    type: Capability
    summary: wt new makes feat/<change> off the default branch as the claim, wt claim takes a runner's agent worktree, wt clean drops omp task branches, wt plan --ready.
  - op: update
    path: capabilities/specfold-hooks.md
    type: Capability
    summary: Why the Claude hooks take the repository root from the event's cwd, since Claude Code runs hooks in the main checkout even inside an entered worktree.
  - op: update
    path: capabilities/specfold-parallel.md
    type: Capability
    summary: Adds the personal change limit, and why slots are capped at half the subagent limit and the load is shown.
  - op: update
    path: capabilities/specfold-queue.md
    type: Capability
    summary: next also skips a ready change while its worktree folder exists, so sf-parallel and next never start the same change.
  - op: update
    path: capabilities/specfold-tasks.md
    type: Capability
    summary: The task packet names the change branch and has the implementer check its base before the first task.
  - op: update
    path: capabilities/specfold-profile.md
    type: Capability
    summary: The knowledge profile also leaves out sf-parallel, sf-integrate and the change-runner role, which need OpenSpec.
  - op: update
    path: capabilities/specfold-agents-sync.md
    type: Capability
    summary: omp roles leave out change-runner as well as planner, since omp keeps spawning in the main session and a runner there could not spawn implementers.
  - op: update
    path: architecture/agent-layer.md
    type: Component
    summary: Adds change-runner in its own agent worktree, sf-parallel and sf-integrate, spawn depth 2 with only orchestrator and runners spawning, and sf-run's worktree.
  - op: update
    path: architecture/specfold-cli.md
    type: Component
    summary: Adds src/integrate/ for the queue list and lock, and the shared slot computation in parallel/limit.ts.
  - op: update
    path: references/claude-code.md
    type: Reference
    summary: Nested subagents, spawn depth, concurrency, SendMessage resume, agent worktrees locked while the session lives, EnterWorktree refused from subagents.
  - op: update
    path: backlog/integrator-subagent-role.md
    type: Backlog Item
    summary: Still open; the change runner in integrate mode now rebases and re-verifies, so an integrator would only take that job off the runner.
  - op: update
    path: backlog/delete-merged-omp-task-branches-in-sf-apply.md
    type: Backlog Item
    summary: Promoted into add-parallel-changes; wt clean now deletes merged omp/task branches.
  - op: update
    path: decisions/unattended-permissions-profile.md
    type: Decision
    summary: Adds sf-run's outward checks (push, open-pr, merge method, force-push) before archive at a change's queue turn; any that would park parks the active change.
  - op: update
    path: decisions/parked-questions-in-the-change-folder.md
    type: Decision
    summary: Parallel changes park on the still active change, in the runner and at the queue turn, since archiving now waits for the change's merge-queue turn.
  - op: update
    path: decisions/task-breakdown.md
    type: Decision
    summary: Adds the reserved group value agent main-session for work the orchestrator does itself with the user, such as probes and recorded runs.
  - op: update
    path: decisions/queue-runner.md
    type: Decision
    summary: sf-run now works in its own worktree, where wt new writes the claim; the main checkout holds none, and the finish goes through the merge queue.
empty_reason: ""
```

## Notes

- `decisions/parallel-changes-and-merge-queue.md` records brief Q1-Q43, Q60, Q61 and Q66-Q68 with these considered options: two changes instead of one (Q1, revised); merging only at the end without a queue; `sf-run` as the orchestrator instead of a new skill (Q3); the orchestrator running `wt new` and the runner entering that worktree with `EnterWorktree` (Q4, revised by Q60 after Claude Code refused `EnterWorktree` from a subagent in the recorded run's first attempt), replaced by `isolation: worktree` and `wt claim`; `max_changes` in the team's `specfold.yaml` (Q5); unattended-only parallel runs (Q6); a migration for old `<change>` branches (Q7); trusting the nested `head` base instead of the packet check (Q8); agents resolving non-generated rebase conflicts (Q9); an integrator role now (Q10); pushing early and force-pushing after every rebase (Q11); breaking stale locks automatically (Q15); omp parallel changes (Q16); a spawn depth of 3 (Q18); archiving in the runner before the queue turn, which left parks and fix rounds without an active change (Q20); a pid in the lock, which agent tools' short-lived shells make unreliable (Q21); running change runners at a subagent limit of 1 (Q22); an omp copy of `change-runner` (Q23); force-push detection at push time instead of before archive (Q25); `git cherry` alone for "merged", which misses squash merges (Q26); checking `wt new`'s change in the working tree instead of the start point (Q29); the claim in the main checkout, which allowed one session there (Q31); only the force-push check before archive instead of all of sf-run's outward checks (Q34); one shared helper for the "archived on the base" test, which would have serialized the `wt` and `integrate` groups (Q35); `next --release` as the fallback flow's release instead of `wt clean` removing the worktree and its claim (Q41); changing the settings' hook commands to `cd` into the session's folder instead of resolving the root from the event's `cwd` (Q42); `wt clean` removing locked agent worktrees itself instead of `sf-parallel` unlocking a merged runner's worktree first (Q66); change runners always checking the unattended permissions, also in an attended run (Q67); a CLI change instead of the skill rule that integrates only a change whose runner returned `DONE` (Q68).
- `capabilities/specfold-integrate.md` links the new spec, the decision above, `/decisions/queue-runner.md` and `/decisions/unattended-permissions-profile.md`.
- `runbooks/run-parallel-changes-with-orca.md` draws on the recorded run in `examples/runs/parallel/` and the design's Claude Code and Orca facts; it names the Q19 hook finding.
- `references/claude-code.md` gets the facts of design.md "Claude Code facts" and a new `stale_after`, and replaces any claim that a subagent can enter a worktree with `EnterWorktree` by the result of the recorded run's first attempt below.
- `capabilities/specfold-wt.md` explains why change runners claim their agent worktree with `wt claim` instead of entering one from `wt new` (Q60, Q61), and drops "New worktrees start from HEAD", since `wt new` and `wt claim` start from the default branch.
- Recorded run, first attempt (2026-12-05): change runners started without `isolation` could not enter the worktrees `wt new` had made. A subagent without `isolation` starts in the repository root, where Claude Code refuses an `EnterWorktree` switch; a subagent with `isolation: worktree` may not switch to another worktree either. The run was stopped and reset; the runbook, the agent layer and `references/claude-code.md` record this (Q60).
- Recorded run, second attempt: the merged runners' agent worktrees stayed locked by Claude Code while the orchestrator session lived, so `wt clean` kept them (Q66); the runners of the attended run checked the unattended permissions (Q67); `integrate list` showed a change `ready` while its runner was still applying it (Q68). The runbook, the agent layer and `references/claude-code.md` record the first point.
- `backlog/delete-merged-omp-task-branches-in-sf-apply.md` gets `state: promoted` and `change: add-parallel-changes` (set by hand, since the item joined a change that already existed).
- Hook probe (task 8.1, 2026-12-05): in a worktree entered with `EnterWorktree`, Claude Code hooks still run `cd "$CLAUDE_PROJECT_DIR"` into the main checkout, for the main session and for a subagent alike. A Write of a concept with invalid frontmatter in the entered worktree got no `claude-post-tool-use` feedback; replaying the same event by hand gave exit 2 with six findings from the worktree and exit 0 from the main checkout. `claude-stop` likewise gates the main checkout. Fixed by Q42 (hooks resolve the root from the event's `cwd`). The probe also found that the old `wt new`, run inside a linked worktree, nested the new worktree inside it (Q43), and that after a subagent's `EnterWorktree` switch Claude Code's Bash guard still named the first worktree and refused compound `cd ... && git ...` commands; plain single commands worked. The runbook and `references/claude-code.md` record the last point.
