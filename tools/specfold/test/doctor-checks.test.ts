import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type DoctorEnv, runChecks, satisfies } from "../src/doctor/checks.ts";
import { planPermissions } from "../src/permissions/render.ts";
import { readPermissionsSetting } from "../src/permissions/sync.ts";
import { planUnattended } from "../src/permissions/unattended.ts";
import { loadConfig } from "../src/repo.ts";
import { tempDir } from "./helpers.ts";

/** A fake environment: programs answer from the table, everything else is missing. */
function env(cwd: string, programs: Record<string, string> = {}, nodeVersion = "22.3.0"): DoctorEnv {
  return {
    cwd,
    nodeVersion,
    exec: (cmd, args) => programs[`${cmd} ${args.join(" ")}`],
  };
}

const healthy = {
  "openspec --version": "1.15.0\n",
  "git rev-parse --is-inside-work-tree": "true\n",
  "git config --get core.hooksPath": ".specfold/hooks\n",
};

/** Writes the rules of `.claude/settings.json` and, unless `attendedOnly`, `.claude/settings.unattended.json` as `permissions sync` would. */
function renderPermissions(root: string, attendedOnly = false): void {
  const { agentTargets } = loadConfig(root);
  const setting = readPermissionsSetting(root);
  const plans = [planPermissions(setting, agentTargets, undefined)];
  if (!attendedOnly) plans.push(planUnattended(setting, agentTargets, undefined));
  mkdirSync(join(root, ".claude"), { recursive: true });
  for (const plan of plans) if (plan.target && plan.text) writeFileSync(join(root, plan.target), plan.text);
}

const check = (checks: ReturnType<typeof runChecks>, id: string) => checks.find((c) => c.id === id);

