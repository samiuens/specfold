# Tasks

## 1. Refresh setting

```yaml
files: [tools/specfold/src/repo.ts, tools/specfold/test/repo.test.ts, tools/specfold/test/change-knowledge.test.ts, specfold.yaml, template/specfold.yaml]
depends: []
scenarios: [specfold-change-check#ignore-list-that-is-not-a-list]
agent: implementer
```

- [x] 1.1 Read `refresh.ignore` in `loadConfig` as `Config.refreshIgnore` (`[]` when unset, `stringList` otherwise), and add the field to the `Config` literals of `test/repo.test.ts` and `test/change-knowledge.test.ts`
  - Done when: `npx vitest run test/repo.test.ts test/change-knowledge.test.ts` covers specfold-change-check#ignore-list-that-is-not-a-list, and `npm run check` in `tools/specfold` passes
- [x] 1.2 List both bundles, the template manifest and `docs/commands.md` under `refresh.ignore` in the kit's `specfold.yaml`, and add the commented `refresh` block with an empty `ignore` list to `template/specfold.yaml`
  - Done when: `grep -n "docs/commands.md" specfold.yaml` prints the ignore entry, `grep -n "# refresh:" template/specfold.yaml` prints a line, and `npx vitest run test/repo.test.ts test/init.test.ts` passes

## 2. Ready rule R7

```yaml
files: [tools/specfold/src/change/refresh.ts, tools/specfold/src/change/ready.ts, tools/specfold/test/change-refresh.test.ts, tools/specfold/test/change-ready.test.ts, tools/specfold/test/gate-g20.test.ts]
depends: [1]
scenarios: [specfold-change-check#ready-change, specfold-change-check#each-missing-criterion-reported, specfold-change-check#merge-touches-an-owned-file, specfold-change-check#unrelated-merge, specfold-change-check#started-change-not-checked, specfold-change-check#unmarked-change-not-checked, specfold-change-check#main-spec-of-a-modified-capability, specfold-change-check#concept-in-the-knowledge-delta, specfold-change-check#knowledge-group-glob-ignored, specfold-change-check#generated-index-ignored, specfold-change-check#dependency-task-commit-skipped, specfold-change-check#dependency-archive-commit-skipped, specfold-change-check#own-planning-commit-skipped]
agent: implementer
```

- [x] 2.1 Add `change/refresh.ts` with the applicability check (`x-ready` or the new `marking` option of `ReadyOptions`, no ticked task, a base that is a commit) and the commits of `<base>..<default>` from `localBase`, and call it last from `checkReady`
  - Done when: `npx vitest run test/change-refresh.test.ts` covers specfold-change-check#merge-touches-an-owned-file, specfold-change-check#unrelated-merge, specfold-change-check#started-change-not-checked and specfold-change-check#unmarked-change-not-checked
- [x] 2.2 Count owned globs only outside `knowledge/`, the main specs of capabilities with a delta spec and the `knowledge.md` op paths, one finding per path naming its commits and why it counts
  - Done when: `npx vitest run test/change-refresh.test.ts` covers specfold-change-check#main-spec-of-a-modified-capability, specfold-change-check#concept-in-the-knowledge-delta and specfold-change-check#knowledge-group-glob-ignored
- [x] 2.3 Skip paths matching `DEFAULT_REFRESH_IGNORE` or `config.refreshIgnore`
  - Done when: `npx vitest run test/change-refresh.test.ts` covers specfold-change-check#generated-index-ignored
- [x] 2.4 Skip the commits of the change itself and of the changes in `x-depends-on`, by `Task:` trailer or by their change folder, and for dependencies also by their archive folder
  - Done when: `npx vitest run test/change-refresh.test.ts` covers specfold-change-check#dependency-task-commit-skipped, specfold-change-check#dependency-archive-commit-skipped and specfold-change-check#own-planning-commit-skipped
- [x] 2.5 Report one R7 warning on `.openspec.yaml` when neither `origin/HEAD` nor `origin/main` exists, and name R1-R7 in `ready.ts`
  - Done when: `npx vitest run test/change-refresh.test.ts test/change-ready.test.ts` covers the warning without a default ref, specfold-change-check#ready-change and specfold-change-check#each-missing-criterion-reported
- [x] 2.6 Cover G20 reporting an R7 error of a touched marked change, without a gate code change
  - Done when: `npx vitest run test/gate-g20.test.ts` passes with a test whose `G20` warning names `R7` and the overlapping path

