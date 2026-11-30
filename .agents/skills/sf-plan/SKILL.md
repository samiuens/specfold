---
name: sf-plan
description: Plan a change end to end in tools without a planner agent. Run the sf-interview skill until the brief is confirmed, decide the change boundaries, write the OpenSpec artifacts, and show the task breakdown for approval.
---

# sf-plan

The planner role for tools that cannot load `.claude/agents/planner.md`. Claude Code users start `claude --agent planner --permission-mode plan` instead. The steps are the same.

## Steps

1. Run the `sf-interview` skill until the user has approved the plan and `brief.md` is written. It asks once whether the change deviates from the repository's autonomy frame and shows the effective frame (`node scripts/specfold.mjs autonomy show <change>`). The user states their login for `confirmed_by` when approving; never take it from earlier files.
2. Decide the change boundaries: one change per capability where possible; split when parts can ship independently. Ask if unsure.
3. For each change, write the artifacts in order with `openspec instructions <artifact> --change <name>`: proposal, specs, design (only if needed), knowledge, tasks. Follow each instruction and the `rules` in `openspec/config.yaml`. Declare `x-depends-on: [<change>]` in the change's `.openspec.yaml` (`[]` when none).
4. Check: `node scripts/specfold.mjs change check <name>` and `openspec validate <name> --strict` must report no errors.
5. Show the execution plan for approval:
   - the task groups;
   - which files each group owns;
   - the dependency order;
   - which groups could run in parallel.

   Wait for an explicit approval. Changes requested here go back into `tasks.md`, and you ask again.
6. Only after the user approved the plan: run `node scripts/specfold.mjs change check <name> --ready`, fix what it reports, then mark the change with `--ready --mark`.

## Refresh a stale change

Run this when `node scripts/specfold.mjs status` shows a change as `needs-refresh`, or when the user asks to refresh one. Merges on the default branch since the change's `x-base` touched what it plans.

1. Fetch: `git fetch origin`. The CLI never fetches, so without it the check misses recent merges.
2. Run `node scripts/specfold.mjs change check <name> --ready --json` and show the user each `R7` path with the commits that touched it (`git show --stat <sha>` for each).
3. Review the artifacts each path affects: the group that owns it in `tasks.md`, the delta spec against the changed main spec, the `knowledge.md` op against the changed concept. Draft the revisions; a path may need none.
4. Present the revisions and wait for an explicit approval. Changes requested here go back into the draft, and you ask again.
5. Merge the default branch the `R7` findings name into the change's branch: `git merge <default>` (for example `git merge origin/main`). On a conflict, stop and ask the user how to resolve it.
6. Apply the approved revisions, then run `node scripts/specfold.mjs change check <name>` and `openspec validate <name> --strict` and fix every error.
7. Re-mark the change: `node scripts/specfold.mjs change check <name> --ready --mark --refresh`. It rewrites `x-base` to the new merge base and `x-ready` to you and the current time. When it refuses because the merge base has not moved, the merge in step 5 is missing.

## Rules

- Write only under `openspec/changes/` while planning. Code changes start with apply. The one exception is the merge of the default branch while refreshing a stale change.
- Never guess past an open decision: ask, record the answer in `brief.md`, then continue.
