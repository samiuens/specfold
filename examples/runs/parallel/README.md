# Parallel run: three changes through the merge queue

A recorded run of `sf-parallel`, from the change `add-parallel-changes`, done on 2026-12-05 on a copy of the sample app. Two changes ran at the same time, each under its own change runner in its own git worktree. A third change waited for the one it depends on. All three went through the merge queue onto `main` in order, one of them after a rebase that hit a conflict in a generated file and was verified again. Setup, planning and the failed first attempt are in [setup.md](setup.md).

## Setup in short

- **Repository:** a copy of `examples/sample-app` at `/home/smi/repos/specfold-parallel-run`, with this branch's payload, the kit's devShell (`direnv allow`) and a bare local repository as `origin`. There is no GitHub, so with the user's approval a merge was `git merge --ff-only feat/<change>` into `main` plus `git push origin main`, standing in for a merged pull request.
- **Settings:** `parallel.max_changes: 2`, spawn depth 2 in `.claude/settings.json`, Claude Code's default subagent limit of 20. `parallel show` gave 2 slots with 9 implementers per change runner.
- **Changes:**

| Change | What | `x-depends-on` |
| --- | --- | --- |
| `add-priorities` | `src/priority.js`, a capability card and a decision | `[]` |
| `add-tags` | `src/tags.js` with `normalizeTag`, a capability card and a decision | `[]` |
| `add-tag-filter` | `src/tag-filter.js`, importing `normalizeTag`, and a capability card | `[add-tags]` |

- **Session:** a new attended Claude Code session in the copy, started from Orca, ran `/sf-parallel`, with the user answering the parked question, the retros and every push and merge.

## Timeline

1. **First attempt (stopped):** the orchestrator ran `wt new` for both changes, and both change runners ended `TAKEN` without any work, because a subagent may not switch into another worktree (see setup.md). The fix, Q60 to Q65, gives the runner `isolation: worktree` and a new `specfold wt claim`.
2. **Second attempt, slots:** `wt plan --ready` batched `add-priorities` and `add-tags`, and `add-tag-filter` waited for `add-tags`. Two change runners started in the background, each in a Claude Code agent worktree (`.claude/worktrees/agent-<id>`), and each claimed it with `wt claim <change>`, which renamed its branch to `feat/<change>`.
3. **`add-tags` parked:** in apply mode its runner parked on Q1 (category `internal-structure`): which spec path the capability card links before archive. The orchestrator asked the user live with `sf-questions` (answer: the delta path, repointed by `sf-sync` after archive), then resumed the runner with `answered:`.
4. **`add-priorities` done:** the verifier first found misplaced `Task:` trailers in three commits, and the one fix round rewrote only those messages, before anything was pushed. The runner ended `DONE`, verify `PASS`.
5. **Merge queue, `add-priorities`:** lock, then the runner resumed in integrate mode. The branch already sat on `origin/main`, so there was no rebase and no new verify. It archived, synced and ended `DONE`. Then push and fast-forward merge (user approved): `59fc7e6` → `1d61cac`.
6. **`add-tags` done:** the verifier found G15 (no test cited the 12 tags scenarios), and the fix round added the citations. `DONE`, verify `PASS`. `integrate list` had already shown it `ready` while its runner was still applying, so the orchestrator held it by hand until it returned (finding 3).
7. **Merge queue, `add-tags`:** rebased onto `1d61cac`. The `regenerate indexes` commit met a conflict in `knowledge/decisions/index.md`, because both changes add a decision. The runner took `main`'s version and regenerated it with `specfold index`, so it lists both decisions. Then a full re-verify: `npm test` 48 of 48, `openspec validate --all --strict` 8 of 8, change check and `specfold validate` with 0 errors, `index --check` clean, gate passed with 10 warnings and nothing blocking. Archived, synced, card repointed to `openspec/specs/tags/spec.md`, pushed and merged: `1d61cac` → `c196e14`.
8. **`add-tag-filter`, restart:** its slot opened once `add-tags` merged. The user stopped the first runner after it had merged group 1 (`6e3b7d5`). The orchestrator removed that runner's worktree and started a fresh runner with `resume: yes`. It ran `wt claim add-tag-filter --resume`, which picked up `feat/add-tag-filter` with group 1 on it. A late `FAILED` came in from the stopped runner, whose folder was gone. The fresh runner rebuilt one commit to fix its trailer, the knowledge curator wrote group 2, and it ended `DONE`, verify `PASS`.
9. **Merge queue, `add-tag-filter`:** the rebase onto `c196e14` pulled no commits and gave an identical tree, so no verifier ran. Archived, synced, checks rerun by the runner (55 of 55 tests), pushed and merged: `c196e14` → `b5c12df`.
10. **Retro:** attended, so the orchestrator asked the retro questions for each change. The answer was "nothing this time" each time, logged as three `Retro` entries.

