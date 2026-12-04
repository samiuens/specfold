import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generateIndexes } from "../src/indexes/generate.ts";
import { locationsByConcept, scanReferences } from "../src/indexes/refs.ts";
import { loadConfig } from "../src/repo.ts";
import { run, tempDir } from "./helpers.ts";

const EXPECTED = new URL("./fixtures/index/expected/", import.meta.url).pathname;

function generate(repo: string) {
  const config = loadConfig(repo);
  return generateIndexes(
    join(repo, "knowledge"),
    config,
    locationsByConcept(scanReferences(repo, config.sourceGlobs)),
  ).indexes;
}

const expected = (rel: string) => readFileSync(join(EXPECTED, rel), "utf8");

describe("index: generation", () => {
  it("matches every golden file", () => {
    const indexes = generate(tempDir("index/repo"));
    const golden = readdirSync(EXPECTED, { recursive: true, encoding: "utf8" })
      .filter((p) => p.endsWith("index.md"))
      .map((p) => p.split("\\").join("/"))
      .sort();
    expect([...indexes.keys()].sort()).toEqual(golden);
    for (const rel of golden) expect(indexes.get(rel), rel).toBe(expected(rel));
  });

  // spec: specfold-index#root-index-frontmatter
  it("starts the root index with okf_version only", () => {
    expect(generate(tempDir("index/repo")).get("index.md")).toMatch(/^---\nokf_version: "0.3"\n---\n\n/);
  });

  // spec: specfold-index#configured-folder
  it("uses configured folder titles and descriptions", () => {
    expect(generate(tempDir("index/repo")).get("index.md")).toContain(
      "* [Decisions](decisions/) - Decisions about the product",
    );
  });

  // spec: specfold-index#unconfigured-folder
  it("derives the title of an unconfigured folder from its name", () => {
    const repo = tempDir("index/repo");
    mkdirSync(join(repo, "knowledge/data-flows"));
    writeFileSync(join(repo, "knowledge/data-flows/index.md"), "");
    expect(generate(repo).get("index.md")).toContain("* [Data flows](data-flows/)\n");
  });

  // spec: specfold-index#log-listed
  it("lists log.md last in the root index", () => {
    expect(generate(tempDir("index/repo")).get("index.md")).toMatch(
      /\n# Log\n\n\* \[Log\]\(log\.md\) - Dated record of changes to this bundle\n$/,
    );
  });

  // spec: specfold-index#grouping-and-order
  it("groups by configured type order, then unknown types alphabetically, titles case-insensitive", () => {
    const text = generate(tempDir("index/repo")).get("decisions/index.md") ?? "";
    const headings = text.split("\n").filter((l) => l.startsWith("# "));
    expect(headings).toEqual(["# Term", "# Decision", "# Alpha Kind", "# Metric"]);
    expect(text.indexOf("[A first]")).toBeLessThan(text.indexOf("[b second]"));
  });

  // spec: specfold-index#missing-title-or-description
  it("falls back to the file name and omits a missing description", () => {
    expect(generate(tempDir("index/repo")).get("decisions/index.md")).toContain(
      "* [aa-custom](aa-custom.md)\n",
    );
  });

  // spec: specfold-index#deprecated-entry
  it("marks deprecated concepts", () => {
    expect(generate(tempDir("index/repo")).get("decisions/index.md")).toContain(
      "* [Old way](old.md) (deprecated) - Replaced by A first.",
    );
  });

  // spec: specfold-index#empty-runbooks-folder
  it("writes a placeholder for an empty folder", () => {
    expect(generate(tempDir("index/repo")).get("runbooks/index.md")).toBe("# Runbooks\n\nNo concepts yet.\n");
  });
});

