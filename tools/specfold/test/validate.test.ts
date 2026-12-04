import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.ts";

describe("validate: command line", () => {
  // spec: specfold-validate#whole-bundle-by-default
  it("checks every Markdown file under knowledge/ by default", async () => {
    const repo = tempDir("valid");
    const result = await run(["validate", "--json"], repo);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).checked).toBe(8);
  });

  // spec: specfold-validate#selected-paths
  it("checks only the given files and folders", async () => {
    const repo = tempDir("valid");
    const result = await run(
      ["validate", "--json", "knowledge/decisions/use-yaml.md", "knowledge/references"],
      repo,
    );
    expect(JSON.parse(result.stdout).checked).toBe(3);
  });

  // spec: specfold-validate#path-outside-the-bundle
  it("rejects a path outside the bundle with exit code 2", async () => {
    const repo = tempDir("valid");
    const result = await run(["validate", "docs/notes.md"], repo);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("docs/notes.md");
  });

  // spec: specfold-validate#other-bundle-root
  it("checks another bundle root with --bundle", async () => {
    const repo = tempDir("valid");
    const result = await run(
      ["validate", "--okf-only", "--json", "--bundle", join("knowledge", "decisions")],
      repo,
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).checked).toBe(2);
  });

  it("works from a subdirectory of the repository", async () => {
    const repo = tempDir("valid");
    const result = await run(["validate", "--json"], join(repo, "knowledge", "runbooks"));
    expect(JSON.parse(result.stdout).checked).toBe(8);
  });
});

describe("validate: P15 superseded_by", () => {
  const concept = (extra: string, status = "deprecated") =>
    `---\ntype: Term\ntitle: T\ndescription: D\nstatus: ${status}\ngenerated: { by: claude-code/x, at: 2026-10-26T10:00:00Z }\n${extra}\n---\n`;

  async function p15(files: Record<string, string>) {
    const repo = tempDir("valid");
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(join(repo, "knowledge", rel, ".."), { recursive: true });
      writeFileSync(join(repo, "knowledge", rel), text);
    }
    const result = await run(["validate", "--json"], repo);
    return (JSON.parse(result.stdout).findings as { rule: string; severity: string }[]).filter(
      (f) => f.rule === "P15",
    );
  }
  const NEW = { "decisions/new.md": concept("", "stable") };
  const old = (value: string, status?: string) => ({
    ...NEW,
    "decisions/old.md": concept(`superseded_by: ${value}`, status),
  });

  // spec: specfold-validate#valid-replacement
  it("accepts a bundle-absolute replacement", async () => {
    expect(await p15(old("/decisions/new.md"))).toEqual([]);
  });

  // spec: specfold-validate#relative-path
  it("accepts a path relative to the concept", async () => {
    expect(await p15(old("new.md"))).toEqual([]);
  });

  // spec: specfold-validate#missing-target
  it("reports a missing target", async () => {
    expect(await p15(old("/decisions/missing.md"))).toEqual([expect.objectContaining({ severity: "error" })]);
  });

  // spec: specfold-validate#not-deprecated
  it("reports a concept that is not deprecated", async () => {
    expect(await p15(old("/decisions/new.md", "stable"))).toHaveLength(1);
  });

  // spec: specfold-validate#list-value
  it("reports a list value", async () => {
    expect(
      await p15({
        ...NEW,
        "decisions/b.md": concept("", "stable"),
        "decisions/old.md": concept("superseded_by: [/decisions/new.md, /decisions/b.md]"),
      }),
    ).toHaveLength(1);
  });

  // spec: specfold-validate#target-is-not-a-concept
  it("reports a folder, a file without frontmatter and a file without type", async () => {
    expect(await p15(old("/decisions/"))).toHaveLength(1);
    expect(
      await p15({
        "decisions/plain.md": "# Plain\n",
        "decisions/old.md": concept("superseded_by: plain.md"),
      }),
    ).toHaveLength(1);
    expect(
      await p15({
        "decisions/untyped.md": "---\ntitle: X\n---\n",
        "decisions/old.md": concept("superseded_by: untyped.md"),
      }),
    ).toHaveLength(1);
  });

  // spec: specfold-validate#target-outside-the-bundle
  it("reports a target outside the bundle", async () => {
    expect(await p15(old("../../docs/plan.md"))).toHaveLength(1);
  });

  // spec: specfold-validate#self-reference
  it("reports a self-reference", async () => {
    expect(await p15(old("/decisions/old.md"))).toHaveLength(1);
  });
});
