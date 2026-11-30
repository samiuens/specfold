# Proposal

## Why

A host should work through a queue of ready changes without the user ([add queue runner](/backlog/add-queue-runner.md)). The pieces exist: ready is an explicit marker ([ready is an explicit marker](/decisions/explicit-ready-marker.md)), a change parks with open questions ([parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)), the refresh check names stale plans, and `permissions.unattended` says what a run may do outward ([an unattended permissions profile that only tightens](/decisions/unattended-permissions-profile.md)). What is missing is the selection of the next change, a record of which change this checkout is running, the loop that runs it to the end, and a signal for when to plan more or stop planning (brief Q1-Q12).

## What Changes

- New command `specfold next [--claim | --release] [--json]`. It reads the active changes in the working tree (the default branch, where plans join the queue when their plan PR merges, Q2) and prints one action: `resume` for the change this checkout claimed in `.specfold/run.json`; else `park` for the first `needs-refresh` change, with its R7 paths; else `run` for the first `ready` change in `status --ready` order whose `x-depends-on` are all archived; else `none` (Q4, Q7). It skips a ready change while a branch `feat/<change>` exists locally or on `origin`, and a `needs-refresh` change while `plan/<change>` does (Q12). It always exits with 0; `--json` prints `{ok, action, change, reason, queue: {ready, low, high, hint}}`.
- `--claim` writes the chosen change, its branch `feat/<change>` and the start time into the git-ignored `.specfold/run.json` when the action is `run`; `--release` deletes the file. Only these two write it, and the version-skew guard covers both (Q8).
- New settings `queue.low` and `queue.high` in `specfold.yaml`: non-negative integers, low at most high, defaulting to 2 and 8. A broken value is a settings error that every command reports with exit 2 and `doctor` D2 fails on (Q10). The template ships a commented block.
- `specfold status` (all changes) and `status --ready` print a water-mark hint below `queue.low` (plan more) and at or above `queue.high` (stop planning), and their JSON gains the `queue` object `next` prints. Hints never block (Q3).
- New skill `sf-run`: the loop in a main session. Fetch, `next`, branch `feat/<change>`, `sf-apply`, verify, archive, sync with the retro logged as skipped, then push, open the PR and merge as `permissions.unattended` allows, release the claim, and `next` again until the queue is empty or `--max <n>` changes are done. Stale plans are parked on `plan/<change>` with category `scope`; a change whose verify findings stay open after two fix rounds, or that hits a merge conflict outside generated files, is parked and the run moves on (Q1, Q5, Q6, Q12). The knowledge profile leaves it out, as it leaves out `sf-apply`.
- `sf-plan` and the `planner` agent warn when the queue is at or above `queue.high`, and after marking a change ready offer a plan PR from `plan/<change>`, with push and open-pr following `permissions` (Q3, Q9).

## Capabilities

### New Capabilities
- `specfold-queue`: the `queue` water-mark settings and hints, `specfold next` with its order, branch skips and output, and the claim in `.specfold/run.json`.

### Modified Capabilities
- `specfold-doctor`: D2 also fails on a `queue` setting error.
- `specfold-profile`: the knowledge profile also leaves out the `sf-run` skill.

## Impact

- Code: new `tools/specfold/src/queue/` (hint, claim file, the pick, the `next` command), new `tasks/states.ts` (the change states and ready order moved out of `tasks/progress-command.ts`, with the R7 paths per row), `repo.ts` (a `Config.queue` field checked by the loader), `tasks/progress-command.ts` (the hint in `status`), `commands.ts`, `upgrade/skew.ts` (`next --claim` and `next --release` write), `profile.ts` (`sf-run` left out of the knowledge profile). `doctor/checks.ts` needs no change: D2 reports every loader error.
- Settings and ignores: `template/specfold.yaml` and the kit's `specfold.yaml` gain a commented `queue:` block; `template/.gitignore` and the kit's `.gitignore` ignore `.specfold/run.json`.
- Agent layer: new `sf-run` skill in `template/.agents/skills/` and its kit copy; `sf-plan` and `planner.md` (template and kit copies) gain the high-water warning and the plan-PR offer. omp gets no role change: the planner is not generated for omp.
- Generated: the bundles are rebuilt, `docs/commands.md` regenerated, the template manifest refreshed, and `agents sync` links `sf-run` into `.claude/skills/` of the kit and the template.
- Docs: `docs/workflow.md` gains an "Unattended runs" section.
- No dependency changes. The CLI never starts agent processes and never enforces the water marks (out of scope). One runner per repository; several runners on several machines stay a backlog item ([several queue runners on several machines](/backlog/several-queue-runners-on-several-machines.md)).
