---
type: Decision
title: A ready plan goes stale by overlap
description: A ready plan is stale when commits since x-base touch its owned files, modified main specs or delta concepts; dependencies and generated files never count.
status: draft
decision: accepted
change: 2026-11-30-add-refresh-check
generated: { by: omp/claude-opus-5-5, at: 2026-11-30T17:42:49+01:00 }
sources:
  - id: brief-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/brief.md
  - id: design-2026-11-30-add-refresh-check
    resource: ../../openspec/changes/archive/2026-11-30-add-refresh-check/design.md
---

# Decision

A change marked ready was planned against `x-base`. Its plan is stale when a commit in `x-base..<default>` changed a path the plan covers: a file a task group owns outside the knowledge bundle folder, the main spec `openspec/specs/<cap>/spec.md` of any capability with a delta spec in the change (new capabilities included), or a concept named by an op in `knowledge.md`. Ready rule R7 reports one error per such path, naming the commits and why the path counts, so `specfold status` shows the change as `needs-refresh` and gate rule G20 warns ([specfold change check](/capabilities/specfold-change-check.md), [specfold tasks](/capabilities/specfold-tasks.md)). Decided by the maintainer on 2026-11-30 (change `add-refresh-check`).

- **Which changes.** Only a change that carries `x-ready`, or is being marked by `--mark`, and has no ticked task. Once a run has started, implementers work against the current branch.
- **The range.** The default branch resolves as `--mark` resolves it: `origin/HEAD`, else `origin/main`. The CLI never fetches; the skills and the later queue runner fetch first. Without either ref, R7 is a single warning that it cannot check, and the change can still be ready.
- **Commits that never count.** A commit of the change itself or of a dependency in `x-depends-on` is skipped whole: its `Task:` trailer names that change, or it touches `openspec/changes/<name>/` or, for a dependency, its archive folder. Other commits without a trailer, such as a dependency's sync or retro commits, still count.
- **Paths that never count.** `knowledge/**/index.md` and `knowledge/log.md` always, plus the globs of `refresh.ignore` in `specfold.yaml`. The kit lists both bundles, the template manifest and `docs/commands.md` there, because every CLI change regenerates them. Ignoring wins over every covered kind.
- **Concepts count only through the delta.** The Knowledge group of every change owns `knowledge/**`, so owned globs inside the bundle folder are skipped by path, whatever the group's `agent`.
- **Clearing it.** `specfold change check <change> --ready --mark --refresh` rewrites `x-base` to the current merge base and `x-ready` to the new actor and time after a reviewed re-plan, and refuses while the merge base has not moved ([ready is an explicit marker](/decisions/explicit-ready-marker.md)).

# Why

A ready marker is a promise that an agent can implement the plan without the user. Merges that rewrite the files a group owns, the main spec a delta modifies or a concept the knowledge delta updates break that promise silently: the implementer would work against assumptions that no longer hold. Overlap between what merged and what the plan names is cheap to compute from `git log`, deterministic, and exactly what a reviewer would look at; it errs toward asking for a review, which the refresh step makes short. Dependencies are exempt because the plan already expected what they change, and generated files are exempt because every change touches them, so they would make every plan stale at once.

# Considered options

- **Fetching inside the CLI:** rejected; the CLI stays offline and deterministic ([deterministic CLI](/decisions/deterministic-cli.md)), and the skills and the queue runner fetch before they check.
- **A new gate rule instead of G20:** rejected; G20 already warns for every ready-rule error of a touched marked change, so R7 reaches the gate without new plumbing.
- **Counting the Knowledge group's owned globs:** rejected; `knowledge/**` would make every merged concept a conflict for every ready change. Concepts count through `knowledge.md` alone.
- **Telling the Knowledge group by its `agent`:** rejected; the field is not reliable, since an earlier change's Knowledge group used `implementer`. The exclusion goes by path.
- **Exempting only a dependency's commits with a trailer:** rejected; its archive commit carries no trailer but writes its main specs. A commit touching the dependency's change or archive folder is skipped whole.
- **Skipping R7 on the first `--mark`:** rejected; a first mark would then write a marker that `status` reports as `needs-refresh` at once.
- **Counting the change's own commits:** rejected; its planning commits touch the very artifacts it covers, so every change would be stale against itself.

# Related

- [Ready is an explicit marker](/decisions/explicit-ready-marker.md)
- [Add queue runner](/backlog/add-queue-runner.md)
- [Agent layer](/architecture/agent-layer.md)
