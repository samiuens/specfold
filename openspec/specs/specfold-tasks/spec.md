# specfold-tasks Specification

## Purpose
Defines how every change's `tasks.md` is broken down into task groups and tasks, checks that breakdown, links tasks to commits, and reports progress so subagents can work group by group.

## Requirements

### Requirement: Task group format
A task group SHALL be a level-2 heading `## <n>. <name>` with `<n>` counting up from 1, followed directly by a fenced `yaml` block holding `files` (non-empty list of repository globs), `depends` (list of group numbers, default empty), `scenarios` (list of scenario ids, default empty) and `agent` (role name, default `implementer`).

#### Scenario: Valid group
- **WHEN** `tasks.md` contains `## 2. Guest token` followed by a `yaml` block with `files: [src/checkout/token/**]`, `depends: [1]`, `scenarios: []` and no `agent`
- **THEN** `specfold tasks check` reports no finding for the group and treats its agent as `implementer`

### Requirement: Task format
A task SHALL be a checkbox list item `- [ ] <n>.<m> <text>` or `- [x] <n>.<m> <text>` inside group `<n>`, with `<m>` counting up from 1, followed by an indented line `- Done when: <check>` naming a test, a command or a scenario id.

#### Scenario: Valid task
- **WHEN** group 2 contains `- [ ] 2.1 Add token issuer` with the indented line `- Done when: npm test -- token passes`
- **THEN** `specfold tasks check` reports no finding for the task

### Requirement: Scenario ids
A scenario id SHALL have the form `<capability-path>#<slug>`, where `<slug>` is the scenario title in kebab-case. An id in `scenarios:` SHALL name a scenario in the change's delta specs or in `openspec/specs/`.

#### Scenario: Id from a delta spec
- **WHEN** the change's delta spec `specs/checkout/guest-checkout/spec.md` has `#### Scenario: Guest pays without account`
- **THEN** `checkout/guest-checkout#guest-pays-without-account` is a known id

### Requirement: Task commit trailer
A commit that completes a task SHALL carry the git trailer `Task: <change>#<n>.<m>`. Each task SHALL be completed by exactly one commit.

#### Scenario: Trailer recognized
- **WHEN** a commit message ends with `Task: add-guest-checkout#2.1`
- **THEN** `specfold tasks check --base <ref>` and `specfold status` attribute that commit to task 2.1 of `add-guest-checkout`

### Requirement: Tasks check command
The CLI SHALL provide `specfold tasks check <change> [--base <ref>] [--json]`, which checks `openspec/changes/<change>/tasks.md` against the rules T0 to T11, and SHALL exit with 0 when no finding is an error, 1 when one is, and 2 on usage or environment errors such as an unknown change.

#### Scenario: Clean breakdown
- **WHEN** a change's `tasks.md` follows every rule
- **THEN** `specfold tasks check <change>` exits with 0

#### Scenario: Unknown change
- **WHEN** `specfold tasks check missing-change` runs and no such change exists
- **THEN** the command prints an environment error and exits with 2

### Requirement: Tasks check output
Every finding SHALL carry a rule id, a severity, the group and task id when one applies, a line number, a message and a fix hint. With `--json`, the command SHALL print one object `{"ok", "change", "errors", "warnings", "findings": [{"rule", "severity", "group", "task", "line", "message", "fix"}]}`; without it, error lines and a summary line.

#### Scenario: JSON finding
- **WHEN** task 2.3 has no `Done when:` line and `--json` is set
- **THEN** stdout parses as JSON with a finding `"rule": "T2"`, `"group": 2`, `"task": "2.3"`, `"severity": "error"`

### Requirement: T0 tasks file present
The command SHALL report an error with rule `T0` when the change has no `tasks.md`.

#### Scenario: Missing tasks file
- **WHEN** the change folder has a proposal and specs but no `tasks.md`
- **THEN** a `T0` error is reported

### Requirement: T1 group metadata
The command SHALL report an error with rule `T1` when a group has no metadata block directly after its heading, the block is not valid YAML, `files` is missing or empty, or a key has the wrong type.

#### Scenario: Group without files
- **WHEN** group 3's metadata block has `depends: [1]` but no `files`
- **THEN** a `T1` error is reported for group 3

### Requirement: T2 done criterion
The command SHALL report an error with rule `T2` for every task without a non-empty `Done when:` line.

#### Scenario: Task without done criterion
- **WHEN** task 1.2 is followed directly by task 1.3
- **THEN** a `T2` error is reported for task 1.2

