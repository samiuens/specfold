import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.ts";

const RUNBOOK = "knowledge/runbooks/rotate-keys.md";

/** Rewrites one fixture file's frontmatter line, keeping the rest valid. */
function edit(repo: string, rel: string, from: string | RegExp, to: string) {
  const path = join(repo, rel);
  const text = readFileSync(path, "utf8");
  const next = text.replace(from, to);
  if (next === text) throw new Error(`no match for ${from} in ${rel}`);
  writeFileSync(path, next);
}

async function findings(repo: string) {
  const result = await run(["validate", "--json"], repo);
  return JSON.parse(result.stdout).findings as {
    rule: string;
    path: string;
    line: number;
    severity: string;
    message: string;
  }[];
}

describe("validate: profile P1-P4", () => {
  it("accepts the valid fixture", async () => {
    expect(await findings(tempDir("valid"))).toEqual([]);
  });

  // spec: specfold-validate#unknown-type
  it("P1 reports a type missing from specfold.yaml", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "type: Runbook", "type: Glossary");
    const [f] = await findings(repo);
    expect(f).toMatchObject({ rule: "P1", line: 2 });
    expect((await run(["validate", "--json"], repo)).stdout).toContain("use one of: Term, Decision");
  });

  // spec: specfold-validate#description-too-long
  it("P2 reports a description over 160 characters", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "description: How to rotate signing keys.", `description: ${"x".repeat(161)}`);
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P2", line: 4 })]);
  });

  it("P2 accepts a description of exactly 160 characters", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "description: How to rotate signing keys.", `description: ${"x".repeat(160)}`);
    expect(await findings(repo)).toEqual([]);
  });

  // spec: specfold-validate#multi-line-description
  it("P2 reports a description with a line break", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      RUNBOOK,
      "description: How to rotate signing keys.",
      "description: |\n  How to rotate\n  signing keys.",
    );
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P2" })]);
  });

  it("P2 reports a missing title", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "title: Rotate keys\n", "");
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P2", message: "missing or empty 'title'" }),
    ]);
  });

  // spec: specfold-validate#missing-status
  it("P3 reports a missing status", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "status: draft\n", "");
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P3", message: "missing 'status'" }),
    ]);
  });

  it("P3 reports an unknown status", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "status: draft", "status: final");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P3", line: 5 })]);
  });

  // spec: specfold-validate#neither-field
  it("P4 reports a concept with neither generated nor verified", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, /verified: .*\n/, "");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P4" })]);
  });

  // spec: specfold-validate#bare-verified-mapping-accepted
  it("P4 accepts a bare verified mapping", async () => {
    const repo = tempDir("valid");
    const text = readFileSync(join(repo, RUNBOOK), "utf8");
    expect(text).toContain("verified: { by: human:ada");
    expect(await findings(repo)).toEqual([]);
  });

  // spec: specfold-validate#malformed-actor
  it("P4 reports a malformed actor", async () => {
    const repo = tempDir("valid");
    edit(repo, "knowledge/references/okf.md", "by: claude-code/test-model", "by: claude");
    const [f] = await findings(repo);
    expect(f).toMatchObject({ rule: "P4", path: "references/okf.md" });
    expect(f?.message).toContain("'claude'");
  });

  // spec: specfold-validate#other-actor-schemes-accepted
  it("P4 accepts any <scheme>:<id> actor", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "by: human:ada", "by: team:payments");
    expect(await findings(repo)).toEqual([]);
  });

  it("P4 reports a verified entry without at", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      RUNBOOK,
      "verified: { by: human:ada, at: 2026-10-21T09:00:00Z }",
      "verified: [{ by: human:ada }]",
    );
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P4" })]);
  });
});

