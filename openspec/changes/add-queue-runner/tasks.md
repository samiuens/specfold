# Tasks

## 1. Queue settings

```yaml
files: [tools/specfold/src/repo.ts, tools/specfold/test/repo.test.ts, tools/specfold/test/change-knowledge.test.ts, tools/specfold/test/doctor-checks.test.ts]
depends: []
scenarios: [specfold-queue#low-above-high, specfold-queue#low-above-the-default-high, specfold-queue#negative-water-mark, specfold-queue#queue-that-is-not-a-mapping, specfold-doctor#queue-setting-error]
agent: implementer
```

- [x] 1.1 Add `Config.queue` and the `queueSetting` check to `repo.ts` as design.md "Settings" describes (defaults 2 and 8 for a missing or null block or key, unknown keys ignored, the three messages in their order), and add `queue: { low: 2, high: 8 }` to the `Config` literals of `repo.test.ts` and `change-knowledge.test.ts`
  - Done when: `npx vitest run test/repo.test.ts test/change-knowledge.test.ts` passes in `tools/specfold`, covering the defaults, `queue: null`, specfold-queue#low-above-high, specfold-queue#low-above-the-default-high, specfold-queue#negative-water-mark and specfold-queue#queue-that-is-not-a-mapping through `specfold status`
- [x] 1.2 Cover D2 failing on a broken `queue` setting, without a code change in `doctor/checks.ts`
  - Done when: `npx vitest run test/doctor-checks.test.ts` covers specfold-doctor#queue-setting-error, and `npm run check` in `tools/specfold` passes

## 2. Shared states and status hint

```yaml
files: [tools/specfold/src/tasks/states.ts, tools/specfold/src/tasks/progress-command.ts, tools/specfold/src/queue/hint.ts, tools/specfold/test/queue-hint.test.ts, tools/specfold/test/status-states.test.ts, tools/specfold/test/tasks-progress.test.ts]
depends: [1]
scenarios: [specfold-queue#below-the-low-mark, specfold-queue#at-the-high-mark, specfold-queue#between-the-marks, specfold-queue#low-hint-in-status, specfold-queue#empty-ready-list-with-hint, specfold-queue#queue-in-status-json, specfold-queue#no-hint-between-the-marks]
agent: implementer
```

- [x] 2.1 Move `readTasks`, `ChangeState`, `ChangeRow`, `changeRows` and `readyOrder` from `progress-command.ts` into a new exported `tasks/states.ts`, adding `refreshPaths` to each row as design.md "Shared states" describes
  - Done when: `npx vitest run test/status-states.test.ts test/tasks-progress.test.ts` passes, with a new test that a `needs-refresh` row lists its R7 paths in `refreshPaths` and every other row an empty list
- [ ] 2.2 Add `queue/hint.ts` with `QueueSummary`, `queueSummary` and `hintLine` as design.md "Water-mark hint" describes
  - Done when: `npx vitest run test/queue-hint.test.ts` covers specfold-queue#below-the-low-mark, specfold-queue#at-the-high-mark and specfold-queue#between-the-marks
- [ ] 2.3 Print the hint line last and add `queue` to the JSON of `status` without a change and of `status --ready`, leaving `status <change>` as it is, and update the exact-output assertions these tests make
  - Done when: `npx vitest run test/status-states.test.ts test/tasks-progress.test.ts` covers specfold-queue#low-hint-in-status, specfold-queue#empty-ready-list-with-hint, specfold-queue#queue-in-status-json and specfold-queue#no-hint-between-the-marks, and `npm run check` in `tools/specfold` passes

## 3. Next command and claim

```yaml
files: [tools/specfold/src/queue/claim.ts, tools/specfold/src/queue/next.ts, tools/specfold/src/queue/command.ts, tools/specfold/src/commands.ts, tools/specfold/src/upgrade/skew.ts, tools/specfold/test/queue-claim.test.ts, tools/specfold/test/queue-next.test.ts, tools/specfold/test/upgrade-skew.test.ts]
depends: [2]
scenarios: [specfold-queue#no-queue-block, specfold-queue#empty-queue, specfold-queue#claim-and-release-together, specfold-queue#claim-resumes-first, specfold-queue#stale-plan-parked-before-a-run, specfold-queue#unarchived-dependency-waits, specfold-queue#archived-dependency, specfold-queue#run-branch-exists, specfold-queue#remote-run-branch-exists, specfold-queue#refresh-branch-exists, specfold-queue#run-as-text, specfold-queue#run-as-json, specfold-queue#park-names-the-r7-paths, specfold-queue#resume-names-the-claim, specfold-queue#ready-change-waiting-for-a-dependency, specfold-queue#claim-a-run, specfold-queue#claim-while-claimed, specfold-queue#nothing-to-claim, specfold-queue#release-a-claim, specfold-queue#nothing-to-release, specfold-queue#broken-claim-file, specfold-queue#old-cli-refuses-to-claim]
agent: implementer
```

