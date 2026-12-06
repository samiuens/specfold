## Wish

"Let's fix the 2 outstanding issues on GitHub": #107 (`migrate status` prints no space after `inventory`) and #120 (`assumptions list` fails after the archive step that `sf-apply` runs it from; `change check --ready --mark` writes an `x-ready` that PyYAML's `check-yaml` rejects).

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | #120.1: how does `assumptions list` work after the change is archived? | Read-only fallback: `assumptions list <change>` and `questions list <change>` resolve the single `openspec/changes/archive/*-<change>/` folder when no active one exists; writing commands still need an active change | user |
| Q2 | #120.2: which form does `--mark` write for `x-ready`? | A flow map with both values double-quoted, still on one line | user |
| Q3 | #107: how wide is the step column of `migrate status`? | The longest step name plus two spaces, as the inventory output does | delegated |
| Q4 | Change boundaries | One change and one PR closing #107 and #120, one task group per capability | user |
| Q5 | Commit type | `fix` with the capability as scope | delegated |

## Out of scope

- Fallback to the archive for `status`, `trace`, `tasks` and the other commands that read a change.

## Open questions

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-12-06T12:10:56+01:00
