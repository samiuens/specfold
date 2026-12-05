import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readLimit, slots } from "../src/parallel/limit.ts";
import { write } from "./gate-helpers.ts";
import { run, tempDir } from "./helpers.ts";

const read = (root: string, p: string) => readFileSync(join(root, p), "utf8");

const none = () => {
  vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "");
  vi.stubEnv("CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH", "");
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("specfold parallel", () => {
  // spec: specfold-parallel#not-a-number
  it("refuses a limit that is not a positive whole number", async () => {
    const root = tempDir("valid");
    for (const arg of ["many", "0", "2.5"]) {
      const result = await run(["parallel", "set", arg], root);
      expect(result.code).toBe(2);
    }
    expect(existsSync(join(root, ".claude/settings.local.json"))).toBe(false);
    expect(existsSync(join(root, ".specfold/local.yaml"))).toBe(false);
  });

  // spec: specfold-parallel#existing-local-settings
  it("writes the limit to both personal files and keeps their other keys", async () => {
    const root = tempDir("valid");
    write(
      root,
      ".claude/settings.local.json",
      `${JSON.stringify({ permissions: { allow: ["Bash(ls)"] } })}\n`,
    );
    write(root, ".specfold/local.yaml", "# mine\nactors:\n  github_login: someone\n");
    const result = await run(["parallel", "set", "2"], root);
    expect(result).toMatchObject({ code: 0, stderr: "" });
    expect(JSON.parse(read(root, ".claude/settings.local.json"))).toEqual({
      permissions: { allow: ["Bash(ls)"] },
      env: { CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: "2" },
    });
    expect(read(root, ".specfold/local.yaml")).toBe(
      "# mine\nactors:\n  github_login: someone\nparallel:\n  max_subagents: 2\n",
    );
    expect((await run(["parallel", "set", "2"], root)).stdout).toBe("subagent limit: 2, already set\n");
    expect((await run(["parallel", "set", "1"], root)).stdout).toContain("task groups run one after another");
  });

  // spec: specfold-parallel#long-value-kept
  it("keeps a long value on one line when it writes the limit", async () => {
    const root = tempDir("valid");
    const note = `reviewing on a laptop with little memory, so keep the number of parallel agents low ${"z".repeat(16)}`;
    expect(note.length).toBe(100);
    write(root, ".specfold/local.yaml", `note: ${note}\n`);
    await run(["parallel", "set", "4"], root);
    expect(read(root, ".specfold/local.yaml")).toBe(`note: ${note}\nparallel:\n  max_subagents: 4\n`);
  });

  // spec: specfold-parallel#from-local-settings
  it("shows the limit with its source, the environment first", async () => {
    const root = tempDir("valid");
    vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "");
    expect((await run(["parallel", "show"], root)).stdout).toContain(
      "subagent limit: not set, so the tool's default applies (Claude Code: 20)\n",
    );
    write(root, ".specfold/local.yaml", "parallel:\n  max_subagents: 4\n");
    expect(readLimit(root)).toEqual({ value: 4, source: ".specfold/local.yaml" });
    write(
      root,
      ".claude/settings.local.json",
      '{ "env": { "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "2" } }\n',
    );
    write(root, ".specfold/local.yaml", "parallel:\n  max_subagents: 4\n  max_changes: 3\n");
    const shown = (await run(["parallel", "show"], root)).stdout;
    expect(shown).toContain("subagent limit: 2 (from .claude/settings.local.json)\n");
    expect(shown).toContain("change limit: 3 (from .specfold/local.yaml)\n");
    vi.stubEnv("CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS", "6");
    expect(readLimit(root)).toEqual({
      value: 6,
      source: "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS in the environment",
    });
  });

  // spec: specfold-parallel#set-without-a-value
  it("refuses set without a value", async () => {
    const root = tempDir("valid");
    expect((await run(["parallel", "set"], root)).code).toBe(2);
    expect(existsSync(join(root, ".specfold/local.yaml"))).toBe(false);
  });

  // spec: specfold-parallel#change-limit-not-a-number
  it("refuses a change limit that is not a positive whole number", async () => {
    const root = tempDir("valid");
    for (const arg of ["0", "many"])
      expect((await run(["parallel", "set", "--changes", arg], root)).code).toBe(2);
    expect(existsSync(join(root, ".specfold/local.yaml"))).toBe(false);
  });

  // spec: specfold-parallel#both-limits-set
  it("writes both limits in one call", async () => {
    const root = tempDir("valid");
    const result = await run(["parallel", "set", "6", "--changes", "2"], root);
    expect(result.code).toBe(0);
    expect(read(root, ".specfold/local.yaml")).toBe("parallel:\n  max_subagents: 6\n  max_changes: 2\n");
    expect(JSON.parse(read(root, ".claude/settings.local.json")).env).toEqual({
      CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS: "6",
    });
  });

  // spec: specfold-parallel#change-limit-written
  it("writes only the change limit", async () => {
    const root = tempDir("valid");
    write(root, ".specfold/local.yaml", "parallel:\n  max_subagents: 6\n");
    expect((await run(["parallel", "set", "--changes", "2"], root)).code).toBe(0);
    expect(read(root, ".specfold/local.yaml")).toBe("parallel:\n  max_subagents: 6\n  max_changes: 2\n");
    expect(existsSync(join(root, ".claude/settings.local.json"))).toBe(false);
  });

  // spec: specfold-parallel#default-change-limit
  it("defaults the change limit to 1", async () => {
    none();
    const root = tempDir("valid");
    const out = JSON.parse((await run(["parallel", "show", "--json"], root)).stdout);
    expect(out.maxChanges).toEqual({ value: 1, source: "default" });
  });

  // spec: specfold-parallel#invalid-change-limit-falls-back-to-1
  it("falls back to 1 for an invalid change limit", async () => {
    none();
    const root = tempDir("valid");
    write(root, ".specfold/local.yaml", "parallel:\n  max_changes: many\n");
    const result = await run(["parallel", "show", "--json"], root);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout).maxChanges).toEqual({ value: 1, source: "default" });
  });

  // spec: specfold-parallel#depth-from-project-settings
  it("reads the spawn depth from the project settings", async () => {
    none();
    const root = tempDir("valid");
    write(root, ".claude/settings.json", '{ "env": { "CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH": "2" } }\n');
    expect((await run(["parallel", "show"], root)).stdout).toContain(
      "spawn depth: 2 (from .claude/settings.json)\n",
    );
  });

  // spec: specfold-parallel#three-slots
  it("prints slots and load", async () => {
    none();
    const root = tempDir("valid");
    write(root, ".specfold/local.yaml", "parallel:\n  max_subagents: 20\n  max_changes: 3\n");
    const out = (await run(["parallel", "show"], root)).stdout;
    expect(out).toContain("slots: 3, 5 implementers per change runner\n");
    expect(out).toContain("load: 15 implementers at once\n");
  });

  // spec: specfold-parallel#slots-capped-by-the-limit
  it("caps the slots by the limit", () => {
    expect(slots(4, 5)).toEqual({ slots: 2, implementersPerRunner: 1, load: 2 });
  });

  // spec: specfold-parallel#limit-too-low-for-change-runners
  it("says change runners need a limit of 2", async () => {
    none();
    const root = tempDir("valid");
    write(root, ".specfold/local.yaml", "parallel:\n  max_subagents: 1\n");
    expect((await run(["parallel", "show"], root)).stdout).toContain(
      "slots: 0, 0 implementers per change runner (change runners need a subagent limit of at least 2)\n",
    );
  });

  // spec: specfold-parallel#show-as-json
  it("shows everything as JSON", async () => {
    none();
    const root = tempDir("valid");
    write(
      root,
      ".claude/settings.local.json",
      '{ "env": { "CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS": "8" } }\n',
    );
    write(root, ".specfold/local.yaml", "parallel:\n  max_changes: 2\n");
    expect(JSON.parse((await run(["parallel", "show", "--json"], root)).stdout)).toMatchObject({
      ok: true,
      value: 8,
      maxChanges: { value: 2, source: ".specfold/local.yaml" },
      spawnDepth: { value: 3, source: "Claude Code default" },
      slots: 2,
      implementersPerRunner: 3,
      load: 6,
    });
  });
});
