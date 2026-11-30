## Wish

A host should work through a queue of ready changes without the user. Before that can happen, the repository needs to say what an unattended run may do outward (push, open, merge or close a PR), separately from what an attended agent may do, and the tools must enforce it where they can. This is the first of two changes for the queue runner; `add-queue-runner` follows and depends on it.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | How is the runner split up? | Two changes: this one adds the unattended permissions profile; `add-queue-runner` adds `specfold next`, the claim file, the water marks, the `sf-run` skill and the plan PR, and depends on this one. | user |
| Q2 | Where is the unattended profile set? | A `permissions.unattended` block in `specfold.yaml` with the same actions and levels as `permissions`. It may only tighten `permissions`; a looser level is a settings error. | user |
| Q3 | What does `ask` mean in an unattended run? | The change parks, because nobody can answer. | user |
| Q4 | What applies without a `permissions.unattended` block? | Every action is `deny`: an unattended run does nothing outward until the user opts in, and branches stay local. | user |
| Q5 | How do the tools enforce it? | `permissions sync` also writes `.claude/settings.unattended.json`, with `ask` and `deny` both rendered as deny rules, for `claude --settings`. omp gets no extra file; there the `sf-run` check is the guard. | user |
| Q6 | How do skills read the effective levels? | A new `specfold permissions show [--unattended] [--json]` prints each action's level and its source; skills never parse `specfold.yaml` themselves. | user |
| Q7 | Where are setting errors reported? | Like the other settings: the loader rejects them and `doctor` D2 reports them. | user |
| Q8 | Does this change deviate from the repository frame? | No; the repository level is `off`, so every category is asked live. | user |
| Q9 | What happens to several runners on several machines working one queue? | It becomes a backlog item. | user |
| Q10 | Are the choices made while writing the specs accepted? | Yes: an action missing from the block is `deny` and a bare `unattended:` counts as no block; `allow` is also rendered as an allow rule in the unattended file; only a broken unattended block is a loader error, and D8 checks the new file; `init` and `migrate install` report the file, which is committed but neither shipped nor tracked in the manifest; the template and the kit only gain a commented example; `permissions show --json` returns `{ok, unattended, actions, problems}` with sources `specfold.yaml`, `default` and `missing-block`; `AGENTS.md` stays unchanged. | user |
| Q11 | Are the details decided during group 1 accepted? | Yes: block errors are grouped by kind in design.md order, then by key order or action-table order; a block that is not a mapping gives source `default`; `unattended.ts` reuses the `strictness` ranking of `render.ts`; `planUnattended` checks the missing target first and leaves the `permissions` problems to the main plan. | user |
| Q12 | Are the usage messages of group 2 accepted? | Yes: `missing subcommand: specfold permissions sync or show`, `permissions sync does not take --unattended` and `permissions show does not take --check`, after the existing `tasks` and `assumptions` messages. | user |
| Q13 | Is the split of group 6 accepted? | Yes: a group "Upgrade fixtures" adds `.claude/settings.unattended.json` to `OTHER_FILES` in `tools/specfold/upgrade-fixtures.mjs`, and running the CI steps moves into a last group "CI run" after the bundle, the fixtures and the knowledge; that group lists `.github/workflows/cli.yml` without editing it, and the T8 warning about it is accepted. | user |

## Out of scope

- `specfold next`, the claim file, water marks, `sf-run` and the plan PR (`add-queue-runner`).
- An omp settings file for unattended runs.
- Several runners on several machines (a new backlog item).

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-11-30T18:53:31+01:00
