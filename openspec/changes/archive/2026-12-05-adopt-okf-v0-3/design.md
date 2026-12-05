# Design

## Context

See proposal.md (Why) and the delta specs for the behavior. Five code paths read the same frontmatter semantics, each in its own way:

- **validate:** `validate/profile.ts` holds `isTimestamp` and the P4 actor pattern.
- **lookup:** `lookup/search.ts` holds `Date.parse` on `stale_after` and a `verified` presence check.
- **audit:** `audit/rules.ts` holds A1 and A2.
- **gate:** `gate/rules.ts` holds G9, which uses `isTimestamp`.
- **index:** `indexes/generate.ts` writes a fixed root frontmatter.

v0.3 changes exactly these semantics: date-only values, current verification events, empty values counting as absent, and wider actors.

`rework-knowledge-verification` (planned in parallel, see D6) reworks the same `unverified` flag and audit A2. It adds a `knowledge.verification` switch, a list of a branch's pending concepts, and `verify --in-chat`.

The YAML library parses with the YAML 1.2 core schema, so unquoted timestamps already arrive as strings. v0.3's "accept YAML-native timestamps" therefore needs no extra work.

## Goals / Non-Goals

**Goals:**
- Keep one definition each of "absent", "instant", "current human verification" and "actor", shared by validate, lookup, audit and gate.
- Make root index regeneration lossless for bundle metadata.

**Non-Goals:**
- Changing `specfold drift` or its baselines.
- Changing the gate's human-claim rules (G7, G17).
- Changing `specfold verify`'s output.
- Changing the pending-concept list of `rework-knowledge-verification`.

## Decisions

**D1 One module for the OKF value semantics.** `tools/specfold/src/okf-values.ts` holds:
- `isAbsent(value)`: null, `""` or `[]`.
- `withoutAbsent(data)`: a shallow copy of a frontmatter mapping without top-level absent values (D2).
- `parseInstant(value, { dateOnly })`: epoch milliseconds or `undefined`. A date-time needs an explicit offset; with `dateOnly: true`, `YYYY-MM-DD` also parses, as the start of that day in UTC.
- `isActor(by)`: `<producer>/<version>`, or `<scheme>:<id>` with a lowercase word as scheme and a non-empty id.
- `currentHumanVerification(data)`: true when some `verified` entry (a mapping or a list) has a `human:` `by` and a parseable `at` that is at or after `generated.at`. A missing or unparseable `generated.at` makes every such entry current (brief Q16, Q17).

The module has no imports from command folders; it keeps its own `isRecord` check, because `validate/okf.ts` belongs to another task group. `isTimestamp` in `validate/profile.ts` stays as a wrapper meaning "date-time with offset", because `change/brief.ts`, `new`, `questions` and the gate use it for their own keys. Alternative: patch each call site. Rejected, because the commands would drift apart again; that drift is how lookup came to treat a malformed `stale_after` as fresh.

**D2 Empty values are stripped once, at the top level.** Rules run on `withoutAbsent(data)`; line lookups (`lineOf`) still use the original document, so line numbers stay. Nested values keep their own rules (brief Q22). Alternative: check `isAbsent` in every rule. Rejected, because every new rule would have to remember it.

**D3 Root frontmatter is edited through the YAML document model.** `specfold index` parses the existing root frontmatter with the library's `parseDocument`:
- **It is a mapping:** set `okf_version` to the quoted string `"0.3"`, adding it as the first pair when missing, and write the document back with the same options as the kit's other YAML edits (`yamlText`). Other keys keep order, quoting and comments; flow style, CRLF and multi-line values need no special cases (brief Q21).
- **Anything else:** write `okf_version: "0.3"` alone.

`--check` compares against the same output. Alternative: line-by-line editing with a fallback. Rejected, because every unusual form would need its own code or would lose metadata.

**D4 OKF-1 and OKF-2 severity by mode.** The severity depends on whether profile rules are active. The rule ids stay the same, so CI filters keep working. The messages of OKF-3 that name "only okf_version" are reworded to list the allowed keys.

**D5 P15 reuses L2's path resolution.** A bundle-absolute path, or a path relative to the concept's folder, resolves the same way `sources[].resource` paths do. It passes only when it is a single string, stays inside the bundle, is not the concept itself, and names a file whose frontmatter has a non-empty `type` (brief Q24).

**D6 Independent of `rework-knowledge-verification`.** That change reworks the same `unverified` flag and A2, and the two are planned without a dependency (brief Q14), so every group may run now. Tasks 4.3 and 5.3 change only the condition that clears the flag, inside the existing functions, which keeps the overlap small. Whichever change merges second reconciles it: its refresh (`specfold change check --ready`, R7) reports the touched files, and its deltas are rebased on the other's main specs. When `knowledge.verification` exists and hides the flag, the current-event rule applies only where the flag is shown.

**D7 Fixture: one unpatched copy.** `tools/specfold/test/fixtures/acme-retail/` becomes a single copy of `bundles/acme_retail/` at repository commit `527e81aff55992be21507e97004286789126f88c`; the bundle last changed in `4915d05`, 2026-10-28. It holds `LICENSE.md` and a `SOURCE.md` naming the commit, in place of `PATCH.md`, and replaces the `patched/` and `upstream/` folders. Today's validator reports only two OKF-3 errors on it (root `title` and `description`), and both are allowed in v0.3, so the expected result is no findings (brief Q23).

**D8 G9 reads `stale_after` with `parseInstant`.** The date-only form trips G9 the same way it trips A1 (brief Q19).

**D9 The upgrade's own index run moves the root index.** `specfold upgrade` already runs `specfold index` as a follow-up (`upgrade/command.ts`, `followUps`), so an upgrade rewrites a user repo's root `knowledge/index.md` to `okf_version: "0.3"`. That is intended, so `tools/specfold/upgrade-fixtures.mjs` allows `knowledge/index.md` among the paths an upgrade may change. For the same reason the 0.9.0 upgrade notes drop the `specfold index` step: they say the upgrade moved the root index, ask for `specfold validate`, and name the new `unverified` flags (brief Q26, revising Q10).

## Risks / Trade-offs

- **The other change rewrites the specs and code these deltas modify.** Mitigation: D6. Whichever change merges second is refreshed and reconciles the overlap.
- **Concepts verified before their last `generated.at`, or only by non-human actors, become `unverified`** in lookup and A2 at once, in the kit and in user repos. This is intended (Q2, Q16). The upgrade notes name it.
- **`yamlText` may re-flow a value the user wrote unusually** (D3). The kit already accepts this for every other YAML edit, and a test pins comments and key order.
- **The wider actor rule (P4) accepts typos like `humna:ada`** as a non-human scheme. v0.3 allows this, and the gate still recognizes only `human:` as human.

## Commitments

none