## 3. Refresh in change check

```yaml
files: [tools/specfold/src/change/command.ts, tools/specfold/test/change-check.test.ts, tools/specfold/src/change/ready.ts]
depends: [2]
scenarios: [specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#refresh-without-mark, specfold-change-check#json-output, specfold-change-check#clone-without-origin, specfold-change-check#refresh-after-merging-the-default-branch, specfold-change-check#refresh-without-a-new-merge-base]
agent: implementer
```

- [x] 3.1 Name R1-R7 in `checkChangeReady`, pass `marking` with `--mark`, and print ready-rule warning lines without `--json`
  - Done when: `npx vitest run test/change-check.test.ts` covers specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#json-output and specfold-change-check#clone-without-origin
- [x] 3.2 Add `--refresh` to the usage line: a usage error without `--mark`, the refusal when the merge base has not moved, else the check against the new merge base and the rewritten `x-base` and `x-ready`. In `change/ready.ts`, change only two things: add the `ReadyOptions` field `refreshing?: boolean` (when true, `opts.base` replaces a recorded `x-base` for R4 and R7) and the `base` line of `checkReady` that applies it
  - Done when: `npx vitest run test/change-check.test.ts` covers specfold-change-check#refresh-without-mark, specfold-change-check#refresh-after-merging-the-default-branch and specfold-change-check#refresh-without-a-new-merge-base

## 4. Needs-refresh state in status

```yaml
files: [tools/specfold/src/tasks/progress-command.ts, tools/specfold/test/status-states.test.ts]
depends: [2]
scenarios: [specfold-tasks#states-per-change, specfold-tasks#marked-change-that-fails, specfold-tasks#parked-before-in-progress, specfold-tasks#stale-plan-needs-refresh, specfold-tasks#parked-before-needs-refresh]
agent: implementer
```

- [x] 4.1 Give a marked, unstarted, unparked change with an `R7` error the state `needs-refresh`, after `parked`, `done` and `in-progress`, with every failing rule id in its note, and leave it out of `status --ready`
  - Done when: `npx vitest run test/status-states.test.ts` covers specfold-tasks#states-per-change, specfold-tasks#marked-change-that-fails, specfold-tasks#parked-before-in-progress, specfold-tasks#stale-plan-needs-refresh and specfold-tasks#parked-before-needs-refresh

## 5. Refresh step for planners

```yaml
files: [.agents/skills/sf-plan/**, template/.agents/skills/sf-plan/**, .claude/agents/planner.md, template/.claude/agents/planner.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 5.1 Add the section "Refresh a stale change" to `sf-plan` in both copies: fetch, show the R7 paths and commits, review the affected artifacts, get approval, merge the default branch, apply, check, and re-mark with `--refresh`
  - Done when: `node scripts/check-skills.mjs .agents/skills template/.agents/skills` reports 0 problems and `diff -r template/.agents/skills/sf-plan .agents/skills/sf-plan` is empty
- [x] 5.2 Add the section "Refreshing a stale change" to the `planner` in both copies, with `git fetch` and `git show` among its read-only commands, approval through `ExitPlanMode`, and the merge of the default branch as the one exception to its write rule
  - Done when: `diff template/.claude/agents/planner.md .claude/agents/planner.md` is empty and `node scripts/specfold.mjs agents sync --check` exits 0

## 6. Bundle and docs

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, docs/workflow.md]
depends: [1, 2, 3, 4, 5]
scenarios: []
agent: implementer
```

- [ ] 6.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [ ] 6.2 Describe R7, the state `needs-refresh` and `--refresh` in the Ready paragraph of `docs/workflow.md`
  - Done when: `grep -n "needs-refresh" docs/workflow.md` prints a line
- [ ] 6.3 Run every step of `.github/workflows/cli.yml` locally, each in its working directory
  - Done when: every step exits 0, including `node scripts/specfold.mjs gate --base origin/main --local`

## 7. Knowledge

```yaml
files: [knowledge/**]
depends: [6]
scenarios: []
agent: knowledge-curator
```

- [ ] 7.1 Write the concepts listed in knowledge.md, including the new decision `/decisions/stale-plan-by-overlap.md` with the considered options from its notes
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-refresh-check` reports no K-rule errors
- [ ] 7.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## Workflow follow-up

- Archive the change, then run `specfold sync add-refresh-check`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
