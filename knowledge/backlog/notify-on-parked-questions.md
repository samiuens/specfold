---
type: Backlog Item
title: Notify on parked questions
description: Tell the user when an unattended run parks a change with a new question, for example by desktop or chat notification.
status: draft
state: open
priority: low
origin: interview
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T11:10:00+01:00 }
sources: []
---

# Idea

When an unattended run parks a change, the open question waits in `specfold questions list` until the user looks. A notification (desktop, chat or a GitHub mention) when a new question is parked would let the user answer sooner and keep a queue moving.

# Why it waits

The question inbox comes first (`add-park-and-question-inbox`), and which channel fits depends on how unattended runs are hosted, which the queue runner decides. Proposed in the interview of `add-park-and-question-inbox` (2026-11-30).

# Related

- [Add park and question inbox](/backlog/add-park-and-question-inbox.md)
- [Add queue runner](/backlog/add-queue-runner.md)
