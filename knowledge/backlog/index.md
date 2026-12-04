# Backlog Item

* [Add park and question inbox](add-park-and-question-inbox.md) - Agents log decided assumptions for the PR, park a change outside the frame, and collect open questions in specfold questions.
* [Add queue runner](add-queue-runner.md) - specfold next across ready changes and queue low and high water marks, on top of the unattended permissions profile of add-unattended-permissions.
* [Add refresh check](add-refresh-check.md) - Mark a ready change needs-refresh when merges since its x-base touch what it plans.
* [Agent permissions in specfold.yaml](agent-permissions-in-specfold-yaml.md) - Declare what agents may do on their own (push, open PRs, close PRs, delete branches) in Specfold and render it into each tool's permission settings.
* [Check the Specfold name before publishing](name-and-trademark-check.md) - Check GitHub and trademark registers for Specfold before the kit repo or npm package goes public.
* [Cost per change in stats](cost-per-change-in-stats.md) - specfold stats reports the tokens a change cost, so each person can tune their subagent limit; needs the agent tool's local transcripts.
* [Council mode for review](council-mode-for-review.md) - At verify or plan approval, several reviewers on different models check a change independently; their findings are merged and deduplicated.
* [Delete merged omp task branches in sf-apply](delete-merged-omp-task-branches-in-sf-apply.md) - sf-apply in omp merged an isolated task's omp/task/<id> branch but left it behind, though its In omp section says to delete it.
* [Duplicate openspec skills in two folders](duplicate-openspec-skills-in-two-folders.md) - openspec init writes differing real copies of the openspec-* skills into .agents/skills and .claude/skills, so omp lists each twice.
* [Escaped pipes in brief tables](escaped-pipes-in-brief-tables.md) - The brief and knowledge table parser splits cells on an escaped pipe, which GFM allows inside a table cell.
* [Evals for the framework itself](framework-evals.md) - Decide whether and how to evaluate Specfold's skills and agent roles with repeatable evals.
* [Fix the parallel run findings](fix-the-parallel-run-findings.md) - Eight kit gaps found by the pattern-2 run: packets, branch names, the gate in a nested root, the verifier's base and sf-apply wording.
* [G15 blocks plan-only PRs](g15-blocks-plan-only-prs.md) - Gate G15 blocks a plan PR, whose tasks.md has scenarios without tests by design, so sf-plan's "offer a plan PR" step cannot pass pre-push or CI.
* [General code conventions](general-code-conventions.md) - Style, naming and pattern conventions in knowledge/conventions/, with linters as enforcement wherever a tool can check them.
* [Improve specfold validate using the official OKF v0.3 validator as a reference](improve-specfold-validate-using-the-official-okf-v0-3-validator-as-a-reference.md) - Improve specfold validate using the official OKF v0.3 validator as a reference
* [Init sets the gate as a required check](init-sets-the-gate-as-a-required-check.md) - init and migrate install offer to make specfold-gate a required check on the default branch through a GitHub ruleset.
* [Init without Claude Code in older settings files](init-without-claude-code-in-older-settings-files.md) - init --tools without claude still sets up .claude/ files when specfold.yaml predates the agents: key, since there is no targets line to clear.
* [Integrator subagent role](integrator-subagent-role.md) - A cheap subagent that merges implementer branches in order, resolves only generated-file conflicts and escalates real ones.
* [Let agents verify confident decisions](let-agents-verify-confident-decisions.md) - A per-repository setting for whether an agent may verify a decision it is confident about, told apart from a human verify.
* [Measure a task run with and without graphify](measure-a-task-run-with-and-without-graphify.md) - One recorded agent task run with and without graphify, preferably on a repository much larger than the sample app, to complete M7's before/after numbers.
* [Merged requirement length check](merged-requirement-length-check.md) - Check before archive that every requirement a change merges into the main specs stays under OpenSpec's 500 characters.
* [Native CLI instead of Node](native-cli-instead-of-node.md) - Compare a compiled CLI (Go, Rust or a Bun-compiled binary) with the bundled scripts/specfold.mjs: install, size, platforms and the upgrade hand-off.
* [Notify on parked questions](notify-on-parked-questions.md) - Tell the user when an unattended run parks a change with a new question, for example by desktop or chat notification.
* [Pitfall knowledge type](pitfall-knowledge-type.md) - A Pitfall concept type for recurring agent mistakes in a repo, always returned by sf-lookup for matching areas.
* [Plan-critic subagent role](plan-critic-subagent-role.md) - A read-only subagent on a different model that reviews a brief, specs and task breakdown before the user approves the plan.
* [Polish from the first migration](polish-from-the-first-migration.md) - Generated header on the bundled CLI, install note on the upgrade workflow, D7 migration hint, stats skill split, merge=union doc line.
* [Read barriers for other agents](read-barriers-for-other-agents.md) - Ignore or permission files for agents other than Claude Code (Codex, Cursor and others), matching the template's Claude Code deny list.
* [Rewrite old decision references in code](rewrite-old-decision-references-in-code.md) - A specfold refs rewrite --map command that rewrites references like ADR NNNN in code, dry run first, comments only by default.
* [Secrets guard](secrets-guard.md) - Decide whether to ship a secrets check (for example gitleaks) through the git hooks and CI.
* [Several queue runners on several machines](several-queue-runners-on-several-machines.md) - Let runners on different machines work one queue, claiming a change through a pushed branch instead of a local run.json.
* [Skills CLI for skill updates](skills-cli-for-skill-updates.md) - Decide in M9 whether specfold upgrade uses the skills CLI (npx skills update) to keep shipped and third-party skills current.
* [Summary mode for validate](summary-mode-for-validate.md) - A validate --summary flag that prints finding counts per rule and per folder instead of every finding.
* [Two-way sync of backlog items with GitHub Issues](github-issues-sync.md) - Optionally mirror backlog items to GitHub Issues and back, so teams can triage the backlog where they already work.
* [Upgrade keeps a trimmed CLAUDE.md block quiet](upgrade-keeps-a-trimmed-claude-md-block-quiet.md) - upgrade applies the @AGENTS.md import rule itself, so a trimmed CLAUDE.md block is no merge or conflict when nothing changed.
