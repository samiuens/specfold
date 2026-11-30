## Wish

Start the plan-critic subagent role from the backlog: a read-only subagent on a different model reviews a change's plan before it joins the queue, so that gaps surface as questions to the user instead of as guesses during an unattended run.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | What does the critic check? | Both a review and a packet dry run. The review covers the brief, specs and `tasks.md`: missing scenarios, hidden assumptions, overlapping file ownership, groups that cannot really run in parallel, groups too big for one subagent, tasks without `Done when:`, hidden dependencies between groups. The dry run goes over each group's `specfold tasks packet`: it checks that the packet alone is enough, and lists every decision an implementer would have to take, with its autonomy category. | user |
| Q2 | When does it run? | After the planning artifacts are written and their checks pass, before `change check --ready --mark` | user |
| Q3 | Always or optional? | A setting in `specfold.yaml`, on by default, that a repository can switch off to save cost | user |
| Q4 | Which model? | `sonnet` with high effort: a different model than the opus planner. In omp the generated role maps it to `@default`. Read-only tools: Read, Grep, Glob, Bash. | user |
| Q5 | What happens with its findings? | The planner fixes findings that need no decision itself (for example a missing `Done when:` or overlapping file ownership) and asks the user about every open decision, as in the interview | user |
| Q6 | Name and shape of the setting | The top-level boolean `plan_critic` (true or false), default `true`. The CLI reads it, and `specfold doctor` flags a value that is not a boolean. | user |
| Q7 | Is the critic's verdict recorded? | No. The critic only advises the planner, who marks the change ready as today. No marker and no new gate rule. | user |
| Q8 | How many review rounds? | Run the critic again after revisions until it passes, at most 2 rounds in total. After that, the planner shows the user what is still open. | user |
| Q9 | Tools without subagents | `sf-plan` spawns the critic where the tool can (omp: task agent `plan-critic`). Without subagents, `sf-plan` runs the same checklist itself and says so in its report. The Claude Code planner gets `Agent(plan-critic)`. | user |
| Q10 | Does a refresh of a stale change call the critic? | Yes, on the revised artifacts, before `--ready --mark --refresh` | user |
| Q11 | What does the planner do with the decisions the dry run lists? | It asks the user each one as an interview question and records the answer in the brief's Decisions table. "Let agents decide" is recorded in the brief's `Agent latitude` instead. | user |
| Q12 | How do the planner and `sf-plan` read `plan_critic`? | `specfold status [--ready] --json` gains a top-level `planCritic` (true or false) next to `queue`; both roles already run `status --ready --json` first | user |
| Q13 | A `plan_critic` value that is not a boolean | A settings error when `specfold.yaml` is loaded: every command exits 2 naming the key and value, and doctor D2 fails, as with `queue` and `autonomy` | user |
| Q14 | Findings still open after 2 critic rounds | The planner shows the open findings and asks once: mark ready as it stands, or revise as the user says, without a third critic round | user |

## Out of scope

- Recording the critic's verdict (an `x-critic` marker that `--ready --mark` requires): dropped.
- Several critics on several models: stays the backlog item `/backlog/council-mode-for-review.md`, linked from the new decision.
- Unattended runs (`sf-run`) do not plan, so they do not call the critic.

## Open questions

## Agent latitude

decide: []
park: []

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T23:46:00+01:00
