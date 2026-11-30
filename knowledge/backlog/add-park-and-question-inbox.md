---
type: Backlog Item
title: Add park and question inbox
description: Agents log decided assumptions for the PR, park a change outside the frame, and collect open questions in specfold questions.
status: draft
state: promoted
change: add-park-and-question-inbox
priority: high
origin: human
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T09:09:41+01:00 }
sources: []
---

# Idea

Make agents act on the autonomy frame in unattended runs. A decision inside the frame is taken and logged as an assumption (category, question, choice, reason) that ends up in the PR body for review; more than `max_assumptions` of them park the change for review. A decision outside the frame parks the change: the run stops working on it, records the open question with its owner, and moves on. `specfold questions` lists the parked questions across changes so the user can answer them in one sitting, and an answer un-parks the change. This change also updates [rather ask than assume](/decisions/rather-ask-than-assume.md) for unattended runs.

# Why it waits

It needs the frame and the ready state first, which `add-agent-latitude-and-ready` adds. Proposed with that change (2026-11-30).

# Related

- [Agent latitude by level and category, with a hard floor](/decisions/agent-latitude-levels.md)
- [specfold autonomy](/capabilities/specfold-autonomy.md)
