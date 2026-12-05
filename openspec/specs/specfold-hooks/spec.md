# specfold-hooks Specification

## Purpose
Defines how Specfold installs its git hooks (or entries in an existing hook manager), what each git hook checks, how extra commands run, and the entry points Claude Code hooks call.

## Requirements

### Requirement: Built-in hooks
Without a hook manager, `specfold hooks install` SHALL write one executable script per hook to `.specfold/hooks/`, for `pre-commit`, `pre-push`, `post-checkout`, `post-merge` and every hook named in `hooks.extra`, each running `node scripts/specfold.mjs hook <name> "$@"`, and SHALL set `git config core.hooksPath .specfold/hooks`.

#### Scenario: Fresh repository
- **WHEN** a repository without a hook manager runs `specfold hooks install`
- **THEN** `.specfold/hooks/pre-commit` exists and is executable, and `core.hooksPath` is `.specfold/hooks`

### Requirement: Hook manager adapters
When the repository uses lefthook, husky or pre-commit/prek, `specfold hooks install` SHALL leave `core.hooksPath` alone and add one entry per hook that runs `node scripts/specfold.mjs hook <name>` to that manager's configuration, without adding an entry twice.

#### Scenario: Lefthook in use
- **WHEN** `lefthook.yml` exists and `specfold hooks install` runs twice
- **THEN** `lefthook.yml` has exactly one `specfold` command under each hook, and `core.hooksPath` is unchanged

#### Scenario: Husky in use
- **WHEN** `.husky/` exists
- **THEN** `.husky/pre-commit` ends with a line running `node scripts/specfold.mjs hook pre-commit "$@"`

### Requirement: Foreign hooks path
When `core.hooksPath` is set to another folder and no known hook manager is found, `specfold hooks install` SHALL exit with an environment error naming that folder and change nothing.

#### Scenario: Custom hooks folder
- **WHEN** `core.hooksPath` is `.githooks` and no manager is found
- **THEN** the command exits with 2 and names `.githooks`

### Requirement: Repository at the git root
`specfold hooks install` SHALL exit with an environment error, changing nothing, when the folder holding `specfold.yaml` is not the root of its git working tree.

#### Scenario: Nested repository
- **WHEN** `specfold hooks install` runs in `examples/sample-app` inside another git repository
- **THEN** the command exits with 2 and says that hooks are installed from the git root

### Requirement: Pre-commit checks
`specfold hook pre-commit` SHALL validate the staged concepts, check every active change with staged files (all rules of `change check` once the change has `tasks.md`, only the brief rules B0-B4 before), run `openspec validate --all --strict` when files under `openspec/` are staged and OpenSpec is installed, and exit with 1 when any of them reports an error.

#### Scenario: Broken concept staged
- **WHEN** a staged concept lacks `type`
- **THEN** the hook prints the validate error and exits with 1

#### Scenario: Change being planned staged
- **WHEN** a staged change has a confirmed brief and a proposal but no `knowledge.md` and no `tasks.md`
- **THEN** the hook exits with 0

### Requirement: Pre-push gate
`specfold hook pre-push` SHALL run `specfold gate --base <base> --local`, with `<base>` from `origin/HEAD`, falling back to `origin/main`, and exit with the gate's code. When no base resolves, it SHALL warn and exit with 0.

#### Scenario: Blocking finding
- **WHEN** the local gate reports a blocking G2 finding (G4 only warns locally)
- **THEN** the hook exits with 1 and the push stops

### Requirement: Graph refresh
`specfold hook post-checkout` and `post-merge` SHALL run `graphify update .` with `GRAPHIFY_BACKEND=none` when graphify is on the PATH and the repository already has a graph (`graphify-out/graph.json`), and SHALL always exit with 0.

#### Scenario: Graphify missing
- **WHEN** graphify is not installed and `specfold hook post-merge` runs
- **THEN** it exits with 0 without output

### Requirement: Extra commands
After its own checks, `specfold hook <name> [args...]` SHALL run each command in `hooks.extra.<name>` with `sh -c`, passing the hook's arguments as positional parameters, and SHALL exit with 1 when any command fails. A hook without own checks or extra commands SHALL exit with 0.

