# Proposal

## Why

Parallel work stops at the task groups of one change today: `sf-apply` runs implementers side by side, while `sf-run` works the queue one change at a time and "several changes at once" means one hand-started session per change ([specfold wt](/capabilities/specfold-wt.md), [the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)). Ready changes pile up faster than one runner finishes them. One orchestrator session should run several ready changes, each in its own real git worktree, and bring them onto the default branch one after another through a merge queue that rebases and re-verifies every change against what merged before it (brief Wish, decided 2026-12-04).

## What Changes

- `specfold wt new <change>` creates branch `feat/<change>` from the default branch (`origin/HEAD`, else `origin/main`), without an upstream, instead of `<change>` from `HEAD`, refuses when `feat/<change>` exists locally or on `origin` or the change is not active on the default branch (Q29); creating it is the claim, written into the new worktree's `.specfold/run.json`, so the main checkout holds none (Q4, Q31). Old `<change>` branches keep working with `wt clean`; one upgrade note says so (Q7).
- `wt clean` also deletes merged `omp/task/*` branches and lists unmerged ones as kept (Q14), and counts a `feat/<change>` branch as merged when the default branch holds the change's archive folder (Q26).
- `wt plan` cuts batches at the effective slot count; new `wt plan --ready` plans only ready changes whose dependencies are archived, in `status --ready` order, leaving out changes in flight and changes that conflict with one in flight; its JSON names slots, `max_changes`, the subagent limit and the skipped changes (Q27).
- `specfold parallel set --changes <n>` writes the personal `parallel.max_changes` to `.specfold/local.yaml`, default 1 (Q5). `parallel show` prints both limits, the spawn depth, the slots, the implementers per change runner and the real load.
- `specfold next` also skips a ready change while `.claude/worktrees/<change>` exists in the main checkout, also when run inside a linked worktree (Q44).
- The task packet names the change branch and tells the implementer to check that its HEAD contains it, resetting a fresh worktree to it (Q8). A reserved group value `agent: main-session` marks groups the orchestrator works itself with the user (Q24).
- New command `specfold integrate list | lock <change> | unlock <change> | unlock --stale [--json]`: the merge queue's order and states over `feat/<change>` branches whose change is finished (every task ticked) or already integrated, and one lock per repository in the git common dir, stale after 6 hours or when malformed, never broken silently (Q12, Q15, Q21, Q32, Q36); dependency cycles block, and `lock` refuses a change that is not in the queue (Q28).
- `agents sync` leaves `change-runner` out of `.omp/agents/`, as it does `planner` (Q23).
- `wt new`, `wt clean` and `wt plan --ready`'s in-flight check use the main checkout's `.claude/worktrees/` (the parent of `git rev-parse --git-common-dir`), also when run inside a linked worktree (Q43).
- The `hook claude-*` commands take the repository root from the hook event's `cwd`, falling back to the current folder, so they check the worktree a session entered instead of the main checkout; the settings' hook commands stay unchanged (Q42).
- The knowledge profile also leaves out the new skills `sf-parallel` and `sf-integrate`, which need OpenSpec, as it leaves out `sf-apply` and `sf-run`.
- Agent layer: `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` becomes `2` in the kit's and the template's settings; only the orchestrator and change runners spawn (Q18). A new `change-runner` role (no `isolation`, spawns only implementer, verifier, knowledge-curator and spec-writer, never pushes, Q30; starts with `EnterWorktree`, works `sf-apply` under sf-run's unattended rules and ends `DONE` after verify, unarchived; its integrate mode rebases, re-verifies with one fix round, runs sf-run's outward checks (`push`, `open-pr`, the merge method, force-push), then archives and syncs at the change's queue turn, Q20, Q25, Q34, Q38). A new skill `sf-parallel`, the orchestrator, attended or unattended (Q3, Q6), which refuses at a subagent limit of 1 and points to `sf-run` (Q22), with the merge queue loop (Q9, Q10, Q11). A new skill `sf-integrate` merges the waiting PRs in queue order when `merge-pr` is `ask` (Q2). `sf-run` stays the one-change loop, now in its own worktree, and points to `sf-parallel` when `max_changes` is above 1; `sf-apply` points to `sf-parallel` for several changes.
- A recorded run in `examples/runs/parallel/` with three changes in the sample app, and a runbook for running them with Orca (Q17).

## Capabilities

### New Capabilities
- `specfold-integrate`: the merge queue's CLI: `integrate list` with its candidates, order, states and output, and the repository-wide integration lock with its staleness rule.

### Modified Capabilities
- `specfold-wt`: `wt new` branches `feat/<change>` from the default branch and refuses a taken branch or a change not on the default branch, and writes the claim into the worktree; `wt clean` deletes merged `omp/task/*` branches and counts archived changes as merged; `wt plan` batches at the slot count and gains `--ready`; all three use the main checkout's `.claude/worktrees/`.
- `specfold-hooks`: the `hook claude-*` commands resolve the repository root from the hook event's `cwd`.
- `specfold-parallel`: `parallel set --changes <n>` and `parallel.max_changes`; `parallel show` prints both limits, the spawn depth, slots, implementers per runner and the load.
- `specfold-queue`: `next` skips a ready change while its worktree folder exists, names that in the `none` reason, and reads the claim of the checkout it runs in.
- `specfold-tasks`: the task packet names the change branch and the base check; `agent: main-session` is a reserved group value.
- `specfold-profile`: the knowledge profile also leaves out `sf-parallel` and `sf-integrate`.
- `specfold-agents-sync`: the omp roles leave out `change-runner` as well as `planner`.

## Impact

- Code: `tools/specfold/src/wt/` (`worktrees.ts`, `plan.ts`, `command.ts`), `parallel/` (`limit.ts`, `command.ts`, a slot computation shared with `wt plan`), `queue/next.ts`, `tasks/packet.ts`, `tasks/rules.ts`, a new `integrate/` module and its registration in `commands.ts`, `upgrade/skew.ts` (`integrate lock` and `unlock` write), `profile.ts`, `hooks/` (`command.ts`, `run.ts`, `claude.ts`).
- Agent layer: `.claude/settings.json` and `template/.claude/settings.json`; new `template/.claude/agents/change-runner.md` and its kit copy; new skills `sf-parallel` and `sf-integrate` in `template/.agents/skills/` and their kit copies and links; `sf-run` and `sf-apply` (template and kit copies). `agents/omp.ts` skips `change-runner`, so `.omp/agents/` stays unchanged.
- Template and docs: a commented `parallel` note in `template/specfold.yaml` and the kit's `specfold.yaml`, `template/README.md`, `docs/workflow.md`, `upgrade/notes/<next minor>.md`.
- Generated: both bundles, `docs/commands.md`, the template manifest, skill links.
- Examples: `examples/runs/parallel/`, `examples/README.md`.
- Knowledge: [agent layer](/architecture/agent-layer.md), [Claude Code](/references/claude-code.md), [specfold parallel](/capabilities/specfold-parallel.md), [specfold queue](/capabilities/specfold-queue.md), [integrator subagent role](/backlog/integrator-subagent-role.md), [delete merged omp task branches](/backlog/delete-merged-omp-task-branches-in-sf-apply.md), [several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md) (unchanged), [an unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md), [parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md), [task breakdown](/decisions/task-breakdown.md).
- No rejected decision in `knowledge/decisions/` covers parallel changes or a merge queue. The CLI still never starts agents ([deterministic CLI](/decisions/deterministic-cli.md)); it plans, creates worktrees, orders the queue and holds the lock. No dependency changes.
