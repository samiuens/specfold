## Delta

```yaml
ops:
  - op: update
    path: capabilities/specfold-index.md
    type: Capability
    summary: The root index declares OKF v0.3 and keeps existing bundle metadata, edited in place rather than re-serialized.
  - op: update
    path: capabilities/specfold-validate.md
    type: Capability
    summary: Checks OKF v0.3 conformance; OKF-1/2 warn in OKF-only mode, P5 splits date-only by key, P15 checks superseded_by.
  - op: update
    path: capabilities/specfold-lookup.md
    type: Capability
    summary: Trust flags follow OKF v0.3 (current verification events, malformed stale_after) and a deprecated hit names its replacement.
  - op: update
    path: capabilities/specfold-audit.md
    type: Capability
    summary: A1 accepts date-only stale_after; A2 counts only human verification events at or after generated.at, as OKF v0.3's tier does.
  - op: update
    path: capabilities/specfold-gate.md
    type: Capability
    summary: G9 reads stale_after with the shared OKF value parser, so a passed date-only value blocks like a date-time does.
  - op: update
    path: references/okf.md
    type: Reference
    summary: What OKF v0.3 requires of a bundle, its new home repository, what changed from v0.2, and where the acme_retail sample deviates.
  - op: create
    path: decisions/unprefixed-extension-keys.md
    type: Decision
    summary: Specfold keeps its own frontmatter keys unprefixed although OKF v0.3 recommends x-<producer>-<name>, since renaming breaks every bundle.
  - op: create
    path: decisions/shared-okf-value-semantics.md
    type: Decision
    summary: Absent values, instants, actors and current human verification are defined once and shared by validate, lookup, audit and gate.
  - op: create
    path: decisions/root-index-frontmatter-edited-in-place.md
    type: Decision
    summary: specfold index sets okf_version through the YAML document model, keeping other root keys, order and comments, not line edits.
  - op: update
    path: conventions/test-fixtures.md
    type: Convention
    summary: The acme_retail fixture is one unpatched copy with a SOURCE.md naming its upstream commit, instead of a patched and a negative copy.
  - op: create
    path: conventions/knowledge-links.md
    type: Convention
    summary: Concepts link bundle-absolute (/x.md); OKF v0.3 allows relative links too, and Specfold keeps one form so links survive moves.
  - op: deprecate
    path: decisions/acme-retail-patched-fixture.md
    type: Decision
    summary: Deprecated with superseded_by, since the OKF v0.3 sample needs no patches.
  - op: create
    path: decisions/acme-retail-unpatched-fixture.md
    type: Decision
    summary: The tests vendor OKF's v0.3 acme_retail sample unpatched at a pinned commit and expect validate --okf-only to report no findings.
  - op: update
    path: decisions/separate-knowledge-bundle.md
    type: Decision
    summary: Names the bundle as an OKF bundle without a fixed version, so the decision outlives OKF minor versions.
empty_reason: ""
```

## Notes

- Q13 asked to note the link style in "the convention concept". The rule exists only in AGENTS.md section 6, so this change creates `conventions/knowledge-links.md` for it.
- The backlog item "Improve specfold validate using the official OKF v0.3 validator as a reference" was written during the interview and is already on the branch.
- Historical mentions of v0.2 (the v0.2.1 migration in `commitments/migrate-an-existing-okf-bundle.md` and `decisions/existing-bundle-migration.md`) are about kit releases and stay as they are.
