# Design

## Context

Settings are parsed once in `repo.ts` (`loadConfig`), which throws `EnvError` for invalid values; `doctor` D2 reports exactly those errors, so a check in the loader reaches both. Personal settings live in `.specfold/local.yaml` (`parallel.max_subagents`, the verify login). `change check` already composes brief, knowledge and tasks findings (`change/command.ts`), and the gate reuses `checkChange`. `specfold status` lives in `tasks/progress-command.ts`. No command edits `specfold.yaml` yet; `yaml.ts` holds the comment-preserving helpers (`Splice`, `yamlText`).

## Goals / Non-Goals

**Goals:**
- One module, `autonomy/frame.ts`, that owns the category list, level table, hard floor and resolution, used by the loader, change check, status, gate and the command.
- Ready is cheap to evaluate from files plus one `openspec validate` call and a few git calls.

**Non-Goals:**
- Enforcing the frame at run time (`max_assumptions`, parking): `add-park-and-question-inbox`.

## Decisions

- **Frame as data, not code paths.** `frame.ts` exports `CATEGORIES`, `LEVELS`, `FLOOR` and `resolveFrame(setting, local?, brief?)`, returning one `{ id, effect, source }` per category plus `errors`. The loader calls `parseAutonomy` and throws on its first error; local and brief inputs return errors instead of throwing, so `autonomy show` and R5/B5 can report them as findings. Alternative: validate in `doctor` only; rejected because every command would then act on a broken frame.
- **Local override parsed separately** (`autonomy/local.ts`), because `.specfold/local.yaml` is personal and must not make `loadConfig` fail for a whole team setting; its errors surface as frame errors (exit 1 in `autonomy show`, R5 in the ready check).
- **Brief section parsed with `splitSections`** from `change/brief.ts`; `decide:`/`park:` values are YAML flow lists parsed with `yaml`. B5 is added to `checkBrief`.
- **Ready rules in `change/ready.ts`.** `checkReady(config, bundleRoot, change)` returns R1-R5 findings in the `TaskFinding` shape, so `change check`, `status` and the gate format them the same way. R1 runs `openspec validate <change> --strict --json` through the existing OpenSpec runner (`gate/openspec.ts` style). R2 reuses the scenario index from `tasks/scenarios.ts`.
- **Marker in `.openspec.yaml`** (`x-ready`, `x-base`, `x-depends-on`): edited with `parseDocument` + `yamlText`, keeping OpenSpec's keys. OpenSpec 1.17 strips unknown keys when reading and `validate --strict` accepts them (checked).
- **`autonomy set` edits `specfold.yaml` with `Splice`**: replace the `level` scalar, fill an empty `autonomy:` mapping, or append a block; `Splice.commit` re-parses and refuses to write if the result does not hold the new level.
- **G20 runs only for marked, touched changes** and maps every error of `checkChange` + `checkReady` to a warning. G13 maps `B5` to `warn` and keeps `block` for B0-B4.
- **Status order** for `--ready`: Kahn's algorithm over `x-depends-on` edges among ready changes, picking the smallest name first.

## Risks / Trade-offs

- [`status` runs `openspec validate` once per marked change] → only for changes with `x-ready`; unmarked changes never pay it.
- [Merge base needs `origin/HEAD` or `origin/main`] → `--mark` fails with an environment error naming both when neither exists and no `x-base` is set; a hand-written `x-base` works offline.
- [B5 makes `change check` fail while the gate only warns] → intended by the brief (Q7); local hooks surface it early.

## Commitments

none
