# Tasks

## 1. Assumption and question files

```yaml
files: [tools/specfold/src/questions/files.ts, tools/specfold/test/questions-files.test.ts]
depends: []
scenarios: []
agent: implementer
```

- [x] 1.1 Add `questions/files.ts` with the `Assumption` and `Question` types, `readAssumptions` and `readQuestions` returning entries and problems with line numbers, `renderEntry` and `appendEntry`
  - Done when: `npx vitest run test/questions-files.test.ts` covers a round trip of both files, a gap in ids, a section without a `yaml` block, a missing key, an unknown category and `assumptions` allowed only in `questions.md`
- [x] 1.2 Add `openQuestions(config, change)` and the update of one question's block with `answer` and `answered_at`, leaving the other sections byte-identical
  - Done when: `npx vitest run test/questions-files.test.ts` covers open, answered and malformed files and an unchanged neighbouring section

## 2. Assumptions command

```yaml
files: [tools/specfold/src/questions/assumptions-command.ts, tools/specfold/src/commands.ts, tools/specfold/test/assumptions-command.test.ts]
depends: [1]
scenarios: [specfold-questions#first-assumption-written, specfold-questions#decided-assumption-logged, specfold-questions#unknown-category-in-an-assumption, specfold-questions#parked-category-refused, specfold-questions#ask-category-refused, specfold-questions#limit-reached, specfold-questions#review-question-already-open, specfold-questions#count-restarts-after-the-review, specfold-questions#assumptions-as-json, specfold-questions#pr-section-with-assumptions, specfold-questions#pr-section-without-assumptions]
agent: implementer
```

- [x] 2.1 Add `specfold assumptions add`, enforcing the change's effective frame and refusing multi-line texts
  - Done when: `npx vitest run test/assumptions-command.test.ts` covers specfold-questions#first-assumption-written, specfold-questions#decided-assumption-logged, specfold-questions#unknown-category-in-an-assumption, specfold-questions#parked-category-refused and specfold-questions#ask-category-refused
- [x] 2.2 Refuse assumptions past `max_assumptions` and add the review question with `covers`
  - Done when: `npx vitest run test/assumptions-command.test.ts` covers specfold-questions#limit-reached, specfold-questions#review-question-already-open and specfold-questions#count-restarts-after-the-review
- [x] 2.3 Add `specfold assumptions list` with `--json` and `--markdown`
  - Done when: `npx vitest run test/assumptions-command.test.ts` covers specfold-questions#assumptions-as-json, specfold-questions#pr-section-with-assumptions and specfold-questions#pr-section-without-assumptions

## 3. Questions command

```yaml
files: [tools/specfold/src/questions/questions-command.ts, tools/specfold/src/questions/brief-row.ts, tools/specfold/src/commands.ts, tools/specfold/src/upgrade/skew.ts, tools/specfold/test/questions-command.test.ts, tools/specfold/test/upgrade-skew.test.ts]
depends: [2]
scenarios: [specfold-questions#open-question-written, specfold-questions#gap-in-question-ids, specfold-questions#question-parks-the-change, specfold-questions#reserved-category-refused, specfold-questions#recommendation-outside-the-options, specfold-questions#parking-writes-no-marker, specfold-questions#inbox-across-changes, specfold-questions#answered-questions-left-out, specfold-questions#malformed-file-in-the-inbox, specfold-questions#pipe-in-an-answer, specfold-questions#answer-un-parks-the-change, specfold-questions#question-answered-twice, specfold-questions#unknown-question-id]
agent: implementer
```

- [x] 3.1 Add `specfold questions add`
  - Done when: `npx vitest run test/questions-command.test.ts` covers specfold-questions#open-question-written, specfold-questions#gap-in-question-ids, specfold-questions#question-parks-the-change, specfold-questions#reserved-category-refused, specfold-questions#recommendation-outside-the-options and specfold-questions#parking-writes-no-marker
- [x] 3.2 Add `specfold questions list [<change>] [--json]`
  - Done when: `npx vitest run test/questions-command.test.ts` covers specfold-questions#inbox-across-changes, specfold-questions#answered-questions-left-out and specfold-questions#malformed-file-in-the-inbox
