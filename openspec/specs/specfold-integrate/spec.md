# specfold-integrate Specification

## Purpose
Defines `specfold integrate`, the merge queue's CLI: which finished change branches wait to come onto the default branch, in which order and state, and the one lock per repository that lets a single session integrate at a time.

## Requirements

### Requirement: Integrate command
The CLI SHALL provide `specfold integrate list | lock <change> | unlock <change> | unlock --stale [--json]`, run inside a git repository with `specfold.yaml`. It SHALL exit with 0 on success, 1 when `lock` or `unlock` refuses, and 2 on usage or environment errors, outside a git repository included. `unlock` with both a change and `--stale`, or with neither, SHALL be a usage error.

#### Scenario: Unknown integrate subcommand
- **WHEN** `specfold integrate merge` runs
- **THEN** the command exits with 2 and names `list`, `lock` and `unlock`

#### Scenario: Unlock with change and stale
- **WHEN** `specfold integrate unlock add-export --stale` runs
- **THEN** the command exits with 2 and removes nothing

#### Scenario: Unlock without argument
- **WHEN** a lock exists and `specfold integrate unlock` runs without a change and without `--stale`
- **THEN** the command exits with 2 naming `unlock <change>` and `unlock --stale`, and the lock file is unchanged

#### Scenario: Outside git
- **WHEN** `specfold integrate list` runs in a folder with `specfold.yaml` that is not in a git repository
- **THEN** the command exits with 2

### Requirement: Integration base
`integrate list` SHALL compare against `origin/HEAD`, else `origin/main`, and SHALL never fetch. When neither exists, it SHALL exit with 2, naming both.

#### Scenario: No base to compare with
- **WHEN** neither `origin/HEAD` nor `origin/main` exists and `specfold integrate list` runs
- **THEN** the command exits with 2 naming `origin/HEAD` and `origin/main`

### Requirement: Integration candidates
The candidates SHALL be the local branches `feat/<change>` that have a commit whose change the base lacks, commits the base holds in rebased form counting as merged, and whose tree holds either `openspec/changes/<change>/` with a `tasks.md` whose tasks are all ticked, or `openspec/changes/archive/<date>-<change>/`.

#### Scenario: Finished change branch listed
- **WHEN** local branch `feat/a` holds `openspec/changes/a/tasks.md` with every task ticked and a commit `origin/main` lacks, and `specfold integrate list` runs
- **THEN** `a` is listed on `feat/a`

#### Scenario: Unfinished change left out
- **WHEN** local branch `feat/b` holds `openspec/changes/b/tasks.md` with an open task
- **THEN** `specfold integrate list` does not list `b`

#### Scenario: Archived change branch listed
- **WHEN** local branch `feat/c` holds `openspec/changes/archive/2026-12-05-c/` and a commit `origin/main` lacks
- **THEN** `specfold integrate list` lists `c`

#### Scenario: Merged change branch left out
- **WHEN** every commit of local branch `feat/a`, whose tasks are all ticked, is on `origin/main` in rebased form
- **THEN** `specfold integrate list` does not list `a`

### Requirement: Archived on the base counts as merged
A branch `feat/<change>` SHALL also count as merged, and so not be a candidate, when the base's tree holds a folder `openspec/changes/archive/<date>-<change>/`, so a squash-merged change leaves the queue.

#### Scenario: Squash-merged change branch left out
- **WHEN** local branch `feat/a` holds the archived change `a`, `origin/main` holds its commits only as one squashed commit and holds `openspec/changes/archive/2026-12-05-a/`, and `specfold integrate list` runs
- **THEN** `a` is not listed

### Requirement: Queue order
`integrate list` SHALL order the candidates so that each comes after every candidate its `x-depends-on` names, read from its `.openspec.yaml` on its branch; ties SHALL go by the author date of the newest commit on the branch that added or modified `openspec/changes/<change>/tasks.md`, oldest first, then by name. Candidates in a dependency cycle SHALL be ordered by that tie-break alone.

#### Scenario: Earlier finished first
- **WHEN** candidates `a` and `b` have no dependencies and the last commit changing `b`'s `tasks.md` has an older author date than the one changing `a`'s
- **THEN** `specfold integrate list` lists `b` before `a`

