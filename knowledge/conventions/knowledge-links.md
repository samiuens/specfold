---
type: Convention
title: Knowledge links
description: Concepts link bundle-absolute (/x.md); OKF v0.3 allows relative links too, and Specfold keeps one form so links survive moves.
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-04T22:45:00+01:00 }
sources:
  - id: change
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/design.md
    title: "adopt-okf-v0-3 design"
---

# Rule of thumb

Links between concepts use bundle-absolute paths, `/decisions/x.md`, never `../` forms. The same goes for path fields that name a concept, such as `superseded_by`.

# Why

OKF v0.3 resolves both forms and no longer recommends one; v0.2 recommended the leading `/`. Specfold keeps a single form because a bundle-absolute link stays correct when the file that holds it moves, and tools and agents can match links by plain string. Brief question Q13 kept this convention. The rule is also written in `AGENTS.md` section 6.

# Related

- [Okf](/references/okf.md)
- [Knowledge profile](/decisions/knowledge-profile.md)
