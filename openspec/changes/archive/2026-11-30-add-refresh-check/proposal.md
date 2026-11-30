# Proposal

## Why

A change is marked ready against `x-base`, the merge base with the default branch at planning time ([ready is an explicit marker](/decisions/explicit-ready-marker.md)). Today nothing notices when later merges change what the plan relies on: a ready change stays `ready` in `specfold status` while the files its groups own, the main specs its deltas modify or the concepts its knowledge delta names have moved on. The next step on the unattended path after [specfold questions](/capabilities/specfold-questions.md) is to catch such a stale plan before a run picks it up, so the queue runner ([add queue runner](/backlog/add-queue-runner.md)) only takes plans that still hold. This is the promoted backlog item [add refresh check](/backlog/add-refresh-check.md); no rejected decision covers it.

## What Changes

- Ready rule R7: for a change that carries `x-ready` (or is being marked) and has no ticked task, `specfold change check <change> --ready` reports an error for every path that a commit in `x-base..<default>` changed and the plan covers: a file a task group owns outside the knowledge bundle, the main spec of a capability with a delta spec, or a concept in `knowledge.md`'s delta. Concepts count only through that delta, so the Knowledge group's `knowledge/**` does not make every merged concept a conflict. The default branch is resolved as `--mark` does (`origin/HEAD`, else `origin/main`); the CLI never fetches. Without either ref, R7 is one warning that it cannot check.
- Commits of the change itself or of a declared dependency in `x-depends-on` never count: those whose `Task:` trailer names it, or that touch its change folder (or a dependency's archive folder).
- Generated files never count: `knowledge/**/index.md` and `knowledge/log.md` by default, plus the globs of a new `refresh.ignore` list in `specfold.yaml`. The kit's own `specfold.yaml` lists both bundles, the template manifest and `docs/commands.md` there; `template/specfold.yaml` documents the key in a comment.
- `specfold status` gains the change state `needs-refresh` for a marked, unstarted change that fails R7; `status --ready` leaves it out. The gate warns through the existing rule G20, which reports every ready-rule error of a touched marked change.
- `specfold change check <change> --ready --mark --refresh` rewrites `x-base` to the current merge base and `x-ready` to the new actor and time, and refuses when the merge base has not moved, with a hint to merge the default branch first.
- The `sf-plan` skill and the `planner` role gain a refresh step: fetch, show the overlapping paths and commits, review the affected artifacts, get the user's approval, merge the default branch, then re-mark with `--refresh`.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `specfold-change-check`: ready rule R7 with its covered paths, ignore list, dependency exemption and missing-ref warning; the `refresh.ignore` setting; `--refresh` on `--ready --mark`.
- `specfold-tasks`: the change state `needs-refresh` in `specfold status`.

## Impact

- Code: new `tools/specfold/src/change/refresh.ts` (R7), `change/ready.ts`, `change/command.ts`, `tasks/progress-command.ts`, `repo.ts` (`refresh.ignore`); the bundles are rebuilt, `docs/commands.md` regenerated and the template manifest refreshed. `upgrade/skew.ts` needs no change: `--refresh` needs `--mark`, which already counts as a write.
- Gate: no new rule; G20 picks up R7 errors on its own.
- Agent layer: `sf-plan` in `.agents/skills/` and `template/.agents/skills/`, the `planner` in `.claude/agents/` and `template/.claude/agents/` (omp generates no planner role).
- Settings: `specfold.yaml` and `template/specfold.yaml`.
- Docs: `docs/workflow.md`.
- No dependency changes. Repositories without `origin/HEAD` or `origin/main` only see the R7 warning.
