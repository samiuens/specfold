import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { run, tempDir } from "./helpers.ts";

function repo(yaml = "types: [Decision]\n", settings?: string): string {
  const root = tempDir();
  writeFileSync(join(root, "specfold.yaml"), yaml);
  if (settings !== undefined) {
    mkdirSync(join(root, ".claude"), { recursive: true });
    writeFileSync(join(root, ".claude/settings.json"), settings);
  }
  return root;
}

const read = (root: string) => JSON.parse(readFileSync(join(root, ".claude/settings.json"), "utf8"));
const ompText = (root: string) => readFileSync(join(root, ".omp/config.yml"), "utf8");
const UNATTENDED = ".claude/settings.unattended.json";
const readUnattended = (root: string) => JSON.parse(readFileSync(join(root, UNATTENDED), "utf8"));

describe("permissions sync: command", () => {
  // spec: specfold-permissions#rules-written
  it("writes the rules and exits with 0", async () => {
    const root = repo(
      "types: []\npermissions:\n  push: ask\n",
      '{ "permissions": { "deny": ["Read(x)"] } }\n',
    );
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Bash(git push *): none -> ask");
    expect(read(root).permissions.ask).toContain("Bash(git push *)");
    expect(read(root).permissions.deny).toEqual(["Read(x)"]);
    expect((await run(["permissions", "sync"], root)).stdout).toBe(
      "permissions sync: rules are up to date\n",
    );
  });

  it("creates a missing settings file", async () => {
    const root = repo();
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    expect(read(root).permissions.ask).toHaveLength(15);
  });

  // spec: specfold-permissions#agents-only
  it("writes nothing when Claude Code is not a target", async () => {
    const root = repo('types: []\nagents:\n  targets: [".opencode/skills"]\n');
    const result = await run(["permissions", "sync"], root);
    expect(result).toMatchObject({
      code: 0,
      stdout: expect.stringContaining("no tool needs rendered rules"),
    });
    expect(existsSync(join(root, ".claude"))).toBe(false);
    expect(existsSync(join(root, ".omp"))).toBe(false);
  });

  it("still validates the setting when Claude Code is not a target", async () => {
    const root = repo('types: []\nagents:\n  targets: [".opencode/skills"]\npermissions:\n  push: maybe\n');
    expect((await run(["permissions", "sync"], root)).code).toBe(1);
  });

  it("writes nothing and exits with 1 for an invalid setting", async () => {
    const settings = '{ "permissions": {} }\n';
    const root = repo("types: []\npermissions:\n  push: ask\n  force-push: allow\n", settings);
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("force-push:");
    expect(readFileSync(join(root, ".claude/settings.json"), "utf8")).toBe(settings);
  });

  // spec: specfold-permissions#broken-settings-file
  it("exits with 2 and leaves a broken settings file alone", async () => {
    const root = repo(undefined, "{ not json");
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(".claude/settings.json");
    expect(readFileSync(join(root, ".claude/settings.json"), "utf8")).toBe("{ not json");
  });

  // spec: specfold-permissions#out-of-date
  it("reports a move in check mode without writing", async () => {
    const root = repo("types: []\n");
    await run(["permissions", "sync"], root);
    writeFileSync(join(root, "specfold.yaml"), "types: []\npermissions:\n  push: allow\n");
    const before = readFileSync(join(root, ".claude/settings.json"), "utf8");
    const result = await run(["permissions", "sync", "--check"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("Bash(git push *): ask -> allow");
    expect(readFileSync(join(root, ".claude/settings.json"), "utf8")).toBe(before);
  });

  // spec: specfold-permissions#in-sync
  it("exits with 0 in check mode right after a sync", async () => {
    const root = repo();
    await run(["permissions", "sync"], root);
    expect(await run(["permissions", "sync", "--check"], root)).toMatchObject({
      code: 0,
      stdout: "permissions sync --check: rules are up to date\n",
    });
  });

  // spec: specfold-permissions#json-changes
  it("prints the changes as JSON", async () => {
    const yaml =
      "types: []\npermissions:\n  push: ask\n  force-push: deny\n  delete-remote-branch: deny\n  push-tags: deny\n  open-pr: deny\n  merge-pr: deny\n  close-pr: deny\n";
    const out = JSON.parse((await run(["permissions", "sync", "--json"], repo(yaml, "{}\n"))).stdout);
    expect(out).toMatchObject({
      ok: true,
      check: false,
      target: ".claude/settings.json",
      omp_target: null,
      unattended_target: ".claude/settings.unattended.json",
      problems: [],
    });
    expect(out.changes.filter((c: { to: string }) => c.to === "ask")).toEqual([
      { pattern: "Bash(git push *)", from: "none", to: "ask" },
    ]);
  });

  it("rejects unknown subcommands and extra arguments", async () => {
    expect((await run(["permissions"], repo())).code).toBe(2);
    expect((await run(["permissions", "list"], repo())).code).toBe(2);
    expect((await run(["permissions", "sync", "x"], repo())).code).toBe(2);
  });

  // spec: specfold-permissions#unattended-flag-on-sync
  it("rejects --unattended on sync with a usage error", async () => {
    const root = repo();
    const result = await run(["permissions", "sync", "--unattended"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("permissions sync does not take --unattended");
    expect(existsSync(join(root, ".claude"))).toBe(false);
  });

  // spec: specfold-permissions#omp-only
  it("writes only the omp rules when omp is the only tool", async () => {
    const root = repo("types: []\nagents:\n  targets: []\ntools: [agents, omp]\n");
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(".omp/config.yml git push *: none -> prompt");
    expect(existsSync(join(root, ".claude"))).toBe(false);
    expect(parse(ompText(root)).bash.patterns).toContainEqual({ match: "git push *", approval: "prompt" });
    expect((await run(["permissions", "sync"], root)).stdout).toBe(
      "permissions sync: rules are up to date\n",
    );
  });

  // spec: specfold-permissions#omp-not-listed
  it("creates no .omp folder when tools does not list omp", async () => {
    const root = repo("types: []\ntools: [agents, claude]\n");
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    expect(read(root).permissions.ask).toContain("Bash(git push *)");
    expect(existsSync(join(root, ".omp"))).toBe(false);
  });

  // spec: specfold-permissions#broken-omp-settings
  it("exits with 2 and writes nothing when .omp/config.yml is a list", async () => {
    const root = repo("types: []\ntools: [agents, claude, omp]\n");
    mkdirSync(join(root, ".omp"));
    writeFileSync(join(root, ".omp/config.yml"), "- a\n- b\n");
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(".omp/config.yml");
    expect(ompText(root)).toBe("- a\n- b\n");
    expect(existsSync(join(root, ".claude"))).toBe(false);
  });

  it("exits with 2 when bash.patterns is not a list", async () => {
    const root = repo("types: []\ntools: [agents, omp]\n");
    mkdirSync(join(root, ".omp"));
    writeFileSync(join(root, ".omp/config.yml"), "bash:\n  patterns: x\n");
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(".omp/config.yml");
    expect(ompText(root)).toBe("bash:\n  patterns: x\n");
  });

  // spec: specfold-permissions#omp-out-of-date
  it("reports an omp move in check mode without writing", async () => {
    const root = repo("types: []\ntools: [agents, claude, omp]\n");
    await run(["permissions", "sync"], root);
    expect(ompText(root)).toContain("approval: prompt");
    writeFileSync(
      join(root, "specfold.yaml"),
      "types: []\ntools: [agents, claude, omp]\npermissions:\n  open-pr: allow\n",
    );
    const before = ompText(root);
    const result = await run(["permissions", "sync", "--check"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(".omp/config.yml gh pr create *: prompt -> allow");
    expect(ompText(root)).toBe(before);
  });

  it("prints the omp target and omp changes as JSON", async () => {
    const root = repo(
      "types: []\nagents:\n  targets: []\ntools: [agents, omp]\npermissions:\n  push: allow\n",
    );
    const out = JSON.parse((await run(["permissions", "sync", "--json"], root)).stdout);
    expect(out).toMatchObject({
      ok: true,
      target: null,
      omp_target: ".omp/config.yml",
      unattended_target: null,
    });
    expect(out.changes).toContainEqual({
      pattern: "git push *",
      from: "none",
      to: "allow",
      target: ".omp/config.yml",
    });
    expect(out.changes.some((c: { to: string }) => c.to === "ask")).toBe(false);
  });
});

describe("permissions sync: unattended rules file", () => {
  // spec: specfold-permissions#no-unattended-block
  it("denies every action without an unattended block", async () => {
    const root = repo();
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    const { permissions } = readUnattended(root);
    expect(permissions.deny).toHaveLength(15);
    expect(permissions.deny).toContain("Bash(git push *)");
    expect(permissions.deny).toContain("Bash(gh pr close *)");
    expect(permissions.allow).toBeUndefined();
    expect(permissions.ask).toBeUndefined();
  });

  // spec: specfold-permissions#action-not-set-in-the-block
  it("denies an action the block leaves unset", async () => {
    const root = repo(
      "types: []\npermissions:\n  push: allow\n  open-pr: allow\n  unattended:\n    push: allow\n",
    );
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    const { permissions } = readUnattended(root);
    expect(permissions.allow).toEqual(["Bash(git push *)"]);
    expect(permissions.deny).toContain("Bash(gh pr create *)");
    expect(read(root).permissions.allow).toContain("Bash(gh pr create *)");
  });

  // spec: specfold-permissions#tighter-unattended-level
  it("renders a tighter unattended level only into the unattended file", async () => {
    const root = repo("types: []\npermissions:\n  push: allow\n  unattended:\n    push: ask\n");
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    expect(read(root).permissions.allow).toContain("Bash(git push *)");
    expect(readUnattended(root).permissions.deny).toContain("Bash(git push *)");
    expect(readUnattended(root).permissions.allow).toBeUndefined();
  });

  // spec: specfold-permissions#ask-rendered-as-deny
  it("renders ask as a deny rule", async () => {
    const root = repo("types: []\npermissions:\n  unattended:\n    open-pr: ask\n");
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    const { permissions } = readUnattended(root);
    expect(permissions.deny).toContain("Bash(gh pr create *)");
    expect(permissions.ask ?? []).not.toContain("Bash(gh pr create *)");
  });

  // spec: specfold-permissions#omp-only-without-unattended-rules
  it("writes no unattended rules when omp is the only tool", async () => {
    const root = repo(
      "types: []\nagents:\n  targets: []\ntools: [agents, omp]\npermissions:\n  push: ask\n  unattended:\n    push: deny\n",
    );
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    expect(existsSync(join(root, ".claude"))).toBe(false);
    expect(parse(ompText(root)).bash.patterns).toContainEqual({ match: "git push *", approval: "prompt" });
  });

  // spec: specfold-permissions#team-rule-kept-in-the-unattended-file
  it("keeps a team rule and every other key of the unattended file", async () => {
    const root = repo();
    mkdirSync(join(root, ".claude"));
    writeFileSync(
      join(root, UNATTENDED),
      '{ "model": "opus", "permissions": { "deny": ["Bash(rm -rf:*)"], "defaultMode": "plan" } }\n',
    );
    expect((await run(["permissions", "sync"], root)).code).toBe(0);
    const settings = readUnattended(root);
    expect(settings.model).toBe("opus");
    expect(settings.permissions.defaultMode).toBe("plan");
    expect(settings.permissions.deny[0]).toBe("Bash(rm -rf:*)");
    expect(settings.permissions.deny).toHaveLength(16);
  });

  // spec: specfold-permissions#broken-unattended-file
  it("exits with 2 and writes neither file when the unattended file is broken", async () => {
    const settings = '{ "permissions": {} }\n';
    const root = repo(undefined, settings);
    writeFileSync(join(root, UNATTENDED), "{ not json");
    const result = await run(["permissions", "sync"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(".claude/settings.unattended.json is not valid JSON");
    expect(readFileSync(join(root, ".claude/settings.json"), "utf8")).toBe(settings);
    expect(readFileSync(join(root, UNATTENDED), "utf8")).toBe("{ not json");
  });

  // spec: specfold-permissions#unattended-rules-out-of-date
  it("reports missing unattended rules in check mode without writing", async () => {
    const root = repo();
    await run(["permissions", "sync"], root);
    rmSync(join(root, UNATTENDED));
    const result = await run(["permissions", "sync", "--check"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain(".claude/settings.unattended.json Bash(git push *): none -> deny");
    expect(result.stdout).toContain("permissions sync --check: 15 changes");
    expect(existsSync(join(root, UNATTENDED))).toBe(false);
  });

  // spec: specfold-permissions#unattended-changes-in-json
  it("prints the unattended target and changes as JSON", async () => {
    const root = repo();
    const out = JSON.parse((await run(["permissions", "sync", "--json"], root)).stdout);
    expect(out).toMatchObject({ ok: true, unattended_target: ".claude/settings.unattended.json" });
    expect(out.changes).toContainEqual({
      pattern: "Bash(git push *)",
      from: "none",
      to: "deny",
      target: ".claude/settings.unattended.json",
    });
    expect(existsSync(join(root, UNATTENDED))).toBe(true);
  });
});
