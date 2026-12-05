# Design

## Context

See proposal.md (Why) for the motivation and the specs for the CLI contract. Today `wt new` branches `<change>` from `HEAD`, `wt plan` batches at the subagent limit, `sf-run` works one change on `feat/<change>` in the main checkout, and the template sets `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` to `1`, so only the main session spawns. The CLI never starts agents ([deterministic CLI](/decisions/deterministic-cli.md)); everything that starts, resumes or waits for agents lives in skills and roles.

### Claude Code facts (checked 2026-12-05)

- Nested subagents are on by default, three layers deep. `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` sets the depth; `1` turns nesting off.
- `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` counts per session, nested subagents included; its default is "at least 20".
- `SendMessage` resumes a subagent that has returned, with its context.
- Subagents never get `AskUserQuestion`, whatever their `tools` say.
- `EnterWorktree` does not work from a subagent (recorded run, first attempt, 2026-12-05): a subagent without `isolation` starts in the repository root, where Claude Code refuses the switch, and one with `isolation: worktree` may not switch to another worktree. The main session can still enter an existing worktree under `.claude/worktrees/` with a `path` (the hook probe, task 8.1), which the `sf-run` fallback uses.
- A subagent with `isolation: worktree` starts in a fresh worktree `.claude/worktrees/agent-<id>` on a branch of its own; `wt claim` renames that branch to `feat/<change>` (Q60, Q61).
- The docs do not state whether a nested subagent's `worktree.baseRef: "head"` follows the worktree its parent works in; hence the packet's base check (Q8).
- Orca lists Claude Code worktrees as an external worktree source, hidden until the user shows them, with no folder or branch scheme of its own (Q17).

## Goals / Non-Goals

**Goals:**
- One orchestrator session drives every slot; a change runner per change owns its agent worktree from `wt claim` to `DONE`.
- Every change reaches the default branch through the queue: rebased onto what merged before it, generated files regenerated, re-verified, pushed only at its turn.
- The same CLI serves the attended path, the unattended path and the fallback of one `sf-run` session per change.

**Non-Goals:**
- An `integrator` role (stays a backlog item), several machines, omp beyond the fallback flow (brief, Out of scope).
- The CLI locking anything but the integration turn; slots are counted by skills, not enforced by the CLI.

## Decisions

### Branch, worktree and claim come from `wt new`

`wt new` starts `feat/<change>` at `origin/HEAD`, else `origin/main` (the resolution `change check --mark` uses for `x-base`), never at `HEAD`: an orchestrator in the main checkout may sit on any commit, and the branch name is what `next`, `wt plan --ready` and the queue look for. It runs `git worktree add --no-track -b feat/<change> <path> <start>`: without `--no-track`, git's default `branch.autoSetupMerge` would make the remote start point the branch's upstream, and a plain `git push` from the worktree would target the default branch. The change must be active in that start point's tree, so a change whose plan PR is not merged yet is refused with a hint to merge it (Q29). Creating the branch is the claim; a taken branch locally or on `origin`, or an existing folder, refuses with exit 1 (Q4). `wt new` writes `.specfold/run.json` into the new worktree, never into the checkout it runs in, so the main checkout holds no claim and several sessions can start there (Q31). `next` reads the claim of the checkout it runs in: inside a change worktree it resumes that change, in the main checkout it skips the change for its branch. `wt new` serves the fallback flow of one `sf-run` session per change, which therefore runs `next` without `--claim`, then `wt new`; `next --claim` keeps its behaviour for repos that do not use worktrees. The folder stays `.claude/worktrees/<change>` so the main session's `EnterWorktree` and Orca find it (Q17). Change runners do not use `wt new`; Q4 had the orchestrator run it and the runner enter the worktree with `EnterWorktree`, which Claude Code refuses from a subagent, so Q60 revised it (next section).

### Change runners claim their agent worktree with `wt claim` (Q60, Q61)

