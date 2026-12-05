---
type: Capability
title: specfold index
description: Why bundle indexes are generated instead of written, and where the contract for specfold index lives.
status: draft
change: 2026-12-05-adopt-okf-v0-3
resource: ../../openspec/specs/specfold-index/spec.md
spec: openspec/specs/specfold-index/spec.md
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-26T10:28:56+01:00 }
sources:
  - id: proposal
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-index/proposal.md
  - id: design
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-index/design.md
  - id: proposal-2026-11-02-fix-migration-findings
    resource: ../../openspec/changes/archive/2026-11-02-fix-migration-findings/proposal.md
  - id: design-2026-11-02-fix-migration-findings
    resource: ../../openspec/changes/archive/2026-11-02-fix-migration-findings/design.md
  - id: proposal-2026-12-05-adopt-okf-v0-3
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/proposal.md
  - id: design-2026-12-05-adopt-okf-v0-3
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/design.md
---

# Why

Indexes are the entry point of every lookup: an agent reads `index.md`, picks one to three concepts and stops. Hand-written indexes drift from the files they list and cost agents tokens to maintain. `specfold index` builds them deterministically from frontmatter, so `--check` can run in CI (gate rule G2) and indexes never need a manual merge. See [Deterministic CLI](/decisions/deterministic-cli.md).

Indexes also connect code and knowledge: `see knowledge:` comments in files matching `source_globs` show up under the concept they cite, as described in [code comments point to knowledge](/decisions/code-comments-point-to-knowledge.md).

# Choices made while specifying

- Folder titles and descriptions live in `specfold.yaml` under `folders`, because folder indexes may not carry frontmatter in OKF.
- Deprecated concepts stay listed and marked, so agents see them but know not to rely on them.
- A reference to a missing concept only warns here; blocking is gate rule G14.
- A `see knowledge:` pointer may list several comma-separated paths, and every path is indexed under its concept.
- The root index declares OKF v0.3 and keeps the other root frontmatter. `okf_version` is set through the YAML document model, not by line edits, so title, description, license, extension keys, order and comments survive ([root index frontmatter is edited in place](/decisions/root-index-frontmatter-edited-in-place.md)).

# Related

- [specfold CLI](/architecture/specfold-cli.md)
- [specfold validate](/capabilities/specfold-validate.md)
