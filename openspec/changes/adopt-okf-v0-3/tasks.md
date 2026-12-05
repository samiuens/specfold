# Tasks

All groups may run now; `rework-knowledge-verification` is planned independently and touches the code of tasks 4.3 and 5.3, so whichever change merges second reconciles it (design D6). The CI run stays after Knowledge despite warning T8 (brief Q25), because its gate step needs the concepts written.

## 1. Shared OKF value semantics

```yaml
files: [tools/specfold/src/okf-values.ts, tools/specfold/test/okf-values.test.ts]
depends: []
scenarios: []
agent: implementer
```

- [x] 1.1 Add `tools/specfold/src/okf-values.ts` with `isAbsent(value)` (null, `""`, `[]`), `withoutAbsent(data)` (a shallow copy without top-level absent values; nested values untouched) and `isActor(by)` (`<producer>/<version>`, or `<scheme>:<id>` with a lowercase word as scheme and a non-empty id); keep a local `isRecord`, importing nothing from command folders; add unit tests
  - Done when: `npx vitest run test/okf-values.test.ts` in `tools/specfold` passes, covering null, `""`, `[]`, a nested empty value left in place, `team:payments`, `human:ada`, `claude-code/x` and `claude`
- [x] 1.2 Add `parseInstant(value, { dateOnly })`: epoch milliseconds for an ISO 8601 date-time with an explicit offset (`Z` or `±hh:mm`), and with `dateOnly: true` also for `YYYY-MM-DD` as the start of that day in UTC; `undefined` for anything else, including offset-less date-times and impossible dates; add unit tests
  - Done when: `npx vitest run test/okf-values.test.ts` passes, covering `2026-10-26T10:00:00Z`, `+01:00`, `2026-10-26` with and without `dateOnly`, `2026-10-26T10:00:00`, `2026-02-30` and `next spring`
- [x] 1.3 Add `currentHumanVerification(data)`: true when some `verified` entry (a mapping or a list) has a `by` starting with `human:` and an `at` that `parseInstant` parses, at or after `generated.at`; a missing or unparseable `generated.at` makes every such entry current; add unit tests
  - Done when: `npx vitest run test/okf-values.test.ts` passes, covering an older, an equal and a newer `human:` event, a `team:` and a `process:` event, an event without `at`, an event with `at: soon`, `generated.at: yesterday`, no `generated`, and `verified: []`

## 2. Validate conformance

```yaml
files: [tools/specfold/src/validate/**, tools/specfold/test/validate.test.ts, tools/specfold/test/okf.test.ts, tools/specfold/test/profile.test.ts]
depends: [1]
scenarios:
  - specfold-validate#missing-frontmatter
  - specfold-validate#missing-frontmatter-in-okf-only-mode
  - specfold-validate#invalid-yaml
  - specfold-validate#empty-type
  - specfold-validate#missing-type-in-okf-only-mode
  - specfold-validate#frontmatter-in-a-folder-index
  - specfold-validate#bundle-metadata-in-root-index
  - specfold-validate#extra-key-in-root-index
  - specfold-validate#plain-okf-bundle-passes
  - specfold-validate#other-actor-schemes-accepted
  - specfold-validate#malformed-actor
  - specfold-validate#date-only-stale-after-accepted
  - specfold-validate#date-only-generated-at-rejected
  - specfold-validate#usage-window-checked
  - specfold-validate#null-stale-after-on-a-runbook
  - specfold-validate#empty-verified-list
  - specfold-validate#nested-empty-value-keeps-its-rule
  - specfold-validate#valid-replacement
  - specfold-validate#relative-path
  - specfold-validate#missing-target
  - specfold-validate#not-deprecated
  - specfold-validate#list-value
  - specfold-validate#target-is-not-a-concept
  - specfold-validate#target-outside-the-bundle
  - specfold-validate#self-reference
agent: implementer
```