## End state

```
$ git log --oneline --first-parent origin/main   (excerpt)
b5c12df docs(knowledge): sync add-tag-filter after archive
1341b34 chore(openspec): 📦 archive add-tag-filter
c196e14 docs(knowledge): sync add-tags after archive
2b55a7d chore(openspec): 📦 archive add-tags
1d61cac docs(knowledge): 📝 sync add-priorities
fdb1dd0 chore(openspec): 📦 archive add-priorities
59fc7e6 chore: 🔧 update the payload to let change runners claim agent worktrees
$ ls openspec/changes/archive/
2026-10-28-add-exports  2026-12-05-add-priorities  2026-12-05-add-tag-filter  2026-12-05-add-tags
$ node scripts/specfold.mjs integrate list
no changes to integrate
lock: free
```

At the end of the run, three `agent-*` worktrees were still listed, each clean and with its branch on `main`. `wt clean` kept them all: `locked, probably by a running agent`, exit 1. Claude Code locks an agent worktree for as long as it could resume the agent, and the lock was still there after the session had exited. After `git worktree unlock` on each, `wt clean` removed the three worktrees and their `feat/` branches (exit 0), and `git worktree list` showed only the main checkout. The three `Retro` entries were committed and pushed as `cc330b1`.

## Orca

Nobody watched Orca during the run. Afterwards it showed only `main`, while the three agent worktrees still existed on disk. That fits Orca's default of hiding Claude Code worktrees (an external worktree source) until they are shown in its settings.

## Findings

Fixed in this change, after this run:

1. **Locked agent worktrees (Q66).** Merged runners' worktrees stay locked, so `wt clean` never cleans up after a run. `sf-parallel` now runs `git worktree unlock` on the runner's worktree after the merge, then `wt clean`. In this run that step was done by hand.
2. **Attended runners checked the unattended permissions (Q67, Q69).** In integrate mode every runner read `permissions show --unattended` and got `deny` and `merge_method: none`. Here that changed nothing, because the orchestrator asked the user anyway, but an unattended run with this repository's settings (no `unattended` block) could not push or merge either. The runner prompt now carries `run: attended | unattended`, and attended runners check the normal profile.
3. **`ready` while still applying (Q68).** `integrate list` reports a change `ready` once its branch has every task ticked, which can happen before its runner has verified it. `sf-parallel` now takes only a `ready` change whose runner returned `DONE` in apply mode.

Not fixed here:

4. **Misplaced `Task:` trailers.** Implementers placed the trailer wrongly in all three changes. Fix rounds rewrote the commit messages before any push, and one gate warning was left (`592b760` in `add-tags`).
5. **`rebased: no` after a rebase that did something.** `add-tag-filter`'s rebase pulled no commits but flattened group 1's merge commit, and the runner reported `rebased: no`. The field means "pulled commits", which is what decides a new verify, so the report was correct but reads oddly.
6. **A skipped sync step.** `add-priorities`' sync left out the fulfilled-commitments step. Harmless here, since no change delivers a commitment.
7. **Pushes in the copy used `--no-verify`.** The plan-only pushes and the setup commits failed the copy's pre-push gate with G15 (backlog `g15-blocks-plan-only-prs`), so with the user's approval they bypassed it, and the closing retro commit was pushed the same way. The run session's report does not say whether its own pushes of the change branches and `main` passed the gate.

## Done when, checked

- The three changes are archived on `main` in queue order: `add-priorities`, `add-tags`, `add-tag-filter`.
- Two ran in parallel, and the dependent one started only after its dependency merged.
- One change was rebased with a conflict in a regenerated file and was verified again.
- Everything was cleaned up (after the manual unlock of finding 1): only the main checkout is left, and `integrate list` prints `no changes to integrate` and `lock: free`.
