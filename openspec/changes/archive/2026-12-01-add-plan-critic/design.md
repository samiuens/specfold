# Design

## Context

`loadConfig` in `tools/specfold/src/repo.ts` throws an `EnvError` (exit 2) for every broken setting, and `doctor` D2 is `loadConfig` in a `try`, so a new loader check reaches D2 without a doctor change (as for `queue`, `queueSetting`). `status` without a change and `status --ready` print `{ changes, queue }` as JSON (`tasks/progress-command.ts`); the planner and `sf-plan` already run `status --ready --json` in their first step for the queue warning.

The roles live in `template/.claude/agents/` with byte-identical kit copies in `.claude/agents/`, which CI compares. With `omp` in `tools`, `agents sync` generates `.omp/agents/<name>.md` from every role except `planner.md`, mapping `sonnet` to `@default` and `effort` to `thinking-level`; the kit lists `omp`, the template does not. The knowledge profile keeps only `scout.md` of `.claude/agents/` (`profile.ts`), so a new role is left out there without a code change.

The planner writes the artifacts after the user approved the plan through `ExitPlanMode`, checks them (step 6), then runs `change check --ready` and `autonomy show` and marks (step 7). `sf-plan` writes and checks the artifacts (steps 4-5), then shows the execution plan for approval (step 6) and marks (step 7). Both have a refresh section for `needs-refresh` changes that ends with `--ready --mark --refresh`. The planner's rules end with "You have no subagents yet: do lookups and spec writing yourself."

## Goals / Non-Goals

**Goals:**
- One text for the critic's checklist and final-message shape: the role file. `sf-plan` without subagents follows that file instead of repeating it.
- Every finding is either applied by the planner or asked as a question; nothing the critic finds turns into a silent planner decision (brief Q5, Q11).
- The CLI only reads, checks and reports the setting; it never starts the critic and never records its verdict (Q7).

**Non-Goals:**
- A ready rule, marker or gate rule for the critic's verdict (Q7).
- Several critics (backlog [council mode for review](/backlog/council-mode-for-review.md)) and critics in unattended runs (`sf-run` does not plan).
- Changing `tasks check`: the critic looks for what its rules cannot see.

## Decisions

### Setting (`repo.ts`, brief Q3, Q6)

- `Config` gains `planCritic: boolean`, read by a `planCriticSetting(value)` helper next to `queueSetting` and checked right after it. `undefined` and `null` (a bare `plan_critic:` line) give `true`; `true` and `false` give themselves; anything else throws `EnvError("specfold.yaml: 'plan_critic' must be true or false, not <value>")`, `<value>` as `JSON.stringify` prints it (`"false"`, `1`, `"yes"`). Every `Config` literal in the tests (`repo.test.ts`, `change-knowledge.test.ts`) gains `planCritic: true`. Alternative: treating any non-`false` value as true, as `upgrade.reminder` does; rejected by Q6, which wants a bad value flagged.
- D2 needs no code change; it reports the loader's message.

### Status JSON (`tasks/progress-command.ts`)

- The JSON of `status` without a change and of `status --ready` becomes `{ changes, queue, planCritic }`, `planCritic` being `config.planCritic`. Text output and `status <change>` stay as they are. The exact-object assertions in `status-states.test.ts` and `tasks-progress.test.ts` gain `planCritic: true`. The key is camelCase like `openQuestions`. Alternative: the agents reading `plan_critic` from `specfold.yaml` themselves, as they read `permissions`; rejected, because the CLI then checks a value no command uses, and an agent parsing YAML may read a wrong value as on. A new `config` command was not chosen either: `status --ready --json` is already in both planning roles' first step.

### Role `plan-critic` (brief Q1, Q4)

New `template/.claude/agents/plan-critic.md`, copied to `.claude/agents/plan-critic.md`. Frontmatter: `name: plan-critic`; `description: Reviews one change's plan before it is marked ready: the brief, specs and tasks.md, and a dry run over every task packet. Read-only, on another model than the planner; returns PASS or numbered findings.`; `model: sonnet`; `effort: high`; `maxTurns: 40`; `skills: [sf-lookup]` (as a list, like `scout.md`); `tools: Read, Grep, Glob, Bash`. Body, in this order:

