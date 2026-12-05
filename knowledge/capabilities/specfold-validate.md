---
type: Capability
title: specfold validate
description: Why the kit has its own OKF and profile validator, and where its contract lives.
status: draft
change: 2026-12-05-adopt-okf-v0-3
resource: ../../openspec/specs/specfold-validate/spec.md
spec: openspec/specs/specfold-validate/spec.md
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-26T10:13:17+01:00 }
sources:
  - id: proposal
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-validate/proposal.md
  - id: design
    resource: ../../openspec/changes/archive/2026-10-26-add-specfold-validate/design.md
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

OKF ships no validator, and every agent, hook and CI job needs the same verdict on whether a bundle is well-formed. `specfold validate` is therefore the reference check for the kit: the three OKF conformance rules, the Specfold profile on top, and bundle-internal links. `--okf-only` keeps it useful for any OKF bundle, including bundles without `specfold.yaml`. See [Deterministic CLI](/decisions/deterministic-cli.md) and [OKF](/references/okf.md).

Rule ids are stable (`OKF-1` to `OKF-3`, `P1` to `P15`, `L1`, `L2`), so hooks, the gate (rule G1) and agents can react to specific findings.

# Choices made while specifying and building

- Warnings appear in human output only as a count; agents read them from `--json`.
- Broken links follow `gate.block_on_broken_links`, and `--okf-only` ignores them, because OKF requires consumers to tolerate broken links.
- Backlog items, deferred commitments and visions have their own key rules (P12-P14). A commitment without `committed_by` only warns, so an agent can draft a promise that a human then claims ([specfold commitments](/capabilities/specfold-commitments.md)).
- The upstream OKF sample passes `--okf-only` without patches. See [acme_retail fixture](/decisions/acme-retail-unpatched-fixture.md).
- OKF v0.3 conformance: a file without frontmatter (OKF-1) or without `type` (OKF-2) is not a concept, so `--okf-only` only warns, while the profile mode and unparseable frontmatter stay errors.
- Timestamps are split by key: date-only (start of day in UTC) is accepted for `stale_after`, `sources[].last_modified` and `usage_window`, while `generated.at` and `verified[].at` stay date-times with an offset. Any `<scheme>:<id>` is a valid actor; only `human:` counts as human.
- P15 checks `superseded_by`: one path to another concept in the bundle, on a concept with `status: deprecated`.
- Value reading is shared with the other commands ([shared OKF value semantics](/decisions/shared-okf-value-semantics.md)).

# Related

- [specfold CLI](/architecture/specfold-cli.md)
- [Specs vs knowledge](/decisions/specs-vs-knowledge.md)
