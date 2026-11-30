# Tasks

## 1. Autonomy frame and settings

```yaml
files: [tools/specfold/src/autonomy/frame.ts, tools/specfold/src/autonomy/local.ts, tools/specfold/src/autonomy/brief.ts, tools/specfold/src/autonomy/effective.ts, tools/specfold/src/repo.ts, tools/specfold/test/autonomy-frame.test.ts, tools/specfold/test/doctor-checks.test.ts, tools/specfold/test/repo.test.ts, tools/specfold/test/change-knowledge.test.ts]
depends: []
scenarios: [specfold-autonomy#balanced-defaults, specfold-autonomy#broad-defaults, specfold-autonomy#floor-category-in-decide, specfold-autonomy#unknown-category-id, specfold-autonomy#category-in-both-lists, specfold-autonomy#unknown-level, specfold-autonomy#settings-list-overrides-the-level, specfold-autonomy#brief-overrides-the-settings, specfold-autonomy#stricter-personal-level, specfold-autonomy#brief-without-the-section, specfold-doctor#autonomy-setting-error]
agent: implementer
```

- [x] 1.1 Add `autonomy/frame.ts` with the categories, levels, hard floor, `parseAutonomy` and `resolveFrame`, and parse `autonomy` in `loadConfig`
  - Done when: `npx vitest run test/autonomy-frame.test.ts` covers specfold-autonomy#balanced-defaults, specfold-autonomy#broad-defaults, specfold-autonomy#floor-category-in-decide, specfold-autonomy#unknown-category-id, specfold-autonomy#category-in-both-lists, specfold-autonomy#unknown-level and specfold-autonomy#settings-list-overrides-the-level
- [x] 1.2 Add `autonomy/local.ts` for the stricter-only personal override, `autonomy/brief.ts` for the brief's section and `autonomy/effective.ts` combining them with `specfold.yaml`
  - Done when: `npx vitest run test/autonomy-frame.test.ts` covers specfold-autonomy#brief-overrides-the-settings, specfold-autonomy#stricter-personal-level and specfold-autonomy#brief-without-the-section
- [x] 1.3 Cover the autonomy error in doctor D2
  - Done when: `npx vitest run test/doctor-checks.test.ts` covers specfold-doctor#autonomy-setting-error

## 2. Autonomy command

```yaml
files: [tools/specfold/src/autonomy/command.ts, tools/specfold/src/commands.ts, tools/specfold/test/autonomy-command.test.ts]
depends: [1]
scenarios: [specfold-autonomy#no-autonomy-block, specfold-autonomy#personal-override-loosens, specfold-autonomy#show-as-json, specfold-autonomy#show-for-an-unknown-change, specfold-autonomy#comments-kept, specfold-autonomy#block-appended, specfold-autonomy#unknown-level-refused]
agent: implementer
```

- [x] 2.1 Add `specfold autonomy show [<change>] [--json]`
  - Done when: `npx vitest run test/autonomy-command.test.ts` covers specfold-autonomy#no-autonomy-block, specfold-autonomy#personal-override-loosens, specfold-autonomy#show-as-json and specfold-autonomy#show-for-an-unknown-change
- [x] 2.2 Add `specfold autonomy set <level>`, editing `specfold.yaml` with `Splice`
  - Done when: `npx vitest run test/autonomy-command.test.ts` covers specfold-autonomy#comments-kept, specfold-autonomy#block-appended and specfold-autonomy#unknown-level-refused

## 3. Latitude and ready rules in change check

```yaml
files: [tools/specfold/src/change/brief.ts, tools/specfold/src/change/command.ts, tools/specfold/src/change/ready.ts, tools/specfold/src/gate/openspec.ts, tools/specfold/test/change-brief.test.ts, tools/specfold/test/change-ready.test.ts, tools/specfold/test/change-check.test.ts, tools/specfold/test/gate-helpers.ts]
depends: [1]
scenarios: [specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#floor-category-delegated-in-a-brief, specfold-change-check#unknown-id-in-a-brief, specfold-change-check#ready-change, specfold-change-check#each-missing-criterion-reported, specfold-change-check#strict-validation-fails, specfold-change-check#prose-only-done-criterion, specfold-change-check#scenario-id-as-done-criterion, specfold-change-check#unknown-dependency, specfold-change-check#archived-dependency, specfold-change-check#base-not-in-history, specfold-change-check#loosening-personal-override, specfold-change-check#marking-a-ready-change, specfold-change-check#marking-a-change-that-is-not-ready]
agent: implementer
```

- [x] 3.1 Add rule B5 to `checkBrief`
  - Done when: `npx vitest run test/change-brief.test.ts` covers specfold-change-check#floor-category-delegated-in-a-brief and specfold-change-check#unknown-id-in-a-brief