- [ ] 3.1 Add `queue/claim.ts` with `RUN_FILE`, `readClaim`, `writeClaim` and `releaseClaim`: the file format, the malformed-claim message and the release outcomes of design.md "Claim file"
  - Done when: `npx vitest run test/queue-claim.test.ts` covers a valid claim, a missing file, invalid JSON, `{"change": 3}`, writing into a repository without `.specfold/`, and releasing a valid, a malformed and a missing claim
- [ ] 3.2 Add `queue/next.ts` with `pickNext` and `takenBranch`: the order, branch skips and reasons of design.md "The pick"
  - Done when: `npx vitest run test/queue-next.test.ts` covers specfold-queue#claim-resumes-first, specfold-queue#stale-plan-parked-before-a-run, specfold-queue#unarchived-dependency-waits, specfold-queue#archived-dependency, specfold-queue#run-branch-exists, specfold-queue#remote-run-branch-exists, specfold-queue#refresh-branch-exists, specfold-queue#park-names-the-r7-paths, specfold-queue#resume-names-the-claim and specfold-queue#ready-change-waiting-for-a-dependency
- [ ] 3.3 Register `next` in `queue/command.ts` and import it in `commands.ts`, with the summary, usage line, usage errors, text and JSON output, `--claim` and `--release` of design.md "Command"
  - Done when: `npx vitest run test/queue-next.test.ts test/queue-claim.test.ts` covers specfold-queue#no-queue-block, specfold-queue#empty-queue, specfold-queue#claim-and-release-together, specfold-queue#run-as-text, specfold-queue#run-as-json, specfold-queue#claim-a-run, specfold-queue#claim-while-claimed, specfold-queue#nothing-to-claim, specfold-queue#release-a-claim, specfold-queue#nothing-to-release and specfold-queue#broken-claim-file through the CLI
- [ ] 3.4 Count `next --claim` and `next --release` as writes in `upgrade/skew.ts`
  - Done when: `npx vitest run test/upgrade-skew.test.ts` covers specfold-queue#old-cli-refuses-to-claim and `writes("next", [], {})` being false, and `npm run check` in `tools/specfold` passes

## 4. Knowledge profile

```yaml
files: [tools/specfold/src/profile.ts, tools/specfold/test/profile-setting.test.ts]
depends: []
scenarios: [specfold-profile#runner-skill-left-out]
agent: implementer
```

- [x] 4.1 Add `.agents/skills/sf-run/` to `KNOWLEDGE_EXCLUDED` in `profile.ts` and `.agents/skills/sf-run/SKILL.md` to the path list of `profile-setting.test.ts`
  - Done when: `npx vitest run test/profile-setting.test.ts` covers specfold-profile#runner-skill-left-out, and `npm run check` in `tools/specfold` passes

## 5. Settings comments, ignores and docs

```yaml
files: [template/specfold.yaml, specfold.yaml, template/.gitignore, .gitignore, docs/workflow.md, tools/specfold/test/queue-template.test.ts]
depends: []
scenarios: [specfold-queue#template-ignores-the-claim]
agent: implementer
```

- [x] 5.1 Add the `.specfold/run.json` entry with its comment to `template/.gitignore` and the kit's `.gitignore`, after the `.specfold/local-state.json` entry, as design.md "Ignore and settings files" shows
  - Done when: `npx vitest run test/queue-template.test.ts` covers specfold-queue#template-ignores-the-claim, and `git check-ignore .specfold/run.json` prints the path in the kit
- [x] 5.2 Add the commented `queue:` block after the `refresh` block of `template/specfold.yaml` and the kit's `specfold.yaml`, setting nothing
  - Done when: `grep -n "# queue:" template/specfold.yaml specfold.yaml` prints a line for each file, and `npx vitest run test/repo.test.ts test/permissions-template.test.ts` passes in `tools/specfold`
- [x] 5.3 Add the section "Unattended runs" before "Working in parallel" in `docs/workflow.md`, with the content design.md "Docs and generated files" lists
  - Done when: `grep -n "## Unattended runs" docs/workflow.md` prints a line