### Requirement: T3 numbering
The command SHALL report an error with rule `T3` when group numbers or task numbers skip, repeat or start at a number other than 1, or when a task's group number differs from its group.

#### Scenario: Gap in task numbers
- **WHEN** group 2 contains tasks 2.1 and 2.3 only
- **THEN** a `T3` error is reported for task 2.3

#### Scenario: Task in the wrong group
- **WHEN** group 2 contains a task numbered 3.1
- **THEN** a `T3` error is reported

### Requirement: Workflow follow-up section
`tasks.md` MAY end with a level-2 section `## Workflow follow-up` after the last group, holding plain bullets for steps after archive. The command SHALL not parse it as a group and SHALL report an error with rule `T3` for any other level-2 heading that is not a group heading.

#### Scenario: Follow-up section ignored
- **WHEN** `tasks.md` ends with `## Workflow follow-up` and the bullet `- Run specfold sync add-guest-checkout after archive.`
- **THEN** no finding is reported for that section

#### Scenario: Stray heading
- **WHEN** `tasks.md` contains `## Notes` between two groups
- **THEN** a `T3` error is reported for that heading

### Requirement: T4 dependencies
The command SHALL report an error with rule `T4` when `depends` names a group that does not exist, names its own group, or when the dependencies form a cycle; a cycle finding SHALL list the groups in the cycle.

#### Scenario: Cycle
- **WHEN** group 2 depends on 3 and group 3 depends on 2
- **THEN** a `T4` error is reported naming groups 2 and 3

#### Scenario: Unknown group
- **WHEN** group 2 has `depends: [7]` and there is no group 7
- **THEN** a `T4` error is reported

### Requirement: T5 file overlap between parallel groups
Two groups MAY run in parallel when neither depends on the other, directly or transitively. The command SHALL report an error with rule `T5` when two such groups have overlapping `files`: an existing repository file or a wildcard-free entry matches globs of both, or one glob ending in `/**` covers the other's directory.

#### Scenario: Nested directories
- **WHEN** independent groups 2 and 3 own `src/**` and `src/checkout/**`
- **THEN** a `T5` error is reported naming both groups

#### Scenario: Ordered groups may share files
- **WHEN** group 3 depends on group 2 and both own `src/checkout/**`
- **THEN** no `T5` finding is reported

### Requirement: T6 scenario ids exist
The command SHALL report an error with rule `T6` for every entry in `scenarios:` that is not a known scenario id.

#### Scenario: Renamed scenario
- **WHEN** a group lists `checkout/guest-checkout#old-title` and no scenario has that title
- **THEN** a `T6` error is reported

### Requirement: T7 known agent role
The command SHALL report a warning with rule `T7` when `agent` names a role that has no definition in `.claude/agents/` and is neither `implementer` nor the reserved value `main-session`.

#### Scenario: Unknown role
- **WHEN** a group sets `agent: designer` and no such role is defined
- **THEN** a `T7` warning is reported

#### Scenario: Main-session group accepted
- **WHEN** a group sets `agent: main-session`, `.claude/agents/main-session.md` does not exist, and `specfold tasks check` runs
- **THEN** no `T7` warning is reported for that group

### Requirement: T8 knowledge group last
The command SHALL report a warning with rule `T8` when the last group is not named `Knowledge`.

#### Scenario: Knowledge group missing
- **WHEN** the last group is `## 4. Tests`
- **THEN** a `T8` warning is reported

### Requirement: T9 group size
The command SHALL report a warning with rule `T9` when a group has more tasks than `tasks.max_tasks_per_group` in `specfold.yaml`, defaulting to 8.

#### Scenario: Too many tasks
- **WHEN** a group has 9 tasks and no limit is configured
- **THEN** a `T9` warning is reported suggesting a split

### Requirement: T10 task size
With `--base`, the command SHALL report a warning with rule `T10` when the commits carrying a task's trailer change more files than `tasks.max_files_per_task`, defaulting to 5, not counting the change's own `tasks.md`.

#### Scenario: Task touched too many files
- **WHEN** the commit for task 2.1 changes 7 files and no limit is configured
- **THEN** a `T10` warning is reported for task 2.1

### Requirement: T11 trailers match tasks
With `--base`, the command SHALL inspect commits from the merge base to `HEAD` and report a warning with rule `T11` for a ticked task without a trailer commit, a trailer naming an unknown task, more than one commit for one task, or a task commit changing files outside its group's `files`. Changes to the change's own `tasks.md` SHALL never count as outside a group.

