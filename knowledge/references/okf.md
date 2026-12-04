---
type: Reference
title: Open Knowledge Format (OKF) v0.3
description: What the OKF v0.3 spec says about a bundle, what changed from v0.2, its new home repository, and how the acme_retail sample fares, as checked on 2026-12-04.
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-04T22:40:00+01:00 }
stale_after: 2027-01-03T00:00:00+01:00
sources:
  - id: spec
    resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/SPEC.md
    title: OKF SPEC.md, Version 0.3 (commit 527e81a)
    last_modified: 2026-11-18T00:00:00Z
  - id: sample
    resource: https://github.com/open-knowledge-format/open-knowledge-format/tree/527e81aff55992be21507e97004286789126f88c/bundles/acme_retail
    title: acme_retail sample bundle (commit 527e81a)
  - id: validator
    resource: https://github.com/open-knowledge-format/open-knowledge-format/blob/527e81aff55992be21507e97004286789126f88c/skills/okf-generate/scripts/validate.py
    title: Official OKF validator (commit 527e81a)
  - id: old-repo
    resource: https://github.com/GoogleCloudPlatform/open-knowledge-format
    title: Deprecated former repository (deprecation commit 8a8ff87)
---

# Summary

SPEC.md is "Version 0.3", still pre-1.0. It lives in `open-knowledge-format/open-knowledge-format`; the former `GoogleCloudPlatform/open-knowledge-format` is deprecated (commit 8a8ff87, 2026-11-18) and no longer the source. The latest change commit is 527e81a, from the same day.[^spec]

# Conformance (§11)

A bundle conforms when every frontmatter block parses as a YAML mapping and the reserved files `index.md` and `log.md` agree with §8 and §9. A `.md` file without frontmatter or without `type` is not a concept (§3.2), and does not make the bundle non-conformant; validators are asked to warn about it. Consumers keep unknown keys, unknown types, broken links and missing indexes. Null, empty string and empty list read like an absent key; a single item stands for a list of one; an entry missing its required key is ignored.

# Trust (§5)

- `generated: { by, at }` with an actor in `by`; `verified` is a list of `{ by, at }` events, and a bare mapping counts as a one-element list. An event without both keys is ignored.
- A verification event is current when its `at` is equal to or later than `generated.at`, or when `generated` is absent. The trust tier counts only current events: none gives unverified, only non-`human:` actors give machine-confirmed, a current `human:` event gives human-reviewed.
- Timestamps come in two RFC 3339 forms: a date-time with an offset or `Z`, or a date only, meaning the start of that day in UTC. This covers `generated.at`, `verified[].at`, `stale_after`, `sources[].last_modified` and `usage_window.from` and `.to`. Producers should write date-times for the two compared values.
- `stale_after` marks content stale when now is on or after it; a value that does not parse is never fresh.
- `status` is `draft`, `stable` (the default) or `deprecated`; `superseded_by` is one path to the replacement and has meaning only with `deprecated`.

# Links and paths (§6)

A value with a URI scheme is external, a value starting with `/` resolves from the bundle root, and any other value resolves from the directory of its file. Both in-bundle forms are valid and the spec no longer recommends one; v0.2 recommended the leading `/`. A value resolving outside the bundle is external and is not read locally. Path fields (`resource`, `sources[].resource`, `superseded_by` and others) follow the same rules and, when they resolve to a concept, are graph edges. Specfold's own choice is in [Knowledge links](/conventions/knowledge-links.md).

# Index and log (§8, §9)

- Folder `index.md` files carry no frontmatter. The bundle-root `index.md` may carry `okf_version`, `title`, `description`, `license` and extension keys; a producer that regenerates it keeps the existing frontmatter.
- Index body: `# Section` headings, entries `* [Title](url) - description`, subfolders as `* [Name](subdir/) - description`.
- `log.md` has no frontmatter: an H1, then `## YYYY-MM-DD` headings newest first, entries like `* **Update**: ...`.

# Changes from v0.2 (§13)

- Two breaking changes: a path field without a leading `/` now resolves from its own directory (fallback: try the bundle root for bundles declaring 0.2 or earlier), and only current verification events give the trust tier.
- Clarified: date-only timestamps are valid again with a fixed meaning; unknown `status` is not `stable`; `log.md` has no frontmatter; the actor form is `<scheme>:<id>` with a `team:` scheme; conformance no longer requires frontmatter in every `.md` file.
- Added: `superseded_by`, bundle metadata in the root index, and the rule that `x-` extension keys are left to producers.

# Official validator

The repository ships `skills/okf-generate/scripts/validate.py`, a Python checker for conformance and field shape: errors for §11.1 failures, warnings for other shape problems and non-concept Markdown files, info for stale concepts.[^validator] Specfold's own check is described in [specfold validate](/capabilities/specfold-validate.md).

# The sample bundle

`acme_retail` at 527e81a passes a v0.3 `--okf-only` check without patches. It has no Term concepts, and `not:` appears only on a Metric as a producer extension.[^sample] See [acme_retail fixture](/decisions/acme-retail-unpatched-fixture.md).

# Other notes

okf.md is an unofficial third-party site whose content contradicts the spec; it is not a source.

[^spec]: OKF SPEC.md, Version 0.3 (commit 527e81a)
[^sample]: acme_retail sample bundle (commit 527e81a)
[^validator]: Official OKF validator (commit 527e81a)