- [x] 3.3 Add `questions/brief-row.ts` and `specfold questions answer`, adding the brief's Decisions row
  - Done when: `npx vitest run test/questions-command.test.ts` covers specfold-questions#pipe-in-an-answer, specfold-questions#answer-un-parks-the-change, specfold-questions#question-answered-twice and specfold-questions#unknown-question-id, with the answered brief passing B4
- [x] 3.4 Add `assumptions add`, `questions add`, `questions answer`, `autonomy set` and `change check` with `--mark` to the write commands in `upgrade/skew.ts`, so the version-skew guard refuses them while `assumptions list`, `questions list`, `autonomy show` and `change check` without `--mark` keep working
  - Done when: `npx vitest run test/upgrade-skew.test.ts` covers the five writes refused (`change check <change> --ready --mark` among them) and `assumptions list`, `questions list`, `autonomy show` and `change check <change> --ready` allowed under a newer manifest

## 4. Ready rule R6

```yaml
files: [tools/specfold/src/change/ready.ts, tools/specfold/src/change/command.ts, tools/specfold/test/change-ready.test.ts, tools/specfold/test/change-check.test.ts]
depends: [1]
scenarios: [specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#ready-change, specfold-change-check#each-missing-criterion-reported, specfold-change-check#open-question-blocks-ready, specfold-change-check#answered-questions-pass]
agent: implementer
```

- [x] 4.1 Add rule R6 to `checkReady`
  - Done when: `npx vitest run test/change-ready.test.ts` covers specfold-change-check#open-question-blocks-ready and specfold-change-check#answered-questions-pass
- [x] 4.2 Name R1-R6 in `checkChangeReady` and the `change` command
  - Done when: `npx vitest run test/change-check.test.ts test/change-ready.test.ts` covers specfold-change-check#clean-change, specfold-change-check#unknown-change, specfold-change-check#mark-without-ready, specfold-change-check#ready-change and specfold-change-check#each-missing-criterion-reported

## 5. Parked state in status

```yaml
files: [tools/specfold/src/tasks/progress-command.ts, tools/specfold/test/status-states.test.ts]
depends: [1]
scenarios: [specfold-tasks#states-per-change, specfold-tasks#marked-change-that-fails, specfold-tasks#parked-before-in-progress, specfold-tasks#parked-change-with-two-questions, specfold-tasks#malformed-questions-file]
agent: implementer
```

- [x] 5.1 Give parked changes the state `parked` ahead of every other state, without running their ready check
  - Done when: `npx vitest run test/status-states.test.ts` covers specfold-tasks#states-per-change, specfold-tasks#marked-change-that-fails and specfold-tasks#parked-before-in-progress
- [x] 5.2 Show the open questions of a parked change, `openQuestions` in JSON and the note for a malformed file
  - Done when: `npx vitest run test/status-states.test.ts` covers specfold-tasks#parked-change-with-two-questions and specfold-tasks#malformed-questions-file

## 6. Gate rule G21

```yaml
files: [tools/specfold/src/gate/rules.ts, tools/specfold/test/gate-g21.test.ts]
depends: [1]
scenarios: [specfold-gate#parked-change-warns, specfold-gate#malformed-assumption-log-warns, specfold-gate#answered-questions-quiet]
agent: implementer
```

- [x] 6.1 Add rule G21 and list it among the OpenSpec rules
  - Done when: `npx vitest run test/gate-g21.test.ts` covers specfold-gate#parked-change-warns, specfold-gate#malformed-assumption-log-warns and specfold-gate#answered-questions-quiet

## 7. Skills, roles and rule texts

```yaml
files: [.agents/skills/sf-apply/**, template/.agents/skills/sf-apply/**, .agents/skills/sf-questions/**, template/.agents/skills/sf-questions/**, .claude/skills/sf-questions, template/.claude/skills/sf-questions, .claude/agents/implementer.md, template/.claude/agents/implementer.md, .omp/agents/implementer.md, AGENTS.md, template/AGENTS.md, openspec/config.yaml, template/openspec/config.yaml, .github/pull_request_template.md, template/.github/pull_request_template.md, template/.specfold/profiles/knowledge/AGENTS.md, template/.specfold/profiles/knowledge/.github/pull_request_template.md, template/.specfold/profiles/knowledge/leftovers.json]
depends: []
scenarios: []
agent: implementer
```