#### Scenario: Ticked without commit
- **WHEN** task 1.2 is ticked but no commit carries `Task: <change>#1.2`
- **THEN** a `T11` warning is reported for task 1.2

#### Scenario: Scope widened
- **WHEN** the commit for task 2.1 changes `src/billing/x.ts` and group 2 owns only `src/checkout/**`
- **THEN** a `T11` warning is reported naming the file

#### Scenario: Ticking tasks.md is not scope widening
- **WHEN** the commit for task 2.1 changes `src/checkout/a.ts` and ticks task 2.1 in `openspec/changes/<change>/tasks.md`
- **THEN** no `T11` warning is reported for that commit

### Requirement: Status command
The CLI SHALL provide `specfold status [<change>] [--ready] [--json]`. For one change it SHALL list each group with done and total tasks and a state (`done`, `in progress`, `ready`, or `blocked` with the open dependencies), then the next open task. Without a change, it SHALL print one line per active change with its change state, done/total and its next open task. `--ready` together with a change SHALL be a usage error.

#### Scenario: Progress per group
- **WHEN** group 1 is fully ticked, group 2 has 1 of 3 tasks ticked, and group 3 depends on group 2
- **THEN** status shows group 1 `done`, group 2 `in progress` 1/3, group 3 `blocked` by 2, and the next open task is 2.2

#### Scenario: Ready with a change
- **WHEN** `specfold status my-change --ready` runs
- **THEN** the command prints a usage error and exits with 2

### Requirement: Next open task
The next open task SHALL be the first unticked task, in task order, of the lowest-numbered group that is `in progress` or `ready`.

#### Scenario: Ready group after finished group
- **WHEN** group 1 is done, groups 2 and 3 depend only on group 1, and neither has a ticked task
- **THEN** the next open task is 2.1

### Requirement: Resume command
The CLI SHALL provide `specfold resume <change> [--json]`, which prints the next open task with its `Done when:` line, its group's metadata, the group's remaining tasks and the trailer line to use. It SHALL exit with 0, also when every task is done (saying so), and with 1 when open tasks exist but every open group is blocked.

#### Scenario: Resume a fresh session
- **WHEN** a new session runs `specfold resume add-guest-checkout` and the next open task is 2.2
- **THEN** the output names task 2.2, its done criterion, group 2's files and scenarios, task 2.3 as remaining, and `Task: add-guest-checkout#2.2`

#### Scenario: All done
- **WHEN** every task of the change is ticked
- **THEN** resume reports that all tasks are done and exits with 0

