import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EnvError } from "../src/errors.ts";
import { computeDiff } from "../src/gate/diff.ts";
import type { PullRequest } from "../src/gate/github.ts";
import {
  type GateContext,
  type GateRule,
  g1,
  g2,
  g3,
  g4,
  g5,
  g6,
  g7,
  g8,
  g9,
  g10,
  g12,
  g13,
  g14,
  g15,
  g16,
  g17,
  g18,
  runGate,
} from "../src/gate/rules.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, concept, demoChange, gateRepo, write } from "./gate-helpers.ts";

const KIT_OPENSPEC = fileURLToPath(new URL("../../../node_modules/.bin/openspec", import.meta.url));

interface Options {
  local?: boolean;
  labels?: string[];
  prBody?: string;
  openspec?: string;
  pr?: PullRequest;
}

function ctx(root: string, o: Options = {}): GateContext {
  return {
    config: requireConfig(root),
    bundleRoot: join(root, "knowledge"),
    diff: computeDiff(root, "main", o.local ?? false),
    local: o.local ?? false,
    labels: o.labels ?? [],
    prBody: o.prBody,
    openspec: { command: o.openspec ?? KIT_OPENSPEC, source: "node_modules/.bin" },
    pr: o.pr,
    now: new Date(),
  };
}

/** A commitment concept in the given state. */
const promise = (state: string, extra = "") =>
  concept("Term", "Promise.", extra).replace(
    "type: Term",
    `type: Deferred Commitment\nstate: ${state}\ntrigger: before 1.0`,
  );

/** A design whose Commitments section holds `body`; the section starts at line 5. */
const design = (body: string) => `# Design\n\n## Commitments\n\n${body}\n`;

const rules = (rule: GateRule, root: string, o?: Options) =>
  rule(ctx(root, o)).map((f) => [f.rule, f.effect, f.path]);

