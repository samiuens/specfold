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

The queue runner keeps its claim in a git-ignored `.specfold/run.json`, so only one runner per repository can work a queue safely. Several hosts could share one queue if a runner claimed a change by pushing its branch first and `specfold next` skipped changes with a claimed branch on the remote.

# Why it waits

One runner per repository is enough until a team actually runs several hosts; a remote claim also needs `push` in the unattended permissions. Proposed in the interview of `add-queue-runner` (2026-11-30).

# Related

- [Add queue runner](/backlog/add-queue-runner.md)
