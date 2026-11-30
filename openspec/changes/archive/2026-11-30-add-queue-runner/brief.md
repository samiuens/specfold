## Wish

A host works through a queue of ready changes without the user. `specfold next` picks the next change, a new `sf-run` skill implements it to the end, low and high water marks tell the user when to plan more and when to stop, and the unattended permissions profile from `add-unattended-permissions` sets what a run may do outward.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | What is the runner? | The CLI only selects: `specfold next` names the next change and what to do with it. A new skill `sf-run` is the loop in a main session: fetch, `next`, branch, `sf-apply`, verify, archive, sync, then push, open the PR and merge as permissions allow, then `next` again. | user |
| Q2 | Where does the queue live? | On the default branch. A plan joins the queue when its plan PR merges; `next` reads the active changes there. Implementation runs on a new branch per change. | user |
| Q3 | How are water marks used? | `queue.low` and `queue.high` in `specfold.yaml`. `status` and `next` print a hint below `low` (plan more) and at or above `high` (stop planning); `sf-plan` warns at `high`. Hints only, never a block. | user |
| Q4 | What does `next` pick, in which order? | First the change this checkout was running (the claim in `.specfold/run.json`), so a crashed run resumes; then each `needs-refresh` change as `park` (sf-run parks it with category `scope`); then the first `ready` change in `status --ready` order whose `x-depends-on` are all archived. One runner per repository. | user |
| Q5 | How does a change run end? | After verify, archive and sync, the retro is logged as skipped (unattended). Then whatever `permissions.unattended` allows: push, open the PR, and merge once checks pass when `merge-pr` is `allow`. Without merge, dependents wait for the user. | user |
| Q6 | When does a run stop? | When the queue is empty or `--max <n>` changes are done. A change whose verify findings are still open after 2 fix rounds, or that hits a merge conflict outside generated files, is parked with a question and the run moves on. | user |
| Q7 | What does `next` print? | One action: `resume`, `park` (with the R7 paths), `run` or `none`, with the change, the queue count and a water-mark hint. It always exits 0; `--json` prints `{ok, action, change, reason, queue: {ready, low, high, hint}}`. | user |
| Q8 | How is the claim recorded? | `specfold next --claim` writes the chosen change, its branch and the start time into git-ignored `.specfold/run.json`; `specfold next --release` clears it once the change has its PR or is parked. Only these two write the file, and the version-skew guard covers both. | user |
| Q9 | How do plans reach the queue, and where does a run work? | After marking ready, `sf-plan` and the planner offer a plan PR from `plan/<change>`; push and open-pr follow the normal `permissions`. `sf-run` implements on `feat/<change>`, branched from the default branch. | user |
| Q10 | How is the water-mark setting checked? | `queue.low` and `queue.high` are non-negative integers with low at most high, defaulting to 2 and 8; anything else is a settings error, reported by `doctor` D2. The template ships a commented block. | user |
| Q11 | Does this change deviate from the repository frame? | No; the repository level is `off`, so every category is asked live. | user |
| Q12 | How does `next` avoid picking a change again whose run result lives on another branch? | `next` skips a ready change while a branch `feat/<change>` exists locally or as `origin/feat/<change>`. A needs-refresh park is committed on a new `plan/<change>` branch, and `next` skips a needs-refresh change while `plan/<change>` exists locally or on origin. | user |
| Q13 | Are the choices made while writing the specs accepted, and which merge method does `sf-run` use? | Yes: `next` JSON keeps the brief's shape, with the R7 paths in `reason` and `hint` as `low`, `high` or null; the queue count is the `status --ready` length; `run.json` holds `change`, `branch` and `started_at`; `--claim` writes only for `run`, a claim always resumes, a malformed claim exits 2 and `--release` always deletes it; a bare `queue:` gives the defaults and unknown keys are ignored; `status` prints the hint last and adds `queue` to its JSON; `sf-run` parks wherever an attended run would ask, `ask` for push or open-pr parks with `permissions` before archive, stale plans, open verify findings and merge conflicts park with `scope`, `merge-pr` other than `allow` leaves the PR open, the retro is logged as skipped (unattended); `sf-plan` and the planner warn without stopping, and one yes to the plan-PR offer covers an `ask` push and open-pr; the knowledge profile leaves out `sf-run`; `queue.low` stays 2. The merge method is the first the repository allows (`gh repo view --json rebaseMergeAllowed,squashMergeAllowed,mergeCommitAllowed`): `--rebase`, then `--squash`, then `--merge`; with none allowed the change parks with category `permissions` before archive. | user |
| Q14 | How does the planner answer a stale plan's parked question while plan mode allows only read-only commands? | In plan mode it reads the question without writing (`git show plan/<change>:openspec/changes/<change>/questions.md`) and asks it with AskUserQuestion together with the refresh review; after ExitPlanMode it switches to `plan/<change>` and records the answer with the sf-questions skill, before merging the default branch. `sf-plan` has no plan mode and keeps its order. | user |
| Q15 | How do `sf-run`, `sf-plan` and the planner handle a failing `next`, an existing `plan/<change>` and a remote-only `feat/<change>`? | A `specfold next` call that exits 2 (malformed claim, broken setting, CLI too old), with or without `--claim`, stops the run; it leaves the claim file alone and reports stderr, and the user fixes the cause, by hand with `next --release` if needed. A `plan/<change>` branch counts as a run's park only when its `questions.md` has an open question; otherwise the refresh runs on that existing branch, and the plan-PR offer switches to an existing `plan/<change>` instead of creating it. On resume an existing branch includes `origin/feat/<change>`; with only the remote, `git switch feat/<change>` tracks it, never a fresh branch from the default branch. | user |

## Out of scope

- The unattended permissions profile (`add-unattended-permissions`).
- Several runners on several machines (a backlog item).
- The CLI starting agent processes itself.
- Enforcing the water marks.

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T18:53:31+01:00
