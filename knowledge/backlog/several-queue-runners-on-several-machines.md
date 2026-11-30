---
type: Backlog Item
title: Several queue runners on several machines
description: Let runners on different machines work one queue, claiming a change through a pushed branch instead of a local run.json.
status: draft
state: open
priority: low
origin: interview
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T18:54:00+01:00 }
sources: []
---

# Idea

The queue runner keeps its claim in a git-ignored `.specfold/run.json`, so only one runner per repository can work a queue safely. `specfold next` already skips a change while a `feat/<change>` or `plan/<change>` branch exists locally or on `origin` (change `add-queue-runner`, [the CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)). What remains for several hosts sharing one queue is claiming a change atomically across machines, for example by pushing its branch first, so two runners never start the same change between a fetch and a push.

# Why it waits

One runner per repository is enough until a team actually runs several hosts; a remote claim also needs `push` in the unattended permissions. Proposed in the interview of `add-queue-runner` (2026-11-30).

# Related

- [Add queue runner](/backlog/add-queue-runner.md)