#### Scenario: Dependency first
- **WHEN** candidate `a` declares `x-depends-on: [b]`, `b` is a candidate, and `a` finished first
- **THEN** `specfold integrate list` lists `b` before `a`

#### Scenario: Order kept after archive
- **WHEN** candidate `a` was archived on its branch after its last task was ticked, and candidate `b` finished later but is not archived
- **THEN** `specfold integrate list` still lists `a` before `b`

### Requirement: Candidate states
Each candidate SHALL have one state: `blocked` when it is in a dependency cycle among candidates, or when its `questions.md` on its branch, in the active or else the archive folder, holds an open question or is malformed; else `waits` when an `x-depends-on` entry is not archived on the base; else `integrated` when the change is archived on its branch and the branch contains the base's tip; else `ready`.

#### Scenario: Waits for a dependency
- **WHEN** candidate `a` declares `x-depends-on: [b]` and `origin/main` holds no archive folder for `b`
- **THEN** `a` is in state `waits` with the reason `waits for b`

#### Scenario: Waits for a change that is not a candidate
- **WHEN** candidate `a` declares `x-depends-on: [b]`, no branch `feat/b` exists, and `b` is active on `origin/main`
- **THEN** `a` is in state `waits` with the reason `waits for b`

#### Scenario: Ready to integrate
- **WHEN** candidate `a` is active with every task ticked, has no open question and no dependency
- **THEN** `a` is in state `ready` with the reason `ready to integrate`

#### Scenario: Integrated
- **WHEN** candidate `a` is archived on `feat/a`, has no open question and no dependency, and `feat/a` contains the tip of `origin/main`
- **THEN** `a` is in state `integrated`

#### Scenario: Integrated branch falls behind
- **WHEN** candidate `a` is archived on `feat/a` and `origin/main` has a commit `feat/a` lacks
- **THEN** `a` is in state `ready`

#### Scenario: Blocked by a parked question
- **WHEN** candidate `a`'s `questions.md` on `feat/a` holds one open question
- **THEN** `a` is in state `blocked` with the reason `blocked: 1 open question`

#### Scenario: Blocked by a malformed questions file
- **WHEN** candidate `a`'s `questions.md` on `feat/a` cannot be parsed
- **THEN** `a` is in state `blocked` with the reason `blocked: malformed questions.md`

#### Scenario: Questions of an archived change
- **WHEN** candidate `a` is archived on `feat/a` and `openspec/changes/archive/2026-12-05-a/questions.md` on `feat/a` holds one open question
- **THEN** `a` is in state `blocked` with the reason `blocked: 1 open question`

#### Scenario: Dependency cycle
- **WHEN** candidate `a` declares `x-depends-on: [b]` and candidate `b` declares `x-depends-on: [a]`
- **THEN** both are in state `blocked`, each with the reason `blocked: dependency cycle a -> b -> a`

### Requirement: Candidate reasons
The reasons SHALL read `blocked: dependency cycle <change> -> ... -> <change>` naming the cycle from its alphabetically first member, `blocked: <n> open question(s)`, `blocked: malformed questions.md`, `waits for <dependencies>` joined by `, `, `integrated` and `ready to integrate`.

#### Scenario: Several dependencies waited for
- **WHEN** candidate `a` declares `x-depends-on: [b, c]` and `origin/main` holds no archive folder for either
- **THEN** `a`'s reason is `waits for b, c`

### Requirement: Integrate list output
Without `--json`, `integrate list` SHALL print one line `<n>. <change> on feat/<change>: <reason>` per candidate in queue order, or `no changes to integrate`, then the lock line. It SHALL exit with 0.

#### Scenario: Empty queue
- **WHEN** no branch is a candidate, no lock exists, and `specfold integrate list` runs
- **THEN** the output is `no changes to integrate` followed by `lock: free`, and the command exits with 0

### Requirement: Lock line
The lock line SHALL read `lock: free` without a lock, `lock: held by <change> since <started_at> on <host>` for a lock, with `, stale` appended for a stale one, and `lock: malformed, stale` for a malformed lock file.