#### Scenario: Commit message check
- **WHEN** `hooks.extra.commit-msg` is `node scripts/check-commit.mjs --message-file "$1"` and git calls the commit-msg hook with a message file
- **THEN** the command runs with that file as `$1`, and a failing check fails the hook

### Requirement: Claude session start
`specfold hook claude-session-start` SHALL print the root `knowledge/index.md` section list and the names of the active changes, at most 40 lines, and exit with 0. When open deferred commitments are due within 30 days (their `trigger` is a date no later than 30 days from now, including overdue ones), it SHALL also print one line with their number and the hint `specfold commitments list`.

#### Scenario: Context at start
- **WHEN** a session starts in a repository with two active changes
- **THEN** stdout lists the knowledge sections and both change names within 40 lines

#### Scenario: Commitments due
- **WHEN** one open commitment has a `trigger` date ten days from now
- **THEN** stdout has one line saying 1 commitment is due within 30 days

### Requirement: Claude post-tool-use
`specfold hook claude-post-tool-use` SHALL read the hook event JSON from stdin and, for an `Edit` or `Write` of a file under `knowledge/`, validate that file, or for a file under `openspec/changes/<change>/`, check that change as the pre-commit hook does. It SHALL print only errors to stderr and exit with 2 when there are errors, otherwise exit with 0 silently.

#### Scenario: Agent writes a broken concept
- **WHEN** the event names a `Write` of `knowledge/decisions/x.md` and the file lacks `type`
- **THEN** the validate error goes to stderr and the command exits with 2

### Requirement: Claude stop
`specfold hook claude-stop` SHALL run the local gate against the same base as the pre-push hook and, when a blocking rule fails, print the blocking findings to stderr and exit with 2, also when the event says a Stop hook is already active; otherwise, or when no base resolves, exit with 0. G15 findings for scenarios of changes not yet archived SHALL NOT block: they go to stderr marked as not blocking.

#### Scenario: Unfinished work
- **WHEN** Claude tries to stop while a touched change has an unconfirmed brief
- **THEN** the G13 finding goes to stderr and the command exits with 2

#### Scenario: Scenario without a test in an active change
- **WHEN** Claude tries to stop while an active change with a tasks.md has a scenario no test names, and nothing else blocks
- **THEN** the G15 finding goes to stderr marked "not blocking: the change is still in progress" and the command exits with 0

#### Scenario: Scenario without a test in an archived change
- **WHEN** Claude tries to stop while a change archived on the branch has a scenario no test names
- **THEN** the G15 finding goes to stderr and the command exits with 2

### Requirement: Claude stop summary
When `specfold hook claude-stop` blocks with more than 20 blocking findings, it SHALL print the count per rule and the first 10 findings, followed by a line naming how many findings it did not show, instead of every finding.

#### Scenario: Many blocking findings
- **WHEN** Claude tries to stop while the local gate reports 214 blocking findings, 200 of them G1 and 14 of them G2
- **THEN** stderr shows `G1: 200` and `G2: 14`, the first 10 findings, and a line naming the 204 findings not shown, and the command exits with 2

### Requirement: Claude no-push guard
`specfold hook claude-no-push` SHALL read a Claude Code PreToolUse event from stdin and, when its Bash command runs `git push` or `gh pr` in any part of the command, print why to stderr and exit with 2; every other event SHALL exit with 0 and print nothing.

#### Scenario: Push refused
- **WHEN** the event's command is `npm test && git push origin add-export`
- **THEN** the hook exits with 2 and says that pushing and pull requests are the orchestrator's job

#### Scenario: Other commands pass
- **WHEN** the event's command is `git commit -m "feat: add export"`
- **THEN** the hook exits with 0 and prints nothing

### Requirement: Hook manager files keep long lines
When `specfold hooks install` adds its entries to `lefthook.yml` or `.pre-commit-config.yaml`, it SHALL keep the text of every line it does not need to change as it was, including long lines, flow sequences, block scalars and line endings. It MAY rewrite only `default_install_hook_types` when a hook type is missing from it, and a hook section, its `commands` or `jobs`, or pre-commit `repos` that is in flow style, empty or null; then only that node's text changes.

