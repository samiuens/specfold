# Design

## Context

See proposal.md - Why. All three fixes are local; only the archive fallback needs a choice of where it lives.

## Goals / Non-Goals

- Goal: each fix comes with a test that fails before it.
- Non-goal: an archive fallback for `status`, `trace`, `tasks` or any writing command.

## Decisions

### A separate resolver for read-only commands

`changeDir` keeps resolving only active changes, so every writer keeps refusing an archived one. A new `readableChangeDir(config, change)` in `tasks/command.ts` returns the active folder when it exists, else the one folder in `openspec/changes/archive/` whose name is `<YYYY-MM-DD>-<change>`. Several matches (a name archived twice) are an environment error naming them; none is the existing unknown-change error. The list commands read their log files from the folder it returns instead of building `openspec/changes/<change>/`.

Rejected: a fallback inside `changeDir`, which would let `add` and `answer` write into the archive.

### Quoted marker values

`ready.ts` builds the flow map's scalars with `type: "QUOTE_DOUBLE"`, so the line reads `x-ready: { by: "human:alice", at: "2026-12-06T12:00:00+01:00" }`. Reading accepts both forms, as today.
