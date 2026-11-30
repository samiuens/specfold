---
type: Decision
title: Agent latitude by level and category, with a hard floor
description: Users set beforehand what agents may decide alone, by level and category; five categories form a hard floor that is never delegated.
status: draft
decision: accepted
change: 2026-11-30-add-agent-latitude-and-ready
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T09:10:00+01:00 }
sources:
  - id: brief-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/brief.md
  - id: design-2026-11-30-add-agent-latitude-and-ready
    resource: ../../openspec/changes/archive/2026-11-30-add-agent-latitude-and-ready/design.md
---

# Decision

A repository sets in `specfold.yaml`, under `autonomy`, how much an agent may decide without the user. Decisions fall into fixed categories (`naming`, `internal-structure`, `test-layout`, `message-wording`, `refactor`, `edge-case`, `dev-dependency`, `runtime-dependency`, `public-interface`, and the floor below). A level gives every category one effect: `off` asks live, as before this decision; `strict` parks everything; `balanced` decides the five low-risk categories; `broad` also decides edge cases outside the specs and development dependencies. `decide` and `park` lists move single categories, a brief's `Agent latitude` section moves them for one change, and a personal override in `.specfold/local.yaml` may only tighten the frame ([specfold autonomy](/capabilities/specfold-autonomy.md)).

`scope`, `foreign-files`, `security`, `secrets` and `permissions` form the hard floor: no level, list or brief delegates them, and trying to is an error rather than a silent correction. Decided by the maintainer on 2026-11-30 (change `add-agent-latitude-and-ready`).

# Why

Unattended runs stall when every ambiguity stops for a question, and they go wrong when an agent guesses on something that matters. A frame the user sets before the run turns "ask or guess" into a lookup: inside the frame the agent decides and logs the decision for the PR, outside it the change parks. Categories keep the frame small enough to read in one table; levels give a sensible default without listing all of them.

The floor covers what changes the deal itself (what is built, whose files are touched) or what cannot be taken back once it leaves the machine (security, secrets, the permissions agents run with).

# Considered options

- **Checking the setting only in `doctor`:** rejected, because every other command would then act on a broken frame; the settings loader rejects it, and `doctor` D2 reports the same error.
- **No personal override:** rejected; a person who wants to be asked on their own machine can tighten the frame in `.specfold/local.yaml`, next to the parallel limit, but cannot loosen the team's rule.
- **Shipping the block commented out:** rejected in favour of a live `level: off`, so `specfold autonomy set` has a line to edit and the default is visible.
- **Blocking in the gate on a broken brief section:** deferred; the change check reports it as B5, the gate warns until the next major, as for every new gate rule.

# Related

- [Rather ask than assume](/decisions/rather-ask-than-assume.md)
- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Agent permissions declared in specfold.yaml](/decisions/agent-permissions.md)
- [specfold parallel](/capabilities/specfold-parallel.md)
