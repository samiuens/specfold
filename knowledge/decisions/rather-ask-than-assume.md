---
type: Decision
title: Rather ask than assume
description: When a decision is open or something conflicts, agents ask the user through the native question UI instead of guessing.
status: stable
decision: accepted
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-26T02:10:00+01:00 }
verified: { by: human:samiuens, at: 2026-10-29T08:53:06+01:00 }
sources:
  - id: plan
    resource: ../../docs/plan.md
    title: "Specfold build plan, section 'Planning interview: rather ask than assume'"
---

# Decision

It is the first rule in `AGENTS.md` and in the OpenSpec context. When a decision is open or something conflicts, the agent first checks the effective autonomy frame with `specfold autonomy show <change>` ([agent latitude](/decisions/agent-latitude-levels.md)):

- **At level `off`** (the default), and for every category with effect `ask`, it asks the user live: one decision per question with the recommended option first, using `AskUserQuestion` in Claude Code. A missing or timed-out answer is never consent; `askUserQuestionTimeout` is not set by the kit.
- **Otherwise,** a category with effect `decide` is decided by the agent and logged with `specfold assumptions add`, so the reviewer sees it in the PR; a category with effect `park` parks the change with `specfold questions add`, and the agent moves on to work that does not depend on it. The user answers parked questions later through `specfold questions` ([specfold questions](/capabilities/specfold-questions.md)).

This holds whenever the level is not `off`, whether or not the user is present; someone who wants to be asked live sets `level: off` in `.specfold/local.yaml`. Subagents never ask the user directly and never write the logs: they return the question or report the assumption to the orchestrator ([parked questions in the change folder](/decisions/parked-questions-in-the-change-folder.md)). In the knowledge profile, which has no change folder, decisions go under `Assumptions:` and parked questions under `Open questions:` in the pull request and the final message. Updated by the maintainer on 2026-11-30 (change `add-park-and-question-inbox`).

# Why

Guesses are the most expensive kind of mistake in agent work, because they look like decisions and surface late. A frame the user set beforehand is not a guess: inside it the decision was delegated, and logging it keeps it reviewable. Outside it, parking instead of waiting keeps an unattended run moving without deciding for the user.

# Related

- [Claude code](/references/claude-code.md)
