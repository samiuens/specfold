---
name: sf-plan
description: Plan a change end to end in tools without a planner agent. Run the sf-interview skill until the brief is confirmed, decide the change boundaries, write the OpenSpec artifacts, and show the task breakdown for approval.
---

# sf-plan

The planner role for tools that cannot load `.claude/agents/planner.md`. Claude Code users start `claude --agent planner --permission-mode plan` instead. The steps are the same.

## Steps

1. Check the queue: run `node scripts/specfold.mjs status --ready --json`. When `queue.hint` is `high`, tell the user that `queue.ready` changes are ready, at or above `queue.high`, so the queue may not need more plans, and continue. This warning never stops the planning.
2. Run the `sf-interview` skill until the user has approved the plan and `brief.md` is written. It asks once whether the change deviates from the repository's autonomy frame and shows the effective frame (`node scripts/specfold.mjs autonomy show <change>`). The user states their login for `confirmed_by` when approving; never take it from earlier files.
3. Decide the change boundaries: one change per capability where possible; split when parts can ship independently. Ask if unsure.
4. For each change, write the artifacts in order with `openspec instructions <artifact> --change <name>`: proposal, specs, design (only if needed), knowledge, tasks. Follow each instruction and the `rules` in `openspec/config.yaml`. Declare `x-depends-on: [<change>]` in the change's `.openspec.yaml` (`[]` when none).
5. Check: `node scripts/specfold.mjs change check <name>` and `openspec validate <name> --strict` must report no errors.
6. Run the review in "Review with the plan critic", so the user approves a reviewed breakdown.
7. Show the execution plan for approval:
   - the task groups;
   - which files each group owns;
   - the dependency order;
   - which groups could run in parallel.

   Wait for an explicit approval. Changes requested here go back into `tasks.md`, and you ask again.
8. Only after the user approved the plan: run `node scripts/specfold.mjs change check <name> --ready`, fix what it reports, then mark the change with `--ready --mark`.
9. Offer a plan PR (see below).

## Review with the plan critic

1. Run `node scripts/specfold.mjs status --ready --json`. When `planCritic` is false, skip the review and say in your report that `plan_critic` is off.
2. Start the critic with the change name where the tool can start a subagent from a role: in omp a task with agent `plan-critic`, in Claude Code the `Agent` tool with `plan-critic`. Otherwise read `.claude/agents/plan-critic.md` and run its review and dry run in this session, and say so when you show the execution plan.
3. On `PASS`, go on. On `FINDINGS`: apply every `fix` yourself. Ask every `decision` with the tool's native question UI as in the interview (one decision per question, recommended option first, never a timeout as consent) and record the answer as a new row of the brief's Decisions table (the next `Q<n>`, source `user`). When the user lets agents decide, add the finding's `category` to `decide:` under the brief's `Agent latitude` instead; `scope`, `foreign-files`, `security`, `secrets` and `permissions` are never delegated and need an answer. Revise the artifacts the answers change, and run the artifact checks again.
4. Start the critic again on the revised artifacts. At most 2 rounds in total: when the second round still returns findings, show them to the user and ask once whether to mark the change ready as it stands or to revise it as they say, without a third round. Mark the change ready only on the first answer; after a revision, run the artifact checks again before marking.

## Offer a plan PR

A plan joins the queue of unattended runs (`sf-run`) when its plan PR merges into the default branch.

1. Ask the user once whether to push the branch `plan/<change>` and open a PR for it, naming both actions.
2. On yes: when HEAD is not `plan/<change>`, run `git switch plan/<change>` if that branch exists locally or as `origin/plan/<change>`, else `git switch -c plan/<change>`. Commit `openspec/changes/<change>/` following the repository's commit convention.
3. Run `git push -u origin plan/<change>` and then `gh pr create --base <default> --head plan/<change>`, each only when its level (`push`, `open-pr`) under `permissions` in `specfold.yaml` is not `deny`. The user's yes to the offer answers an `ask` level. With `deny`, report that the branch stays local.

## Refresh a stale change

Run this when `node scripts/specfold.mjs status` shows a change as `needs-refresh`, or when the user asks to refresh one. Merges on the default branch since the change's `x-base` touched what it plans.

1. When a branch `plan/<change>` exists locally or as `origin/plan/<change>`, switch to it with `git switch plan/<change>`; the refresh runs on that branch. It is an unattended run's park only when its `questions.md` holds an open question: when `node scripts/specfold.mjs questions list <change>` then lists one, answer it with the `sf-questions` skill before the refresh.
2. Fetch: `git fetch origin`. The CLI never fetches, so without it the check misses recent merges.
3. Run `node scripts/specfold.mjs change check <name> --ready --json` and show the user each `R7` path with the commits that touched it (`git show --stat <sha>` for each).
4. Review the artifacts each path affects: the group that owns it in `tasks.md`, the delta spec against the changed main spec, the `knowledge.md` op against the changed concept. Draft the revisions; a path may need none.
5. Present the revisions and wait for an explicit approval. Changes requested here go back into the draft, and you ask again.
6. Merge the default branch the `R7` findings name into the change's branch: `git merge <default>` (for example `git merge origin/main`). On a conflict, stop and ask the user how to resolve it.
7. Apply the approved revisions, then run `node scripts/specfold.mjs change check <name>` and `openspec validate <name> --strict` and fix every error.
8. Run the review in "Review with the plan critic" on the revised artifacts.
9. Re-mark the change: `node scripts/specfold.mjs change check <name> --ready --mark --refresh`. It rewrites `x-base` to the new merge base and `x-ready` to you and the current time. When it refuses because the merge base has not moved, the merge in step 6 is missing.
10. Offer a plan PR (see above).

## Rules

- Write only under `openspec/changes/` while planning. Code changes start with apply. The one exception is the merge of the default branch while refreshing a stale change.
- Never guess past an open decision: ask, record the answer in `brief.md`, then continue.
