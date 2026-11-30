---
type: Backlog Item
title: Add queue runner
description: specfold next across ready changes, queue low and high water marks, and an unattended permissions profile.
status: draft
state: open
priority: medium
origin: human
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T17:12:00+01:00 }
sources: []
---

# Idea

`specfold next` picks the next ready change across all changes, in the order of `specfold status --ready`, so a host can work through a queue unattended. Low and high water marks for the queue tell the user when to plan more and when to stop planning, and an unattended permissions profile sets what an agent may do outward (push, open a PR) while nobody watches.

A change the refresh check reports as `needs-refresh` is not re-planned by an agent on its own: the runner parks it with a question for the user and moves on to the next ready change. Decided in the interview of `add-refresh-check` (2026-11-30).

# Why it waits

It needs ready changes, parking and the refresh check first ([add park and question inbox](/backlog/add-park-and-question-inbox.md), [add refresh check](/backlog/add-refresh-check.md)). Proposed with `add-agent-latitude-and-ready` (2026-11-30).

# Related

- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Agent permissions declared in specfold.yaml](/decisions/agent-permissions.md)