describe("index: command", () => {
  const files = (repo: string) =>
    readdirSync(join(repo, "knowledge"), { recursive: true, encoding: "utf8" })
      .sort()
      .filter((p) => statSync(join(repo, "knowledge", p)).isFile())
      .map((p) => `${p}:${readFileSync(join(repo, "knowledge", p), "utf8")}`);

  // spec: specfold-index#default-bundle
  it("regenerates the indexes under knowledge/", async () => {
    const repo = tempDir("index/repo");
    const result = await run(["index"], repo);
    expect(result.code).toBe(0);
    expect(readFileSync(join(repo, "knowledge/decisions/index.md"), "utf8")).toBe(
      expected("decisions/index.md"),
    );
    expect(result.stdout).toContain("wrote knowledge/decisions/index.md");
  });

  // spec: specfold-index#no-configuration
  it("exits with 2 without specfold.yaml", async () => {
    const result = await run(["index", "--bundle", "."], tempDir());
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("no specfold.yaml found");
  });

  // spec: specfold-index#new-folder-gets-an-index
  it("creates an index for a new folder", async () => {
    const repo = tempDir("index/repo");
    mkdirSync(join(repo, "knowledge/guides"));
    writeFileSync(join(repo, "knowledge/guides/setup.md"), "---\ntype: Reference\ntitle: Setup\n---\n");
    await run(["index"], repo);
    expect(readFileSync(join(repo, "knowledge/guides/index.md"), "utf8")).toBe(
      "# Reference\n\n* [Setup](setup.md)\n",
    );
  });

  // spec: specfold-index#concepts-and-log-untouched
  it("changes no file other than index.md", async () => {
    const repo = tempDir("index/repo");
    const before = files(repo).filter((f) => !f.includes("index.md"));
    await run(["index"], repo);
    expect(files(repo).filter((f) => !f.includes("index.md"))).toEqual(before);
  });

  // spec: specfold-index#hand-edit-overwritten
  it("replaces hand-written index content", async () => {
    const repo = tempDir("index/repo");
    expect(readFileSync(join(repo, "knowledge/decisions/index.md"), "utf8")).toContain("hand-written");
    await run(["index"], repo);
    expect(readFileSync(join(repo, "knowledge/decisions/index.md"), "utf8")).not.toContain("hand-written");
  });

  // spec: specfold-index#two-runs-same-bytes
  it("changes nothing on a second run", async () => {
    const repo = tempDir("index/repo");
    await run(["index"], repo);
    const second = await run(["index", "--json"], repo);
    expect(JSON.parse(second.stdout).written).toEqual([]);
  });
});

describe("index: root frontmatter", () => {
  const withRoot = (frontmatter: string | undefined) => {
    const repo = tempDir("index/repo");
    const body = "# Acme\n";
    writeFileSync(
      join(repo, "knowledge/index.md"),
      frontmatter === undefined ? body : `---\n${frontmatter}\n---\n\n${body}`,
    );
    return generate(repo).get("index.md") ?? "";
  };
  const head = (text: string) => text.split("\n---\n")[0];

  // spec: specfold-index#older-version-bumped
  it("bumps an older okf_version", () => {
    expect(head(withRoot('okf_version: "0.2"'))).toBe('---\nokf_version: "0.3"');
  });

  // spec: specfold-index#bundle-metadata-kept
  it("keeps title and license after okf_version", () => {
    const out = withRoot('okf_version: "0.2"\ntitle: Acme knowledge\nlicense: Apache-2.0');
    expect(head(out)).toBe('---\nokf_version: "0.3"\ntitle: Acme knowledge\nlicense: Apache-2.0');
    expect(out).toContain("# Sections");
  });

  // spec: specfold-index#missing-version-inserted-first
  it("inserts a missing okf_version first", () => {
    expect(head(withRoot("title: Acme knowledge"))).toBe('---\nokf_version: "0.3"\ntitle: Acme knowledge');
  });

  // spec: specfold-index#comments-kept
  it("keeps comments", () => {
    const out = withRoot('okf_version: "0.2"  # bumped by index\nlicense: Apache-2.0  # SPDX');
    expect(out).toContain('okf_version: "0.3"');
    expect(out).toContain("license: Apache-2.0  # SPDX\n");
  });

  // spec: specfold-index#unparseable-root-frontmatter
  it("replaces unparseable frontmatter with okf_version alone", () => {
    expect(head(withRoot("title: [x"))).toBe('---\nokf_version: "0.3"');
  });

  // spec: specfold-index#root-index-frontmatter
  it("writes okf_version alone without frontmatter", () => {
    expect(head(withRoot(undefined))).toBe('---\nokf_version: "0.3"');
  });
});
