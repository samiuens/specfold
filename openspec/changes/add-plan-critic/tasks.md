# Tasks

## 1. Plan critic setting

```yaml
files: [tools/specfold/src/repo.ts, tools/specfold/test/repo.test.ts, tools/specfold/test/change-knowledge.test.ts, tools/specfold/test/doctor-checks.test.ts]
depends: []
scenarios: [specfold-plan-critic#plan-critic-value-that-is-not-a-boolean, specfold-doctor#plan-critic-setting-error]
agent: implementer
```

- [x] 1.1 Add `Config.planCritic` and the `planCriticSetting` check to `repo.ts` as design.md "Setting" describes (true for a missing or null value, the message with the `JSON.stringify` value), and add `planCritic: true` to the `Config` literals of `repo.test.ts` and `change-knowledge.test.ts`
  - Done when: `npx vitest run test/repo.test.ts test/change-knowledge.test.ts` passes in `tools/specfold`, covering a missing key, `plan_critic:` with no value, `true`, `false`, and specfold-plan-critic#plan-critic-value-that-is-not-a-boolean through `specfold status`
- [x] 1.2 Cover D2 failing on a broken `plan_critic` setting, without a code change in `doctor/checks.ts`
  - Done when: `npx vitest run test/doctor-checks.test.ts` covers specfold-doctor#plan-critic-setting-error, and `npm run check` in `tools/specfold` passes

## 2. Setting in status

```yaml
files: [tools/specfold/src/tasks/progress-command.ts, tools/specfold/test/status-states.test.ts, tools/specfold/test/tasks-progress.test.ts]
depends: [1]
scenarios: [specfold-plan-critic#no-plan-critic-key, specfold-plan-critic#empty-plan-critic-value, specfold-plan-critic#critic-switched-off, specfold-plan-critic#setting-in-the-ready-list, specfold-plan-critic#setting-not-in-the-text-output]
agent: implementer
```

- [x] 2.1 Add `planCritic` to the JSON of `status` without a change and of `status --ready` as design.md "Status JSON" describes, leaving the text output and `status <change>` as they are, and add `planCritic: true` to the exact-object assertions of both test files
  - Done when: `npx vitest run test/status-states.test.ts test/tasks-progress.test.ts` covers specfold-plan-critic#no-plan-critic-key, specfold-plan-critic#empty-plan-critic-value, specfold-plan-critic#critic-switched-off, specfold-plan-critic#setting-in-the-ready-list and specfold-plan-critic#setting-not-in-the-text-output, and `npm run check` in `tools/specfold` passes

## 3. Settings comments and docs

```yaml
files: [template/specfold.yaml, specfold.yaml, docs/workflow.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 3.1 Add the commented `plan_critic` line with its comment after the commented `queue:` block of `template/specfold.yaml` and the kit's `specfold.yaml`, as design.md "Settings comments and docs" shows, setting nothing
  - Done when: `grep -n "# plan_critic: true" template/specfold.yaml specfold.yaml` prints a line for each file, and `node scripts/specfold.mjs doctor` reports D2 as ok in the kit
- [x] 3.2 Add the paragraph "The plan critic" to section "1. Plan" of `docs/workflow.md`, after the planning-interview paragraph, with the content design.md "Settings comments and docs" lists
  - Done when: `grep -n "The plan critic" docs/workflow.md` prints a line and `grep -c "plan_critic" docs/workflow.md` prints at least 1

## 4. Critic role

```yaml
files: [template/.claude/agents/plan-critic.md, .claude/agents/plan-critic.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 4.1 Write `template/.claude/agents/plan-critic.md` with the frontmatter and the body (opening, Read, Review, Dry run, Bash, Final message) of design.md "Role `plan-critic`", every command and finding kind spelled out as there
  - Done when: `grep -c "tasks packet" template/.claude/agents/plan-critic.md` prints at least 1, `grep -n "^model: sonnet" template/.claude/agents/plan-critic.md` and `grep -n "^effort: high" template/.claude/agents/plan-critic.md` each print a line, and `grep -c "implementer-decision" template/.claude/agents/plan-critic.md` prints at least 1
- [x] 4.2 Copy the role to `.claude/agents/plan-critic.md`
  - Done when: `diff template/.claude/agents/plan-critic.md .claude/agents/plan-critic.md` prints nothing

## 5. Planner and plan skill

```yaml
files: [template/.claude/agents/planner.md, .claude/agents/planner.md, template/.agents/skills/sf-plan/SKILL.md, .agents/skills/sf-plan/SKILL.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 5.1 Change `template/.claude/agents/planner.md` as design.md "Review step in the planner" describes: `Agent(plan-critic)` in `tools`, the new step after the artifact checks, the section "Reviewing with the plan critic", the new refresh step before the re-mark, and the rewritten subagent rule
  - Done when: `grep -n "Agent(plan-critic)" template/.claude/agents/planner.md` prints a line, `grep -c "Reviewing with the plan critic" template/.claude/agents/planner.md` prints at least 3, and `grep -c "no subagents yet" template/.claude/agents/planner.md` prints 0
- [x] 5.2 Change `template/.agents/skills/sf-plan/SKILL.md` as design.md "Review step in `sf-plan`" describes: the new step before the execution plan is shown, the section "Review with the plan critic" with the subagent and in-session ways, and the new refresh step before the re-mark
  - Done when: `grep -c "Review with the plan critic" template/.agents/skills/sf-plan/SKILL.md` prints at least 3, `grep -n ".claude/agents/plan-critic.md" template/.agents/skills/sf-plan/SKILL.md` prints a line, and `node scripts/check-skills.mjs template/.agents/skills` exits 0
- [x] 5.3 Copy both files to the kit's `.claude/agents/planner.md` and `.agents/skills/sf-plan/SKILL.md`
  - Done when: `diff template/.claude/agents/planner.md .claude/agents/planner.md` and `diff -r template/.agents/skills/sf-plan .agents/skills/sf-plan` print nothing, and `node scripts/check-skills.mjs .agents/skills` exits 0

## 6. Bundle, generated files and omp role

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, .omp/agents/**]
depends: [1, 2, 3, 4, 5]
scenarios: []
agent: implementer
```

- [x] 6.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, `grep -c "plan-critic.md" template/.specfold/manifest.json` prints at least 1, and `npm test` and `npm run check` in `tools/specfold` pass
- [x] 6.2 Run `node scripts/specfold.mjs agents sync` in the kit and in `template/` to generate `.omp/agents/plan-critic.md`
  - Done when: `node scripts/specfold.mjs agents sync --check` exits 0 in the kit and in `template/`, and `grep -n '@default' .omp/agents/plan-critic.md` prints a line

## 7. Knowledge

```yaml
files: [knowledge/**]
depends: [6]
scenarios: []
agent: knowledge-curator
```

- [ ] 7.1 Write the concepts listed in knowledge.md, including the new decision `/decisions/plan-critic.md` with the considered options from its notes and the promoted backlog item
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-plan-critic` reports no K-rule errors
- [ ] 7.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## 8. CI run

```yaml
files: [.github/workflows/cli.yml]
depends: [1, 2, 3, 4, 5, 6, 7]
scenarios: []
agent: implementer
```

- [ ] 8.1 Run every step of `.github/workflows/cli.yml` locally, each in its working directory, without editing the workflow
  - Done when: every step exits 0, including `node tools/specfold/upgrade-fixtures.mjs` and `node scripts/specfold.mjs gate --base origin/main --local`

## Workflow follow-up

- Archive the change, then run `specfold sync add-plan-critic`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
