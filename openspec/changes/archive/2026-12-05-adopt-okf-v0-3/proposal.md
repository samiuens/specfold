# Proposal

## Why

OKF development moved to `open-knowledge-format/open-knowledge-format`, and the old repository that Specfold checks against is deprecated. Its SPEC.md is now Version 0.3 (latest change commit 527e81a, 2026-11-18). v0.3 loosens conformance, accepts date-only timestamps and more actor schemes, adds `superseded_by` and bundle metadata in the root index, and counts only current verification events for the trust tier. Specfold still declares, generates and checks v0.2, so bundles it writes would claim an outdated version, and `validate` would reject valid v0.3 bundles.

## What Changes

- `specfold index` writes `okf_version: "0.3"` and keeps the other keys, their order and comments, in an existing root frontmatter. **BREAKING** for bundles that rely on `index --check` passing unchanged: their root index changes at the next run.
- `specfold validate`:
  - With `--okf-only`, a missing frontmatter block (OKF-1) or a missing `type` (OKF-2) is a warning, not an error. Profile mode keeps them as errors.
  - OKF-3 accepts `title`, `description`, `license` and `x-` keys in the root index frontmatter.
  - P4 accepts any `<scheme>:<id>` actor, such as `team:payments`.
  - P5 accepts date-only values for `stale_after`, `sources[].last_modified` and `usage_window.from/to`, and starts checking `usage_window`.
  - A new rule P15 checks `superseded_by`.
  - Null, empty-string and empty-list values count as absent keys.
- `specfold lookup`:
  - Flags `unverified` unless a current `human:` verification event exists, meaning its `at` is at or after `generated.at`.
  - Flags an unparseable `stale_after` as `stale`.
  - Shows the replacement of a deprecated concept that has `superseded_by`.
- `specfold audit`: A2 counts only current `human:` verification events, and A1 accepts date-only `stale_after`.
- `specfold gate`: G9 accepts date-only `stale_after`.
- Kit and template:
  - The template's AGENTS files and root index, the kit's AGENTS.md and `openspec/config.yaml` say OKF v0.3.
  - `requires.okf` in `specfold.yaml` and `template/specfold.yaml` becomes `"0.3"`.
  - The acme_retail fixture becomes one unpatched copy from the v0.3 repository.
  - The sample app's root index moves to `okf_version: "0.3"`, so its CI step stays green.
  - The upgrade regenerates the root index, and the release upgrade notes tell user repos to run `specfold validate`.
- Knowledge:
  - The `/references/okf.md` reference concept is rewritten for v0.3.
  - A new Decision records why Specfold keeps its unprefixed keys.
  - The link convention notes that v0.3 allows both link forms.
  - The patched-fixture decision is deprecated and superseded by a new one.

## Capabilities

### New Capabilities

### Modified Capabilities
- `specfold-index`: the root frontmatter declares OKF v0.3 and keeps existing bundle metadata.
- `specfold-validate`: conformance to OKF v0.3 (OKF-1 to OKF-3, P4, P5), empty values count as absent, and the new P15 rule for `superseded_by`.
- `specfold-lookup`: trust flags follow v0.3 (current verification events, unparseable `stale_after`), and the replacement of a deprecated concept is shown.
- `specfold-audit`: A1 accepts date-only `stale_after`; A2 follows v0.3's current-event rule, counting only `human:` events.
- `specfold-gate`: G9 accepts date-only `stale_after`.

## Impact

- **Code:** `tools/specfold/src/indexes/`, `validate/`, `lookup/`, `audit/`, `gate/rules.ts` and a new shared `okf-values.ts`, plus the rebuilt `scripts/specfold.mjs`.
- **Tests and fixtures:** `tools/specfold/` tests and the `acme_retail` fixture.
- **Template:** `template/AGENTS.md`, `template/.specfold/profiles/knowledge/AGENTS.md`, `template/knowledge/index.md`.
- **Kit files:** `AGENTS.md`, `specfold.yaml`, `openspec/config.yaml`, `openspec/schemas/specfold/schema.yaml`, `knowledge/index.md` (regenerated) and `examples/sample-app/knowledge/index.md`.
- **Scripts:** `tools/specfold/upgrade-fixtures.mjs` allows the root `knowledge/index.md` among the paths an upgrade may change.
- **Overlap:** `rework-knowledge-verification` reworks the same trust-tier code in lookup and audit; the two changes are independent, and whichever merges second reconciles it.
- **Users:** the upgrade rewrites the root `knowledge/index.md` to `okf_version: "0.3"` through its `specfold index` follow-up.