#### Scenario: Lock held line
- **WHEN** the lock holds change `a`, host `box` and a `started_at` of `2026-12-05T10:00:00+01:00` 1 hour ago, and `specfold integrate list` runs
- **THEN** the last line is `lock: held by a since 2026-12-05T10:00:00+01:00 on box`

#### Scenario: Malformed lock line
- **WHEN** the lock file holds `not json` and `specfold integrate list` runs
- **THEN** the last line is `lock: malformed, stale` and the command exits with 0

### Requirement: Integrate list JSON
With `--json`, `integrate list` SHALL print `{"ok": true, "base", "queue": [{"change", "branch", "state", "reason", "dependsOn", "finishedAt"}], "lock"}`, `state` being `blocked`, `waits`, `integrated` or `ready`, `finishedAt` the author date the order uses, and `lock` null or `{"change", "host", "started_at", "stale", "malformed"}`, the first three null for a malformed lock file.

#### Scenario: Queue as JSON
- **WHEN** `a` is the only candidate, in state `ready`, and `specfold integrate list --json` runs without a lock
- **THEN** the output holds `"queue": [{"change": "a", "branch": "feat/a", "state": "ready", "reason": "ready to integrate", ...}]` and `"lock": null`

#### Scenario: Malformed lock as JSON
- **WHEN** the lock file holds `not json` and `specfold integrate list --json` runs
- **THEN** the output holds `"lock": {"change": null, "host": null, "started_at": null, "stale": true, "malformed": true}`

### Requirement: Integration lock
`integrate lock <change>` SHALL create the file `specfold-integrate.lock` in the directory `git rev-parse --git-common-dir` names, as a JSON object with `host`, `change` and `started_at` (now, ISO 8601 with offset), only when no such file exists, and print `locked <change>`. When the file exists, it SHALL exit with 1 naming the holder's change and `started_at`, and whether the lock is stale, leaving the file unchanged.

#### Scenario: Lock taken
- **WHEN** no lock exists and `specfold integrate lock a` runs
- **THEN** `specfold-integrate.lock` in the git common dir holds `"change": "a"`, a `host` and a `started_at` with an offset and no `pid`, and the command exits with 0

#### Scenario: Lock held
- **WHEN** the lock holds change `a` and `specfold integrate lock b` runs
- **THEN** the command exits with 1 naming `a`, and the lock file is unchanged

#### Scenario: Lock shared by worktrees
- **WHEN** `specfold integrate lock a` ran in the main checkout and `specfold integrate lock b` runs in `.claude/worktrees/b/`
- **THEN** the second command exits with 1 naming `a`

### Requirement: Lock only for a candidate
`integrate lock <change>` SHALL refuse with exit 1, writing no lock, a change that `integrate list` does not list, naming `specfold integrate list`.

#### Scenario: Lock for a non-candidate
- **WHEN** no lock exists, no branch `feat/x` exists, and `specfold integrate lock x` runs
- **THEN** the command exits with 1 naming `x` and `specfold integrate list`, and no lock file exists

### Requirement: Lock JSON
With `--json`, `integrate lock` SHALL print `{"ok": true, "lock": {"change", "host", "started_at", "stale", "malformed"}}` with the new lock, and on a refusal `{"ok": false, "error", "lock"}`, `lock` being the existing lock in the same shape as in `integrate list --json`, or null when no lock exists.

#### Scenario: Lock taken as JSON
- **WHEN** no lock exists, `a` is a candidate, and `specfold integrate lock a --json` runs
- **THEN** the output holds `"ok": true` and `"lock": {"change": "a", "host": ..., "started_at": ..., "stale": false, "malformed": false}`

#### Scenario: Lock held as JSON
- **WHEN** the lock holds change `a` 1 hour old and `specfold integrate lock b --json` runs
- **THEN** the command exits with 1 and the output holds `"ok": false`, an `error` naming `a`, and `"lock": {"change": "a", ..., "stale": false, "malformed": false}`

### Requirement: Stale lock
A lock SHALL be stale when its `started_at` is more than 6 hours ago, or when the file is not a JSON object with `host`, `change` and a `started_at` that parses as a date, which also makes it malformed. A stale lock SHALL be reported by `lock` and `list` and SHALL never be removed by them.

