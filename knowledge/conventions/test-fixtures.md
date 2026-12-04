---
type: Convention
title: Test fixtures and spec traceability
description: How CLI tests use one valid fixture with a single mutation per test, pinned vendored samples, and spec scenario references.
status: draft
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-26T10:12:57+01:00 }
sources:
  - id: helpers
    resource: ../../tools/specfold/test/helpers.ts
  - id: source
    resource: ../../tools/specfold/test/fixtures/acme-retail/SOURCE.md
---

# Fixtures

- `test/fixtures/valid/` is a complete, valid repository (with `specfold.yaml` and `knowledge/`). A test copies it into a temporary folder with `tempDir("valid")` and breaks exactly one thing, so every rule is tested in isolation without dozens of near-identical fixture folders.
- External samples are vendored at a pinned upstream commit with their license. The OKF `acme_retail` sample is one unpatched copy, with a `SOURCE.md` next to it naming the upstream commit; a sample that needs changes would document them there.
- Tests run the CLI in-process through `run(argv, cwd, stdin?)` and assert on exit code, stdout and stderr, so they exercise the same command registry as the bundle.

# Spec traceability

Every test that covers a spec scenario carries a comment with the scenario id, `// spec: <capability>#<scenario-slug>`, for example `// spec: specfold-validate#log-out-of-order`. The slug is the scenario title in kebab-case. `specfold trace` reads these comments to report uncovered scenarios, and gate rule G15 checks them.

# Related

- [TypeScript style](/conventions/typescript-style.md)
- [acme_retail fixture](/decisions/acme-retail-unpatched-fixture.md)
