import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { showLines, showPermissions } from "../src/permissions/show.ts";
import { run, tempDir } from "./helpers.ts";

function repo(yaml: string): string {
  const root = tempDir();
  writeFileSync(join(root, "specfold.yaml"), yaml);
  return root;
}

describe("showPermissions", () => {
  it("lists the attended levels and sources in the order of the action table", () => {
    const { actions, problems } = showPermissions({ push: "allow", unattended: { push: "deny" } }, false);
    expect(problems).toEqual([]);
    expect(actions.map((a) => a.action)).toEqual([
      "push",
      "force-push",
      "delete-remote-branch",
      "push-tags",
      "open-pr",
      "merge-pr",
      "close-pr",
    ]);
    expect(actions[0]).toEqual({ action: "push", level: "allow", source: "specfold.yaml" });
    expect(actions[4]).toEqual({ action: "open-pr", level: "ask", source: "default" });
  });

  it("lists the unattended levels and sources", () => {
    const { actions } = showPermissions({ push: "allow", unattended: { push: "ask" } }, true);
    expect(actions[0]).toEqual({ action: "push", level: "ask", source: "specfold.yaml" });
    expect(actions[1]).toEqual({ action: "force-push", level: "deny", source: "default" });
  });

  it("lists no action when permissions is invalid, also for the unattended profile", () => {
    const shown = showPermissions({ push: "sometimes" }, true);
    expect(shown.actions).toEqual([]);
    expect(shown.problems).toEqual([
      { action: "push", message: "'push' has level 'sometimes'; allowed levels: allow, ask, deny" },
    ]);
    expect(showLines(shown)).toEqual([
      "push: 'push' has level 'sometimes'; allowed levels: allow, ask, deny",
    ]);
  });

  it("prints one line per action", () => {
    expect(showLines(showPermissions(undefined, true))).toEqual([
      "push: deny (missing-block)",
      "force-push: deny (missing-block)",
      "delete-remote-branch: deny (missing-block)",
      "push-tags: deny (missing-block)",
      "open-pr: deny (missing-block)",
      "merge-pr: deny (missing-block)",
      "close-pr: deny (missing-block)",
    ]);
  });
});

describe("permissions show: command", () => {
  // spec: specfold-permissions#attended-levels
  it("prints the attended levels and their sources", async () => {
    const root = repo("types: []\npermissions:\n  push: allow\n");
    const result = await run(["permissions", "show"], root);
    expect(result.code).toBe(0);
    const lines = result.stdout.split("\n");
    expect(lines).toContain("push: allow (specfold.yaml)");
    expect(lines).toContain("open-pr: ask (default)");
    expect(existsSync(join(root, ".claude"))).toBe(false);
  });

  // spec: specfold-permissions#unattended-without-a-block
  it("prints deny from missing-block for every action without a block", async () => {
    const result = await run(["permissions", "show", "--unattended"], repo("types: []\n"));
    expect(result.code).toBe(0);
    const lines = result.stdout.trimEnd().split("\n");
    expect(lines).toHaveLength(7);
    for (const line of lines) expect(line).toMatch(/^[a-z-]+: deny \(missing-block\)$/);
  });

  // spec: specfold-permissions#unattended-action-not-set
  it("prints deny from default for an action the block leaves unset", async () => {
    const root = repo("types: []\npermissions:\n  push: allow\n  unattended:\n    push: allow\n");
    const result = await run(["permissions", "show", "--unattended"], root);
    expect(result.code).toBe(0);
    const lines = result.stdout.split("\n");
    expect(lines).toContain("push: allow (specfold.yaml)");
    expect(lines).toContain("open-pr: deny (default)");
  });

  // spec: specfold-permissions#show-with-an-invalid-setting
  it("names the action and the allowed levels and exits with 1 for an invalid setting", async () => {
    const result = await run(["permissions", "show"], repo("types: []\npermissions:\n  push: sometimes\n"));
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("push: 'push' has level 'sometimes'; allowed levels: allow, ask, deny");
  });

  // spec: specfold-permissions#show-as-json
  it("prints the unattended levels as JSON", async () => {
    const result = await run(["permissions", "show", "--unattended", "--json"], repo("types: []\n"));
    expect(result.code).toBe(0);
    const out = JSON.parse(result.stdout);
    expect(out).toMatchObject({ ok: true, unattended: true, problems: [] });
    expect(out.actions).toHaveLength(7);
    expect(out.actions[0]).toEqual({ action: "push", level: "deny", source: "missing-block" });
  });

  it("prints no actions and ok false as JSON for an invalid setting", async () => {
    const root = repo("types: []\npermissions:\n  push: sometimes\n");
    const result = await run(["permissions", "show", "--json"], root);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: false, unattended: false, actions: [] });
  });

  it("exits with 2 for a broken unattended block before printing", async () => {
    const result = await run(["permissions", "show"], repo("types: []\npermissions:\n  unattended: deny\n"));
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("permissions.unattended");
  });

  it("rejects --check and extra arguments", async () => {
    expect((await run(["permissions", "show", "--check"], repo("types: []\n"))).code).toBe(2);
    expect((await run(["permissions", "show", "x"], repo("types: []\n"))).code).toBe(2);
  });
});