The `change-runner` role has `isolation: worktree`, so Claude Code starts it in a fresh `.claude/worktrees/agent-<id>`. Its first command is `specfold wt claim <change>` inside that worktree. `wt claim` refuses in the main checkout (the git dir equals the common dir) and in a tree with uncommitted or untracked changes, and checks that the change is active in the tree of `origin/HEAD`, else `origin/main`, as `wt new` does (Q29). It then renames the worktree's branch to `feat/<change>` with `git branch -m`, refused when `feat/<change>` exists locally or on `origin`, as for `wt new`, since a taken branch means another runner or session holds the change; resets it with `git reset --hard` to that start point, which the clean-tree check makes safe and which makes the agent's own base irrelevant; writes `.specfold/run.json` into the worktree (Q31); copies the included files from the main checkout and runs `wt setup`, reusing `wt new`'s helpers in `wt/worktrees.ts`. The claim therefore still goes through the CLI, which was the reason Q4 had rejected `isolation: worktree`. `--resume` replaces the rename and reset with a switch to the existing local `feat/<change>`, refused when no such branch exists or another worktree has it checked out, which git would refuse anyway; it keeps the main-checkout, dirty-tree and Q29 checks (Q65). After the switch it deletes the branch the agent worktree was on when that branch has no commits beyond the start point, and otherwise keeps it and prints a line naming it (Q63), so restarts leave no empty agent branches behind. A runner that `wt claim` refuses for a taken branch ends `TAKEN`. `wt clean` removes merged agent worktrees like any other under `.claude/worktrees/`.

### Slots and load

`slots = min(max_changes, floor(limit / 2))`, `implementers per runner = floor((limit - slots) / slots)` (Q33). Dividing by two keeps at least one implementer per runner, since the per-session limit counts runners and their implementers alike. The computation lives once in `parallel/limit.ts` and is used by `parallel show` and `wt plan`. `max_changes` is personal in `.specfold/local.yaml` (Q5) and never written to `.claude/settings.local.json`, because Claude Code has no such setting; a value that is not a positive whole number counts as 1. `wt plan` cuts batches at the slots and never makes an empty batch, so a limit of 1 (0 slots) still plans one change per batch for the `sf-run` fallback; `parallel show` says change runners need a limit of at least 2 (Q22).

### `wt plan --ready` reuses `next`'s view

The ready order and the archived-dependency test come from `tasks/states.ts`; the in-flight test (branch `feat/<change>` locally or on `origin`, or `.claude/worktrees/<change>/`) is shared with `next` through `queue/next.ts` (`takenBranch` plus a worktree check). Conflicts with in-flight changes reuse `conflictOf` from `wt/plan.ts`, so plan and next never disagree about what may start. The JSON keeps `limit`, `conflicts` and `batches` and adds `maxChanges`, `slots` and `skipped` (Q27).

### Packet base check (Q8)

`tasks packet` reads `git branch --show-current` (else `git rev-parse HEAD`) where it runs, which is the change worktree for a runner and the change branch for `sf-apply`. The rule is: `git merge-base --is-ancestor <base> HEAD`; if that fails and `git log <base>..HEAD` is empty, `git reset --hard <base>`; otherwise stop. This guards the unknown `head` behaviour of nested worktrees without depending on it. Outside git the packet has no base and no rule.

### Main-session groups (Q24)

Some work cannot run in a subagent: the hook probe needs a real session entering a worktree, and the recorded run needs the user. `agent: main-session` marks such a group; `tasks check` accepts it without a role file, the packet says the orchestrator runs it with the user, and `sf-apply`'s orchestrator works such groups itself instead of spawning.

### `wt clean`, merged branches and `omp/task/*` (Q14, Q26)

The same `git cherry` test as for worktrees decides "merged", so rebased task branches count. A `feat/<change>` branch also counts as merged when the base's tree holds `openspec/changes/archive/<date>-<change>/`, which covers squash merges `git cherry` cannot see (Q26, Q40). `wt clean` and `integrate list` each keep their own copy of this one-call `git ls-tree` check rather than sharing a helper, so groups 3 and 5 own disjoint files and stay parallel (Q35). A branch checked out in any worktree is kept. Kept branches make the exit 1, as kept worktrees do. The "no worktrees" early return moves after the branch pass.

`wt clean` keeps, with a reason, the worktree whose branch is the base ref (`--base <ref>`, else the default branch) and the worktree it runs from (Q55): during apply, `wt clean --base feat/add-parallel-changes` run from the main checkout removed that change's own worktree and deleted its branch.

Without `--base`, `wt clean` compares against `origin/HEAD`, else `origin/main`, as `wt new` resolves its start point, and falls back to the local default branch when neither exists (Q58), so a change merged on GitHub but not yet pulled into the local default branch still counts as merged.

