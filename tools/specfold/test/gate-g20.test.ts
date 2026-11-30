import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { computeDiff } from "../src/gate/diff.ts";
import { type GateContext, g20, runGate } from "../src/gate/rules.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, demoChange, gateRepo, git, linkOpenspec, readyChange } from "./gate-helpers.ts";

const KIT_OPENSPEC = fileURLToPath(new URL("../../../node_modules/.bin/openspec", import.meta.url));
const META = "openspec/changes/demo/.openspec.yaml";
const TASKS = "openspec/changes/demo/tasks.md";

const ctx = (root: string): GateContext => ({
  config: requireConfig(root),
  bundleRoot: join(root, "knowledge"),
  diff: computeDiff(root, "main", false),
  local: false,
  labels: [],
  prBody: undefined,
  openspec: { command: KIT_OPENSPEC, source: "node_modules/.bin" },
  pr: undefined,
  now: new Date(),
});

describe("gate: G20", () => {
  // spec: specfold-gate#marked-change-no-longer-ready
  it("warns when a change marked ready stops being ready", () => {
    const root = gateRepo();
    linkOpenspec(root);
    const base = git(root, "rev-parse", "main").trim();
    const files = readyChange();
    files[META] += `x-base: ${base}\nx-ready: { by: human:samiuens, at: 2026-11-30T09:00:00Z }\n`;
    commit(root, files, "plan demo");
    expect(g20(ctx(root))).toEqual([]);

    const tasks = files[TASKS] as string;
    commit(root, { [TASKS]: tasks.replace("`npm test -- mail` passes", "the mail works") }, "loosen task");
    const findings = g20(ctx(root));
    expect(findings).toEqual([expect.objectContaining({ rule: "G20", effect: "warn", path: TASKS })]);
    expect(findings[0]?.message).toMatch(/^demo is marked ready but fails R2: /);
    expect(runGate(ctx(root)).filter((f) => f.rule === "G20" && f.effect === "block")).toEqual([]);
  });

  it("warns when a merge since x-base makes a marked change stale (R7)", () => {
    const root = gateRepo();
    linkOpenspec(root);
    const base = git(root, "rev-parse", "main").trim();
    const files = readyChange();
    files[META] += `x-base: ${base}\nx-ready: { by: human:samiuens, at: 2026-11-30T09:00:00Z }\n`;
    commit(root, files, "plan demo");
    git(root, "checkout", "-q", "main");
    commit(root, { "src/mail/send.ts": "export const send = 1;\n" }, "add mail");
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    git(root, "checkout", "-q", "work");
    const findings = g20(ctx(root));
    expect(findings).toEqual([
      expect.objectContaining({ rule: "G20", effect: "warn", path: "src/mail/send.ts" }),
    ]);
    expect(findings[0]?.message).toMatch(
      /^demo is marked ready but fails R7: src\/mail\/send\.ts changed on /,
    );
  });

  // spec: specfold-gate#unmarked-change-ignored
  it("ignores a touched change that is not marked ready", () => {
    const root = gateRepo();
    commit(root, demoChange());
    expect(g20(ctx(root))).toEqual([]);
  });
});