## 6. Runner skill

```yaml
files: [template/.agents/skills/sf-run/**, .agents/skills/sf-run/**]
depends: []
scenarios: []
agent: implementer
```

- [x] 6.1 Write `template/.agents/skills/sf-run/SKILL.md` with the frontmatter and the sections Start, Unattended rules, Loop, Park a stale plan, Run, Park, Resume, Report and Rules of design.md "`sf-run` skill", every command spelled out as there
  - Done when: `node scripts/check-skills.mjs template/.agents/skills` exits 0, and `grep -c "next --release" template/.agents/skills/sf-run/SKILL.md` and `grep -c "rebaseMergeAllowed" template/.agents/skills/sf-run/SKILL.md` each print at least 1
- [x] 6.2 Copy the skill to `.agents/skills/sf-run/`
  - Done when: `diff -r template/.agents/skills/sf-run .agents/skills/sf-run` prints nothing and `node scripts/check-skills.mjs .agents/skills` exits 0

## 7. Plan skill and planner

```yaml
files: [template/.agents/skills/sf-plan/SKILL.md, .agents/skills/sf-plan/SKILL.md, template/.claude/agents/planner.md, .claude/agents/planner.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 7.1 Add to `template/.agents/skills/sf-plan/SKILL.md` the high-water warning step, the plan-PR offer after marking, the first refresh step for a `plan/<change>` branch and the plan-PR offer at the end of the refresh, as design.md "`sf-plan` and `planner`" describes
  - Done when: `grep -c "plan/<change>" template/.agents/skills/sf-plan/SKILL.md` prints at least 3 and `grep -n "queue.hint" template/.agents/skills/sf-plan/SKILL.md` prints a line
- [x] 7.2 Make the same additions to `template/.claude/agents/planner.md`, and name `sf-run` as the second way on in its report steps
  - Done when: `grep -c "plan/<change>" template/.claude/agents/planner.md` prints at least 3 and `grep -n "sf-run" template/.claude/agents/planner.md` prints a line
- [x] 7.3 Copy both files to the kit's `.agents/skills/sf-plan/SKILL.md` and `.claude/agents/planner.md`
  - Done when: `diff -r template/.agents/skills/sf-plan .agents/skills/sf-plan` and `diff -r template/.claude/agents .claude/agents` print nothing
- [x] 7.4 Reorder the parked-plan refresh of `template/.claude/agents/planner.md` and the kit's `.claude/agents/planner.md` as design.md "Refresh of a parked stale plan" describes for the planner: read the question with `git show` and ask it in plan mode, then after `ExitPlanMode` switch to `plan/<change>` and record the answer with `sf-questions` before merging the default branch
  - Done when: `grep -n "git show plan/<change>:" template/.claude/agents/planner.md` prints a line, and `diff -r template/.claude/agents .claude/agents` prints nothing

## 8. Bundle, generated files and skill links

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, .claude/skills/**, template/.claude/skills/**, .omp/agents/**]
depends: [1, 2, 3, 4, 5, 6, 7]
scenarios: []
agent: implementer
```

- [ ] 8.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [ ] 8.2 Run `node scripts/specfold.mjs agents sync` in the kit and in `template/` to link `sf-run`, leaving `.omp/agents/` unchanged
  - Done when: `node scripts/specfold.mjs agents sync --check` exits 0 in the kit and in `template/`, `git status --porcelain .omp/agents` prints nothing, and `node scripts/specfold.mjs stats` lists `skill sf-run` at 60 tokens or fewer

## 9. Knowledge

```yaml
files: [knowledge/**]
depends: [8]
scenarios: []
agent: knowledge-curator
```

- [ ] 9.1 Write the concepts listed in knowledge.md, including the new decision `/decisions/queue-runner.md` with the considered options from its notes
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-queue-runner` reports no K-rule errors
- [ ] 9.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## 10. CI run

```yaml
files: [.github/workflows/cli.yml]
depends: [1, 2, 3, 4, 5, 6, 7, 8, 9]
scenarios: []
agent: implementer
```

- [ ] 10.1 Run every step of `.github/workflows/cli.yml` locally, each in its working directory, without editing the workflow
  - Done when: every step exits 0, including `node tools/specfold/upgrade-fixtures.mjs` and `node scripts/specfold.mjs gate --base origin/main --local`

## Workflow follow-up

- Archive the change, then run `specfold sync add-queue-runner`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