describe("validate: profile P5-P8", () => {
  // spec: specfold-validate#offset-missing
  it("P5 reports a timestamp without offset", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "stale_after: 2027-01-01T00:00:00+01:00", "stale_after: 2027-01-01T00:00:00");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P5", line: 7 })]);
  });

  it("P5 reports an impossible date and a free-text last_modified", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "stale_after: 2027-01-01T00:00:00+01:00", "stale_after: 2027-02-30T00:00:00Z");
    edit(
      repo,
      "knowledge/references/okf.md",
      "last_modified: 2026-08-21T00:00:00Z",
      "last_modified: last week",
    );
    expect((await findings(repo)).map((f) => f.rule)).toEqual(["P5", "P5"]);
  });

  // spec: specfold-validate#z-and-numeric-offsets-accepted
  it("P5 accepts Z and numeric offsets", async () => {
    const repo = tempDir("valid");
    const text = readFileSync(join(repo, "knowledge/decisions/use-yaml.md"), "utf8");
    expect(text).toContain("+02:00");
    expect(text).toContain("09:00:00Z");
    expect(await findings(repo)).toEqual([]);
  });

  // spec: specfold-validate#decision-without-sources
  it("P6 reports a Decision without sources", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      "knowledge/decisions/use-yaml.md",
      /sources:\n {2}- id: notes\n {4}resource: \.\.\/\.\.\/docs\/notes\.md\n/,
      "",
    );
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P6", path: "decisions/use-yaml.md" }),
    ]);
  });

  // spec: specfold-validate#source-without-resource
  it("P6 reports a source without resource", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      "knowledge/references/okf.md",
      "    resource: https://github.com/GoogleCloudPlatform/open-knowledge-format/blob/main/SPEC.md\n",
      "",
    );
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P6", path: "references/okf.md" }),
    ]);
  });

  // spec: specfold-validate#runbook-without-stale-after
  it("P7 reports a Runbook without stale_after", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, /stale_after: .*\n/, "");
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P7", path: "runbooks/rotate-keys.md" }),
    ]);
  });

  // spec: specfold-validate#camel-case-file-name
  it("P8 reports file and folder names that are not kebab-case", async () => {
    const repo = tempDir("valid");
    const text = readFileSync(join(repo, RUNBOOK), "utf8");
    writeFileSync(join(repo, "knowledge/runbooks/RotateKeys.md"), text);
    mkdirSync(join(repo, "knowledge/Data_Flows"));
    writeFileSync(join(repo, "knowledge/Data_Flows/index.md"), "# Data flows\n");
    const p8 = (await findings(repo)).filter((f) => f.rule === "P8").map((f) => f.path);
    expect(p8).toEqual(["Data_Flows", "runbooks/RotateKeys.md"]);
  });
});

