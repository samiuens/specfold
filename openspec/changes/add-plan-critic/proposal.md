# Proposal

## Why

Ready changes now run unattended ([add queue runner](/backlog/add-queue-runner.md), [ready is an explicit marker](/decisions/explicit-ready-marker.md)), so a gap in a plan no longer surfaces as a question to the user but as a guess, or a park, in the middle of a run. `specfold tasks check` covers the mechanical part of a plan review; the rest (missing scenarios, hidden assumptions, groups that cannot really run in parallel, decisions an implementer would have to take) is left to the planner reviewing its own work ([plan-critic subagent role](/backlog/plan-critic-subagent-role.md)). A read-only critic on a different model closes that gap before a change joins the queue, and turns what it finds into interview questions instead of guesses ([rather ask than assume](/decisions/rather-ask-than-assume.md), [agent latitude](/decisions/agent-latitude-levels.md)).

No decision in `knowledge/decisions/` rejects a plan critic; the one related idea, several reviewers on several models, stays a backlog item ([council mode for review](/backlog/council-mode-for-review.md)).

## What Changes

- New subagent role `plan-critic` in `template/.claude/agents/plan-critic.md` and its kit copy: `sonnet` with effort `high`, tools Read, Grep, Glob and Bash, read-only (Q4). It reviews one change's brief, specs and `tasks.md` (missing scenarios, hidden assumptions, overlapping file ownership, groups that cannot really run in parallel, groups too big for one subagent, tasks without `Done when:`, hidden dependencies between groups) and dry-runs every group's `specfold tasks packet`: is the packet alone enough, and which decisions would an implementer have to take, each with its autonomy category (Q1). It ends with `PASS` or `FINDINGS`, a numbered list whose items each name a kind, the evidence (`path:line`) and either a fix that needs no decision or an open decision with its category. With `omp` in `tools`, `agents sync` generates `.omp/agents/plan-critic.md` (`model: "@default"`).
- New top-level setting `plan_critic` in `specfold.yaml`: `true` or `false`, default `true` (Q3, Q6). A value that is not a boolean is a settings error: every command that loads the settings exits with 2 naming the key and the value, and `doctor` D2 fails on it. `specfold status --json` and `status --ready --json` report it as `planCritic`. The template's `specfold.yaml` and the kit's gain a commented line.
- The `planner` gains `Agent(plan-critic)` and a review step after the artifact checks pass and before `change check --ready --mark` (Q2), skipped when `planCritic` is false: it fixes findings that need no decision itself (Q5), asks each open decision as an interview question and records the answer in the brief's Decisions table, or a "let agents decide" in the brief's `Agent latitude` (Q11), and runs the critic again after revising, at most 2 rounds in total; after the second round it shows the user what is still open (Q8). A refresh of a stale change runs the same step on the revised artifacts before `--ready --mark --refresh` (Q10). The line "You have no subagents yet" goes.
- `sf-plan` gains the same step and refresh step. It starts the critic as a subagent where the tool can (omp: a task with agent `plan-critic`); without subagents it runs the role's checklist itself and says so in its report (Q9).
- `docs/workflow.md` describes the critic and the setting in its planning section.

## Capabilities

### New Capabilities
- `specfold-plan-critic`: the `plan_critic` setting, its default and its error, and how `specfold status` reports it to the planning agents.

### Modified Capabilities
- `specfold-doctor`: D2 also fails on a `plan_critic` setting error.

## Impact

- Code: `tools/specfold/src/repo.ts` (a `Config.planCritic` field checked by the loader) and `tools/specfold/src/tasks/progress-command.ts` (`planCritic` in the JSON of `status` and `status --ready`). `doctor/checks.ts` needs no change: D2 reports every loader error.
- Settings: `template/specfold.yaml` and the kit's `specfold.yaml` gain a commented `plan_critic` line.
- Agent layer: new `plan-critic` role (template and kit copies); `planner.md` and `sf-plan` (template and kit copies) gain the review step. The knowledge profile already leaves out every role but `scout`, so it ships no critic.
- Generated: the bundles are rebuilt, `docs/commands.md` regenerated, the template manifest refreshed, and `agents sync` writes `.omp/agents/plan-critic.md` in the kit.
- No dependency changes. The critic's verdict is not recorded and gates nothing (Q7); unattended runs (`sf-run`) do not plan, so they never call it; several critics stay the backlog item [council mode for review](/backlog/council-mode-for-review.md).