- [x] 3.2 Add `change/ready.ts` with R1-R5, and let `openspecValidate` take one change
  - Done when: `npx vitest run test/change-ready.test.ts` covers specfold-change-check#strict-validation-fails, specfold-change-check#prose-only-done-criterion, specfold-change-check#scenario-id-as-done-criterion, specfold-change-check#unknown-dependency, specfold-change-check#archived-dependency, specfold-change-check#base-not-in-history and specfold-change-check#loosening-personal-override
- [x] 3.3 Add `--ready`, `--mark` and `--by` to `specfold change check`
  - Done when: `npx vitest run test/change-check.test.ts test/change-ready.test.ts` covers specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#ready-change, specfold-change-check#each-missing-criterion-reported, specfold-change-check#marking-a-ready-change and specfold-change-check#marking-a-change-that-is-not-ready

## 4. Change states in status

```yaml
files: [tools/specfold/src/tasks/progress-command.ts, tools/specfold/test/tasks-progress.test.ts, tools/specfold/test/status-states.test.ts]
depends: [3]
scenarios: [specfold-tasks#progress-per-group, specfold-tasks#ready-with-a-change, specfold-tasks#states-per-change, specfold-tasks#marked-change-that-fails, specfold-tasks#dependencies-first]
agent: implementer
```

- [ ] 4.1 Show a state per change in `specfold status`
  - Done when: `npx vitest run test/status-states.test.ts test/tasks-progress.test.ts` covers specfold-tasks#progress-per-group, specfold-tasks#states-per-change and specfold-tasks#marked-change-that-fails
- [ ] 4.2 Add `specfold status --ready`, dependencies first
  - Done when: `npx vitest run test/status-states.test.ts` covers specfold-tasks#ready-with-a-change and specfold-tasks#dependencies-first

## 5. Gate rules

```yaml
files: [tools/specfold/src/gate/rules.ts, tools/specfold/test/gate-g20.test.ts, tools/specfold/test/gate-rules.test.ts]
depends: [3]
scenarios: [specfold-gate#unconfirmed-brief, specfold-gate#latitude-error-warns, specfold-gate#marked-change-no-longer-ready, specfold-gate#unmarked-change-ignored]
agent: implementer
```

- [ ] 5.1 Report `B5` errors as `G13` warnings
  - Done when: `npx vitest run test/gate-rules.test.ts` covers specfold-gate#unconfirmed-brief and specfold-gate#latitude-error-warns
- [ ] 5.2 Add rule G20 for touched changes marked ready
  - Done when: `npx vitest run test/gate-g20.test.ts` covers specfold-gate#marked-change-no-longer-ready and specfold-gate#unmarked-change-ignored

## 6. Template, schema and skills

```yaml
files: [template/specfold.yaml, template/openspec/schemas/specfold/**, openspec/schemas/specfold/**, template/.agents/skills/sf-interview/**, .agents/skills/sf-interview/**, template/.agents/skills/sf-plan/**, .agents/skills/sf-plan/**, template/.claude/agents/planner.md, .claude/agents/planner.md, tools/specfold/test/schema.test.ts]
depends: []
scenarios: [specfold-schema#brief-rendered-for-a-new-change, specfold-schema#latitude-section-in-the-template]
agent: implementer
```

- [x] 6.1 Add the `autonomy` block to `template/specfold.yaml`, `level: off` with the other keys commented
  - Done when: `npx vitest run test/template-manifest.test.ts test/repo.test.ts` passes
- [x] 6.2 Add the `Agent latitude` section and the frame question to the brief template and instruction, in both schema copies
  - Done when: `npx vitest run test/schema.test.ts` covers specfold-schema#brief-rendered-for-a-new-change and specfold-schema#latitude-section-in-the-template
- [x] 6.3 Make `sf-interview`, `sf-plan` and the `planner` role ask once about deviating from the frame and show `specfold autonomy show <change>` in the plan
  - Done when: `node scripts/check-skills.mjs .agents/skills template/.agents/skills` reports 0 problems and `diff -r template/.agents/skills/sf-interview .agents/skills/sf-interview` is empty

## 7. Bundle and docs

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md]
depends: [1, 2, 3, 4, 5, 6]
scenarios: []
agent: implementer
```

- [ ] 7.1 Rebuild the bundle into both copies, refresh the template manifest and regenerate the command reference
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [ ] 7.2 Run every step of `.github/workflows/cli.yml` locally, each in its working directory
  - Done when: every step exits 0, including `node scripts/specfold.mjs gate --base origin/main --local`

## 8. Knowledge

```yaml
files: [knowledge/**]
depends: [7]
scenarios: []
agent: knowledge-curator
```

- [ ] 8.1 Write the concepts listed in knowledge.md, and add the backlog items with `specfold backlog add --origin human`
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-agent-latitude-and-ready` reports no K-rule errors
- [ ] 8.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## Workflow follow-up

- Archive the change, then run `specfold sync add-agent-latitude-and-ready`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
