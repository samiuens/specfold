---
type: Decision
title: Ready is an explicit marker
description: Ready is an explicit marker in .openspec.yaml, set only when the ready check passes, rather than a state derived on the fly.
status: draft
decision: accepted
change: 2026-11-30-add-agent-latitude-and-ready
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T17:50:02+01:00 }
sources:
  - id: brief-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/brief.md
  - id: design-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/design.md
---

# Decision

A change is ready when an agent can implement it without the user. `specfold change check <change> --ready` checks that: the usual brief, knowledge and tasks rules, plus `openspec validate --strict` (R1), a `Done when:` with a command in backticks or a known scenario id for every task (R2), declared dependencies in `x-depends-on` (R3), a recorded base commit `x-base` that HEAD contains (R4), an autonomy frame that resolves (R5), no open question in `questions.md` (R6), and no merge since `x-base` that touches what the plan covers (R7). `--mark` then writes `x-ready: { by, at }` into the change's `.openspec.yaml`, and `x-base` as the merge base with the default branch when none is recorded; it writes nothing when a criterion fails ([specfold change check](/capabilities/specfold-change-check.md)). Decided by the maintainer on 2026-11-30 (change `add-agent-latitude-and-ready`).

`specfold status` treats a marked change that still passes as `ready` and lists ready changes, dependencies first, with `--ready`; gate rule G20 warns when a branch touches a marked change that no longer passes ([specfold tasks](/capabilities/specfold-tasks.md), [specfold gate](/capabilities/specfold-gate.md)).

When R7 fails, the marked plan is stale: `specfold status` shows `needs-refresh` and G20 warns. After a reviewed re-plan, `change check --ready --mark --refresh` rewrites `x-base` to the new merge base and `x-ready` to the new actor and time ([a ready plan goes stale by overlap](/decisions/stale-plan-by-overlap.md)).

# Why

Ready is a hand-off: someone decided the plan is done. A derived state cannot tell a change still being planned from one that was finished and later broke, so the gate would warn on every planning PR. The marker records the hand-off; the check stays derived, so a stale marker never counts as ready.

The keys live in `.openspec.yaml` because tools read them, not people: OpenSpec 1.17 accepts unknown keys there, next to its own `schema` and `skip_specs`.

# Considered options

- **Ready derived on the fly, no marker:** rejected, see above.
- **Dependencies in a `## Depends on` section of the brief:** rejected; a list in YAML is read without parsing prose.
- **The base as HEAD at marking time, or written when the change is created:** rejected; the merge base names what the plan saw of the default branch, independent of the change's own commits.
- **Only humans may mark:** rejected; the marker records its actor, skills mark only after the user approved the plan, and the brief's human confirmation stays the trust signal ([humans verify only](/decisions/humans-verify-only.md)).

# Related

- [Agent latitude by level and category, with a hard floor](/decisions/agent-latitude-levels.md)
- [Every change is broken down into task groups](/decisions/task-breakdown.md)