describe("doctor: checks", () => {
  it("evaluates version ranges", () => {
    expect(satisfies("1.15.0", ">=1.15 <2")).toBe(true);
    expect(satisfies("2.0.1", ">=1.15 <2")).toBe(false);
    expect(satisfies("1.14.9", ">=1.15")).toBe(false);
    expect(satisfies("1.2.3", "1.2.3")).toBe(true);
    expect(satisfies("1.2.3", "~1.2")).toBe(false);
  });

  it("is all ok in a healthy repository", () => {
    const repo = tempDir("valid");
    renderPermissions(repo);
    expect(runChecks(env(repo, healthy)).map((c) => c.status)).toEqual([
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
    ]);
  });

  // spec: specfold-doctor#supported-node
  it("D1 accepts Node 22.3 and rejects 20.18", () => {
    expect(check(runChecks(env(tempDir("valid"), healthy, "22.3.0")), "D1")).toMatchObject({
      status: "ok",
      message: "Node 22.3.0",
    });
    expect(check(runChecks(env(tempDir("valid"), healthy, "20.18.1")), "D1")?.status).toBe("fail");
  });

  // spec: specfold-doctor#broken-configuration
  it("D2 fails with the parse error", () => {
    const repo = tempDir("valid");
    writeFileSync(join(repo, "specfold.yaml"), "types: [unclosed\n");
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    expect(d2?.message).toContain("specfold.yaml");
  });

  // spec: specfold-doctor#unknown-profile
  it("D2 fails on an unknown profile, naming the value and the allowed values", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `profile: lite\n${readFileSync(join(repo, "specfold.yaml"), "utf8")}`,
    );
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    for (const word of ["lite", "full", "knowledge"]) expect(d2?.message).toContain(word);
  });

  // spec: specfold-doctor#autonomy-setting-error
  it("D2 fails on an autonomy setting error, naming the category", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `${readFileSync(join(repo, "specfold.yaml"), "utf8")}autonomy:\n  decide: [secrets]\n`,
    );
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    expect(d2?.message).toContain("secrets");
  });

  // spec: specfold-doctor#unattended-setting-error
  it("D2 fails on a looser unattended level, naming the key and the level", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `${readFileSync(join(repo, "specfold.yaml"), "utf8")}permissions:\n  push: ask\n  unattended:\n    push: allow\n`,
    );
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    expect(d2?.message).toContain("permissions.unattended.push");
    expect(d2?.message).toContain("allow");
  });

  // spec: specfold-doctor#queue-setting-error
  it("D2 fails on a queue setting error, naming the key and the value", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `${readFileSync(join(repo, "specfold.yaml"), "utf8")}queue:\n  low: 5\n  high: 3\n`,
    );
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    expect(d2?.message).toContain("'queue.low' (5)");
  });

  // spec: specfold-doctor#plan-critic-setting-error
  it("D2 fails on a plan critic setting error, naming the key and the value", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `${readFileSync(join(repo, "specfold.yaml"), "utf8")}plan_critic: 1\n`,
    );
    const d2 = check(runChecks(env(repo, healthy)), "D2");
    expect(d2?.status).toBe("fail");
    expect(d2?.message).toContain("'plan_critic' must be true or false, not 1");
  });

  // spec: specfold-doctor#knowledge-repository-without-openspec
  it("D3 is ok without running OpenSpec in the knowledge profile", () => {
    const repo = tempDir("valid");
    writeFileSync(
      join(repo, "specfold.yaml"),
      `profile: knowledge\n${readFileSync(join(repo, "specfold.yaml"), "utf8")}`,
    );
    const calls: string[] = [];
    const { "openspec --version": _, ...rest } = healthy;
    const fake = env(repo, rest);
    const checks = runChecks({
      ...fake,
      exec: (cmd, args, cwd) => {
        calls.push(cmd);
        return fake.exec(cmd, args, cwd);
      },
    });
    expect(check(checks, "D3")).toMatchObject({
      status: "ok",
      message: expect.stringContaining("knowledge profile"),
    });
    expect(calls.some((c) => c.endsWith("openspec"))).toBe(false);
  });

  // spec: specfold-doctor#openspec-missing
  it("D3 fails when openspec is missing", () => {
    const { "openspec --version": _, ...rest } = healthy;
    expect(check(runChecks(env(tempDir("valid"), rest)), "D3")).toMatchObject({
      status: "fail",
      fix: expect.stringContaining("openspec"),
    });
  });

  // spec: specfold-doctor#repository-local-openspec
  it("D3 prefers a repository-local openspec binary", () => {
    const repo = tempDir("valid");
    const bin = join(repo, "node_modules", ".bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "openspec"), "");
    const { "openspec --version": _, ...noPath } = healthy;
    const d3 = check(
      runChecks(env(repo, { ...noPath, [`${join(bin, "openspec")} --version`]: "1.15.0\n" })),
      "D3",
    );
    expect(d3).toMatchObject({ status: "ok", message: "openspec 1.15.0 from node_modules/.bin (>=1.15 <2)" });
  });

  // spec: specfold-doctor#local-openspec-before-install
  it("D3 finds ./node_modules/.bin/openspec without a specfold.yaml", () => {
    const dir = tempDir("valid");
    rmSync(join(dir, "specfold.yaml"), { force: true });
    const bin = join(dir, "node_modules", ".bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "openspec"), "");
    const d3 = check(runChecks(env(dir, { [`${join(bin, "openspec")} --version`]: "1.15.0\n" })), "D3");
    expect(d3).toMatchObject({ status: "ok", message: expect.stringContaining("node_modules/.bin") });
  });

  // spec: specfold-doctor#version-out-of-range
  it("D3 fails when the version is outside requires.openspec", () => {
    const repo = tempDir("valid");
    writeFileSync(join(repo, "specfold.yaml"), 'types: [Term]\nrequires:\n  openspec: ">=1.15 <2"\n');
    const d3 = check(runChecks(env(repo, { ...healthy, "openspec --version": "2.0.1" })), "D3");
    expect(d3?.status).toBe("fail");
    expect(d3?.message).toBe("openspec 2.0.1 from PATH does not satisfy >=1.15 <2");
  });

  // spec: specfold-doctor#hooks-not-installed
  it("D4 warns without hooks and accepts a hook manager entry", () => {
    const repo = tempDir("valid");
    const { "git config --get core.hooksPath": _, ...noHooks } = healthy;
    expect(check(runChecks(env(repo, noHooks)), "D4")).toMatchObject({
      status: "warn",
      fix: "specfold hooks install",
    });
    writeFileSync(
      join(repo, "lefthook.yml"),
      "pre-commit:\n  commands:\n    specfold:\n      run: node scripts/specfold.mjs specfold hook pre-commit\n",
    );
    expect(check(runChecks(env(repo, noHooks)), "D4")?.status).toBe("ok");
  });

  // spec: specfold-doctor#lefthook-entries-from-install
  it("D4 accepts the node scripts/specfold.mjs hook entry that install writes", () => {
    const repo = tempDir("valid");
    const { "git config --get core.hooksPath": _, ...noHooks } = healthy;
    writeFileSync(
      join(repo, "lefthook.yml"),
      "pre-commit:\n  commands:\n    specfold:\n      run: node scripts/specfold.mjs hook pre-commit {0}\n",
    );
    expect(check(runChecks(env(repo, noHooks)), "D4")?.status).toBe("ok");
  });

  it("D4 warns outside a git repository", () => {
    expect(check(runChecks(env(tempDir("valid"), { "openspec --version": "1.15.0" })), "D4")?.message).toBe(
      "not inside a git repository",
    );
  });

  // spec: specfold-doctor#missing-bundle
  it("D5 fails without knowledge/ or its index", () => {
    const repo = tempDir("valid");
    rmSync(join(repo, "knowledge/index.md"));
    expect(check(runChecks(env(repo, healthy)), "D5")?.message).toBe("knowledge/index.md is missing");
    rmSync(join(repo, "knowledge"), { recursive: true });
    expect(check(runChecks(env(repo, healthy)), "D5")?.status).toBe("fail");
    mkdirSync(join(repo, "knowledge"));
  });

  // spec: specfold-doctor#graphify-absent
  it("D6 is ok with or without graphify", () => {
    expect(check(runChecks(env(tempDir("valid"), healthy)), "D6")).toMatchObject({
      status: "ok",
      message: "graphify not installed (optional)",
    });
    expect(
      check(runChecks(env(tempDir("valid"), { ...healthy, "graphify --version": "graphify 0.9.95" })), "D6")
        ?.message,
    ).toBe("graphify 0.9.95");
  });

  const VIEW = "gh repo view --json nameWithOwner,defaultBranchRef";
  const RULES = "gh api repos/acme/shop/rules/branches/main";
  const onGithub = { ...healthy, [VIEW]: '{"nameWithOwner":"acme/shop","defaultBranchRef":{"name":"main"}}' };
  const gateRule = {
    type: "required_status_checks",
    parameters: { required_status_checks: [{ context: "specfold-gate", integration_id: 15368 }] },
  };

  // spec: specfold-doctor#not-required
  it("D7 warns when no rule on the default branch requires specfold-gate", () => {
    const rules = JSON.stringify([{ type: "deletion" }]);
    expect(check(runChecks(env(tempDir("valid"), { ...onGithub, [RULES]: rules })), "D7")).toEqual({
      id: "D7",
      status: "warn",
      message: "specfold-gate is not a required check on main",
      fix: "node scripts/specfold.mjs gate require",
    });
    const required = JSON.stringify([gateRule]);
    expect(check(runChecks(env(tempDir("valid"), { ...onGithub, [RULES]: required })), "D7")).toMatchObject({
      status: "ok",
      message: "specfold-gate is a required check on main",
    });
  });

  // spec: specfold-doctor#offline
  it("D7 is ok and skipped without gh or readable rules", () => {
    expect(check(runChecks(env(tempDir("valid"), healthy)), "D7")).toMatchObject({
      status: "ok",
      message:
        "required gate not checked: gh is missing or not logged in, or this is not a GitHub repository",
    });
    expect(check(runChecks(env(tempDir("valid"), onGithub)), "D7")?.message).toBe(
      "required gate not checked: the rules of main could not be read",
    );
  });

  describe("D8 agent permissions", () => {
    const repo = (permissions: string, targets?: string) => {
      const root = tempDir("valid");
      writeFileSync(
        join(root, "specfold.yaml"),
        `types: [Decision]\n${targets ? `agents:\n  targets: ${targets}\n` : ""}${permissions}`,
      );
      return root;
    };

    // spec: specfold-doctor#rules-out-of-date
    it("warns when the rendered rules are out of date", () => {
      const root = repo("");
      renderPermissions(root);
      writeFileSync(join(root, "specfold.yaml"), "types: [Decision]\npermissions:\n  open-pr: allow\n");
      const d8 = check(runChecks(env(root, healthy)), "D8");
      expect(d8).toMatchObject({
        status: "warn",
        message: "1 agent permission rule in .claude/settings.json out of date",
        fix: "node scripts/specfold.mjs permissions sync",
      });
    });

    // spec: specfold-doctor#invalid-setting
    it("fails when the setting is invalid", () => {
      const d8 = check(
        runChecks(env(repo("permissions:\n  push: deny\n  force-push: ask\n"), healthy)),
        "D8",
      );
      expect(d8?.status).toBe("fail");
      expect(d8?.message).toContain("force-push");
    });

    // spec: specfold-doctor#not-a-claude-code-repository
    it("is ok with a note when Claude Code is not a target", () => {
      const d8 = check(runChecks(env(repo("", '[".opencode/skills"]'), healthy)), "D8");
      expect(d8).toMatchObject({ status: "ok", message: "agent permissions: no tool needs rendered rules" });
    });

    // spec: specfold-doctor#unattended-rules-missing
    it("warns when the unattended rules are missing", () => {
      const root = repo("");
      renderPermissions(root, true);
      const d8 = check(runChecks(env(root, healthy)), "D8");
      expect(d8).toMatchObject({
        status: "warn",
        message: expect.stringMatching(
          /^\d+ agent permission rules in \.claude\/settings\.unattended\.json out of date$/,
        ),
        fix: "node scripts/specfold.mjs permissions sync",
      });
    });

    it("counts the out-of-date rules of both files", () => {
      const root = repo("");
      mkdirSync(join(root, ".claude"));
      writeFileSync(join(root, ".claude/settings.json"), "{}\n");
      writeFileSync(join(root, ".claude/settings.unattended.json"), "{}\n");
      const d8 = check(runChecks(env(root, healthy)), "D8");
      expect(d8?.message).toMatch(
        /^\d+ agent permission rules in \.claude\/settings\.json and \.claude\/settings\.unattended\.json out of date$/,
      );
    });

    it("is ok when both files follow the setting", () => {
      const root = repo("permissions:\n  push: allow\n  unattended:\n    push: ask\n");
      renderPermissions(root);
      expect(check(runChecks(env(root, healthy)), "D8")).toMatchObject({
        status: "ok",
        message:
          "agent permissions in .claude/settings.json and .claude/settings.unattended.json follow specfold.yaml",
      });
    });

    it("warns when the settings file is broken", () => {
      const root = repo("");
      mkdirSync(join(root, ".claude"));
      writeFileSync(join(root, ".claude/settings.json"), "{");
      expect(check(runChecks(env(root, healthy)), "D8")).toMatchObject({
        status: "warn",
        message: "agent permissions not checked: .claude/settings.json is not valid JSON",
      });
    });

    it("warns naming the unattended file when it is broken", () => {
      const root = repo("");
      renderPermissions(root, true);
      writeFileSync(join(root, ".claude/settings.unattended.json"), "[]");
      expect(check(runChecks(env(root, healthy)), "D8")).toMatchObject({
        status: "warn",
        message: "agent permissions not checked: .claude/settings.unattended.json is not a JSON object",
        fix: "fix .claude/settings.unattended.json so it parses, then run node scripts/specfold.mjs permissions sync",
      });
    });
  });
});
