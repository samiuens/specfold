---
type: Decision
title: Unprefixed extension keys
description: Specfold keeps its own frontmatter keys unprefixed although OKF v0.3 recommends x-<producer>-<name>, because renaming breaks every user bundle.
status: draft
decision: accepted
change: 2026-12-05-adopt-okf-v0-3
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-04T22:45:00+01:00 }
sources:
  - id: change
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/design.md
    title: "adopt-okf-v0-3 design"
---

# Decision

Specfold's own frontmatter keys (for example `change`, `spec` and `decision`) keep their current names. OKF v0.3 recommends extension keys of the form `x-<producer>-<name>` and says future versions define no key starting with `x-`; it allows unknown keys at any level.

# Why

The recommendation is a SHOULD, not a conformance rule, and consumers keep unknown keys either way. Renaming would change the frontmatter of every concept in every user bundle and break every tool that reads those keys, for no gain in conformance. Brief question Q4 chose to keep the names and record the reason here.

# Rejected alternatives

- Renaming now: a breaking change to every bundle for a recommendation that nothing enforces.
- Renaming later: the cost only grows with the number of bundles, so waiting does not make it cheaper.

# Related

- [Okf](/references/okf.md)
- [Knowledge profile](/decisions/knowledge-profile.md)