describe("validate: profile P9-P11", () => {
  // spec: specfold-validate#normative-sentence-in-knowledge
  it("P9 reports SHALL or MUST in a concept body", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "2. Publish it.", "2. Publish it.\n3. The service MUST retry twice.");
    const result = await run(["validate", "--json"], repo);
    const [f] = JSON.parse(result.stdout).findings;
    expect(f).toMatchObject({ rule: "P9", line: 14 });
    expect(f.fix).toContain("OpenSpec");
  });

  // spec: specfold-validate#quoted-in-code
  it("P9 ignores the words inside inline code and fences", async () => {
    const repo = tempDir("valid");
    const text = readFileSync(join(repo, "knowledge/decisions/use-yaml.md"), "utf8");
    expect(text).toContain("`MUST`");
    expect(text).toContain("The service MUST retry.");
    expect(await findings(repo)).toEqual([]);
  });

  // spec: specfold-validate#long-concept
  it("P10 warns about a body over 300 lines without failing", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "2. Publish it.", `2. Publish it.\n${"line\n".repeat(300)}`);
    const result = await run(["validate", "--json"], repo);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).findings).toEqual([
      expect.objectContaining({ rule: "P10", severity: "warning" }),
    ]);
  });

  // spec: specfold-validate#only-warnings
  it("exits with 0 when only warnings are found", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, "2. Publish it.", `2. Publish it.\n${"line\n".repeat(300)}`);
    const result = await run(["validate"], repo);
    expect(result).toMatchObject({ code: 0, stdout: "8 files checked: 0 errors, 1 warning\n" });
  });

  // spec: specfold-validate#error-line-and-summary
  it("prints error lines and a summary counting warnings", async () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "knowledge/decisions/a.md"),
      "---\ntype: Decision\ndescription: A.\nstatus: draft\ndecision: accepted\ngenerated: { by: human:ada, at: 2026-10-26T10:00:00Z }\nsources: [{ resource: https://example.com }]\n---\n",
    );
    edit(repo, RUNBOOK, "2. Publish it.", `2. Publish it.\n${"line\n".repeat(300)}`);
    const result = await run(["validate"], repo);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe(
      "decisions/a.md:1 P2 missing or empty 'title'\n9 files checked: 1 error, 1 warning\n",
    );
  });

  // spec: specfold-validate#decision-without-decision-key
  it("P11 reports a Decision without decision", async () => {
    const repo = tempDir("valid");
    edit(repo, "knowledge/decisions/use-yaml.md", "decision: accepted\n", "");
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P11", message: "a Decision needs 'decision'" }),
    ]);
  });

  // spec: specfold-validate#superseded-target-missing
  it("P11 reports a supersedes target that does not exist", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      "knowledge/decisions/use-yaml.md",
      "decision: accepted",
      "decision: accepted\nsupersedes: /decisions/old.md",
    );
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P11", line: 7 })]);
  });

  it("P11 accepts an existing supersedes target and checks spec and not", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      "knowledge/decisions/use-yaml.md",
      "decision: accepted",
      "decision: accepted\nsupersedes: ../runbooks/rotate-keys.md\nspec: docs/missing.md\nnot: [{ term: x }]",
    );
    expect((await findings(repo)).map((f) => f.message)).toEqual([
      "spec 'docs/missing.md' does not exist",
      "'not' must be a list of { term, why, instead }",
    ]);
  });

  // spec: specfold-validate#extra-key
  it("never reports unknown keys", async () => {
    const repo = tempDir("valid");
    const text = readFileSync(join(repo, "knowledge/decisions/use-yaml.md"), "utf8");
    expect(text).toContain("owner_team: platform");
    expect(await findings(repo)).toEqual([]);
  });
});

describe("validate: profile P12-P14", () => {
  /** The valid fixture with the future-facing types allowed and one concept written. */
  function repoWith(rel: string, frontmatter: string) {
    const repo = tempDir("valid");
    edit(repo, "specfold.yaml", "types: [Term,", "types: [Vision, Deferred Commitment, Backlog Item, Term,");
    mkdirSync(join(repo, "knowledge", rel, ".."), { recursive: true });
    writeFileSync(
      join(repo, "knowledge", rel),
      `---\n${frontmatter}\ntitle: Item\ndescription: An item.\nstatus: draft\ngenerated: { by: x/y, at: 2026-10-01T00:00:00Z }\n---\n\n# Idea\n\nText.\n`,
    );
    return repo;
  }
  const item = (keys: string) => repoWith("backlog/dark-mode.md", `type: Backlog Item\n${keys}`);
  const commitment = (keys: string) =>
    repoWith("commitments/eu-data.md", `type: Deferred Commitment\n${keys}`);

  it("accepts complete items", async () => {
    expect(await findings(item("state: open\npriority: low\norigin: human"))).toEqual([]);
    const repo = commitment(
      "state: open\ntrigger: 2027-01-31\ncommitted_by: human:ana\nvision: /vision/product.md",
    );
    mkdirSync(join(repo, "knowledge/vision"), { recursive: true });
    writeFileSync(
      join(repo, "knowledge/vision/product.md"),
      '---\ntype: Vision\ntitle: Product\ndescription: Where it goes.\nstatus: draft\nhorizon: "2027"\ngenerated: { by: x/y, at: 2026-10-01T00:00:00Z }\n---\n\n# Goals\n\nGo.\n',
    );
    expect((await findings(repo)).filter((f) => f.severity === "error")).toEqual([]);
  });

  // spec: specfold-validate#promoted-without-change
  it("P12 reports a promoted item without change", async () => {
    expect(await findings(item("state: promoted\npriority: low\norigin: human"))).toEqual([
      expect.objectContaining({ rule: "P12", severity: "error", message: "a promoted item needs 'change'" }),
    ]);
  });

  // spec: specfold-validate#unknown-priority
  it("P12 reports an unknown priority, a missing origin and a dropped item without reason", async () => {
    expect((await findings(item("state: dropped\npriority: urgent"))).map((f) => f.message)).toEqual([
      "a Backlog Item needs 'origin'",
      "a dropped item needs 'reason'",
      "priority 'urgent' is not allowed",
    ]);
  });

  // spec: specfold-validate#commitment-claimed-by-an-agent
  it("P13 reports a commitment claimed by an agent, a missing vision and an empty trigger", async () => {
    const out = await findings(
      commitment('state: withdrawn\ntrigger: ""\ncommitted_by: claude-code/opus\nvision: /vision/none.md'),
    );
    expect(out.map((f) => [f.rule, f.message])).toEqual([
      ["P13", "a withdrawn commitment needs 'reason'"],
      ["P13", "a Deferred Commitment needs 'trigger'"],
      ["P13", "committed_by 'claude-code/opus' is not a human:<login> actor"],
      ["P13", "vision '/vision/none.md' is not an existing Vision concept"],
    ]);
  });

  // spec: specfold-validate#agent-draft-of-a-commitment
  it("P13 only warns when nobody has committed yet", async () => {
    const repo = commitment("state: open\ntrigger: before 1.0");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P13", severity: "warning" })]);
    expect((await run(["validate"], repo)).code).toBe(0);
  });

  // spec: specfold-validate#numeric-horizon
  it("P14 reports a horizon that is not a string", async () => {
    expect(await findings(repoWith("vision/product.md", "type: Vision\nhorizon: 2027"))).toEqual([
      expect.objectContaining({ rule: "P14", line: 3 }),
    ]);
  });
});