describe("gate: rules", () => {
  it("reports nothing but G3 setup for an unchanged clean repository", () => {
    const root = gateRepo();
    for (const rule of [g1, g2, g4, g5, g6, g7, g8, g9, g10, g12, g13, g14, g15, g16, g17, g18])
      expect(rule(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#missing-frontmatter-key
  it("G1: blocks a concept without type", () => {
    const root = gateRepo();
    commit(root, {
      "knowledge/domain/a.md": concept("Term", "See [b](/domain/b.md).").replace("type: Term\n", ""),
    });
    const findings = g1(ctx(root));
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]).toMatchObject({ rule: "G1", effect: "block", path: "knowledge/domain/a.md" });
    expect(findings.map((f) => f.message).join("\n")).toContain("type");
  });

  // spec: specfold-gate#stale-index
  it("G2: blocks an outdated index", () => {
    const root = gateRepo();
    commit(root, { "knowledge/domain/c.md": concept("Term", "See [a](/domain/a.md).") });
    expect(rules(g2, root)).toEqual([["G2", "block", "knowledge/domain/index.md"]]);
  });

  // spec: specfold-gate#broken-link
  it("G10: blocks a broken link, or warns when configured", () => {
    const root = gateRepo();
    commit(root, {
      "knowledge/domain/a.md": concept("Term", "See [b](/domain/b.md) and [m](/decisions/missing.md)."),
    });
    expect(rules(g10, root)).toEqual([["G10", "block", "knowledge/domain/a.md"]]);
    expect(rules(g1, root)).toEqual([]);
    write(
      root,
      "specfold.yaml",
      "types: [Term]\nsource_globs: ['src/**']\ngate:\n  block_on_broken_links: false\n",
    );
    expect(rules(g10, root)).toEqual([["G10", "warn", "knowledge/domain/a.md"]]);
  });

  // spec: specfold-gate#invalid-delta-spec
  it("G3: blocks an invalid delta spec", () => {
    const root = gateRepo({ "openspec/config.yaml": "schema: spec-driven\n" });
    commit(root, {
      "openspec/changes/demo/proposal.md":
        "## Why\n\nA reason that is long enough for OpenSpec to accept it here.\n\n## What Changes\n\n- thing\n",
      "openspec/changes/demo/specs/cap/spec.md":
        "## ADDED Requirements\n\n### Requirement: Thing\nThe system SHALL do it.\n",
    });
    const findings = g3(ctx(root));
    expect(findings).toEqual([
      expect.objectContaining({ rule: "G3", effect: "block", path: "openspec/changes/demo" }),
    ]);
    expect(findings[0]?.message).toContain("must include at least one scenario");
  }, 30_000);

  it("G3: reports why OpenSpec could not validate at all", () => {
    const root = gateRepo();
    const findings = g3(ctx(root));
    expect(findings).toEqual([expect.objectContaining({ rule: "G3", effect: "block", path: "openspec" })]);
    expect(findings[0]?.message).toContain("No OpenSpec root found");
  }, 30_000);

  it("G3: without OpenSpec, fails in CI and warns locally", () => {
    const root = gateRepo();
    expect(() => g3(ctx(root, { openspec: join(root, "no-openspec") }))).toThrow(EnvError);
    expect(rules(g3, root, { openspec: join(root, "no-openspec"), local: true })).toEqual([
      ["G3", "warn", null],
    ]);
  });

  // spec: specfold-gate#code-without-change
  it("G4: blocks source changes without a change, and warns locally", () => {
    const root = gateRepo();
    commit(root, { "src/app.ts": "export const app = 2;\n" });
    expect(rules(g4, root)).toEqual([["G4", "block", "src/app.ts"]]);
    expect(rules(g4, root, { local: true })).toEqual([["G4", "warn", "src/app.ts"]]);
  });

  // spec: specfold-gate#escape-with-reason
  it("G4: accepts the escape label with a reason, not the label alone", () => {
    const root = gateRepo();
    commit(root, { "src/app.ts": "export const app = 2;\n" });
    expect(
      g4(ctx(root, { labels: ["no-spec"], prBody: "Bump.\n\nNo-spec reason: dependency bump\n" })),
    ).toEqual([]);
    const [finding] = g4(ctx(root, { labels: ["no-spec"], prBody: "No-spec reason:\n" }));
    expect(finding?.message).toContain("no 'No-spec reason:' line");
  });

  it("G4: is satisfied by a touched change and off when configured", () => {
    const root = gateRepo();
    commit(root, { "src/app.ts": "export const app = 2;\n", "openspec/changes/demo/brief.md": "x\n" });
    expect(g4(ctx(root))).toEqual([]);
    const other = gateRepo();
    commit(other, {
      "src/app.ts": "export const app = 2;\n",
      "specfold.yaml":
        "types: [Term]\nsource_globs: ['src/**']\ngate:\n  require_change_for_source_changes: false\n",
    });
    expect(g4(ctx(other))).toEqual([]);
  });

  // spec: specfold-gate#missing-knowledge-delta
  it("G5: blocks a touched change without knowledge.md", () => {
    const root = gateRepo();
    commit(root, demoChange());
    expect(g5(ctx(root))).toEqual([]);
    rmSync(join(root, "openspec/changes/demo/knowledge.md"));
    commit(root, {});
    expect(g5(ctx(root))).toEqual([
      expect.objectContaining({ rule: "G5", effect: "block", path: "openspec/changes/demo/knowledge.md" }),
    ]);
  });

  // spec: specfold-gate#change-being-planned
  it("G5 and G18: skip a touched change without tasks.md", () => {
    const root = gateRepo();
    const files = demoChange();
    delete files["openspec/changes/demo/knowledge.md"];
    delete files["openspec/changes/demo/tasks.md"];
    commit(root, files);
    expect(g5(ctx(root))).toEqual([]);
    expect(g18(ctx(root))).toEqual([]);
    expect(g13(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#unconfirmed-brief
  it("G13: blocks a touched change with an unconfirmed brief", () => {
    const root = gateRepo();
    const files = demoChange();
    files["openspec/changes/demo/brief.md"] = (files["openspec/changes/demo/brief.md"] as string).replace(
      "confirmed_by: human:samiuens",
      "confirmed_by:",
    );
    commit(root, files);
    const findings = g13(ctx(root));
    expect(findings).toEqual([expect.objectContaining({ rule: "G13", effect: "block" })]);
    expect(findings[0]?.message).toMatch(/^B2 /);
  });

  // spec: specfold-gate#latitude-error-warns
  it("G13: warns for an agent latitude error of a touched change", () => {
    const root = gateRepo();
    const files = demoChange();
    files["openspec/changes/demo/brief.md"] += "\n## Agent latitude\n\ndecide: [security]\n";
    commit(root, files);
    const findings = g13(ctx(root));
    expect(findings).toEqual([expect.objectContaining({ rule: "G13", effect: "warn" })]);
    expect(findings[0]?.message).toMatch(/^B5 .*security/);
  });

  // spec: specfold-gate#new-scenario-without-test
  it("G15: blocks a new scenario of a change with tasks.md that no test names", () => {
    const root = gateRepo();
    const files = demoChange();
    delete files["test/checkout.test.ts"];
    commit(root, files);
    expect(g15(ctx(root))).toEqual([
      expect.objectContaining({
        rule: "G15",
        effect: "block",
        path: "openspec/changes/demo/specs/guest-checkout/spec.md",
        line: 6,
        message: "scenario guest-checkout#guest-pays-without-account has no test reference",
      }),
    ]);
    commit(root, { "test/checkout.test.ts": demoChange()["test/checkout.test.ts"] as string });
    expect(g15(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#planned-change-skipped
  it("G15: skips the scenarios of a change without tasks.md", () => {
    const root = gateRepo();
    const files = demoChange();
    delete files["test/checkout.test.ts"];
    delete files["openspec/changes/demo/tasks.md"];
    commit(root, files);
    expect(g15(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#renamed-scenario
  it("G15: blocks a test that still names a scenario the archived change renamed", () => {
    const main = (title: string) =>
      `## Requirements\n\n### Requirement: Guest checkout\nIt SHALL work.\n\n#### Scenario: ${title}\n- **WHEN** x\n- **THEN** y\n`;
    const root = gateRepo({
      "openspec/specs/guest-checkout/spec.md": main("Guest pays"),
      "test/checkout.test.ts": `// ${"spec"}: guest-checkout#guest-pays\n`,
    });
    const id = "2026-10-26-rename";
    commit(root, {
      "openspec/specs/guest-checkout/spec.md": main("Guest pays by card"),
      [`openspec/changes/archive/${id}/tasks.md`]: "# Tasks\n",
      [`openspec/changes/archive/${id}/specs/guest-checkout/spec.md`]: main("Guest pays by card").replace(
        "## Requirements",
        "## MODIFIED Requirements",
      ),
    });
    expect(rules(g15, root)).toEqual([
      ["G15", "block", `openspec/changes/archive/${id}/specs/guest-checkout/spec.md`],
      ["G15", "block", "test/checkout.test.ts"],
    ]);
  });

  // spec: specfold-gate#old-gaps
  it("G15: warns once about main-spec scenarios the branch did not touch", () => {
    const root = gateRepo({
      "openspec/specs/cart/spec.md": `## Requirements\n\n### Requirement: Cart\nIt SHALL add.\n\n${[
        "A",
        "B",
        "C",
      ]
        .map((t) => `#### Scenario: ${t}\n- **WHEN** x\n- **THEN** y\n`)
        .join("\n")}`,
    });
    commit(root, { "src/app.ts": "export const app = 2;\n" });
    expect(g15(ctx(root))).toEqual([
      expect.objectContaining({
        rule: "G15",
        effect: "warn",
        path: null,
        message: "3 main-spec scenarios have no test reference",
      }),
    ]);
  });

  // spec: specfold-gate#code-changed-concept-untouched
  it("G16: warns about a changed file whose concept the branch leaves alone", () => {
    const root = gateRepo({
      "src/retry.ts": "// see knowledge: /domain/a.md\n",
    });
    commit(root, { "src/retry.ts": "// see knowledge: /domain/a.md\nexport const tries = 3;\n" });
    expect(g16(ctx(root))).toEqual([
      expect.objectContaining({
        rule: "G16",
        effect: "warn",
        path: "src/retry.ts",
        message: "changed file is described by /domain/a.md, which this branch does not update",
      }),
    ]);
  });

  // spec: specfold-gate#concept-updated-in-the-same-pr
  it("G16: accepts a changed file when the branch also updates its concept", () => {
    const root = gateRepo({ "src/retry.ts": "// see knowledge: /domain/a.md\n" });
    commit(root, {
      "src/retry.ts": "// see knowledge: /domain/a.md\nexport const tries = 3;\n",
      "knowledge/domain/a.md": concept("Term", "See [b](/domain/b.md). Three tries."),
    });
    expect(g16(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#blocking-configured
  it("G16: blocks with gate.block_on_drift", () => {
    const root = gateRepo({
      "specfold.yaml": "types: [Term]\nsource_globs: ['src/**']\ngate:\n  block_on_drift: true\n",
      "src/retry.ts": "// see knowledge: /domain/a.md\n",
    });
    commit(root, { "src/retry.ts": "// see knowledge: /domain/a.md\nexport const tries = 3;\n" });
    expect(rules(g16, root)).toEqual([["G16", "block", "src/retry.ts"]]);
  });

  // spec: specfold-gate#blocked-commitment
  it("G17: warns about a design that blocks or misnames a commitment", () => {
    const root = gateRepo({ "knowledge/commitments/eu-hosting.md": promise("open") });
    commit(root, {
      "openspec/changes/demo/design.md": design(
        "- [EU hosting](/commitments/eu-hosting.md): blocked: needs a US-only queue\n- `/commitments/gone.md`: kept\n- [EU hosting](/commitments/eu-hosting.md) is fine",
      ),
    });
    expect(g17(ctx(root)).map((f) => [f.effect, f.line, f.message])).toEqual([
      ["warn", 5, "design blocks commitment /commitments/eu-hosting.md: needs a US-only queue"],
      ["warn", 6, "/commitments/gone.md is not an open commitment"],
      ["warn", 7, "entry for /commitments/eu-hosting.md says neither kept nor blocked"],
    ]);
  });

  // spec: specfold-gate#section-missing
  it("G17: warns about a design without the section while commitments are open", () => {
    const root = gateRepo({ "knowledge/commitments/eu-hosting.md": promise("open") });
    commit(root, { "openspec/changes/demo/design.md": "# Design\n\n## Decisions\n\n- x\n" });
    expect(rules(g17, root)).toEqual([["G17", "warn", "openspec/changes/demo/design.md"]]);
    commit(root, { "knowledge/commitments/eu-hosting.md": promise("fulfilled") });
    expect(g17(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#all-kept
  it("G17: accepts kept entries, none, and the template's comment", () => {
    const root = gateRepo({ "knowledge/commitments/eu-hosting.md": promise("open") });
    commit(root, {
      "openspec/changes/demo/design.md": design(
        "<!-- - [Title](/commitments/x.md): blocked: example -->\n- [EU hosting](/commitments/eu-hosting.md): kept",
      ),
      "openspec/changes/other/design.md": design("none"),
    });
    expect(g17(ctx(root))).toEqual([]);
  });

  // spec: specfold-gate#withdrawn-by-hand
  it("G17: blocks a withdrawal without a human verification", () => {
    const root = gateRepo({ "knowledge/commitments/eu-hosting.md": promise("open") });
    commit(root, { "knowledge/commitments/eu-hosting.md": promise("withdrawn", "\nreason: market dropped") });
    expect(g17(ctx(root))).toEqual([
      expect.objectContaining({
        rule: "G17",
        effect: "block",
        path: "knowledge/commitments/eu-hosting.md",
        line: 3,
        message: "commitment is withdrawn without a human verification",
      }),
    ]);
  });

  // spec: specfold-gate#withdrawn-with-the-command
  it("G17: accepts a withdrawal that adds a human verification", () => {
    const root = gateRepo({ "knowledge/commitments/eu-hosting.md": promise("open") });
    commit(root, {
      "knowledge/commitments/eu-hosting.md": promise(
        "withdrawn",
        "\nreason: market dropped\nverified: { by: human:ana, at: 2026-10-26T10:00:00+01:00 }",
      ),
    });
    expect(g17(ctx(root))).toEqual([]);
    expect(g7(ctx(root, { pr: { number: 7, author: "ben", approvers: [] } }))).toEqual([
      expect.objectContaining({ rule: "G7", effect: "block" }),
    ]);
  });

  // spec: specfold-gate#overlapping-parallel-groups
  it("G18: blocks independent groups that own the same files", () => {
    const root = gateRepo();
    const files = demoChange();
    files["openspec/changes/demo/tasks.md"] = (files["openspec/changes/demo/tasks.md"] as string)
      .replace("files: [src/checkout/**]", "files: [src/**]")
      .replace("files: [src/mail/**]", "files: [src/**]");
    commit(root, files);
    const findings = g18(ctx(root)).filter((f) => f.effect === "block");
    expect(findings).toEqual([
      expect.objectContaining({ rule: "G18", path: "openspec/changes/demo/tasks.md" }),
    ]);
    expect(findings[0]?.message).toMatch(/^T5 /);
  });

  // spec: specfold-gate#archived-without-sync
  it("G6: blocks an archived change whose delta was not applied", () => {
    const id = "2026-10-26-add-guest-checkout";
    const root = gateRepo({ "knowledge/log.md": "# Log\n\n## 2026-10-01\n\n* **Update**: started\n" });
    commit(root, {
      [`openspec/changes/archive/${id}/knowledge.md`]:
        '## Delta\n\n```yaml\nops:\n  - op: create\n    path: capabilities/guest-checkout.md\n    type: Capability\n    summary: Why guest checkout exists.\nempty_reason: ""\n```\n',
      [`openspec/changes/archive/${id}/specs/guest-checkout/spec.md`]: "## ADDED Requirements\n",
      "openspec/specs/guest-checkout/spec.md": "# guest-checkout\n",
      "knowledge/capabilities/guest-checkout.md": concept("Capability", "Guests pay without an account."),
    });
    const findings = g6(ctx(root));
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((f) => f.rule === "G6" && f.effect === "block" && f.message.includes(id))).toBe(
      true,
    );
    expect(findings.map((f) => f.message)).toContain(`archived change ${id} is not synced: set spec`);
  });

  // spec: specfold-gate#approver-verified
  it("G7: accepts claims by the author and approving reviewers", () => {
    const root = gateRepo();
    commit(root, {
      "knowledge/domain/a.md": concept(
        "Term",
        "See [b](/domain/b.md).",
        "\nverified: { by: human:Ben, at: 2026-10-26T10:00:00+01:00 }",
      ),
      "openspec/changes/demo/brief.md": "confirmed_by: human:ana\n",
    });
    expect(g7(ctx(root, { pr: { number: 7, author: "ana", approvers: ["ben"] } }))).toEqual([]);
  });

  // spec: specfold-gate#claimed-stranger
  it("G7: blocks a claim naming someone who has not approved", () => {
    const root = gateRepo();
    commit(root, { "openspec/changes/demo/brief.md": "## Confirmation\n\nconfirmed_by: human:carl\n" });
    const findings = g7(ctx(root, { pr: { number: 7, author: "ana", approvers: ["ben"] } }));
    expect(findings).toEqual([
      expect.objectContaining({
        rule: "G7",
        effect: "block",
        path: "openspec/changes/demo/brief.md",
        line: 3,
      }),
    ]);
    expect(findings[0]?.message).toContain("human:carl");
  });

  // spec: specfold-gate#local-verification
  it("G7: warns once without a PR", () => {
    const root = gateRepo();
    commit(root, {
      "knowledge/domain/a.md": concept(
        "Term",
        "See [b](/domain/b.md).",
        "\nverified: { by: human:ben, at: 2026-10-26T10:00:00+01:00 }",
      ),
      "openspec/changes/demo/brief.md": "confirmed_by: human:carl\n",
    });
    const findings = g7(ctx(root, { local: true }));
    expect(findings).toEqual([expect.objectContaining({ rule: "G7", effect: "warn", path: null })]);
    expect(findings[0]?.message).toContain("2 human claims added");
  });

  // spec: specfold-gate#agent-claims-a-human
  it("G8: blocks a changed concept generated by a human actor", () => {
    const root = gateRepo();
    commit(root, {
      "knowledge/domain/a.md": concept("Term", "See [b](/domain/b.md).").replace("by: x/y", "by: human:ana"),
    });
    expect(rules(g8, root)).toEqual([["G8", "block", "knowledge/domain/a.md"]]);
  });

  // spec: specfold-gate#edited-stale-reference
  it("G9: blocks an edited stale concept, or warns when configured", () => {
    const root = gateRepo({
      "knowledge/references/api.md": concept(
        "Reference",
        "See [a](/domain/a.md).",
        "\nstale_after: 2020-01-01T00:00:00Z",
      ),
    });
    expect(g9(ctx(root))).toEqual([]);
    commit(root, {
      "knowledge/references/api.md": concept(
        "Reference",
        "Edited. See [a](/domain/a.md).",
        "\nstale_after: 2020-01-01T00:00:00Z",
      ),
    });
    expect(rules(g9, root)).toEqual([["G9", "block", "knowledge/references/api.md"]]);
    write(root, "specfold.yaml", "types: [Term, Reference]\ngate:\n  block_on_stale_touched: false\n");
    expect(rules(g9, root)).toEqual([["G9", "warn", "knowledge/references/api.md"]]);
  });

  // spec: specfold-gate#edited-reference-with-a-passed-date-only-value
  it("G9: blocks an edited concept with a passed date-only stale_after", () => {
    const root = gateRepo({
      "knowledge/references/api.md": concept(
        "Reference",
        "See [a](/domain/a.md).",
        "\nstale_after: 2020-01-01",
      ),
    });
    commit(root, {
      "knowledge/references/api.md": concept(
        "Reference",
        "Edited. See [a](/domain/a.md).",
        "\nstale_after: 2020-01-01",
      ),
    });
    expect(rules(g9, root)).toEqual([["G9", "block", "knowledge/references/api.md"]]);
  });

  // spec: specfold-gate#old-draft-elsewhere
  it("G12: warns about an old draft that the branch does not touch", () => {
    const root = gateRepo({
      "knowledge/domain/b.md": concept("Term", "See [a](/domain/a.md).").replace(
        /at: [^ ]+ \}/,
        "at: 2020-01-01T00:00:00Z }",
      ),
    });
    expect(rules(g12, root)).toEqual([["G12", "warn", "knowledge/domain/b.md"]]);
  });

  // spec: specfold-gate#new-dangling-reference
  it("G14: blocks a dangling reference in a changed file", () => {
    const root = gateRepo();
    commit(root, { "src/app.ts": "// see knowledge: /decisions/missing.md\nexport const app = 2;\n" });
    expect(g14(ctx(root))).toEqual([
      expect.objectContaining({ rule: "G14", effect: "block", path: "src/app.ts", line: 1 }),
    ]);
  });

  // spec: specfold-gate#old-dangling-reference
  it("G14: warns about a dangling reference in an unchanged file and a deprecated target", () => {
    const root = gateRepo({
      "src/old.ts": "// see knowledge: /decisions/missing.md\n",
      "knowledge/decisions/old.md": concept("Decision", "See [a](/domain/a.md).").replace(
        "status: draft",
        "status: deprecated",
      ),
      "src/legacy.ts": "// see knowledge: /decisions/old.md\n",
    });
    expect(rules(g14, root)).toEqual([
      ["G14", "warn", "src/legacy.ts"],
      ["G14", "warn", "src/old.ts"],
    ]);
  });

  it("sorts blocking findings first, then by rule number", () => {
    const root = gateRepo({
      "knowledge/domain/b.md": concept("Term", "See [a](/domain/a.md).").replace(
        /at: [^ ]+ \}/,
        "at: 2020-01-01T00:00:00Z }",
      ),
    });
    commit(root, {
      "src/app.ts": "x\n",
      "knowledge/domain/c.md": concept("Term", "[m](/decisions/missing.md)"),
    });
    writeFileSync(join(root, "src/extra.ts"), "x\n");
    const order = runGate(ctx(root, { openspec: join(root, "none"), local: true })).map(
      (f) => `${f.effect} ${f.rule}`,
    );
    expect(order).toEqual(
      [...order].sort((a, b) => {
        const [ea, ra] = a.split(" ") as [string, string];
        const [eb, rb] = b.split(" ") as [string, string];
        return (ea === eb ? 0 : ea === "block" ? -1 : 1) || Number(ra.slice(1)) - Number(rb.slice(1));
      }),
    );
    expect(order[0]).toBe("block G2");
    expect(order).toContain("warn G12");
  }, 30_000);
});
