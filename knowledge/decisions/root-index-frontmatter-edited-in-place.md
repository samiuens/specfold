---
type: Decision
title: Root index frontmatter is edited in place
description: specfold index sets okf_version through the YAML document model, keeping other root keys, order and comments, instead of line edits.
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

`specfold index` sets `okf_version` to `"0.3"` in the bundle-root frontmatter through the YAML library's document model. Other keys keep their order, comments and quoting. Frontmatter that does not parse to a mapping is replaced by `okf_version` alone.

# Why

OKF v0.3 asks a producer that regenerates the root index to keep its existing frontmatter, which may hold `title`, `description`, `license` and extension keys. The document model handles flow style, multi-line values and unusual quoting without special cases, and the kit already edits YAML this way elsewhere.

# Rejected alternatives

- Line edits with a fallback to rewriting: they lose metadata on forms that are not plain `key: value` lines.

# Related

- [Okf](/references/okf.md)
- [specfold index](/capabilities/specfold-index.md)