- Opening: "You are the plan critic. You review one change, named in your prompt, before it is marked ready; you change no file. The planner acts on your findings and asks the user every open decision you name, so name decisions instead of taking them."
- **Read.** `openspec/changes/<change>/`: `brief.md`, `proposal.md`, every delta spec under `specs/`, `design.md` when it exists, `knowledge.md` and `tasks.md`. Run `node scripts/specfold.mjs autonomy show <change>` for the category ids and `node scripts/specfold.mjs tasks check <change>`.
- **Review**, one bullet per check of Q1: missing scenarios (a brief decision or proposal behavior no scenario covers, an error case without one); hidden assumptions (a choice in specs, design or tasks the brief's Decisions table does not settle); overlapping file ownership (a file two groups change, also when their globs differ); groups that cannot really run in parallel (independent groups where one needs the other's output); groups too big for one subagent; tasks without a `Done when:` a command, test or scenario id can check; hidden dependencies between groups that `depends` does not declare.
- **Dry run.** For each group, `node scripts/specfold.mjs tasks packet <change> <group>`, read as the implementer would with nothing else: note where the packet alone is not enough (a path, name, format, message or command it leaves out), and list every decision the implementer would have to take, with the category it falls under.
- **Bash** only for read-only commands: `specfold lookup`, `status`, `autonomy show`, `tasks check`, `tasks packet`, `change check`, `openspec show`, `openspec validate`, `git log`, `git show`, `ls`. Never edit, commit or fix anything.
- **Final message.** `PASS` and the commands run when nothing needs a change; else `FINDINGS` and a numbered list, each item with `kind` (one of `missing-scenario`, `hidden-assumption`, `file-overlap`, `not-parallel`, `group-too-big`, `missing-done-when`, `hidden-dependency`, `packet-gap`, `implementer-decision`), `evidence` (`path:line`) and either `fix` (an edit to the change's artifacts that needs no decision) or `decision` (the open question) with `category` (an id from `autonomy show`). Then the closing sentence every role has: send the final message only after the last command succeeded, never a "pending" status or a placeholder.

The kinds name Q1's checks one by one, plus `packet-gap` and `implementer-decision` for the dry run, so the planner can tell the two halves apart.

### Review step in the planner (brief Q2, Q5, Q8, Q10, Q11)

`template/.claude/agents/planner.md` and its kit copy:

- `tools:` gains `Agent(plan-critic)`.
- After step 6 (artifact checks), a new step 7 "Run the review in 'Reviewing with the plan critic'"; the marking and the later steps move down by one.
- New section **Reviewing with the plan critic**:
  1. Run `node scripts/specfold.mjs status --ready --json`. When `planCritic` is false, skip the review and say in your report that `plan_critic` is off.
  2. Start the `plan-critic` subagent with the change name.
  3. On `PASS`, go on. On `FINDINGS`: apply every `fix` yourself. Ask every `decision` with `AskUserQuestion` as in the interview (one decision per question, recommended option first, never a timeout as consent) and record the answer as a new row of the brief's Decisions table (the next `Q<n>`, source `user`). When the user lets agents decide, add the finding's `category` to `decide:` under the brief's `Agent latitude` instead; `scope`, `foreign-files`, `security`, `secrets` and `permissions` are never delegated and need an answer. Revise the artifacts the answers change, and run the artifact checks again.
  4. Start the critic again on the revised artifacts. At most 2 rounds in total: when the second round still returns findings, show them to the user and ask once whether to mark the change ready as it stands or to revise it as they say, without a third round. Mark the change ready only on the first answer; after a revision, run the artifact checks again before marking.
- **Refreshing a stale change:** after step 8 (apply the revisions and check), a new step "Run the review in 'Reviewing with the plan critic' on the revised artifacts"; re-marking with `--ready --mark --refresh` and the later steps move down by one.
- **Rules:** "You have no subagents yet: do lookups and spec writing yourself." becomes "Your only subagent is `plan-critic`: do lookups and spec writing yourself."

### Review step in `sf-plan` (brief Q9)

`template/.agents/skills/sf-plan/SKILL.md` and its kit copy:

- After step 5 (checks) and before the execution plan is shown, a new step 6 "Run the review in 'Review with the plan critic'", so the user approves a reviewed breakdown; the later steps move down by one.
- New section **Review with the plan critic**, the planner's section with two differences: step 2 starts the critic where the tool can start a subagent from a role (omp: a task with agent `plan-critic`; Claude Code: the `Agent` tool with `plan-critic`), and otherwise reads `.claude/agents/plan-critic.md` and runs its review and dry run in this session, saying so when it shows the execution plan; decisions are asked with the tool's native question UI.
- **Refresh a stale change:** after step 7 (apply and check), a new step running the same review on the revised artifacts before the re-mark with `--refresh`.
- Alternative: copying the checklist into the skill; rejected, because two texts drift. `.claude/agents/` ships in every full-profile repository, whatever `tools` lists, and the knowledge profile has no `sf-plan`.

### Settings comments and docs

- `template/specfold.yaml` and the kit's `specfold.yaml` gain, after the commented `queue:` block, a commented line that sets nothing:

  ```
  # Before a change is marked ready, the planner and sf-plan have a read-only plan-critic subagent on another
  # model review its plan and dry-run its task packets. On by default; false saves its cost.
  # plan_critic: true
  ```

- `docs/workflow.md`, section "1. Plan", gains a paragraph **The plan critic** after the planning-interview paragraph: what the critic checks and dry-runs, that fixes are applied and open decisions asked as interview questions and recorded in the brief, the two-round limit, the refresh, `plan_critic: false` to turn it off, and that tools without subagents run the same checklist in the session.

### Generated files

- The build group rebuilds both bundles, regenerates `docs/commands.md`, refreshes `template/.specfold/manifest.json` (`npx vitest run test/template-manifest.test.ts -u`, which adds `.claude/agents/plan-critic.md`), and runs `agents sync` in the kit, which writes `.omp/agents/plan-critic.md` (`model: "@default"`, `thinking-level: high`, `autoload-skills: [sf-lookup]`, `tools: [read, grep, glob, bash]`), and in `template/`, which changes nothing.
- Unchanged: `doctor/checks.ts`, `profile.ts`, the agents-sync code, `scripts/check-skills.mjs` and `tools/specfold/upgrade-fixtures.mjs` (an upgrade adds the new role like any new kit file).

## Risks / Trade-offs

- [The critic costs a second model's tokens on every plan] → `plan_critic: false` turns it off (Q3); the two-round limit caps it (Q8).
- [A critic on `sonnet` misses what the `opus` planner sees, or flags noise] → it only advises (Q7): the planner applies fixes and the user answers decisions; nothing blocks on its verdict.
- [Questions added after the plan approval lengthen planning] → accepted: they are the questions an unattended run would otherwise guess or park on.
- [`sf-plan` without subagents reviews its own plan on the same model] → it says so, so the user knows the review had no second model (Q9).

## Migration Plan

None needed: without the key the critic is on, and repositories get the role and the changed planner and `sf-plan` on their next upgrade.

## Commitments

none
