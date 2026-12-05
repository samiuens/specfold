---
type: Decision
title: Shared OKF value semantics
description: Absent values, instants, actors and current human verification are defined once and shared by validate, lookup, audit and gate.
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

One module defines how OKF values are read: which values count as absent (null, empty string, empty list), how a timestamp parses (date-time with offset, or date only as start of day in UTC), which actors are valid and which is human, and which verification events are current. Validate, lookup, audit and gate all call it.

# Why

OKF v0.3 states these reading rules once for consumers (§5 and §11.2). Four commands each reading the values their own way would drift apart, and the same concept would get different verdicts from different commands.

# Rejected alternatives

- Patching each call site: lookup kept a bare `Date.parse` on `stale_after` and so treated a malformed value as fresh, which v0.3 forbids. Every site would need the same fix and a later one would miss it again.

# Related

- [Okf](/references/okf.md)
- [Deterministic CLI](/decisions/deterministic-cli.md)
- [Humans verify only](/decisions/humans-verify-only.md)