### Hooks follow the session's worktree (Q42)

Claude Code runs every hook command after `cd "$CLAUDE_PROJECT_DIR"`, which stays the main checkout after `EnterWorktree`. The event on stdin carries the session's `cwd`, so `hook` reads it once in `hooks/command.ts` before `requireConfig`, resolves the root from `cwd` (falling back to the current folder), and passes the parsed event in the hook context; `postToolUse` and `noPush` use that event instead of reading stdin again, and `stop` now gets it too. Git hooks (`pre-commit`, `pre-push`, ...) read no stdin event and keep resolving from the current folder.

### Worktrees of the main checkout (Q43, Q44)

`wt new` run inside a linked worktree nested the new worktree inside it. `wt/worktrees.ts` gets one helper that returns the main checkout as the parent of the absolute `git rev-parse --git-common-dir`; `wt new`, `wt clean` and `wt plan --ready` build `.claude/worktrees/` from it, and `wt plan` passes it as the root to `inFlight` from `queue/next.ts`. `inFlight` resolves the main checkout itself with its own helper in `queue/next.ts` (Q44), so `next` run inside a linked worktree sees every change worktree; group 2 cannot use the `wt/` helper, since group 3 depends on it.

### Merge queue CLI

- Changes are archived at their queue turn, not by the runner (Q20), so a candidate is a `feat/<change>` branch whose change is active with every task ticked, or already archived there (integrated, waiting for its merge), and not merged. `integrate list` reads branches with `git for-each-ref refs/heads/feat/`, change folders with `git ls-tree`, `tasks.md`, `.openspec.yaml` and `questions.md` (the active folder, else the archive folder) with `git show <branch>:<path>`, and "integrated" with `git merge-base --is-ancestor <base> <branch>`. It never checks branches out.
- **The order is deterministic** (Q33: dependencies first, then the order changes finished). The tie-break date is `git log -1 --diff-filter=AM --format=%aI <branch> -- openspec/changes/<change>/tasks.md`: the author date of the newest commit that added or modified the active `tasks.md`, which with every task ticked is the last tick (or a later edit of the file, which is just as reproducible). It depends only on the branch's history, not on the clock or the checkout; `git rebase` keeps author dates, so a rebase at the queue turn does not move a change; the archive commit only deletes that path, which `--diff-filter=AM` ignores, so archiving keeps the date too; equal dates fall back to the name. A fix round that ticks a new task moves the date later, which is the same answer on every machine.
- **Cycles and unmet dependencies (Q28).** Every candidate in a dependency cycle is `blocked` with the cycle named and ordered by the tie-break alone; a dependency that is not archived on the base, candidate or not, gives `waits for <dep>`. `lock` for a change that `integrate list` does not list refuses with exit 1.
- The lock is created with an exclusive open (`wx`) so two sessions cannot both take it. It records `host` (`os.hostname()`), `change` and `started_at`, no pid, and is stale only by age, more than 6 hours, a constant (Q21, revising Q15). A malformed file, including one whose `started_at` is not a date, has no age to read and counts as malformed and stale, so `unlock --stale` can clear it (Q32, Q36); `unlock <change>` refuses a malformed lock with exit 1 and names `integrate unlock --stale` (Q36).
- `lock` and `unlock` answer in JSON with the lock object of `integrate list --json` (Q27), as `next --release` answers with `released`.
- Exit codes follow the other commands: 0, 1 refusal, 2 usage or environment.

### Change runner contract

The orchestrator (`sf-parallel`) and the `change-runner` role speak through these fields; the role file and the skills cite this section.

