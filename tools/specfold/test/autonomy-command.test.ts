import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { run, tempDir } from "./helpers.ts";

const BASE = 'types: [Term, Decision]\nsource_globs: ["src/**"]\n';

function repo(extra = ""): string {
  const dir = tempDir();
  writeFileSync(join(dir, "specfold.yaml"), BASE + extra);
  return dir;
}

describe("specfold autonomy show", () => {
  it("defaults to off when there is no autonomy block", async () => {
    // spec: specfold-autonomy#no-autonomy-block
    const r = await run(["autonomy", "show", "--json"], repo());
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out).toMatchObject({ ok: true, level: "off", levelSource: "default", maxAssumptions: 10 });
    expect(out.categories).toHaveLength(14);
    expect(out.categories.every((c: { effect: string }) => c.effect === "ask")).toBe(true);
  });

  it("reports a personal override that loosens the frame", async () => {
    // spec: specfold-autonomy#personal-override-loosens
    const dir = repo("autonomy:\n  level: strict\n");
    mkdirSync(join(dir, ".specfold"));
    writeFileSync(join(dir, ".specfold/local.yaml"), "autonomy:\n  level: broad\n");
    const r = await run(["autonomy", "show"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain(".specfold/local.yaml");
  });

  it("prints the frame as JSON", async () => {
    // spec: specfold-autonomy#show-as-json
    const r = await run(["autonomy", "show", "--json"], repo("autonomy:\n  level: balanced\n"));
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out).toMatchObject({ ok: true, level: "balanced", levelSource: "specfold.yaml" });
    expect(out.categories).toHaveLength(14);
    for (const c of out.categories) expect(Object.keys(c).sort()).toEqual(["effect", "id", "source"]);
  });

  it("prints aligned text rows", async () => {
    const r = await run(["autonomy", "show"], repo("autonomy:\n  level: balanced\n"));
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("level: balanced (from specfold.yaml)");
    expect(r.stdout).toMatch(/^naming +decide +level$/m);
  });

  it("fails with an environment error for an unknown change", async () => {
    // spec: specfold-autonomy#show-for-an-unknown-change
    const r = await run(["autonomy", "show", "missing-change"], repo());
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("missing-change");
  });
});