#### Scenario: Long lefthook command kept
- **WHEN** `lefthook.yml` has a 100-character `run` command and `hooks install` adds Specfold's entries
- **THEN** that command is still on one line

#### Scenario: Lefthook formatting kept
- **WHEN** `lefthook.yml` has a flow sequence `glob: ["*.ts", "*.tsx"]` and a folded `run: >-` scalar, and `hooks install` adds Specfold's entries
- **THEN** every line that was in the file before is unchanged

#### Scenario: Flow-style hook section filled in place
- **WHEN** `lefthook.yml` has `pre-commit: { commands: { lint: { run: eslint } } }` and a comment line, and `hooks install` runs
- **THEN** only the `pre-commit` node's text changes, it holds the `specfold` command and `lint`, and every other line is unchanged

#### Scenario: Empty pre-commit sections filled in place
- **WHEN** `.pre-commit-config.yaml` has `repos: []`, a bare `default_install_hook_types:` key and a comment line, and `hooks install` runs
- **THEN** only those two nodes' text changes, they hold Specfold's local repo and hook types, no line ends in whitespace, and every other line is unchanged

#### Scenario: CRLF line endings kept
- **WHEN** `lefthook.yml` uses CRLF line endings and `hooks install` adds Specfold's entries
- **THEN** every line of the result, the inserted ones included, ends in CRLF

### Requirement: Upgrade reminder
`specfold hook claude-session-start` SHALL print one line naming the newer version and `specfold upgrade` when a newer release is on the repository's channel. It SHALL query the source at most once a day with a 2-second limit, cache the result in `.specfold/local-state.json`, print nothing when the check fails, and skip the check when `upgrade.reminder` is `false`.

#### Scenario: Release waiting
- **WHEN** `kit_version` is `0.1.0-rc.2` and the cached check from today found `0.1.0-rc.3`
- **THEN** stdout has one line naming `0.1.0-rc.3` and `specfold upgrade`, and the source is not queried again

#### Scenario: Offline
- **WHEN** the source can't be reached within 2 seconds
- **THEN** no reminder line is printed and the hook exits with 0

#### Scenario: Turned off
- **WHEN** `upgrade.reminder` is `false`
- **THEN** the hook prints no reminder and queries nothing

### Requirement: Migration conversion state
A migration's conversion SHALL count as under way while `.specfold/migration/state.json` exists and does not record `convert` as done. A file under `knowledge/` SHALL count as an unchanged original while its content equals that file at the state's base commit.

#### Scenario: Convert marked
- **WHEN** `migrate mark convert` has run
- **THEN** no hook treats the conversion as under way

### Requirement: Commit and edit relief during a migration
While a conversion is under way, `specfold hook pre-commit` and `specfold hook claude-post-tool-use` SHALL print link findings (`L1`, `L2`) and findings in unchanged originals as warnings and not fail for them. Every other finding SHALL keep its effect.

#### Scenario: Link to a concept not written yet
- **WHEN** conversion is under way and a staged new concept links to `/decisions/secrets.md`, which does not exist yet
- **THEN** `specfold hook pre-commit` prints the link finding as a warning and exits with 0

#### Scenario: New concept still strict
- **WHEN** conversion is under way and a staged new concept lacks `title`
- **THEN** `specfold hook pre-commit` reports the error and exits with 1

#### Scenario: Conversion done
- **WHEN** `migrate mark convert` has run and a staged concept has a broken link
- **THEN** `specfold hook pre-commit` reports the link error and exits with 1

### Requirement: Stop relief during a migration
While a conversion is under way, `specfold hook claude-stop` SHALL not block for `G1` or `G10` findings that are link findings or lie in unchanged originals; it SHALL print them to stderr and exit with 0 when no other blocking finding remains. `specfold hook pre-push` and `specfold gate` SHALL not change.

#### Scenario: Half-converted bundle
- **WHEN** conversion is under way, an unchanged original `knowledge/architecture/adr-0011-secrets.md` has a description over 160 characters, and a new concept links to a concept not written yet
- **THEN** `specfold hook claude-stop` prints both findings and exits with 0

#### Scenario: Gate unchanged
- **WHEN** the same repository runs `specfold gate --base main --local`
- **THEN** both findings block