- **Input prompt**, one `key: value` per line: `change: <name>`, `mode: apply | integrate`, `base: origin/<default>`, and the optional line `resume: yes` (Q62). No worktree is passed: the runner claims the agent worktree Claude Code made for it (Q60). Nothing else is passed; the runner reads everything else from the change folder and the CLI.
- **Switch to integrate mode:** a runner that ended `DONE` in apply mode is resumed with `SendMessage` and the same three lines with `mode: integrate`.
- **Restart:** after an orchestrator restart, when `feat/<change>` already exists, the orchestrator removes the stale agent worktree that holds it with `git worktree remove` (never forced) and starts a fresh `change-runner` with the prompt plus `resume: yes` (Q62); with that line the runner runs `wt claim <change> --resume` instead of `wt claim <change>` (Q60, Q61). A stale worktree with uncommitted or untracked changes is kept untouched: the orchestrator reports the change like `FAILED`, naming the dirty path, starts no runner for it and takes the next change, so no work is discarded (Q64). A runner resumed after a parked question is answered gets `answered: <question ids>` and continues in the mode it parked in.
- **Final message**, the first line one word, then one `key: value` per line:
  - `DONE`: `change`, `mode`, `branch`, `head` (commit id), `verify` (the verifier's verdict), and in integrate mode `archive` (the archive folder), `force_push` (`needed` or `not needed`), `merge_method` (`rebase`, `squash`, `merge`, or `none` when `merge-pr` is not `allow`) and `rebased` (`yes` when the rebase pulled commits).
  - `PARKED`: `change`, `mode`, `category`, `questions` (the ids `questions add` gave), `paths` (conflicting paths for `scope`, else empty).
  - `FAILED`: `change`, `mode`, `step` (where it stopped), `error`, `state` (what is left in the worktree: commits, uncommitted files, a rebase in progress or none).
  - `TAKEN`: `change`, `expected` (the branch `feat/<change>`), `found` (the refusal `wt claim` printed for the taken branch). Any other refusal of `wt claim` ends `FAILED` with `step: claim`.

### Agent layer

- **`agents sync` skips `change-runner` for omp**, as it skips `planner` (Q23): omp keeps `task.maxRecursionDepth: 1`, so a runner there could not spawn its implementers. One more name in `SKIPPED` in `agents/omp.ts`.
- **Spawn depth 2** in `.claude/settings.json` and `template/.claude/settings.json` (Q18): orchestrator, runner, implementer. Every role but `change-runner` keeps `Agent` out of `tools` (or in `disallowedTools`), so the depth is used only where intended.
- **`change-runner`** (`template/.claude/agents/change-runner.md`, kit copy byte-identical): `model: opus`, `effort: high`, `maxTurns: 200`, a description naming the contract's input and final words, `skills: [sf-apply]`, `isolation: worktree` (Q60), tools `Agent(implementer, verifier, knowledge-curator, spec-writer)`, `SendMessage`, `Bash`, `Read`, `Edit`, `Write`, `Grep`, `Glob`, and the `claude-no-push` PreToolUse hook the implementer has (Q30). Step 1 is `specfold wt claim <change>`, or `wt claim <change> --resume` when the prompt holds `resume: yes` (Q61, Q62); a refusal for a taken branch ends `TAKEN`, any other refusal `FAILED` with `step: claim` (Q65). It works `sf-apply` under sf-run's unattended rules (park, never ask; Q6), verifies, and ends `DONE` (verified, every task ticked, not archived; Q20), `PARKED` or `FAILED`. In integrate mode (Q10) it rebases onto the base, regenerates `knowledge/**/index.md` with `specfold index`, rebuilds the files in `refresh.ignore` with their documented commands, merges `knowledge/log.md` by union, and on any other conflict runs `git rebase --abort` and parks with category `scope` naming the paths (Q9). After a rebase that pulled commits it re-verifies through a `verifier` and allows one fix round; still open after it, the change parks (Q38). Then it runs all of sf-run's outward checks against `permissions show --unattended --json` (Q34): an `ask` for `push` or `open-pr` parks with category `permissions`; when `merge-pr` is `allow`, it finds the first allowed merge method (`rebase`, `squash`, `merge`) and parks with category `permissions` when the repository allows none; and the force-push check (Q25): when `origin/feat/<change>` exists and is not an ancestor of the rebased branch and `force-push` is not `allow`, it parks with category `permissions`. Only when no check parks does it archive and run sf-sync without the retro. Every park uses `questions add` on the still active change. It never pushes.
- **`sf-parallel`**: preflight (`permissions show [--unattended] --json`, `parallel show --json`, `autonomy show`, spawn depth at least 2; with 0 slots, a subagent limit of 1, it refuses and points to `sf-run`, Q22), `git fetch`, `wt plan --ready --json`, per free slot a background `change-runner` with the contract's input prompt (queue order and slot cap from Q33), which claims its own agent worktree, so the orchestrator runs no `wt new` (Q60); a `TAKEN` runner frees its slot for the next change; collect final messages, attended: ask parked questions with `sf-questions` and resume the runner, run sf-sync's retro itself; unattended: log the retro as skipped (Q6). Refill slots after every return. Finished changes enter the merge queue loop. The skill itself never edits files.
- **Merge queue loop** (in `sf-parallel` and the `sf-run` fallback): `integrate list --json`, take the first `ready`, `integrate lock <change>`, `git fetch`, resume (or start) the runner in integrate mode (rebase, regenerate, re-verify with one fix round, the outward checks of `push`, `open-pr`, the merge method and force-push, archive, sync; Q20, Q25, Q34). A `PARKED` with category `permissions` is asked live per the permission it names when attended and stays parked when unattended, followed by `integrate unlock <change>` and the next `ready` change. After `DONE` the orchestrator pushes `feat/<change>` only now (Q11), with `--force-with-lease` when the runner reported `force_push: needed`, opens the PR, merges with the runner's reported `merge_method` when `merge-pr` is `allow`, else leaves it `integrated` with its PR open, then `wt clean --base origin/<default>`, `integrate unlock <change>`.
- **`sf-integrate`** (Q2): attended, for `merge-pr: ask`: for each waiting PR in `integrate list` order, `integrate lock <change>`, rebase (an `integrated` branch that fell behind is `ready` again), regenerate, re-verify, the outward checks before archive (`push`, `open-pr`, the merge method, force-push; Q34), ask once for the merge, merge, `wt clean`, `integrate unlock <change>`.
- **`sf-run`**: `next` without `--claim`, then `wt new <change>` (which writes the claim into the worktree) and `EnterWorktree` (or `cd` in other tools) before the first write. When `wt new` refuses because the branch or the folder is taken, another session got there first and `sf-run` runs `next` again; any other refusal stops the run and is reported (Q37). When `next` resumes a change whose `feat/<change>` branch has no worktree, it re-attaches it with `git worktree add .claude/worktrees/<change> feat/<change>`. Its finish goes through the queue loop with the lock and the outward checks before archive (Q34); after `ExitWorktree` with `keep`, `wt clean` runs from the main checkout, and removing the worktree removes its claim: that is the release (Q31, Q41). `next --release` is only for a run that gives up inside the worktree (Q41). With `max_changes` above 1 it points to `sf-parallel`.
- **`sf-apply`**: "Several changes at once" points to `sf-parallel`; the rule becomes "only the orchestrator and change runners spawn"; a group with `agent: main-session` is worked by the orchestrator itself with the user (Q24). "In omp" is unchanged.

## Risks / Trade-offs

- [Hooks run `cd "$CLAUDE_PROJECT_DIR"`; inside an entered worktree that is the main checkout, so `claude-stop` and `claude-post-tool-use` check the wrong tree (Q19)] → confirmed by the hook probe (task 8.1) for main sessions and subagents alike, and fixed by Q42: the `hook claude-*` commands read the event from stdin first and take the repository root from its `cwd`, falling back to the current folder; the settings' hook commands stay unchanged, so no `hooks/install.ts` change and no upgrade step is needed.
- [A long change makes the runner return unfinished] → the orchestrator resumes it with `SendMessage`; after a restart it removes the stale clean agent worktree and a fresh runner resumes `feat/<change>` with `wt claim --resume` (Q60, Q62); a dirty stale worktree is kept and reported (Q64).
- [A crashed integration holds the lock for up to 6 hours] → `integrate list` names the holder; the user may remove a lock early by deleting the file, and `unlock <change>` frees an own lock after a restart.
- [Squash merges are not recognized as merged by `git cherry`] → the archive folder on the base counts as merged (Q26); the loop still prefers `--rebase`, as `sf-run` already does; a kept worktree is listed, never forced.
- [More concurrent agents raise token use] → `max_changes` defaults to 1; `parallel show` prints the real load before a run.
- [A re-verify at the queue turn finds a defect the runner's verify missed] → one fix round on the still active change, then a park with `questions add`; the change keeps its place by its finish date.

## Migration Plan

Old `<change>` branches from `wt new` keep working with `wt clean`; `upgrade/notes/<next minor>.md` says so in one line (Q7). The settings change of the spawn depth reaches user repos through the three-way merge of `.claude/settings.json`. Rollback: revert the PR; locks are files in the git dir and vanish with `integrate unlock --stale`.

## Commitments

none