describe("validate: empty values count as absent", () => {
  // spec: specfold-validate#null-stale-after-on-a-runbook
  it("reads a null stale_after as missing: P7 and no P5", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, /stale_after: .*\n/, "stale_after:\n");
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P7", path: "runbooks/rotate-keys.md" }),
    ]);
  });

  // spec: specfold-validate#empty-verified-list
  it("reads an empty verified list as absent", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, /verified: .*\n/, "verified: []\n");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P4" })]);
  });

  // spec: specfold-validate#nested-empty-value-keeps-its-rule
  it("keeps P6 for a nested empty resource", async () => {
    const repo = tempDir("valid");
    edit(repo, "knowledge/decisions/use-yaml.md", /resource: \.\.\/\.\.\/docs\/notes\.md/, 'resource: ""');
    expect(await findings(repo)).toEqual([
      expect.objectContaining({ rule: "P6", path: "decisions/use-yaml.md" }),
    ]);
  });
});

describe("validate: P5 by key", () => {
  // spec: specfold-validate#date-only-stale-after-accepted
  it("accepts date-only stale_after and last_modified", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      RUNBOOK,
      /stale_after: .*\n/,
      "stale_after: 2027-03-01\nsources: [{ id: a, resource: ../../docs/notes.md, last_modified: 2026-08-21 }]\n",
    );
    expect(await findings(repo)).toEqual([]);
  });

  // spec: specfold-validate#date-only-generated-at-rejected
  it("rejects a date-only generated.at", async () => {
    const repo = tempDir("valid");
    edit(repo, RUNBOOK, /verified: .*\n/, "generated: { by: claude-code/x, at: 2026-10-26 }\n");
    expect(await findings(repo)).toEqual([expect.objectContaining({ rule: "P5", line: 6 })]);
  });

  // spec: specfold-validate#usage-window-checked
  it("checks usage_window.from and .to", async () => {
    const repo = tempDir("valid");
    edit(
      repo,
      RUNBOOK,
      /stale_after: .*\n/,
      "stale_after: 2027-03-01\nusage_window: { from: 2026-01-01, to: last week }\n",
    );
    const found = await findings(repo);
    expect(found).toEqual([expect.objectContaining({ rule: "P5" })]);
    expect(found[0]?.message).toContain("usage_window.to");
  });
});