- [x] 2.1 Report a missing frontmatter block (OKF-1) and a missing, null or empty `type` (OKF-2) as warnings under `--okf-only` and as errors in profile mode, with unchanged rule ids; frontmatter that does not parse to a mapping stays an OKF-1 error in both modes
  - Done when: `specfold-validate#missing-frontmatter-in-okf-only-mode`, `specfold-validate#missing-type-in-okf-only-mode`, `specfold-validate#missing-frontmatter`, `specfold-validate#invalid-yaml` and `specfold-validate#empty-type` pass in `test/okf.test.ts`
- [x] 2.2 Let OKF-3 accept `okf_version`, `title`, `description`, `license` and keys starting with `x-` in the root `index.md` frontmatter; reword the messages in `validate/okf.ts` that say "only okf_version" or `okf_version "0.2"` to name the allowed keys
  - Done when: `specfold-validate#bundle-metadata-in-root-index`, `specfold-validate#extra-key-in-root-index` and `specfold-validate#frontmatter-in-a-folder-index` pass, and `grep -n '0\.2' tools/specfold/src/validate/okf.ts` prints nothing
- [x] 2.3 Run the profile rules on `withoutAbsent(data)`, keeping line numbers from the original document
  - Done when: `specfold-validate#null-stale-after-on-a-runbook`, `specfold-validate#empty-verified-list` and `specfold-validate#nested-empty-value-keeps-its-rule` pass in `test/profile.test.ts`
- [x] 2.4 Switch P4 to `isActor`, so any `<scheme>:<id>` is accepted
  - Done when: `specfold-validate#other-actor-schemes-accepted` and `specfold-validate#malformed-actor` pass
- [x] 2.5 Split P5 by key with `parseInstant`: `generated.at` and `verified[].at` need a date-time with offset; `stale_after`, `sources[].last_modified` and `usage_window.from`/`usage_window.to` (top-level and in a `sources` entry) also accept `YYYY-MM-DD`; the message names the key and its allowed forms; `isTimestamp` stays a wrapper meaning "date-time with offset" for its other callers
  - Done when: `specfold-validate#date-only-stale-after-accepted`, `specfold-validate#date-only-generated-at-rejected` and `specfold-validate#usage-window-checked` pass, and `npm test` in `tools/specfold` passes
