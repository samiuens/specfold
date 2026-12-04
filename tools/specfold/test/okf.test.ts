import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.ts";

const write = (repo: string, rel: string, text: string) => writeFileSync(join(repo, "knowledge", rel), text);
const json = async (repo: string, ...args: string[]) => {
  const result = await run(["validate", "--json", ...args], repo);
  return { code: result.code, ...JSON.parse(result.stdout) };
};

function snapshot(dir: string): string {
  const hash = createHash("sha256");
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()) {
    hash.update(name);
    try {
      hash.update(readFileSync(join(dir, name)));
    } catch {
      // a directory
    }
  }
  return hash.digest("hex");
}

describe("validate: OKF-1 and OKF-2", () => {
  // spec: specfold-validate#missing-configuration
  it("exits with 2 without specfold.yaml unless --okf-only", async () => {
    const repo = tempDir("valid");
    rmSync(join(repo, "specfold.yaml"));
    const result = await run(["validate", "--bundle", "knowledge"], repo);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("no specfold.yaml found");
  });

  // spec: specfold-validate#missing-frontmatter
  it("reports a concept without frontmatter", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/term.md", "# Term\n");
    const out = await json(repo);
    expect(out.code).toBe(1);
    expect(out.findings).toContainEqual(
      expect.objectContaining({ rule: "OKF-1", path: "decisions/term.md", line: 1 }),
    );
  });

  // spec: specfold-validate#invalid-yaml
  it("reports invalid YAML with the line of the parse error", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/bad.md", "---\ntype: Decision\ntitle: [unclosed\n---\n\nBody\n");
    const out = await json(repo);
    const finding = out.findings.find((f: { rule: string }) => f.rule === "OKF-1");
    expect(finding).toMatchObject({ path: "decisions/bad.md", severity: "error" });
    expect(finding.line).toBeGreaterThanOrEqual(3);
  });

  // spec: specfold-validate#empty-type
  it("reports an empty type", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/empty.md", '---\ntitle: X\ntype: ""\n---\n');
    const out = await json(repo, "--okf-only");
    expect(out.findings).toEqual([
      expect.objectContaining({ rule: "OKF-2", path: "decisions/empty.md", line: 3, severity: "warning" }),
    ]);
    expect(out.code).toBe(0);
    const profile = await json(repo);
    expect(profile.findings).toContainEqual(
      expect.objectContaining({ rule: "OKF-2", path: "decisions/empty.md", severity: "error" }),
    );
  });

  // spec: specfold-validate#missing-frontmatter-in-okf-only-mode
  it("warns about a missing frontmatter block under --okf-only", async () => {
    const repo = tempDir("valid");
    write(repo, "domain-term.md", "# Term\n");
    const out = await json(repo, "--okf-only");
    expect(out.code).toBe(0);
    expect(out.findings).toEqual([
      expect.objectContaining({ rule: "OKF-1", path: "domain-term.md", severity: "warning" }),
    ]);
  });

  // spec: specfold-validate#missing-type-in-okf-only-mode
  it("warns about a missing type under --okf-only", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/notype.md", "---\ntitle: X\n---\n");
    const out = await json(repo, "--okf-only");
    expect(out.code).toBe(0);
    expect(out.findings).toEqual([
      expect.objectContaining({ rule: "OKF-2", path: "decisions/notype.md", severity: "warning" }),
    ]);
  });

  // spec: specfold-validate#invalid-yaml
  it("keeps unparseable frontmatter an error under --okf-only", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/bad.md", "---\ntype: Decision\ntitle: [unclosed\n---\n");
    const out = await json(repo, "--okf-only");
    expect(out.code).toBe(1);
    expect(out.findings[0]).toMatchObject({ rule: "OKF-1", severity: "error" });
  });

  // spec: specfold-validate#files-unchanged
  it("never modifies files", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/term.md", "# Term\n");
    const before = snapshot(repo);
    await run(["validate"], repo);
    await run(["validate", "--json"], repo);
    expect(snapshot(repo)).toBe(before);
  });

  // spec: specfold-validate#deterministic-order
  it("prints the same findings in the same order on every run", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/b.md", "# B\n");
    write(repo, "decisions/a.md", "---\ntype: ''\n---\n");
    const first = await run(["validate"], repo);
    const second = await run(["validate"], repo);
    expect(first.stdout).toBe(second.stdout);
    expect(first.stdout.indexOf("decisions/a.md")).toBeLessThan(first.stdout.indexOf("decisions/b.md"));
  });

  // spec: specfold-validate#machine-readable-result
  it("prints one JSON object with ok false and the error", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/term.md", "# Term\n");
    const result = await run(["validate", "--json"], repo);
    const parsed = JSON.parse(result.stdout);
    expect(parsed).toMatchObject({ ok: false });
    expect(parsed.findings).toContainEqual(expect.objectContaining({ severity: "error", rule: "OKF-1" }));
  });
});