#### Scenario: Stale lock reported
- **WHEN** the lock holds change `a` with a `started_at` 7 hours ago and `specfold integrate lock b` runs
- **THEN** the command exits with 1 saying the lock of `a` is stale and naming `specfold integrate unlock --stale`, and the lock file is unchanged

#### Scenario: Old lock
- **WHEN** the lock names another host and a `started_at` 7 hours ago, and `specfold integrate list` runs
- **THEN** the lock line ends with `, stale`

#### Scenario: Malformed lock is stale
- **WHEN** the lock file holds `{"change": 3}` and `specfold integrate lock b` runs
- **THEN** the command exits with 1 saying the lock is malformed and stale and naming `specfold integrate unlock --stale`, and the lock file is unchanged

#### Scenario: Start time not a date
- **WHEN** the lock file holds `{"host": "box", "change": "a", "started_at": "yesterday"}` and `specfold integrate list` runs
- **THEN** the last line is `lock: malformed, stale` and the command exits with 0

### Requirement: Integration unlock
`integrate unlock <change>` SHALL remove the lock only when its `change` is `<change>` and print `unlocked <change>`; for a lock of another change it SHALL exit with 1 naming that change, and for a malformed lock it SHALL exit with 1 naming `specfold integrate unlock --stale`. `integrate unlock --stale` SHALL remove the lock only when it is stale; a lock that is not stale SHALL make it exit with 1. Without a lock, both SHALL print `no lock to remove` and exit with 0.

#### Scenario: Own lock removed
- **WHEN** the lock holds change `a` and `specfold integrate unlock a` runs
- **THEN** the lock file is gone and the command exits with 0

#### Scenario: Lock of another change kept
- **WHEN** the lock holds change `a` and `specfold integrate unlock b` runs
- **THEN** the command exits with 1 naming `a`, and the lock file is unchanged

#### Scenario: Own change on a malformed lock
- **WHEN** the lock file holds `not json` and `specfold integrate unlock a` runs
- **THEN** the command exits with 1 naming `specfold integrate unlock --stale`, and the lock file is unchanged

#### Scenario: Live lock not removed as stale
- **WHEN** the lock has a `started_at` 1 hour ago and `specfold integrate unlock --stale` runs
- **THEN** the command exits with 1 and the lock file is unchanged

#### Scenario: Stale lock removed on request
- **WHEN** the lock has a `started_at` 7 hours ago and `specfold integrate unlock --stale` runs
- **THEN** the lock file is gone and the command exits with 0

#### Scenario: Malformed lock removed on request
- **WHEN** the lock file holds `not json` and `specfold integrate unlock --stale` runs
- **THEN** the lock file is gone and the command exits with 0

#### Scenario: No lock to remove
- **WHEN** no lock exists and `specfold integrate unlock a` runs
- **THEN** the output is `no lock to remove` and the command exits with 0

### Requirement: Unlock JSON
With `--json`, `integrate unlock` SHALL print `{"ok": true, "removed", "lock"}`, `removed` being true when it removed the lock and `lock` the removed lock in the shape of `integrate list --json`, or `"removed": false` and `"lock": null` without a lock, and on a refusal `{"ok": false, "error", "lock"}` with the kept lock.

#### Scenario: Unlock as JSON
- **WHEN** the lock holds change `a` and `specfold integrate unlock a --json` runs
- **THEN** the output holds `"ok": true`, `"removed": true` and `"lock": {"change": "a", ...}`

#### Scenario: Nothing to unlock as JSON
- **WHEN** no lock exists and `specfold integrate unlock --stale --json` runs
- **THEN** the output is `{"ok": true, "removed": false, "lock": null}` and the command exits with 0

### Requirement: Lock writes guarded
`integrate lock` and `integrate unlock` SHALL count as commands that write files for the version-skew guard; `integrate list` SHALL count as read-only.

#### Scenario: Old CLI refuses to lock
- **WHEN** `.specfold/manifest.json` records a newer `kit_version` than the running CLI and `specfold integrate lock a` runs
- **THEN** the command exits with 2 naming `specfold upgrade`, no lock file is written, and `specfold integrate list` still exits with 0
