import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { search, words } from "../src/lookup/search.ts";
import { tempDir } from "./helpers.ts";

function bundle(concepts: Record<string, string>): string {
  const root = tempDir();
  for (const [rel, fm] of Object.entries(concepts)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), `---\n${fm}\n---\n\nBody mentions zebra.\n`);
  }
  return root;
}

const titles = (root: string, query: string, type?: string) =>
  search(root, query, type ? { type } : {}).map((h) => h.title);

describe("lookup: search", () => {
  it("tokenizes on non-alphanumerics", () => {
    expect(words("okf_version, OKF-Version!")).toEqual(["okf", "version", "okf", "version"]);
  });

  // spec: specfold-lookup#all-words-must-match
  it("requires every query word to match", () => {
    const root = bundle({
      "a.md": "type: Term\ntitle: Guest checkout",
      "b.md": "type: Term\ntitle: Guest accounts",
    });
    expect(titles(root, "guest check")).toEqual(["Guest checkout"]);
  });

  // spec: specfold-lookup#prefix-match
  it("matches word prefixes case-insensitively", () => {
    const root = bundle({ "a.md": "type: Term\ntitle: A\ndescription: Only verified concepts count." });
    expect(titles(root, "VERIF")).toEqual(["A"]);
    expect(titles(root, "erified")).toEqual([]);
  });

  // spec: specfold-lookup#body-ignored
  it("does not search the body, indexes or the log", () => {
    const root = bundle({ "a.md": "type: Term\ntitle: A" });
    writeFileSync(join(root, "index.md"), "# Term\n\n* [Zebra](a.md) - zebra\n");
    expect(titles(root, "zebra")).toEqual([]);
  });

  // spec: specfold-lookup#title-beats-description
  it("ranks a title match above a description match", () => {
    const root = bundle({
      "a.md": "type: Term\ntitle: Signing\ndescription: Uses a token.",
      "b.md": "type: Term\ntitle: Token rotation",
    });
    expect(search(root, "token").map((h) => [h.title, h.score])).toEqual([
      ["Token rotation", 3],
      ["Signing", 1],
    ]);
  });

  it("weights tags between title and description", () => {
    const root = bundle({
      "a.md": "type: Term\ntitle: A\ndescription: about billing",
      "b.md": "type: Term\ntitle: B\ntags: [billing]",
    });
    expect(search(root, "billing").map((h) => h.score)).toEqual([2, 1]);
  });

  // spec: specfold-lookup#ties-by-path
  it("breaks score ties by path", () => {
    const root = bundle({
      "z/x.md": "type: Term\ntitle: Ledger",
      "a/y.md": "type: Term\ntitle: Ledger entry",
    });
    expect(search(root, "ledger").map((h) => h.rel)).toEqual(["a/y.md", "z/x.md"]);
  });

  // spec: specfold-lookup#only-decisions
  it("filters by type case-insensitively", () => {
    const root = bundle({
      "a.md": "type: Decision\ntitle: Checkout flow",
      "b.md": "type: Term\ntitle: Checkout",
    });
    expect(titles(root, "checkout", "decision")).toEqual(["Checkout flow"]);
  });

  // spec: specfold-lookup#stale-and-unverified
  it("flags deprecated, stale and unverified concepts in order", () => {
    const root = bundle({
      "a.md": "type: Runbook\ntitle: Old runbook\nstatus: deprecated\nstale_after: 2020-01-01T00:00:00Z",
      "b.md":
        "type: Runbook\ntitle: New runbook\nstale_after: 2999-01-01T00:00:00Z\nverified: { by: human:ada, at: 2026-10-26T10:00:00Z }",
    });
    expect(search(root, "runbook").map((h) => [h.title, h.flags])).toEqual([
      ["Old runbook", ["deprecated", "stale", "unverified"]],
      ["New runbook", []],
    ]);
  });

  const V = "verified: { by: human:ada, at: 2026-10-26T10:00:00Z }";
  const flagsFor = (fm: string) =>
    search(bundle({ "a.md": `type: Term\ntitle: Alpha\n${fm}` }), "alpha")[0]?.flags;

  // spec: specfold-lookup#unparseable-stale-after
  it("flags an unparseable stale_after as stale", () => {
    expect(flagsFor(`stale_after: next spring\n${V}`)).toEqual(["stale"]);
  });

  // spec: specfold-lookup#date-only-stale-after
  it("reads a date-only stale_after", () => {
    expect(flagsFor(`stale_after: 2020-01-01\n${V}`)).toEqual(["stale"]);
    expect(flagsFor(`stale_after: 2999-01-01\n${V}`)).toEqual([]);
  });

  it("treats null and empty stale_after as absent", () => {
    expect(flagsFor(`stale_after: null\n${V}`)).toEqual([]);
    expect(flagsFor(`stale_after: ""\n${V}`)).toEqual([]);
  });

  const GEN = "generated: { by: claude-code/x, at: 2026-11-10T09:00:00Z }";
  const hasUnverified = (fm: string) => flagsFor(fm)?.includes("unverified");

  // spec: specfold-lookup#verified-before-the-last-meaningful-edit
  it("keeps unverified when verification predates generated.at", () => {
    expect(hasUnverified(`${GEN}\nverified: { by: human:ada, at: 2026-11-01T09:00:00Z }`)).toBe(true);
  });

  // spec: specfold-lookup#verified-after-the-last-meaningful-edit
  it("clears unverified for a later human verification", () => {
    expect(hasUnverified(`${GEN}\nverified: { by: human:ada, at: 2026-11-12T09:00:00Z }`)).toBe(false);
  });

  // spec: specfold-lookup#incomplete-verification-event
  it("ignores a verification without at", () => {
    expect(hasUnverified("verified: { by: human:ada }")).toBe(true);
  });

  // spec: specfold-lookup#non-human-verifier
  it("ignores a non-human verifier", () => {
    expect(hasUnverified("verified: { by: team:payments, at: 2026-11-12T09:00:00Z }")).toBe(true);
  });

  // spec: specfold-lookup#unparseable-generated-at
  it("treats an unparseable generated.at like no generated", () => {
    const fm =
      "generated: { by: claude-code/x, at: yesterday }\nverified: { by: human:ada, at: 2026-11-12T09:00:00Z }";
    expect(hasUnverified(fm)).toBe(false);
  });

  // spec: specfold-lookup#empty-verified-list
  it("flags an empty verified list", () => {
    expect(hasUnverified("verified: []")).toBe(true);
  });

  // spec: specfold-lookup#stale-and-unverified
  it("carries stale and unverified together", () => {
    expect(flagsFor("stale_after: 2020-01-01T00:00:00Z")).toEqual(["stale", "unverified"]);
  });
});
