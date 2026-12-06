# Tasks

## 1. Questions

```yaml
files: [tools/specfold/src/tasks/command.ts, tools/specfold/src/questions/assumptions-command.ts, tools/specfold/src/questions/questions-command.ts, tools/specfold/test/assumptions-command.test.ts, tools/specfold/test/questions-command.test.ts]
depends: []
scenarios: [specfold-questions#assumptions-after-the-archive, specfold-questions#questions-of-an-archived-change, specfold-questions#no-writing-into-the-archive, specfold-questions#archived-twice]
agent: implementer
```

- [x] 1.1 `assumptions list` and `questions list <change>` fall back to the single archived folder of the change; writers still need an active one (#120)
  - Done when: from `tools/specfold`, `npx vitest run test/assumptions-command.test.ts test/questions-command.test.ts` passes with tests tagged `spec: specfold-questions#assumptions-after-the-archive`, `#questions-of-an-archived-change`, `#no-writing-into-the-archive` and `#archived-twice`

## 2. Change check

```yaml
files: [tools/specfold/src/change/ready.ts, tools/specfold/test/change-ready.test.ts, tools/specfold/test/change-check.test.ts, tools/specfold/test/change-refresh.test.ts]
depends: []
scenarios: [specfold-change-check#marker-readable-by-yaml-1-1-parsers, specfold-change-check#marking-a-ready-change]
agent: implementer
```

- [x] 2.1 `--mark` writes `x-ready` with `by` and `at` in double quotes (#120)
  - Done when: from `tools/specfold`, `npx vitest run test/change-ready.test.ts test/change-check.test.ts test/change-refresh.test.ts` passes with a test tagged `spec: specfold-change-check#marker-readable-by-yaml-1-1-parsers`

## 3. Migrate

```yaml
files: [tools/specfold/src/migrate/command.ts, tools/specfold/test/migrate.test.ts]
depends: []
scenarios: [specfold-migrate#gap-after-the-longest-step-name, specfold-migrate#resumed-migration]
agent: implementer
```

- [x] 3.1 `migrate status` pads step names to the longest one plus two spaces (#107)
  - Done when: from `tools/specfold`, `npx vitest run test/migrate.test.ts` passes with a test tagged `spec: specfold-migrate#gap-after-the-longest-step-name`

## 4. Bundle

```yaml
files: [scripts/specfold.mjs]
depends: [1, 2, 3]
scenarios: []
agent: implementer
```

- [x] 4.1 Rebuild the bundled CLI
  - Done when: from `tools/specfold`, `npm run build` leaves `scripts/specfold.mjs` matching the sources, `npm run check` and `npm test` pass

## 5. Knowledge

```yaml
files: [knowledge/**]
depends: [4]
scenarios: []
agent: knowledge-curator
```

- [x] 5.1 Update the capability cards `specfold-questions`, `specfold-change-check` and `specfold-migrate` as knowledge.md lists
  - Done when: `node scripts/specfold.mjs validate` exits 0 and each card mentions its fix
