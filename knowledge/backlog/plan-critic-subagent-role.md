---
type: Backlog Item
title: Plan-critic subagent role
description: A read-only subagent on a different model that reviews a brief, specs and task breakdown before the user approves the plan.
status: draft
state: promoted
change: add-plan-critic
priority: high
origin: interview
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T09:12:00+01:00 }
---

# Idea

The plan names an optional `plan-critic` subagent: read-only, on a different model than the planner. Before the user approves a plan it reviews the brief, specs and execution plan for missing scenarios, hidden assumptions, overlapping file ownership, groups that cannot really run in parallel, groups too big for one subagent, tasks without `Done when:` and hidden dependencies. Its findings go back to the planner, which turns open points into interview questions instead of guessing.

Before a change is marked ready, the critic also does a dry run over the task packets (`specfold tasks packet <change> <group>`): for each group it checks that the packet alone is enough to implement the group without asking, and lists every decision an implementer would have to take, with its autonomy category, so the planner can settle it or the user can widen the change's latitude.

# Why it waits

M8 ships five roles; for now `specfold tasks check` covers the mechanical part of the review (metadata, overlaps, cycles, size limits), and the planner reviews the rest itself. A critic on a second model pays off once plans regularly miss things the checks cannot see.

Decided in M8's planning interview (2026-10-28). Promoted to high priority with the dry run on 2026-11-30, together with the ready state ([ready is an explicit marker](/decisions/explicit-ready-marker.md)): unattended runs make a plan's gaps cost more, because nobody is there to answer.

Implemented by the change `add-plan-critic` (2026-11-30): the read-only `plan-critic` role on `sonnet`, the review step in the planner and `sf-plan` after the artifact checks and before the change is marked ready, and the `plan_critic` setting, on by default and reported by `status --json` ([a read-only plan critic reviews a plan before it is marked ready](/decisions/plan-critic.md), [specfold plan critic](/capabilities/specfold-plan-critic.md)).

# Related

- [Every change is broken down into task groups](/decisions/task-breakdown.md)
- [Rather ask than assume](/decisions/rather-ask-than-assume.md)
