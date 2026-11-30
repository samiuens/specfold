---
type: Backlog Item
title: Add refresh check
description: Mark a ready change needs-refresh when merges since its x-base touch what it plans.
status: draft
state: promoted
change: add-refresh-check
priority: medium
origin: human
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T09:09:42+01:00 }
sources: []
---

# Idea

A ready change was planned against `x-base`. When merges since then touch files its task groups own, specs it modifies or concepts it links, the plan may no longer hold. A refresh check compares the default branch with `x-base` and reports such a change as `needs-refresh` in `specfold status` and the gate, so it is re-planned before a run picks it up.

# Why it waits

The ready state and `x-base` come first (`add-agent-latitude-and-ready`); which overlaps count needs real queues to tune. Proposed with that change (2026-11-30).

# Related

- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
