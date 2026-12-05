import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RUN_FILE } from "../src/queue/claim.ts";
import { refuseSkew, writes } from "../src/upgrade/skew.ts";
import { write } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

declare const __SPECFOLD_VERSION__: string;

/** A Specfold root whose manifest says `version`, with an empty bundle. */
function repo(version: string) {
  const root = tempDir();
  write(root, "specfold.yaml", "types: [Decision]\n");
  write(root, "knowledge/index.md", "# Knowledge\n");
  write(
    root,
    ".specfold/manifest.json",
    JSON.stringify({ manifest_version: 1, kit_version: version, files: {}, blocks: {} }),
  );
  return root;
}

describe("version skew", () => {
  // spec: specfold-upgrade#old-cli-refuses-to-write
  it("refuses write commands when the manifest is newer than the CLI, and keeps reads working", async () => {
    const root = repo("999.0.0");
    const index = await run(["index"], root);
    expect(index.code).toBe(2);
    expect(index.stderr).toContain("run 'specfold upgrade'");
    expect((await run(["index", "--check"], root)).stderr).not.toContain("specfold upgrade");
    expect((await run(["lookup", "anything"], root)).code).not.toBe(2);
  });

  it("lets every command run when the manifest is not newer", async () => {
    expect((await run(["index"], repo(__SPECFOLD_VERSION__))).code).toBe(0);
    expect(() => refuseSkew(repo("dev"), "0.1.0")).not.toThrow();
    expect(() => refuseSkew(repo("0.2.0"), "dev")).not.toThrow();
    expect(() => refuseSkew(tempDir(), "0.1.0")).not.toThrow();
  });

  it("classifies subcommands and flags that only read", () => {
    expect(writes("agents", ["sync"], { check: true })).toBe(false);
    expect(writes("backlog", ["list"], {})).toBe(false);
    expect(writes("backlog", ["add"], {})).toBe(true);
    expect(writes("wt", ["plan"], {})).toBe(false);
    expect(writes("sync", ["c"], { "dry-run": true })).toBe(false);
    expect(writes("upgrade", [], { yes: true })).toBe(false);
    expect(writes("gate", [], {})).toBe(false);
    expect(writes("next", [], {})).toBe(false);
    expect(writes("next", [], { json: true })).toBe(false);
    expect(writes("next", [], { claim: true })).toBe(true);
    expect(writes("next", [], { release: true })).toBe(true);
    expect(writes("integrate", ["list"], {})).toBe(false);
    expect(writes("integrate", ["lock"], {})).toBe(true);
    expect(writes("integrate", ["unlock"], {})).toBe(true);
  });

  // spec: specfold-integrate#old-cli-refuses-to-lock
  it("refuses integrate lock and unlock and keeps integrate list working", async () => {
    const root = repo("999.0.0");
    for (const argv of [
      ["integrate", "lock", "a"],
      ["integrate", "unlock", "a"],
      ["integrate", "unlock", "--stale"],
    ]) {
      const r = await run(argv, root);
      expect(r.code, argv.join(" ")).toBe(2);
      expect(r.stderr, argv.join(" ")).toContain("specfold upgrade");
    }
    // not a git repository: list fails on git, not on the skew check
    expect((await run(["integrate", "list"], root)).stderr).not.toContain("specfold upgrade");
  });

  it("refuses the frame, assumption and question writes and keeps their reads working", async () => {
    const root = repo("999.0.0");
    write(root, "openspec/changes/my-change/.openspec.yaml", "schema: spec-driven\n");
    const refused = [
      [
        "assumptions",
        "add",
        "my-change",
        "--category",
        "naming",
        "--question",
        "Q?",
        "--choice",
        "a",
        "--reason",
        "r",
      ],
      ["questions", "add", "my-change", "--category", "naming", "--question", "Q?"],
      ["questions", "answer", "my-change", "Q1", "yes"],
      ["autonomy", "set", "balanced"],
      ["change", "check", "my-change", "--ready", "--mark"],
    ];
    for (const argv of refused) {
      const r = await run(argv, root);
      expect(r.code, argv.join(" ")).toBe(2);
      expect(r.stderr, argv.join(" ")).toContain("run 'specfold upgrade'");
    }
    const allowed = [
      ["assumptions", "list", "my-change"],
      ["questions", "list"],
      ["autonomy", "show"],
      ["change", "check", "my-change", "--ready"],
    ];
    for (const argv of allowed)
      expect((await run(argv, root)).stderr, argv.join(" ")).not.toContain("specfold upgrade");
    expect((await run(["questions", "list"], root)).code).toBe(0);
    expect((await run(["autonomy", "show"], root)).code).toBe(0);
  });

  // spec: specfold-queue#old-cli-refuses-to-claim
  it("refuses next --claim and --release and keeps next working", async () => {
    const root = repo("999.0.0");
    for (const flag of ["--claim", "--release"]) {
      const r = await run(["next", flag], root);
      expect(r.code, flag).toBe(2);
      expect(r.stderr, flag).toContain("specfold upgrade");
    }
    expect(existsSync(join(root, RUN_FILE))).toBe(false);
    expect((await run(["next"], root)).code).toBe(0);
  });
});
