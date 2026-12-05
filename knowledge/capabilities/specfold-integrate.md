---
type: Capability
title: specfold integrate
description: Why the merge queue's order, states and lock live in the CLI while agents rebase, verify and merge.
status: draft
spec: openspec/specs/specfold-integrate/spec.md
resource: ../../openspec/specs/specfold-integrate/spec.md
change: 2026-12-05-add-parallel-changes
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-05T20:25:28+01:00 }
sources:
  - id: design-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
  - id: brief-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/brief.md
  - id: proposal-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/proposal.md
  - id: design-2026-12-05-add-parallel-changes
    resource: ../../openspec/changes/archive/2026-12-05-add-parallel-changes/design.md
---

# Why

Several changes finish at about the same time, and each is only known to be good against the base it started from. The merge queue brings them onto the default branch one at a time, each rebased and verified again against what merged before it ([parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)). `specfold integrate` is the deterministic part of that queue; the rebase, regeneration, re-verify and merge are agent work, because they need judgment and Git and GitHub access ([deterministic CLI](/decisions/deterministic-cli.md)).

# Choices made while specifying and building

- **Candidates are branches, read without checkout.** A candidate is a `feat/<change>` branch whose change is active with every task ticked, or already archived there (integrated, waiting for its merge), and not merged. `list` reads branches and files with `git for-each-ref`, `git ls-tree` and `git show`, so it never disturbs a worktree.
- **A reproducible order.** Dependencies first, then the order changes finished, measured by the author date of the newest commit that touched the active `tasks.md`. Rebases and the archive commit keep that date, so every machine gets the same queue. Cycles and unmet dependencies show as `blocked` or `waits for <dep>` with the reason.
- **One lock for the integration turn.** `lock` takes a file in the git dir with an exclusive open and records host, change and start time. There is no pid, since agent tools run in short-lived shells; a lock is stale after 6 hours, and an unparseable file counts as stale too. A stale lock is reported and removed only by `unlock --stale`, never broken silently.
- **Merged includes squash merges.** A branch counts as merged when the default branch holds its archive folder, which `git cherry` alone would miss; [specfold wt](/capabilities/specfold-wt.md) uses the same test.
- **Early `ready` is a skill concern.** `list` calls a change `ready` once its tasks are ticked, which can happen before its runner has verified it; `sf-parallel` takes only a change whose runner returned `DONE`, rather than the CLI knowing about runners.

# Related

- [Parallel changes through a merge queue](/decisions/parallel-changes-and-merge-queue.md)
- [The CLI picks the next change, the sf-run skill runs it](/decisions/queue-runner.md)
- [An unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)
- [specfold queue](/capabilities/specfold-queue.md)
- [specfold parallel](/capabilities/specfold-parallel.md)
