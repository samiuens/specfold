## Wish

"Let's update to OKF v0.3." The OKF spec moved from the deprecated `GoogleCloudPlatform/open-knowledge-format` to `open-knowledge-format/open-knowledge-format`, where SPEC.md is "Version 0.3" (latest change commit 527e81a, 2026-11-18). Specfold, its kit repo bundle and the template payload should conform to and declare OKF v0.3.

## Decisions

| # | Question | Answer | Source |
| --- | --- | --- | --- |
| Q1 | What should P5 do now that v0.3 accepts date-only timestamps and adds `usage_window.from/to`? | Split by key: date-only (start of day UTC) is accepted for `stale_after`, `sources[].last_modified` and `usage_window.from/to`, which P5 now also checks; `generated.at` and `verified[].at` stay date-times with an explicit offset. | user |
| Q2 | Adopt v0.3's rule that only current verification events (`at` >= `generated.at`, or no `generated`) give the trust tier? | Yes, everywhere: lookup's `unverified` flag and audit A2 count only current events; an event without both `by` and `at` is ignored. | user |
| Q3 | How far should `superseded_by` support go? | Validate and follow: validate checks that the path resolves to a concept and that the concept has `status: deprecated`; lookup shows the replacement next to a deprecated hit. Decisions keep `supersedes`. | user |
| Q4 | Rename Specfold's own keys to `x-<producer>-<name>` as v0.3 recommends? | No. Keep the names and record a Decision explaining why (it is a SHOULD; renaming breaks every user bundle). No code change. | user |
| Q5 | How should OKF-1 (no frontmatter) and OKF-2 (no `type`) behave, now that v0.3 only says such files are not concepts and validators should warn? | Warnings under `--okf-only`; errors in profile mode. Unparseable frontmatter stays an error in both modes. | user |
| Q6 | Accept v0.3's wider actors (`team:<id>`, any `<scheme>:<id>`)? | Yes: P4 accepts any `<scheme>:<id>`; only `human:` counts as human for verify, gate and the trust tier. | user |
| Q7 | What should `specfold index` write in the bundle-root frontmatter? | Keep existing root frontmatter keys and set `okf_version: "0.3"`; OKF-3 accepts `okf_version`, `title`, `description`, `license` and `x-` keys there. | user |
| Q8 | What to do with the acme_retail test fixture pinned to the deprecated repo? | Refresh it from `open-knowledge-format/open-knowledge-format` at a pinned commit, re-apply the patches still needed, and update the fixture decision. | user |
| Q9 | Include v0.3's consumer rules for a malformed `stale_after` and for null/empty values? | Both: lookup flags an unparseable `stale_after` as `stale`; validate, lookup and audit treat null, empty string and empty list like an absent key. | user |
| Q10 | How do existing user repos move to OKF v0.3? | Release upgrade notes tell the agent to run `specfold index` and `specfold validate`; template files say OKF v0.3. No new upgrade code. | user |
| Q11 | One change or several? | One change, `adopt-okf-v0-3`, with several task groups. | user |
| Q12 | Deviate from the repository's autonomy frame? | No deviation: level `off`, every category `ask`. | user |
| Q13 | Revisit the bundle-absolute link convention, since v0.3 no longer recommends one link form? | Keep bundle-absolute links; the convention concept notes that v0.3 allows both forms and why Specfold keeps `/`. | user |
| Q14 | How does this change relate to `rework-knowledge-verification`, which also reworks lookup's `unverified` flag and audit A2? | First: it depends on it (`x-depends-on`). Revised on 2026-12-04 to finish without that change's commit: the changes are independent, `x-depends-on: []`; the trust-tier tasks work on today's code, and whichever change merges second reconciles the overlap in `lookup/search.ts` and `audit/rules.ts`. | user |
| Q15 | CI runs `index --check` in `examples/sample-app`, whose root index says `okf_version: "0.2"`; how does this PR stay green? | Bump only `examples/sample-app/knowledge/index.md` to `okf_version: "0.3"` with the new `specfold index`; the full sample-app upgrade still follows the release. | user |
| Q16 | Do non-`human:` verifications (`process:`, `team:`, agent actors) clear lookup's `unverified` flag and audit A2? | No: only a current `human:` event clears them. | user |
| Q17 | How are a missing or unparseable `generated.at` and an unparseable `verified[].at` read for the current-event rule? | A missing or unparseable `generated.at` counts like no `generated` (every complete event is current); an event with an unparseable `at` is incomplete and ignored. P4 and P5 still report both. | user |
| Q18 | What does audit A1 do with date-only, empty and unparseable `stale_after`? | A1 accepts date-only values, treats null or empty as absent, and leaves unparseable values to P5 (no A1 finding). | user |
| Q19 | Should gate G9 read `stale_after` like lookup and audit? | Yes: G9 uses the shared parser, so a passed date-only `stale_after` trips it. | user |
| Q20 | What should `requires.okf` in `specfold.yaml` and `template/specfold.yaml` become? | `"0.3"` in both. | user |
| Q21 | How does `specfold index` rewrite `okf_version` in a root frontmatter that is not plain `key: value` lines? | Always through the YAML library's document model: set `okf_version`, keeping the other keys' order, comments and quoting; only frontmatter that does not parse to a mapping is replaced by `okf_version` alone. | user |
| Q22 | Does "empty values count as absent" apply to nested values too? | Top-level keys only; nested values keep their own rules (P4 and P6 still report an empty `by` or `resource`). | user |
| Q23 | The v0.3 acme_retail sample (repository commit 527e81a) passes v0.3 `--okf-only` without patches; how do the fixture and its decision change? | One unpatched copy at 527e81a, expected to have no findings; the decision "tested as a patched fixture" is deprecated with `superseded_by` to a new decision. | user |
| Q24 | How are `superseded_by` edge cases handled (a list, a folder or asset target, a target without `type`, a path leaving the bundle, self-reference)? | All are P15 errors; only a single string resolving to another concept inside the bundle passes. | user |
| Q25 | Keep the CI run group after the Knowledge group despite `tasks check` warning T8? | Yes, as earlier changes did, because the CI run's gate step needs the knowledge written. | user |
| Q26 | `upgrade-fixtures.mjs` fails because `specfold upgrade` already runs `specfold index` as a follow-up and so changes the root `knowledge/index.md`; how is that handled? | Allow `knowledge/index.md` in the checker's allowed paths. Revises Q10's notes: since the upgrade regenerates the root index itself, `upgrade/notes/0.9.0.md` no longer says to run `specfold index`; it says the upgrade moves the root index to OKF v0.3, tells the agent to run `specfold validate`, and says to expect new `unverified` flags (only a current `human:` verification clears them). | user |
| Q27 | `specfold upgrade` never edits `requires.okf` in a user repo's `specfold.yaml`; what do the 0.9.0 upgrade notes say about it? | The notes tell the agent to ask the user to change `requires.okf` to `"0.3"` in `specfold.yaml`; still no new upgrade code (Q10). | user |

## Out of scope

- Vendoring the official OKF validator (`skills/okf-generate/scripts/validate.py`) or replacing `specfold validate` with it. Recorded as a backlog item: improve `specfold validate` using the official validator as a reference.
- Renaming Specfold's frontmatter keys to `x-specfold-*` (dropped, see Q4).
- Changing the link style to relative links (dropped, see Q13).
- New `specfold upgrade` code that regenerates indexes (see Q10).
- Writing `title`, `description` or `license` into the root index from `specfold.yaml`.

## Open questions

## Agent latitude

decide: []
park: []

## Confirmation

confirmed_by: human:samiuens
confirmed_at: 2026-12-04T18:02:19+01:00