### Requirement: omp hook adapter
The template SHALL ship an inactive omp hook factory at `.specfold/tools/omp/hooks/pre/specfold.ts`, installed as `.omp/hooks/pre/specfold.ts` only when `tools` lists `omp`. It SHALL run `node scripts/specfold.mjs hook <name>` from the repository root for the events below and hold no check of its own. It SHALL never block or fail an omp event because the command could not run.

#### Scenario: CLI missing
- **WHEN** `scripts/specfold.mjs` is missing and an omp session starts
- **THEN** the session starts without Specfold context and no tool call is blocked

### Requirement: omp session start
At the start of each omp agent run in a main session, the adapter SHALL run `claude-session-start` once per session and pass its stdout to the agent as an injected message.

#### Scenario: Context at start
- **WHEN** an omp session starts its first run in a repository with two active changes
- **THEN** the agent receives the knowledge section list and both change names

### Requirement: omp post-edit check
After a successful omp `edit` or `write` call, the adapter SHALL run `claude-post-tool-use` once per written file with the event `{"tool_name": "Edit" or "Write", "tool_input": {"file_path": <path>}, "cwd": <session cwd>}` on stdin. On exit 2 it SHALL add the command's stderr to the agent's context for its next step.

#### Scenario: Agent writes a broken concept in omp
- **WHEN** an omp `write` creates `knowledge/decisions/x.md` without `type`
- **THEN** the agent's next step carries the validate error for that file

### Requirement: omp stop check
On omp's `session_stop` event of a main session, the adapter SHALL run `claude-stop`. On exit 2 it SHALL block the stop with the command's stderr as the reason, so the agent works on the blocking findings; on exit 0 it SHALL let the session stop.

#### Scenario: Unfinished work in omp
- **WHEN** an omp main session tries to stop while a touched change has an unconfirmed brief
- **THEN** the stop is blocked with the G13 finding as the reason

#### Scenario: Clean stop
- **WHEN** an omp main session tries to stop and the local gate has no blocking finding
- **THEN** the session stops

### Requirement: omp subagent push guard
In an omp task subagent session, before a `bash` call the adapter SHALL run `claude-no-push` with `{"tool_input": {"command": <command>}}` on stdin and block the call with the command's stderr as the reason when it exits with 2. Main sessions SHALL not run this guard.

#### Scenario: Subagent push refused
- **WHEN** an omp implementer subagent calls `bash` with `npm test && git push origin add-export`
- **THEN** the call is blocked with the reason that pushing and pull requests are the orchestrator's job

#### Scenario: Main session push left to permissions
- **WHEN** the main omp session calls `bash` with `git push origin add-export`
- **THEN** the adapter does not block it; `bash.patterns` decides

### Requirement: Claude hooks follow the session's folder
`specfold hook claude-session-start`, `claude-post-tool-use`, `claude-stop` and `claude-no-push` SHALL read the hook event JSON from stdin before they load the settings, and SHALL use as the repository root the closest folder at or above the event's `cwd` that holds `specfold.yaml`. When the event is unreadable, has no `cwd`, or no such folder exists, they SHALL use the folder holding `specfold.yaml` found from the current folder, as today.

#### Scenario: PostToolUse in an entered worktree
- **WHEN** the hook runs in the main checkout with an event whose `cwd` is the linked worktree `.claude/worktrees/add-export/` and that names a `Write` of `knowledge/decisions/x.md`, which lacks `type` only in that worktree
- **THEN** the validate error for the worktree's file goes to stderr and the command exits with 2

#### Scenario: Stop in an entered worktree
- **WHEN** Claude tries to stop, the hook runs in the main checkout, the event's `cwd` is the linked worktree `.claude/worktrees/add-export/`, and only that worktree's branch touches a change with an unconfirmed brief
- **THEN** the G13 finding goes to stderr and the command exits with 2

#### Scenario: No cwd falls back
- **WHEN** the hook runs in the main checkout with an event without `cwd` that names a `Write` of `knowledge/decisions/x.md`, which lacks `type` in the main checkout
- **THEN** the validate error for the main checkout's file goes to stderr and the command exits with 2
