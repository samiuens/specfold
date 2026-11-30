## Wish

Add a setting for how much latitude the user gives agents, and a checkable "ready" state for changes. Together they are the first step toward unattended agent runs: a host that works through a queue of fully planned changes without stopping for questions. In unattended runs, agents decide alone within a frame the user set beforehand and log each such decision for the PR; everything outside the frame parks the change. This change introduces only the frame and the ready state; how agents act on the frame (assumption log, parking, question inbox) follows in `add-park-and-question-inbox`.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | What does the repository setting look like? | `autonomy:` in `specfold.yaml` with `level` (`off`, `strict`, `balanced`, `broad`; default `off`), `decide` and `park` (extra category ids that override the level) and `max_assumptions` (positive integer, default 10). Fixed category ids and the per-level table as in the request; with `off` every category is "ask live". | user |
| Q2 | Which categories can never be delegated? | `scope`, `foreign-files`, `security`, `secrets` and `permissions` (the hard floor). Listing one in `decide`, in the specfold.yaml frame or a brief, is an error. | user |
| Q3 | Where are setting errors reported? | In the settings loader, so every command and `doctor` D2 report unknown levels, unknown category ids, a category in both `decide` and `park`, and a floor category in `decide`. With `off`, the lists are still validated. | delegated |
| Q4 | Is there a personal override? | Yes: `autonomy:` in `.specfold/local.yaml` (git-ignored, next to `parallel`), with the same keys, that may only tighten the frame: a level at most the repository's (order off, strict, balanced, broad), extra `park` entries and a lower `max_assumptions`. `decide` there, or a higher level, is an error. | user |
| Q5 | What is the precedence? | Hard floor, then the personal override, then the brief, then `specfold.yaml` `decide`/`park`, then the level's defaults. | user |
| Q6 | How does a change deviate from the repository frame? | An optional `## Agent latitude` section in the brief template with the lines `decide: [<ids>]` and `park: [<ids>]`. `specfold change check` validates it as rule B5 (known ids, no floor id in `decide`, no id in both lists). | user |
| Q7 | Does the gate block on B5? | No: B5 is a change-check error, but the gate reports it as a `G13` warning until the next major, as the vision says for new rules. | user |
| Q8 | What does the command offer? | `specfold autonomy show [<change>] [--json]`: the effective frame per category with its source (level, specfold.yaml, local, brief, floor). `specfold autonomy set <level>`: writes `autonomy.level` in `specfold.yaml`, keeping comments and the rest of the file, and appends the block when it is missing. | user |
| Q9 | Is ready an explicit marker or derived? | An explicit marker: `specfold change check <change> --ready --mark` writes `x-ready: { by, at }` and `x-base` into the change's `.openspec.yaml`, only when every criterion passes. Status and the gate consider marked changes. | user |
| Q10 | Where are cross-change dependencies declared? | `x-depends-on: [<change>]` in the change's `.openspec.yaml`, a new key (it did not exist yet); OpenSpec tolerates unknown keys there. An explicit empty list declares none. | user |
| Q11 | Which base commit is recorded? | `x-base`: the merge base of HEAD with the default branch, written when marking ready (or by hand). The criterion: present, and an ancestor of HEAD. | user |
| Q12 | What are the ready criteria? | The normal change check passes (brief confirmed, open questions owned, B5, knowledge and tasks rules), plus R1 `openspec validate <change> --strict` passes, R2 every `Done when:` holds a code span or a known scenario id, R3 `x-depends-on` is declared and each entry is an active or archived change with no cycle, R4 `x-base` is recorded and an ancestor of HEAD, R5 the effective frame resolves without errors. `--ready` reports each missing criterion. | delegated |
| Q13 | Who may set the marker? | Anyone running `--mark`; the marker records the actor in `by` and the time in `at`. Skills mark only after the user approved the plan; the brief's human confirmation stays the trust signal. | user |
| Q14 | Which change states does `specfold status` show? | `planning`, `ready`, `in-progress` and `done`, derived: `ready` is a marked change that still passes with no task ticked; a marked change that fails shows `planning` plus "ready marker fails: R…". `status --ready` lists ready changes with dependencies first, ties by name. | user |
| Q15 | What does the gate add? | Rule G20 warns for each criterion that a touched change marked ready no longer passes. | user |
| Q16 | How do the template and upgrades behave? | `template/specfold.yaml` ships a live block `autonomy:` with `level: off` and `decide`, `park` and `max_assumptions` commented out, one comment line per key. A repository without the block behaves as `off`. | user |
| Q17 | How do agents take part in planning? | `sf-interview`, `sf-plan` and the `planner` role ask once per change whether it should deviate from the repository frame, and show the effective frame (`specfold autonomy show <change>`) in the plan the user approves. | user |
| Q18 | What happens to the plan-critic backlog item? | `plan-critic-subagent-role` gets priority high and a dry run over task packets in its idea; it stays open. | user |
| Q19 | Which later changes become backlog items? | `add-park-and-question-inbox` (assumption log, park, `specfold questions`), `add-refresh-check` (`needs-refresh` after merges) and `add-queue-runner` (`specfold next` across changes, queue low and high water marks, an unattended permissions profile), each with `--origin human`. | user |

## Out of scope

- How agents act on the frame: the assumption log, parking a change, `max_assumptions` enforcement at run time and the question inbox (`add-park-and-question-inbox`).
- Updating `/decisions/rather-ask-than-assume.md`; the parking change does that.
- Detecting that a ready change needs a refresh after other merges (`add-refresh-check`).
- A queue runner across changes and an unattended permissions profile (`add-queue-runner`).
- Blocking in the gate on B5 or G20; both warn until the next major.

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T08:56:00+01:00