### Requirement: Task packet
The CLI SHALL provide `specfold tasks packet <change> <group> [--json]`, which prints one task group's packet: the group's name, tasks with their `Done when:` lines, `files`, `depends`, each linked scenario with its WHEN and THEN lines (from the change's delta specs, else the main specs), the brief's wish and decision table, the paths of the knowledge concepts the proposal links, and the trailer format `Task: <change>#<n>.<m>`. An unknown change or group SHALL exit with 2.

#### Scenario: Packet for a group
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs and group 2 links `checkout/guest-checkout#guest-pays-without-account`
- **THEN** the output holds group 2's tasks and files, the scenario's WHEN and THEN lines, the brief's decisions and `Task: add-guest-checkout#2.<m>`

#### Scenario: Unknown group
- **WHEN** `specfold tasks packet add-guest-checkout 9` runs on a change with three groups
- **THEN** the command exits with 2 and names the groups that exist

### Requirement: Task commit files
Rules T10 and T11 SHALL read the files of task commits relative to the directory holding `specfold.yaml`, so `files` globs match them when that directory is a subfolder of the git repository. Files outside that directory SHALL count toward neither a task's size nor its group's scope.

#### Scenario: Specfold root in a subfolder
- **WHEN** `specfold.yaml` sits in `app/`, group 2 owns `src/checkout/**`, and the commit for task 2.1 changes `app/src/checkout/a.ts` and `README.md` at the repository root
- **THEN** no `T11` warning is reported for that commit

### Requirement: Finished tasks in a packet
`specfold tasks packet` SHALL mark ticked tasks `[done]` (`done: true` in JSON) and SHALL say to start at the first open task.

#### Scenario: Finished tasks marked
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs after task 2.1 was ticked and task 2.2 is open
- **THEN** task 2.1 is marked `[done]`, task 2.2 is not, and the packet says to start at the first open task

### Requirement: Change states
Each active change SHALL have one state: `parked` while it is parked, else `done` when every task of its `tasks.md` is ticked, `in-progress` when some are; when none is and it carries `x-ready`, `needs-refresh` when `specfold change check <change> --ready` reports an `R7` error, `ready` when it reports no error, else `planning`; and `planning` otherwise. A marked change that fails the ready check SHALL show the note `ready marker fails:` and the failing rule ids.

#### Scenario: States per change
- **WHEN** change `a` has 2 of 4 tasks ticked, change `b` has no `tasks.md`, and change `c` carries `x-ready`, passes the ready check and has no task ticked
- **THEN** `specfold status --json` gives `a` state `in-progress`, `b` state `planning` and `c` state `ready`

#### Scenario: Marked change that fails
- **WHEN** change `c` carries `x-ready` but its `x-base` is no longer an ancestor of HEAD
- **THEN** status shows `c` as `planning` with `ready marker fails: R4`

#### Scenario: Parked before in progress
- **WHEN** change `a` has 2 of 4 tasks ticked and its `questions.md` holds one open question
- **THEN** `specfold status --json` gives `a` state `parked`

#### Scenario: Stale plan needs refresh
- **WHEN** change `c` carries `x-ready`, has no task ticked, and a commit on `origin/main` after its `x-base` changes a file its group 1 owns
- **THEN** `specfold status` shows `c` as `needs-refresh` with `ready marker fails: R7`, and `specfold status --ready` does not list `c`

#### Scenario: Parked before needs refresh
- **WHEN** change `c` would need a refresh and its `questions.md` holds one open question
- **THEN** `specfold status --json` gives `c` state `parked`

### Requirement: Ready list
`specfold status --ready [--json]` SHALL list only the changes in state `ready`, each with the entries of its `x-depends-on` that are not archived yet, ordered so that a change comes after every listed change it depends on, ties by name. Without ready changes it SHALL print `no ready changes` and exit with 0.

#### Scenario: Dependencies first
- **WHEN** ready changes `a-first` and `b-second` exist and `a-first` declares `x-depends-on: [b-second]`
- **THEN** `specfold status --ready` lists `b-second` before `a-first`

### Requirement: Open questions in status
For a parked change, `specfold status` SHALL show the number of its open questions, as `<n> open question(s)` in text and as `openQuestions` in JSON, or the note `questions.md malformed` (and `openQuestions: null`) when the file is malformed.

#### Scenario: Parked change with two questions
- **WHEN** change `a` carries `x-ready` and its `questions.md` holds two open questions and one answered question
- **THEN** `specfold status` shows `a` as `parked` with `2 open questions`, and `specfold status --json` gives `a` `"openQuestions": 2`

#### Scenario: Malformed questions file
- **WHEN** change `a`'s `questions.md` has a section without a `yaml` block
- **THEN** `specfold status` shows `a` as `parked` with the note `questions.md malformed`

### Requirement: Change branch in a packet
`specfold tasks packet` SHALL name as base the branch checked out where it runs, or HEAD's commit id when HEAD is detached, as `base` in JSON. Its rules SHALL tell the implementer, before the first task, to check that its HEAD contains the base, to reset a worktree without commits of its own to the base, and otherwise to stop without changing files. Outside a git repository it SHALL name no base.

#### Scenario: Packet names the change branch
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs on branch `feat/add-guest-checkout`
- **THEN** the output names `feat/add-guest-checkout` as base, and its rules say to check that HEAD contains `feat/add-guest-checkout` and to reset a fresh worktree to it before the first task

#### Scenario: Base in packet JSON
- **WHEN** `specfold tasks packet add-guest-checkout 2 --json` runs on branch `feat/add-guest-checkout`
- **THEN** the output holds `"base": "feat/add-guest-checkout"`

#### Scenario: Detached HEAD
- **WHEN** `specfold tasks packet add-guest-checkout 2` runs with HEAD detached at commit `abc1234`
- **THEN** the output names HEAD's full commit id as base

#### Scenario: Outside git names no base
- **WHEN** `specfold tasks packet add-guest-checkout 2 --json` runs in a folder with `specfold.yaml` that is not in a git repository
- **THEN** the output holds `"base": null`, and the text output has no `## Base` section and no base-check rule

### Requirement: Main-session groups
`agent: main-session` SHALL be a reserved group value: the orchestrator works such a group itself, in the main session with the user. `tasks packet` for such a group SHALL say so and that no subagent takes it.

#### Scenario: Packet for a main-session group
- **WHEN** group 8 sets `agent: main-session` and `specfold tasks packet add-guest-checkout 8` runs
- **THEN** the output says that the orchestrator runs group 8 in the main session with the user and that no subagent takes it