- [x] 7.1 Make the `implementer` role check `specfold autonomy show <change>`, report its assumptions in `DONE` and return `PARKED` outside the frame, in both copies, and regenerate its omp role
  - Done when: `diff template/.claude/agents/implementer.md .claude/agents/implementer.md` is empty and `node scripts/specfold.mjs agents sync --check` exits 0
- [x] 7.2 Make `sf-apply` log assumptions before merging, hold refused branches, handle `PARKED`, keep dispatching independent groups and add the `## Assumptions` PR section
  - Done when: `node scripts/check-skills.mjs .agents/skills template/.agents/skills` reports 0 problems and `diff -r template/.agents/skills/sf-apply .agents/skills/sf-apply` is empty
- [x] 7.3 Add the `sf-questions` skill in both copies and link it with `specfold agents sync` in the kit and the template
  - Done when: `node scripts/check-skills.mjs .agents/skills template/.agents/skills` reports 0 problems, `diff -r template/.agents/skills/sf-questions .agents/skills/sf-questions` is empty, and `node scripts/specfold.mjs agents sync --check` exits 0 in the kit and in `template/`
- [x] 7.4 Rewrite rule 1 of `AGENTS.md` and `template/AGENTS.md`, and the "Rather ask than assume" context line of `openspec/config.yaml` and `template/openspec/config.yaml`, for the frame
  - Done when: `node scripts/specfold.mjs stats` names none of `AGENTS.md`, `openspec/config.yaml context` and `sf-questions` as over budget
- [x] 7.5 Add the `Assumptions:` line to both PR templates
  - Done when: `diff .github/pull_request_template.md template/.github/pull_request_template.md` is empty
- [x] 7.6 Rewrite rule 1 of the knowledge profile's `AGENTS.md` for that profile and add the `Assumptions:` and `Open questions:` lines to its PR template
  - Done when: `npx vitest run test/template-profiles.test.ts` passes and `grep -n "autonomy show" template/.specfold/profiles/knowledge/AGENTS.md` prints a line
- [x] 7.7 Reword the apply rule "When a task is ambiguous, stop and ask the user instead of guessing." in `openspec/config.yaml` and `template/openspec/config.yaml` to follow the frame: check `specfold autonomy show <change>`; at level `off` stop and ask, otherwise decide and log inside the frame and park outside it
  - Done when: `npx vitest run test/template-profiles.test.ts` passes (after `npx vitest run test/template-profiles.test.ts -u` regenerates `leftovers.json` if its hash changed) and `grep -n "autonomy show" openspec/config.yaml template/openspec/config.yaml` prints the apply rule of both files

## 8. Bundle and docs

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, docs/plan.md, docs/workflow.md, tools/specfold/test/migrate-profile.test.ts, knowledge/decisions/index.md]
depends: [1, 2, 3, 4, 5, 6, 7]
scenarios: []
agent: implementer
```

- [x] 8.1 Rebuild the bundle into both copies, refresh the template manifest and regenerate the command reference
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [x] 8.2 Add G21 to the gate table in `docs/plan.md` and describe parking and the question inbox in `docs/workflow.md`
  - Done when: `grep -n G21 docs/plan.md` and `grep -n "questions list" docs/workflow.md` each print a line
- [x] 8.3 Run every step of `.github/workflows/cli.yml` locally, each in its working directory
  - Done when: every step exits 0, including `node scripts/specfold.mjs gate --base origin/main --local`

## 9. Knowledge

```yaml
files: [knowledge/**]
depends: [8]
scenarios: []
agent: knowledge-curator
```

- [ ] 9.1 Write the concepts listed in knowledge.md, including the new rule text of `/decisions/rather-ask-than-assume.md`
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-park-and-question-inbox` reports no K-rule errors
- [ ] 9.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## Workflow follow-up

- Archive the change, then run `specfold sync add-park-and-question-inbox`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
