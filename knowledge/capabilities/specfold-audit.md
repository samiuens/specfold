---
type: Capability
title: specfold audit
description: Why audit reports slow decay in the bundle, and where the contract for specfold audit lives.
status: draft
spec: openspec/specs/specfold-audit/spec.md
resource: ../../openspec/specs/specfold-audit/spec.md
change: 2026-12-05-adopt-okf-v0-3
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-26T15:22:47+01:00 }
sources:
  - id: proposal-2026-10-26-add-specfold-audit
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-audit/proposal.md
  - id: design-2026-10-26-add-specfold-audit
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-audit/design.md
  - id: proposal-2026-10-26-add-specfold-backlog
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-backlog/proposal.md
  - id: design-2026-10-26-add-specfold-backlog
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-backlog/design.md
  - id: proposal-2026-12-05-adopt-okf-v0-3
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/proposal.md
  - id: design-2026-12-05-adopt-okf-v0-3
    resource: ../../openspec/changes/archive/2026-12-05-adopt-okf-v0-3/design.md
---

# Why

`specfold validate` blocks what is broken now. Knowledge also decays slowly: references pass their `stale_after`, drafts sit unverified, links point at deprecated concepts, concepts become unreachable, and specs lose their capability card. `specfold audit` reports all of this deterministically. The `sf-audit` skill then only proposes fixes ([deterministic CLI](/decisions/deterministic-cli.md)), and a scheduled job can open an issue when the exit code is 1.

# Choices made while specifying and building

- **Unverified needs an age.** A concept without `verified` becomes a finding only after `audit.unverified_after_days` (default 30). Otherwise every fresh draft would be a finding and exit 1 would mean nothing.
- **What counts as a reference.** Links between concepts count, as do `see knowledge:` references in code and bundle-absolute paths named in the root `AGENTS.md` or `CLAUDE.md`. Generated indexes and the log don't. The instruction files were added after the first run on the template: there the code-comment convention is linked only from `AGENTS.md`.
- **Exempt folders.** `vision/` and `backlog/` concepts stand alone by nature. Capability cards with an existing spec are reachable through that spec.
- **The finding points at the fix.** A link to a deprecated concept is reported on the concept that links, at the line of the link.
- **Promises and ideas age too.** A6 reports an open commitment past its trigger date, A7 one without a vision link, and A8 an open backlog item no commit has touched for `audit.backlog_untouched_days` (default 180). A8 needs git history and is skipped without it ([specfold backlog](/capabilities/specfold-backlog.md), [specfold commitments](/capabilities/specfold-commitments.md)).
- **No double checks.** Normative words in knowledge are already blocked by `specfold validate` (P9), so audit doesn't repeat that rule.
- **Audit reads values like the rest.** A1 accepts date-only `stale_after`, treats null or empty as absent and leaves unparseable values to validate. A2 counts only human verification events at or after `generated.at`, the same rule as OKF v0.3 trust tiers ([shared OKF value semantics](/decisions/shared-okf-value-semantics.md)).

# Related

- [specfold change check](/capabilities/specfold-change-check.md)
- [specfold CLI](/architecture/specfold-cli.md)
