---
type: Decision
title: OKF sample acme_retail is an unpatched fixture
description: The tests vendor OKF's v0.3 acme_retail sample unpatched at a pinned commit and expect validate --okf-only to report no findings.
status: draft
decision: accepted
supersedes: /decisions/acme-retail-patched-fixture.md
change: 2026-12-05-adopt-okf-v0-3
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-04T22:50:00+01:00 }
sources:
  - id: change
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/design.md
    title: "adopt-okf-v0-3 design"
---

# Decision

One copy of `bundles/acme_retail/` from `open-knowledge-format/open-knowledge-format` at commit 527e81a is vendored unmodified, with the repository license and a `SOURCE.md` naming the commit. `specfold validate --okf-only` is expected to report no findings on it.

# Why

The v0.2 sample broke two spec rules, so the old fixture needed a patched copy and a negative copy. The v0.3 sample passes the v0.3 checks as it is, so there is nothing to patch and nothing to keep as a negative case. Brief question Q23 chose a single unpatched copy.

# Rejected alternatives

- Keeping a patched copy next to the unpatched one: it would guard against violations the sample no longer has.

# Related

- [Okf](/references/okf.md)
- [Test fixtures](/conventions/test-fixtures.md)
