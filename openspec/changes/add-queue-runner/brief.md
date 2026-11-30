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

## Out of scope

- The unattended permissions profile (`add-unattended-permissions`).
- Several runners on several machines (a backlog item).
- The CLI starting agent processes itself.
- Enforcing the water marks.

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T18:53:31+01:00
