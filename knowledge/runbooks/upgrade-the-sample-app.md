---
type: Runbook
title: Upgrade the sample app
description: How the sample app is upgraded after every release with the released upgrader, and how the run is recorded.
status: draft
stale_after: 2027-01-26T18:04:37+01:00
generated: { by: omp/claude-opus-5-5, at: 2026-12-01T08:19:07+01:00 }
---

# When to use

After every published release, final or candidate, the sample app (`examples/sample-app`) is upgraded with the released upgrader, in a PR opened the same day. A release is not finished until that PR is merged. The upgrade is the end-to-end proof that a real repository goes from one release to the next. A skipped release breaks that proof: 0.3.0 to 0.7.0 were never applied, so the 0.8.0 run had to cover six releases at once, and no run showed whether each of them upgraded cleanly on its own.

The sample app gets kit files only this way; the kit's build no longer copies into it. Its manifest and `kit_version` record the last release applied, its channel is `next` so it also gets candidates, and its commit messages follow the kit's convention.

# Steps

1. Start on a branch from `main` with a clean working tree. The upgrade's own branch `specfold/upgrade-<version>` is created from it.
2. From `examples/sample-app`, run the sample app's own CLI: `node scripts/specfold.mjs upgrade --check`. It should report the release just published as the newest, and the installed version as the one before it. If the installed version is older than that, a release was skipped: upgrade anyway, and say in the run record which releases the run covers.
3. Run `node scripts/specfold.mjs upgrade` to see the plan, then `node scripts/specfold.mjs upgrade --yes`. The upgrader creates its own branch `specfold/upgrade-<version>` and commits there. Only the very first upgrade, rc.1 to rc.2, needed the manual path in `upgrade/notes/0.1.0-rc.2.md`, because rc.1's CLI has no `upgrade`.
4. Read `.specfold/upgrade-report.md`:
   - resolve each conflict on the upgrade branch;
   - do the manual steps from the upgrade notes;
   - look at the follow-up results. `hooks install` is expected to exit with 2 there, because hooks are installed from the git root, which is the kit's.
5. Run the sample app's checks: `npm test` in `examples/sample-app`, then `validate`, `index --check`, `openspec validate --all --strict` and `agents sync --check` with the sample app's own CLI.
6. Record the run in the sample app's README "Upgrade runs" list: versions, conflicts, manual steps and anything that surprised you. Then open the PR, and merge it once CI passes.

# Verify

- The upgrade commit changes only files below `examples/sample-app/` and passes the kit's commit check.
- `examples/sample-app/.specfold/manifest.json` and `specfold.yaml` name the new version.
- CI passes on the PR.

# Related

- [Upgrade flow](/architecture/upgrade-flow.md)
- [Cut a release](/runbooks/cut-a-release.md)
- [Sample app agent check](/runbooks/sample-app-agent-check.md)
