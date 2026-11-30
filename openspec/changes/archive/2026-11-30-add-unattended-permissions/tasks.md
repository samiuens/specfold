# Tasks

## 1. Unattended profile

```yaml
files: [tools/specfold/src/permissions/render.ts, tools/specfold/src/permissions/unattended.ts, tools/specfold/src/repo.ts, tools/specfold/test/permissions-render.test.ts, tools/specfold/test/permissions-unattended.test.ts]
depends: []
scenarios: [specfold-permissions#no-permissions-key, specfold-permissions#unknown-action, specfold-permissions#unknown-level, specfold-permissions#unattended-key-is-no-action, specfold-permissions#looser-unattended-level, specfold-permissions#looser-sub-action-in-the-block, specfold-permissions#unknown-unattended-action, specfold-permissions#unattended-block-that-is-not-a-mapping]
agent: implementer
```

- [x] 1.1 Make `resolveLevels` in `render.ts` skip the key `unattended` and return `sources` per action (`specfold.yaml` or `default`), exporting the `Source` type with `missing-block`
  - Done when: `npx vitest run test/permissions-render.test.ts` covers specfold-permissions#no-permissions-key, specfold-permissions#unknown-action, specfold-permissions#unknown-level and specfold-permissions#unattended-key-is-no-action
- [x] 1.2 Add `permissions/unattended.ts` with `UNATTENDED_FILE` and `resolveUnattended`: `deny` with source `missing-block` without a block or for `null`, `deny` with source `default` for an action not set in the block, and the five errors of design.md in their order and wording
  - Done when: `npx vitest run test/permissions-unattended.test.ts` covers each default, each error message and an invalid attended entry counting as `ask`
- [x] 1.3 Reject a broken block in `loadConfig` with one `EnvError` joining the errors, after the `autonomy` check, without a new `Config` field
  - Done when: `npx vitest run test/permissions-unattended.test.ts` covers specfold-permissions#looser-unattended-level, specfold-permissions#looser-sub-action-in-the-block, specfold-permissions#unknown-unattended-action and specfold-permissions#unattended-block-that-is-not-a-mapping through the CLI
- [x] 1.4 Extract `planFile` from `planPermissions`, and add `unattendedRules` and `planUnattended` as design.md "Rendering" describes (no target without `.claude/skills`, the attended problems, `ask` and `deny` both in `deny`)
  - Done when: `npx vitest run test/permissions-render.test.ts test/permissions-unattended.test.ts` passes with tests for an owned pattern moving from `ask` to `deny`, a foreign rule kept in place and a file that is not JSON, and `npm run check` in `tools/specfold` passes

## 2. Sync and show command

```yaml
files: [tools/specfold/src/permissions/sync.ts, tools/specfold/src/permissions/command.ts, tools/specfold/src/permissions/show.ts, tools/specfold/test/permissions-command.test.ts, tools/specfold/test/permissions-show.test.ts]
depends: [1]
scenarios: [specfold-permissions#no-unattended-block, specfold-permissions#action-not-set-in-the-block, specfold-permissions#tighter-unattended-level, specfold-permissions#ask-rendered-as-deny, specfold-permissions#omp-only-without-unattended-rules, specfold-permissions#team-rule-kept-in-the-unattended-file, specfold-permissions#broken-unattended-file, specfold-permissions#unattended-rules-out-of-date, specfold-permissions#unattended-changes-in-json, specfold-permissions#attended-levels, specfold-permissions#unattended-without-a-block, specfold-permissions#unattended-action-not-set, specfold-permissions#show-with-an-invalid-setting, specfold-permissions#unattended-flag-on-sync, specfold-permissions#show-as-json]
agent: implementer
```

- [x] 2.1 Plan `.claude/settings.unattended.json` in `syncPermissions` as `SyncPlan.unattended`, write it after `.claude/settings.json`, and write nothing when either Claude Code file has a conflict (design.md "Sync")
  - Done when: `npx vitest run test/permissions-command.test.ts` covers specfold-permissions#no-unattended-block, specfold-permissions#action-not-set-in-the-block, specfold-permissions#tighter-unattended-level, specfold-permissions#ask-rendered-as-deny, specfold-permissions#omp-only-without-unattended-rules and specfold-permissions#team-rule-kept-in-the-unattended-file
- [x] 2.2 Report the unattended file in the command as design.md "Sync" describes: its conflict as an environment error naming it, its lines in `planLines`, `unattended_target` and its changes with `target` in the JSON output; adjust the existing tests that count changes
  - Done when: `npx vitest run test/permissions-command.test.ts` covers specfold-permissions#broken-unattended-file, specfold-permissions#unattended-rules-out-of-date and specfold-permissions#unattended-changes-in-json
- [x] 2.3 Add `permissions/show.ts` with `showPermissions` and `showLines`, and the `show` subcommand with `--unattended` and `--json`, the usage line, summary and usage errors of design.md "`permissions show`"
  - Done when: `npx vitest run test/permissions-show.test.ts test/permissions-command.test.ts` covers specfold-permissions#attended-levels, specfold-permissions#unattended-without-a-block, specfold-permissions#unattended-action-not-set, specfold-permissions#show-with-an-invalid-setting, specfold-permissions#unattended-flag-on-sync and specfold-permissions#show-as-json, and `npm run check` in `tools/specfold` passes

## 3. Doctor