- [x] 2.6 Add rule P15: a `superseded_by` value passes only when it is a single string that resolves, like L2 resolves `resource` paths (bundle-absolute or relative to the concept's folder), inside the bundle to another file whose frontmatter has a non-empty `type`, on a concept with `status: deprecated`; message and fix hint name the failed condition; tests in `test/validate.test.ts`
  - Done when: `specfold-validate#valid-replacement`, `specfold-validate#relative-path`, `specfold-validate#missing-target`, `specfold-validate#not-deprecated`, `specfold-validate#list-value`, `specfold-validate#target-is-not-a-concept`, `specfold-validate#target-outside-the-bundle` and `specfold-validate#self-reference` pass

## 3. Index root frontmatter

```yaml
files: [tools/specfold/src/indexes/generate.ts, tools/specfold/test/index.test.ts, tools/specfold/test/index-check.test.ts, tools/specfold/test/knowledge-profile.test.ts, tools/specfold/test/fixtures/index/**, tools/specfold/test/fixtures/knowledge-profile/knowledge/index.md, tools/specfold/test/fixtures/sync/knowledge/index.md, tools/specfold/test/fixtures/valid/knowledge/index.md]
depends: []
scenarios:
  - specfold-index#root-index-frontmatter
  - specfold-index#older-version-bumped
  - specfold-index#bundle-metadata-kept
  - specfold-index#missing-version-inserted-first
  - specfold-index#comments-kept
  - specfold-index#unparseable-root-frontmatter
  - specfold-index#check-accepts-kept-metadata
agent: implementer
```

- [x] 3.1 Build the root frontmatter through the YAML document model: parse the existing root frontmatter with `parseDocument`; when it is a mapping, set `okf_version` to the quoted string `"0.3"` (as the first pair when missing) and write it back with `yamlText` from `src/yaml.ts`; otherwise, or without frontmatter, write `okf_version: "0.3"` alone
  - Done when: `specfold-index#root-index-frontmatter`, `specfold-index#older-version-bumped`, `specfold-index#bundle-metadata-kept`, `specfold-index#missing-version-inserted-first`, `specfold-index#comments-kept` and `specfold-index#unparseable-root-frontmatter` pass in `test/index.test.ts`
- [x] 3.2 Make `specfold index --check` compare against the same output
  - Done when: `specfold-index#check-accepts-kept-metadata` passes in `test/index-check.test.ts`
- [x] 3.3 Move the golden root index `test/fixtures/index/expected/index.md`, the assertion at "starts the root index with okf_version only" in `test/index.test.ts` and the root indexes of the `knowledge-profile`, `sync` and `valid` fixtures to `okf_version: "0.3"`
  - Done when: `npx vitest run test/index.test.ts test/index-check.test.ts test/knowledge-profile.test.ts` passes, and `npm test` in `tools/specfold` shows no failure in an index, sync or knowledge-profile test

## 4. Lookup trust flags and replacements

```yaml
files: [tools/specfold/src/lookup/**, tools/specfold/test/lookup.test.ts, tools/specfold/test/lookup-search.test.ts]
depends: [1]
scenarios:
  - specfold-lookup#stale-and-unverified
  - specfold-lookup#verified-before-the-last-meaningful-edit
  - specfold-lookup#verified-after-the-last-meaningful-edit
  - specfold-lookup#incomplete-verification-event
  - specfold-lookup#non-human-verifier
  - specfold-lookup#unparseable-generated-at
  - specfold-lookup#empty-verified-list
  - specfold-lookup#unparseable-stale-after
  - specfold-lookup#date-only-stale-after
  - specfold-lookup#one-line-per-hit
  - specfold-lookup#replacement-shown
  - specfold-lookup#unresolvable-replacement
  - specfold-lookup#replacement-on-a-current-concept-ignored
  - specfold-lookup#machine-readable-hits
  - specfold-lookup#replacement-in-json
agent: implementer
```

- [x] 4.1 Base the `stale` flag on `parseInstant` with `dateOnly: true`: stale when the instant is before now or the value cannot be parsed; null or empty counts as absent
  - Done when: `specfold-lookup#unparseable-stale-after`, `specfold-lookup#date-only-stale-after` and `specfold-lookup#stale-and-unverified` pass
- [x] 4.2 For a deprecated hit whose `superseded_by` resolves to a concept in the bundle (resolution as in validate's P15), append ` superseded by <repo-relative path>` to the human line and set `superseded_by` to that path in JSON results and context; `null` otherwise
  - Done when: `specfold-lookup#replacement-shown`, `specfold-lookup#unresolvable-replacement`, `specfold-lookup#replacement-on-a-current-concept-ignored`, `specfold-lookup#replacement-in-json`, `specfold-lookup#one-line-per-hit` and `specfold-lookup#machine-readable-hits` pass
- [x] 4.3 Base the `unverified` flag on `currentHumanVerification`, changing only the condition that clears the flag so the overlap with `rework-knowledge-verification` stays small
  - Done when: `specfold-lookup#verified-before-the-last-meaningful-edit`, `specfold-lookup#verified-after-the-last-meaningful-edit`, `specfold-lookup#incomplete-verification-event`, `specfold-lookup#non-human-verifier`, `specfold-lookup#unparseable-generated-at` and `specfold-lookup#empty-verified-list` pass

## 5. Audit and gate

```yaml
files: [tools/specfold/src/audit/rules.ts, tools/specfold/test/audit-rules.test.ts, tools/specfold/src/gate/rules.ts, tools/specfold/test/gate-rules.test.ts]
depends: [1]
scenarios:
  - specfold-audit#expired-reference
  - specfold-audit#expired-date-only-value
  - specfold-audit#empty-or-unparseable-value
  - specfold-audit#old-draft
  - specfold-audit#fresh-draft
  - specfold-audit#verification-older-than-the-last-edit
  - specfold-audit#current-verification
  - specfold-audit#only-a-non-human-verification
  - specfold-gate#edited-stale-reference
  - specfold-gate#edited-reference-with-a-passed-date-only-value
agent: implementer
```

- [x] 5.1 Read `stale_after` in audit A1 with `parseInstant` and `dateOnly: true`; null, empty or unparseable values produce no A1 finding
  - Done when: `specfold-audit#expired-reference`, `specfold-audit#expired-date-only-value` and `specfold-audit#empty-or-unparseable-value` pass in `test/audit-rules.test.ts`
- [x] 5.2 Read `stale_after` in gate G9 with `parseInstant` and `dateOnly: true`
  - Done when: `specfold-gate#edited-reference-with-a-passed-date-only-value` and `specfold-gate#edited-stale-reference` pass in `test/gate-rules.test.ts`
- [x] 5.3 Base A2 on `currentHumanVerification`, changing only the condition that clears the finding so the overlap with `rework-knowledge-verification` stays small
  - Done when: `specfold-audit#verification-older-than-the-last-edit`, `specfold-audit#current-verification`, `specfold-audit#only-a-non-human-verification`, `specfold-audit#old-draft` and `specfold-audit#fresh-draft` pass

## 6. Kit and template text

```yaml
files: [AGENTS.md, specfold.yaml, openspec/config.yaml, openspec/schemas/specfold/schema.yaml, template/AGENTS.md, template/specfold.yaml, template/.specfold/profiles/knowledge/AGENTS.md, template/openspec/config.yaml, template/openspec/schemas/specfold/schema.yaml, upgrade/notes/*.md]
depends: []
scenarios: []
agent: implementer
```

- [x] 6.1 Replace "OKF v0.2" with "OKF v0.3" in the kit's `AGENTS.md`, `openspec/config.yaml` and `openspec/schemas/specfold/schema.yaml`, and set `requires.okf` to `"0.3"` in `specfold.yaml`
  - Done when: `grep -rn "OKF v0.2" AGENTS.md openspec/config.yaml openspec/schemas` prints nothing and `grep -n 'okf: "0.3"' specfold.yaml` prints one line
- [x] 6.2 Replace "OKF v0.2" with "OKF v0.3" in `template/AGENTS.md`, `template/.specfold/profiles/knowledge/AGENTS.md`, `template/openspec/config.yaml` and `template/openspec/schemas/specfold/schema.yaml`, and set `requires.okf` to `"0.3"` in `template/specfold.yaml`
  - Done when: `grep -rn "OKF v0.2" template --exclude-dir=scripts` prints nothing and `grep -n 'okf: "0.3"' template/specfold.yaml` prints one line
- [x] 6.3 Write `upgrade/notes/<version>.md` for the next minor version after the latest release in `.release-please-manifest.json` at apply time (0.9.0 when it still reads 0.8.0; when that version already has a notes file, add to it): run `specfold index`, then `specfold validate`; expect `unverified` flags on concepts verified before their last `generated.at` or only by non-human actors
  - Done when: `node tools/specfold/release.mjs notes <version>` prints the three points

## 7. Fixture refresh

```yaml
files: [tools/specfold/test/acme-retail.test.ts, tools/specfold/test/fixtures/acme-retail/**]
depends: [2]
scenarios:
  - specfold-validate#okf-v0-3-sample-passes
agent: implementer
```

- [x] 7.1 Replace `test/fixtures/acme-retail/` (`patched/`, `upstream/`, `PATCH.md`) with one copy of `bundles/acme_retail/` from `https://github.com/open-knowledge-format/open-knowledge-format` at commit `527e81aff55992be21507e97004286789126f88c`, plus `LICENSE.md` and a `SOURCE.md` naming the repository, commit and date; clone into a scratch folder, never into the repository
  - Done when: `test/fixtures/acme-retail/SOURCE.md` names `527e81a` and `ls test/fixtures/acme-retail` shows no `patched` or `upstream`
- [x] 7.2 Rewrite `test/acme-retail.test.ts` to check the single copy with `--okf-only` and expect no findings and exit 0
  - Done when: `specfold-validate#okf-v0-3-sample-passes` passes

## 8. Bundle and generated files

```yaml
files: [scripts/specfold.mjs, template/scripts/specfold.mjs, template/.specfold/manifest.json, template/.specfold/profiles/knowledge/leftovers.json, docs/commands.md, template/knowledge/index.md, examples/sample-app/knowledge/index.md]
depends: [2, 3, 4, 5, 6, 7]
scenarios: []
agent: implementer
```

- [x] 8.1 In this order: `npm run build -w specfold`, `cp scripts/specfold.mjs template/scripts/specfold.mjs`, `npx vitest run test/template-manifest.test.ts test/template-profiles.test.ts -u` in `tools/specfold`, `node tools/specfold/docs.mjs`
  - Done when: `diff scripts/specfold.mjs template/scripts/specfold.mjs` is empty, `node tools/specfold/docs.mjs --check` passes, `npx vitest run test/init.test.ts test/template-manifest.test.ts test/template-profiles.test.ts` in `tools/specfold` passes, and `npm test` and `npm run check` in `tools/specfold` pass (on this NixOS machine, `spawnSync git ENOENT` failures from tests that stub PATH to /usr/bin:/bin already exist on the base commit and do not count)
- [x] 8.2 Run `node scripts/specfold.mjs index` in `template/` (the copy from 8.1) and `node ../../scripts/specfold.mjs index` in `examples/sample-app/` (the kit's rebuilt CLI, not the sample's own copy); only the root indexes' `okf_version` changes
  - Done when: `template/knowledge/index.md` and `examples/sample-app/knowledge/index.md` contain `okf_version: "0.3"`, `git diff --stat` lists no other index under `template/` or `examples/`, and `node ../scripts/specfold.mjs index --check` exits 0 in `template/` and `node ../../scripts/specfold.mjs index --check` in `examples/sample-app/`

## 9. Knowledge

```yaml
files: [knowledge/**]
depends: [8]
scenarios: []
agent: knowledge-curator
```

- [x] 9.1 Rewrite `references/okf.md` for OKF v0.3: title "Open Knowledge Format (OKF) v0.3", sources SPEC.md at `open-knowledge-format/open-knowledge-format` commit `527e81a` and the acme_retail bundle at the same commit, `stale_after` 30 days ahead, summary of conformance (§11), trust (§5), index and log (§8, §9), links (§6), the v0.2 to v0.3 changes (§13), the official validator `skills/okf-generate/scripts/validate.py`, and the deprecated old repository; its link to the fixture decision moves to `/decisions/acme-retail-unpatched-fixture.md`
  - Done when: `node scripts/specfold.mjs validate knowledge/references/okf.md` exits 0 and `grep -n "527e81a" knowledge/references/okf.md` prints a line
- [x] 9.2 Create `decisions/unprefixed-extension-keys.md` (brief Q4: keys stay unprefixed because renaming breaks every user bundle; rejected: renaming now, renaming later), `decisions/shared-okf-value-semantics.md` (one module for absent values, instants, actors and current human verification; rejected: patching each call site, which let lookup treat a malformed `stale_after` as fresh) and `decisions/root-index-frontmatter-edited-in-place.md` (set `okf_version` through the YAML document model; rejected: line edits with a fallback, which lose metadata on unusual forms)
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `test -f` succeeds for the three paths
- [x] 9.3 Create `decisions/acme-retail-unpatched-fixture.md` (brief Q23) with `decision: accepted` and `supersedes: /decisions/acme-retail-patched-fixture.md`, and set the old decision to `status: deprecated`, `decision: superseded` and `superseded_by: /decisions/acme-retail-unpatched-fixture.md`
  - Done when: `node scripts/specfold.mjs validate` exits 0 (P15 included) and `node scripts/specfold.mjs lookup acme fixture` shows the patched decision as deprecated with `superseded by knowledge/decisions/acme-retail-unpatched-fixture.md`
- [x] 9.4 Update `conventions/test-fixtures.md`: its source points to `tools/specfold/test/fixtures/acme-retail/SOURCE.md`, the text describes the single unpatched copy with `SOURCE.md` instead of `PATCH.md` and a negative copy, and its link moves to `/decisions/acme-retail-unpatched-fixture.md`
  - Done when: `node scripts/specfold.mjs validate` exits 0 and `grep -n "PATCH.md\|acme-retail-patched" knowledge/conventions/test-fixtures.md` prints nothing
- [x] 9.5 Create `conventions/knowledge-links.md` (brief Q13: bundle-absolute links; OKF v0.3 allows both forms) and make `decisions/separate-knowledge-bundle.md` name an OKF bundle without a version
  - Done when: `node scripts/specfold.mjs validate` exits 0, `test -f knowledge/conventions/knowledge-links.md` succeeds and `grep -n "v0.2" knowledge/decisions/separate-knowledge-bundle.md` prints nothing
- [x] 9.6 Update the capability cards `specfold-index`, `specfold-validate`, `specfold-lookup`, `specfold-audit` and `specfold-gate` with the choices made while building, moving the `specfold-validate` card's link from the patched to the unpatched fixture decision
  - Done when: `node scripts/specfold.mjs change check adopt-okf-v0-3` reports no K-rule errors, `git diff --stat knowledge/capabilities` lists all five cards, and `node scripts/specfold.mjs audit --json` reports no `A3` finding for a link to `decisions/acme-retail-patched-fixture.md`
- [x] 9.7 Regenerate the indexes, so the kit's root index declares `okf_version: "0.3"`, and add one log entry
  - Done when: `node scripts/specfold.mjs index --check` exits 0 and `head -3 knowledge/index.md` shows `okf_version: "0.3"`

## 10. Upgrade fixtures and notes

```yaml
files: [tools/specfold/upgrade-fixtures.mjs, upgrade/notes/0.9.0.md]
depends: [8]
scenarios: []
agent: implementer
```

- [x] 10.1 Add `"knowledge/index.md"` to `OTHER_FILES` in `tools/specfold/upgrade-fixtures.mjs`, with a short comment that the upgrade's own `specfold index` follow-up rewrites it (brief Q26)
  - Done when: `node tools/specfold/upgrade-fixtures.mjs` exits 0
- [x] 10.2 Reword `upgrade/notes/0.9.0.md` (brief Q26): the upgrade moves the root index to OKF v0.3; run `specfold validate`; expect new `unverified` flags, which only a current `human:` verification clears; drop the step that runs `specfold index`
  - Done when: `node tools/specfold/release.mjs notes 0.9.0` prints the points and no longer says to run `specfold index`

## 11. CI run

```yaml
files: [.github/workflows/cli.yml]
depends: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
scenarios: []
agent: implementer
```

- [ ] 11.1 Run every step of `.github/workflows/cli.yml` locally, each in its working directory, without editing the workflow; when a step fails, return a split proposal naming the group that owns the failing file
  - Done when: every step exits 0, including `node tools/specfold/upgrade-fixtures.mjs` and `node scripts/specfold.mjs gate --base origin/main --local`

## Workflow follow-up

- Archive the change, then run `specfold sync adopt-okf-v0-3` and commit the result in the same PR.
- After archive, change the Purpose line of `openspec/specs/specfold-validate/spec.md` from OKF v0.2 to OKF v0.3 in the same PR.
- After the release, upgrade `examples/sample-app/` in its own PR, as `docs/releasing.md` describes.
