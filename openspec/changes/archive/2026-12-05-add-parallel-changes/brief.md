## Wish

Run several ready changes in parallel, each in its own real git worktree, and bring them onto the default branch one after another through a merge queue that rebases and re-verifies every change against what merged before it. Today parallelism stops at task groups inside one change (`sf-apply`), and `sf-run` works the queue one change at a time. Sessions start on the default branch in the main checkout; as soon as Specfold writes something, it creates the branch and the worktree, never the user or Orca. One orchestrator session drives all slots with Claude Code's nested subagents (decided 2026-12-04).

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | How is the work split into changes? | One change, `add-parallel-changes`, in one PR (first answered "two changes", revised by the user the same day) | user |
| Q2 | How does "merge at the end" work? | Every change goes through the merge queue with its own PR; when `merge-pr` is `ask`, a new skill `sf-integrate` merges all waiting PRs in queue order in one sitting (rebase, re-verify, merge each) | user |
| Q3 | Where does the orchestrator live? | A new skill `sf-parallel`, attended or unattended; `sf-run` stays the one-change loop and the per-session fallback, and points to `sf-parallel` when `max_changes` is above 1 | user |
| Q4 | How does a change runner get its worktree? | The orchestrator runs `specfold wt new <change>` (branch `feat/<change>` from the default branch, folder `.claude/worktrees/<change>`, the claim); the `change-runner` role has no `isolation` and starts with `EnterWorktree` on that path | user |
| Q5 | Where does the slot setting live? | `parallel.max_changes` in `.specfold/local.yaml`, personal, default 1 | user |
| Q6 | Do attended parallel runs exist? | Yes: change runners always work under sf-run's unattended rules (park, never ask); in an attended run the orchestrator asks parked questions live after a runner returns (`sf-questions`) and resumes it, and runs sf-sync's retro itself; unattended, the retro is logged as skipped | user |
| Q7 | Does the old `<change>` branch name of `wt new` need a migration note? | One line in the release's upgrade notes; old branches keep working with `wt clean`, nothing to migrate | user |
| Q8 | How are implementers guarded against branching from the wrong base under a change runner? | The task packet names the change branch; the implementer first checks that its HEAD contains it and, on a fresh worktree without commits, resets to it | user |
| Q9 | How far may agents go on a non-generated rebase conflict? | Always `git rebase --abort` and park with category `scope`, naming the conflicting paths; attended runs ask live as sf-apply does | user |
| Q10 | Who runs rebase, regeneration and re-verify for a finished change? | The orchestrator resumes the change's runner; after an orchestrator restart, a fresh `change-runner` in integrate mode enters the existing worktree. `integrator-subagent-role` stays a backlog item, updated with this decision | user |
| Q11 | What happens when a rebased branch needs a force-push that is not allowed? | Branches are pushed only at their integration turn; when a force-push is still needed, an attended run asks per `permissions.force-push`, an unattended run with `force-push` other than `allow` parks with category `permissions` | user |
| Q12 | What are the merge queue's CLI commands called? | `specfold integrate` with the subcommands `list`, `lock` and `unlock`, each with `--json` | user |
| Q13 | Does this change deviate from the repository's autonomy frame? | No: the repository frame (level `off`) applies | user |
| Q14 | Does `wt clean` also delete merged `omp/task/*` branches? | Yes, closing the backlog item `delete-merged-omp-task-branches-in-sf-apply` | user |
| Q15 | When is the merge-queue lock stale? | When its pid is gone on this host or it is older than 6 hours (a fixed constant); a stale lock is reported, never broken silently, and `integrate unlock --stale` removes it on request | user |
| Q16 | What happens with parallel changes under omp beyond the fallback flow? | Dropped; nothing is recorded. `several-queue-runners-on-several-machines` stays as it is | user |
| Q17 | Does the worktree folder stay `.claude/worktrees/<change>` for Orca? | Yes: Orca lists Claude Code worktrees as an external worktree source and needs no folder or branch scheme (orca.dev docs, checked 2026-12-05) | delegated |
| Q18 | Which spawn depth is set? | `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` `2` in the kit's and the template's settings; only the orchestrator and change runners spawn, every other role keeps `Agent` out of its tools | user |
| Q19 | Hooks run `cd "$CLAUDE_PROJECT_DIR"`: what if that points to the main checkout inside an entered worktree? | Checked early in apply; if hook commands run against the main checkout, the user is asked before the hook commands change | delegated |
| Q20 | When is a parallel change archived, given that parking and fix rounds need an active change? | At its merge-queue turn: the change runner ends `DONE` after verify, unarchived; the queue rebases, re-verifies, then archives and syncs, then pushes. This replaces "integrated only after verified, archived, synced" | user |
| Q21 | What decides that the merge-queue lock is stale? | Age only: older than 6 hours. The lock records host, change and started_at, no pid (revises Q15) | user |
| Q22 | What happens with a subagent limit of 1 (0 slots)? | `parallel show` says change runners need a limit of at least 2; `sf-parallel` refuses and points to `sf-run`; `wt plan` still prints one-change batches | user |
| Q23 | Does `agents sync` generate an omp copy of `change-runner`? | No: it leaves it out of `.omp/agents/`, as it does for `planner` | user |
| Q24 | How does tasks.md mark work that needs a main session (the hook probe, the recorded run)? | A reserved group value `agent: main-session`, accepted by `tasks check`; sf-apply's orchestrator works such groups itself, with the user | user |
| Q25 | When does an unattended run detect a needed force-push? | Before archive, after rebase and re-verify: when `origin/feat/<change>` exists and is not an ancestor of the rebased branch; without `force-push` `allow` it parks with category `permissions` there | user |
| Q26 | How is a squash-merged change recognised as merged? | A branch also counts as merged when the default branch holds `openspec/changes/archive/*-<change>/` | user |
| Q27 | Who names the JSON keys of `integrate lock/unlock --json` and the new `wt plan --json` fields? | The spec writer, in scenarios, after the existing commands' style; the user reviews them with the task breakdown | user |
| Q28 | Dependency cycle, unmet non-candidate dependency, `lock` for a non-candidate? | Every change in a cycle is `blocked` with the cycle named; an unmet dependency gives `waits for <dep>`; `lock` for a non-candidate refuses with exit 1 | user |
| Q29 | Against which tree does `wt new` check the change? | The start point (the default branch's tree); a change missing there is refused with a hint to merge its plan PR | user |
| Q30 | Which guards does `change-runner` get? | The `claude-no-push` PreToolUse hook and `Agent(implementer, verifier, knowledge-curator, spec-writer)` | user |
| Q31 | Where does the fallback flow's claim live? | `wt new` writes it into the new worktree's `.specfold/run.json`; the main checkout holds none, so several sessions can start there. Release and `wt clean` run from the main checkout after `ExitWorktree` with `keep`; a branch left without a worktree is re-attached with `git worktree add` | user |
| Q32 | Is an unparseable lock file stale? | Yes: reported as malformed and stale, removed only with `integrate unlock --stale` | user |
| Q33 | Queue order and slot cap | Dependencies first, then the order changes finished; slots capped so each runner keeps at least one implementer (`min(max_changes, floor(limit / 2))`); both from the user's original request | user |
| Q34 | Which outward checks come before archive in integrate mode? | All of sf-run's: `push`, `open-pr`, the merge method and the force-push check (Q25); any that would park, park on the still active change | user |
| Q35 | How do `wt clean` and `integrate list` share the "archived on the default branch" test? | Each keeps its own one-call `git ls-tree` check, so their groups stay parallel | user |
| Q36 | `integrate unlock <change>` on a malformed lock, or a `started_at` that is not a date? | `unlock <change>` exits 1 and names `integrate unlock --stale`; a `started_at` that is not a date counts as malformed | user |
| Q37 | What does sf-run do when `wt new` refuses because the branch or folder is taken? | Run `next` again; any other refusal stops the run and is reported | user |
| Q38 | How many fix rounds after re-verify in integrate mode? | One; still open after it, the change parks | user |
| Q39 | `change-runner` frontmatter? | `model: opus`, `effort: high`, `maxTurns: 200`; the orchestrator resumes a runner that hits the limit | user |
| Q40 | Does `wt clean` use the squash rule (Q26) too? | Yes, like `integrate list` | user |
| Q41 | What is "release" in the fallback flow once the change is merged? | `wt clean` removing the worktree removes its claim; `next --release` only for a run that gives up inside the worktree | user |
| Q42 | The hook probe found hooks run against the main checkout inside an entered worktree. How is it handled? | The `hook claude-*` commands resolve the repository root from the hook event's `cwd` field and fall back to the current directory; the settings' hook commands stay as they are. A new task group owns `tools/specfold/src/hooks/**` and its tests, with a `specfold-hooks` delta | user |
| Q43 | Where do `wt new` and `wt clean` put and look for worktrees when run inside a linked worktree? | Always the main checkout's `.claude/worktrees/`, found via `git rev-parse --git-common-dir` | user |
| Q44 | Does `specfold next`'s worktree skip also use the main checkout's worktrees when run inside a linked worktree? | Yes: it looks for `.claude/worktrees/<change>/` in the main checkout (the parent of `git rev-parse --git-common-dir`), as `wt` does (Q43) | user |
| Q45 | Commit scope for the tasks code (`tasks` is not in the commit convention)? | `cli` (asked live during apply, group 4) | user |
| Q46 | May the task packet and its `--json` gain an `agent` field (default `implementer`) next to `base`? | Yes (asked live during apply, group 4) | user |
| Q47 | Commit scope for CLI groups whose natural scope is not in the commit convention? | `cli` for all of them in this change (asked live during apply) | user |
| Q48 | `parallel show --changes`? | Usage error, exit 2, "belongs to parallel set" (asked live, group 1) | user |
| Q49 | Text output of `parallel set --changes <n>`? | The subagent-limit line stays, plus `change limit: <n>, written to <file>` or `, already set` (asked live, group 1) | user |
| Q50 | JSON of `parallel set --changes <n>`? | Adds `maxChanges` (and `changed`) to the existing keys (asked live, group 1) | user |
| Q51 | `integrate list` output? | Text rows `<change>  <branch>  <state>  <reason>`; JSON entries also carry `depends_on` and `finished_at`; reason for `integrated` is `integrated, waiting for its merge` (asked live, group 5) | user |
| Q52 | How is a branch's `questions.md` parsed? | Written to a temp dir and read with the existing `openQuestions` (asked live, group 5) | user |
| Q53 | State precedence in `integrate list`? | Cycle, then open question, then waits, then integrated or ready; a cycle is named from its smallest change name (asked live, group 5) | user |
| Q54 | `integrate lock` with an existing lock? | The held, stale or malformed lock is reported before the candidate check (asked live, group 5) | user |
| Q55 | Should `wt clean` protect the base branch's worktree and its own? | Yes: it keeps, with a reason, the worktree whose branch is the base ref (or the default branch) and the worktree the command runs from; found when `wt clean --base feat/add-parallel-changes` run from the main checkout removed that change's own worktree and branch during apply | user |
| Q56 | Does a worktree kept only by the Q55 guard make `wt clean` exit 1? | No: it is still listed with its reason, but `wt clean` exits 0 when the guard alone keeps worktrees; other kept worktrees and branches still make it exit 1 | user |
| Q57 | Messages of `wt new`, `wt clean` and `wt plan --ready` that the specs left open? | As group 3 wrote them, in the existing `wt` style (asked live during apply) | user |
| Q58 | Which base does `wt clean` use without `--base`? | `origin/HEAD`, else `origin/main`, as `wt new` resolves it, falling back to the local default branch when neither exists (asked live during apply) | user |
| Q59 | Wording of the `wt clean` guard? | `kept <path>: branch is the base` and `kept <path>: current worktree`; the base reason wins when both apply (confirmed during apply) | user |
| Q60 | How does a change runner get its worktree, now that Claude Code refuses `EnterWorktree` from a subagent (recorded run, 2026-12-05)? | Revises Q4: the `change-runner` role gets `isolation: worktree`; Claude Code makes `.claude/worktrees/agent-<id>`, and the runner claims it first. `wt new` stays for the fallback flow. After an orchestrator restart the stale clean worktree is removed and a fresh runner resumes `feat/<change>` | user |
| Q61 | How does the runner claim its agent worktree? | New `specfold wt claim <change>` inside the agent worktree: refuses in the main checkout or a dirty tree, checks the change is active on origin's default branch (Q29), renames the branch to `feat/<change>` (refused when it exists, so `TAKEN`), resets to the default branch, writes the claim (Q31), copies included files and runs setup; `--resume` switches to an existing `feat/<change>` no other worktree holds | user |
| Q62 | How does a fresh runner know it resumes after an orchestrator restart? | The orchestrator adds an optional prompt line `resume: yes` (after the three lines Q60 leaves) when `feat/<change>` already exists; the runner then runs `wt claim <change> --resume` | user |
| Q63 | What happens to the agent's own branch after `wt claim --resume`? | `--resume` deletes the left-behind `worktree-agent-<id>` branch when it has no commits beyond the default branch, and keeps it with a line otherwise | user |
| Q64 | The stale agent worktree holding `feat/<change>` is dirty at a restart? | The orchestrator keeps it untouched, reports the change like `FAILED` with the dirty path and takes the next change; work is never discarded | user |
| Q65 | Readings of `wt claim` the brief left implicit? | A branch is taken when it exists locally or as `origin/feat/<change>`; `--resume` keeps the main-checkout, dirty-tree and Q29 checks; `--resume` with another subcommand is a usage error; other refusals end `FAILED` with `step: claim`, only a taken branch gives `TAKEN` | user |
| Q66 | Merged runners' agent worktrees stay locked by Claude Code while the orchestrator session lives (second recorded run). How are they cleaned up? | `sf-parallel`, after a change merged, runs `git worktree unlock` on that runner's worktree, which is never resumed again, then `wt clean`; `wt clean` keeps refusing locked worktrees | user |
| Q67 | How does a change runner know whether the run is attended (the second run's runners checked the unattended permissions)? | The runner prompt gets a line `run: attended` or `run: unattended`; attended runners do not park on outward checks set to `ask` (the orchestrator asks live) and still report `merge_method` and `force_push`; unattended runners keep today's checks | user |
| Q68 | `integrate list` showed a change `ready` while its runner was still applying it. How does the queue avoid integrating it early? | Skill rule: `sf-parallel` takes the first `ready` change whose runner has returned `DONE` in apply mode; the others wait. No CLI change | user |
| Q69 | Which permissions do attended runners check, and what do they report for `merge-pr: ask`? | `permissions show --json` (the normal profile); with `merge-pr: ask` they report `merge_method: none`, and merging stays with the orchestrator asking the user or `sf-integrate` | user |
| Q70 | Does the demo run a third time with Q66-Q68 applied? | No: the README records that Q66-Q68 came from the second run and were applied after it; its manual `git worktree unlock` stands for Q66 | user |

## Out of scope

- Several queue runners on several machines (the backlog item stays).
- Parallel changes under omp or other tools without nested subagents, beyond the fallback flow of one session per change (dropped).
- An integrator subagent role (stays a backlog item).
- Agents starting other agents from the CLI: the CLI plans and creates worktrees, it never starts agents.

## Open questions

## Agent latitude

decide: []
park: []

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-12-05T17:31:02+01:00