```yaml
files: [tools/specfold/src/doctor/checks.ts, tools/specfold/test/doctor-checks.test.ts]
depends: [1]
scenarios: [specfold-doctor#broken-configuration, specfold-doctor#unknown-profile, specfold-doctor#autonomy-setting-error, specfold-doctor#unattended-setting-error, specfold-doctor#rules-out-of-date, specfold-doctor#invalid-setting, specfold-doctor#not-a-claude-code-repository, specfold-doctor#unattended-rules-missing]
agent: implementer
```

- [x] 3.1 Cover D2 failing on a broken `permissions.unattended` block, without a code change
  - Done when: `npx vitest run test/doctor-checks.test.ts` covers specfold-doctor#broken-configuration, specfold-doctor#unknown-profile, specfold-doctor#autonomy-setting-error and specfold-doctor#unattended-setting-error
- [x] 3.2 Plan `.claude/settings.unattended.json` in D8 next to `.claude/settings.json`, with the conflict, out-of-date and ok messages of design.md, building test files through `planPermissions` and `planUnattended`
  - Done when: `npx vitest run test/doctor-checks.test.ts` covers specfold-doctor#rules-out-of-date, specfold-doctor#invalid-setting, specfold-doctor#not-a-claude-code-repository and specfold-doctor#unattended-rules-missing, and `npm run check` in `tools/specfold` passes

## 4. Init and install report

```yaml
files: [tools/specfold/src/init/init.ts, tools/specfold/src/init/command.ts, tools/specfold/src/migrate/install.ts, tools/specfold/test/init.test.ts, tools/specfold/test/migrate-install.test.ts]
depends: [2]
scenarios: [specfold-init#permissions-rendered, specfold-migrate#default-permissions-installed]
agent: implementer
```

- [x] 4.1 Report `.claude/settings.unattended.json` in init as design.md "init and migrate install" describes: an action line when the sync writes it, a skipped entry naming it on a conflict, and a dry-run line after the `.claude/settings.json` line
  - Done when: `npx vitest run test/init.test.ts` covers specfold-init#permissions-rendered with the unattended file holding the `push` rules in `permissions.deny`, and the dry run prints `.claude/settings.unattended.json: would run permissions sync`
- [x] 4.2 Report `.claude/settings.unattended.json` in `migrate install`: an action line when the sync writes it and a conflict naming it
  - Done when: `npx vitest run test/migrate-install.test.ts` covers specfold-migrate#default-permissions-installed with the unattended file present, and `npm run check` in `tools/specfold` passes

## 5. Settings comments and docs

```yaml
files: [template/specfold.yaml, specfold.yaml, docs/getting-started.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 5.1 Document the profile in `template/specfold.yaml` and the kit's `specfold.yaml` as design.md "Settings comments" describes: two comment lines above `permissions:` and a commented `unattended:` example after `close-pr`, leaving every active key as it is
  - Done when: `grep -n "settings.unattended.json" template/specfold.yaml specfold.yaml` prints a line for each file, and `npx vitest run test/permissions-template.test.ts test/repo.test.ts` passes in `tools/specfold`
- [x] 5.2 Add the unattended profile, `permissions show --unattended` and `claude --settings .claude/settings.unattended.json` to the "Agent permissions" section of `docs/getting-started.md`
  - Done when: `grep -n "settings.unattended.json" docs/getting-started.md` prints a line

## 6. Bundle, generated files and kit rules

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, docs/commands.md, .claude/settings.unattended.json]
depends: [1, 2, 3, 4, 5]
scenarios: []
agent: implementer
```

- [x] 6.1 Rebuild the bundle into both copies, refresh the template manifest with `npx vitest run test/template-manifest.test.ts -u` and regenerate the command reference with `node tools/specfold/docs.mjs`
  - Done when: `npm run build -w specfold` leaves both copies identical, `node tools/specfold/docs.mjs --check` passes, and `npm test` and `npm run check` in `tools/specfold` pass
- [x] 6.2 Run `node scripts/specfold.mjs permissions sync` in the kit and commit the new `.claude/settings.unattended.json`, leaving `.claude/settings.json` unchanged
  - Done when: `node scripts/specfold.mjs permissions sync --check` exits 0 and `node scripts/specfold.mjs permissions show --unattended --json` lists seven actions with level `deny` and source `missing-block`

## 7. Upgrade fixtures

```yaml
files: [tools/specfold/upgrade-fixtures.mjs]
depends: [2]
scenarios: []
agent: implementer
```

- [x] 7.1 Add `.claude/settings.unattended.json` to `OTHER_FILES` in `tools/specfold/upgrade-fixtures.mjs`
  - Done when: `node tools/specfold/upgrade-fixtures.mjs` exits 0

## 8. Knowledge

```yaml
files: [knowledge/**]
depends: [6]
scenarios: []
agent: knowledge-curator
```

- [x] 8.1 Write the concepts listed in knowledge.md, including the new decision `/decisions/unattended-permissions-profile.md` with the considered options from its notes, and check `claude --settings` against Claude Code's docs before updating `/references/claude-code.md`
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `node scripts/specfold.mjs change check add-unattended-permissions` reports no K-rule errors
- [x] 8.2 Regenerate the indexes and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0

## 9. CI run

```yaml
files: [.github/workflows/cli.yml]
depends: [6, 7, 8]
scenarios: []
agent: implementer
```

- [x] 9.1 Run every step of `.github/workflows/cli.yml` locally, each in its working directory
  - Done when: every step exits 0, including `node scripts/specfold.mjs gate --base origin/main --local`

## Workflow follow-up

- Archive the change, then run `specfold sync add-unattended-permissions`, repoint concept sources that cite the active change path to the archive, and commit the result in the same PR.
