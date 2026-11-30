---
type: Backlog Item
title: Add queue runner
description: specfold next across ready changes and queue low and high water marks, on top of the unattended permissions profile of add-unattended-permissions.
status: draft
state: promoted
change: add-queue-runner
priority: medium
origin: human
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T17:12:00+01:00 }
sources: []
---

# Idea

`specfold next` picks the next ready change across all changes, in the order of `specfold status --ready`, so a host can work through a queue unattended. Low and high water marks for the queue tell the user when to plan more and when to stop planning.

What a run may do outward (push, open a PR) while nobody watches moved into its own change, `add-unattended-permissions`, which this one depends on (brief Q1 of that change, 2026-11-30): a `permissions.unattended` block, read through `permissions show --unattended` and enforced in Claude Code by `.claude/settings.unattended.json` ([an unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)). The runner's own check in `sf-run` is the guard for tools without such a file, and for a run started without `--settings`.

A change the refresh check reports as `needs-refresh` is not re-planned by an agent on its own: the runner parks it with a question for the user and moves on to the next ready change. Decided in the interview of `add-refresh-check` (2026-11-30).

# Why it waits

It needs ready changes, parking, the refresh check and the unattended permissions profile first ([add park and question inbox](/backlog/add-park-and-question-inbox.md), [add refresh check](/backlog/add-refresh-check.md)). Proposed with `add-agent-latitude-and-ready` (2026-11-30).

Implemented by the change `add-queue-runner` (2026-11-30): `specfold next` with its claim in `.specfold/run.json`, the `queue` water marks and their hint, and the `sf-run` skill ([the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md), [specfold queue](/capabilities/specfold-queue.md)).

# Related

- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Agent permissions declared in specfold.yaml](/decisions/agent-permissions.md)
- [An unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)
- [Several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)