describe("validate: OKF-3", () => {
  // spec: specfold-validate#frontmatter-in-a-folder-index
  it("reports frontmatter in a folder index", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/index.md", '---\nokf_version: "0.2"\n---\n\n# Decision\n');
    const out = await json(repo, "--okf-only");
    expect(out.findings).toEqual([expect.objectContaining({ rule: "OKF-3", path: "decisions/index.md" })]);
  });

  // spec: specfold-validate#bundle-metadata-in-root-index
  it("accepts bundle metadata in the root index", async () => {
    const repo = tempDir("valid");
    write(
      repo,
      "index.md",
      '---\nokf_version: "0.3"\ntitle: T\ndescription: D\nlicense: MIT\nx-acme-owner: me\n---\n\n# Sections\n',
    );
    const out = await json(repo, "--okf-only");
    expect(out.findings.filter((f: { rule: string }) => f.rule === "OKF-3")).toEqual([]);
  });

  // spec: specfold-validate#extra-key-in-root-index
  it("reports keys other than okf_version in the root index", async () => {
    const repo = tempDir("valid");
    write(repo, "index.md", '---\nokf_version: "0.2"\nkit_version: 0.1.0\n---\n\n# Sections\n');
    const out = await json(repo, "--okf-only");
    expect(out.findings).toEqual([expect.objectContaining({ rule: "OKF-3", path: "index.md", line: 3 })]);
    expect(out.findings[0].message).toContain("kit_version");
  });

  // spec: specfold-validate#log-out-of-order
  it("reports log dates that are not newest first", async () => {
    const repo = tempDir("valid");
    write(repo, "log.md", "# Log\n\n## 2026-10-01\n\n* a\n\n## 2026-10-20\n\n* b\n");
    const out = await json(repo, "--okf-only");
    expect(out.findings).toEqual([expect.objectContaining({ rule: "OKF-3", path: "log.md", line: 7 })]);
  });

  it("reports log headings that are not dates", async () => {
    const repo = tempDir("valid");
    write(repo, "log.md", "# Log\n\n## 2026-02-30\n\n## Yesterday\n");
    const out = await json(repo, "--okf-only");
    expect(out.findings.map((f: { line: number }) => f.line)).toEqual([3, 5]);
  });

  // spec: specfold-validate#frontmatter-in-log
  it("reports frontmatter in log.md", async () => {
    const repo = tempDir("valid");
    write(repo, "log.md", "---\ntype: Log\n---\n\n# Log\n");
    const out = await json(repo, "--okf-only");
    expect(out.findings).toEqual([expect.objectContaining({ rule: "OKF-3", path: "log.md", line: 1 })]);
  });
});

describe("validate: OKF-only mode", () => {
  // spec: specfold-validate#plain-okf-bundle-passes
  it("accepts a plain OKF bundle without specfold.yaml", async () => {
    const dir = tempDir();
    writeFileSync(
      join(dir, "metric.md"),
      "---\ntype: Metric Of Unknown Kind\nowner: data\n---\n\nSee [missing](/nowhere.md).\n",
    );
    writeFileSync(join(dir, "index.md"), "# Metrics\n\n* [Metric](metric.md)\n");
    const result = await run(["validate", "--okf-only", "--bundle", "."], dir);
    expect(result).toMatchObject({ code: 0, stdout: "2 files checked: 0 errors, 0 warnings\n" });
  });

  it("does not read specfold.yaml", async () => {
    const repo = tempDir("valid");
    writeFileSync(join(repo, "specfold.yaml"), "types: [unclosed\n");
    expect((await run(["validate", "--okf-only"], repo)).code).toBe(0);
    expect((await run(["validate"], repo)).code).toBe(2);
  });

  // spec: specfold-validate#errors-present
  it("exits with 1 when an error is found", async () => {
    const repo = tempDir("valid");
    write(repo, "decisions/term.md", "---\ntitle: [unclosed\n---\n");
    const result = await run(["validate", "--okf-only"], repo);
    expect(result.code).toBe(1);
    expect(result.stdout).toMatch(/^decisions\/term\.md:\d+ OKF-1 frontmatter is not valid YAML/);
    expect(result.stdout).toContain("1 error, 0 warnings");
  });
});
