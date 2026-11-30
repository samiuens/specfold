## Wish

A ready change was planned against `x-base`. When merges since then touch what it plans, report it as `needs-refresh`, so it is re-planned before a run picks it up. This is the next step on the unattended path after `add-park-and-question-inbox`, before the queue runner.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | What does a merge since `x-base` have to touch to count? | A file a task group owns (globs as in `tasks.md`), the main spec of a capability the change's delta specs modify, or a concept listed in its `knowledge.md` delta. | user |
| Q2 | How is a stale plan reported? | As ready rule R7, naming the overlapping paths and the commits that touched them. `specfold status` shows `needs-refresh` instead of `ready`, and the gate warns through G20; no new gate rule. | user |
| Q3 | Which changes are checked? | Only changes that carry `x-ready` and have no task ticked; once a run has started, implementers work against the current branch. | user |
| Q4 | How are generated files that every change touches handled? | Ignored: `knowledge/**/index.md` and `knowledge/log.md` by default, plus the globs of a new `refresh.ignore` list in `specfold.yaml`. The kit repo lists its bundle and manifest files there. | user |
| Q5 | What is `x-base` compared against? | The commits in `x-base..<default>`, with the default branch resolved as `--mark` does (`origin/HEAD`, else `origin/main`). The CLI never fetches; skills and the later queue runner fetch first. | user |
| Q6 | What if there is no `origin/HEAD` or `origin/main`? | R7 is a warning saying it cannot check, and the change can still be ready. | user |
| Q7 | How is a stale change cleared? | `specfold change check <change> --ready --mark --refresh` rewrites `x-base` to the current merge base and `x-ready` to the new actor and time; it refuses when the merge base has not moved, with a hint to merge the default branch first. `sf-plan` and the `planner` gain a refresh step: show the overlapping paths, review the affected artifacts, get the user's approval, then re-mark. | user |
| Q8 | Do commits of declared dependencies count? | No; the plan already expected what a dependency in `x-depends-on` changes. | user |
| Q9 | Which commits belong to a dependency? | A commit whose `Task:` trailer names the dependency, or that touches its change or archive folder. Other commits without a trailer, such as its sync or retro commits, still count. | user |
| Q10 | Does this change deviate from the repository frame? | No; the repository level is `off`, so every category is asked live. | user |
| Q11 | What happens to agents re-planning a stale change on their own? | It goes into the `add-queue-runner` backlog item: the runner parks a stale change with a question instead of re-planning it. | user |
| Q12 | The Knowledge group of every change owns `knowledge/**`; do its globs count for R7? | No: R7 skips owned globs that lie inside the knowledge bundle folder (the configured bundle root, `knowledge/` here), whatever the group's `agent`; concepts count only through the `knowledge.md` delta. The agent field is not reliable, since the last change's Knowledge group used `implementer`. | user |
| Q13 | Which files does the kit's own `refresh.ignore` list? | Both bundles (`scripts/specfold.mjs`, `template/scripts/specfold.mjs`), the template manifest and `docs/commands.md`, which every CLI change regenerates. | user |
| Q14 | Are the choices the spec writer took where the brief was open accepted? | Yes, as written in design.md: R7 also runs while `--mark` marks a change; every capability with a delta spec covers its main spec; a dependency commit is skipped whole; one R7 error per path; status order parked, done, in-progress, needs-refresh, ready, planning; ready-rule warnings printed without `--json`; `--refresh` refuses before the check with exit 1 and acts as `--mark` without a recorded `x-base`; the template ships a commented `refresh` block; the refresh step merges the default branch itself and asks on conflicts. | user |
| Q15 | Do the change's own commits count for R7? | No, by the same rule as dependencies: a commit whose `Task:` trailer names the change, or that touches its own change folder, is skipped. | user |
| Q16 | What is the `ReadyOptions` field called that lets the `--refresh` base replace a recorded `x-base`? | `refreshing` (`refreshing?: boolean`); when true, `opts.base` replaces a recorded `x-base` for R4 and R7. | user |
| Q17 | What does `--refresh --json` print when it refuses because the merge base has not moved? | The full change-check shape plus a message: `ok` false, `change`, `errors` 0, `warnings` 0, `findings` empty, `marked` false and `message`. It replaces the shorter `ok`, `change`, `message` object of Q14 choice 7. | user |

## Out of scope

- The queue runner and `specfold next` (`add-queue-runner`).
- Fetching from the remote inside the CLI.
- Agents re-planning a stale change on their own (recorded in `add-queue-runner`).

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T17:11:19+01:00
