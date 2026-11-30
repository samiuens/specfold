import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTING } from "../src/autonomy/frame.ts";
import { EnvError } from "../src/errors.ts";
import { DEFAULT_TEST_GLOBS, findRepoRoot, requireConfig } from "../src/repo.ts";
import { run, tempDir } from "./helpers.ts";

describe("repo", () => {
  it("finds specfold.yaml in a parent directory", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: [Decision]\n");
    mkdirSync(join(root, "a", "b"), { recursive: true });
    expect(findRepoRoot(join(root, "a", "b"))).toBe(root);
  });

  it("reads types, source globs, gate and folders", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      "types: [Decision, Reference]\nsource_globs: ['src/**']\ngate:\n  block_on_broken_links: false\nfolders:\n  decisions: { title: Decisions, description: Why }\n",
    );
    expect(requireConfig(root)).toEqual({
      root,
      profile: "full",
      tools: ["agents", "claude"],
      types: ["Decision", "Reference"],
      sourceGlobs: ["src/**"],
      blockOnBrokenLinks: false,
      folders: { decisions: { title: "Decisions", description: "Why" } },
      agentPrefix: "",
      requires: {},
      tasks: { maxFilesPerTask: 5, maxTasksPerGroup: 8 },
      agentTargets: [".claude/skills"],
      unverifiedAfterDays: 30,
      backlogUntouchedDays: 180,
      gate: {
        requireChangeForSourceChanges: true,
        escapeLabel: "no-spec",
        blockOnStaleTouched: true,
        blockOnDrift: false,
      },
      hooksExtra: {},
      traceTestGlobs: DEFAULT_TEST_GLOBS,
      statsBudget: { agentsMd: 2000, total: 4000, skillDescription: 60 },
      kitVersion: "",
      channel: "stable",
      source: undefined,
      upgradeCommitMessage: "chore: upgrade Specfold to v{version}",
      upgradeReminder: true,
      autonomy: DEFAULT_SETTING,
      refreshIgnore: [],
      queue: { low: 2, high: 8 },
      planCritic: true,
    });
  });

  it("reads the gate settings", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      "types: []\ngate:\n  require_change_for_source_changes: false\n  escape_label: skip-spec\n  block_on_stale_touched: false\n  block_on_drift: true\n",
    );
    expect(requireConfig(root).gate).toEqual({
      requireChangeForSourceChanges: false,
      escapeLabel: "skip-spec",
      blockOnStaleTouched: false,
      blockOnDrift: true,
    });
  });

  it("reads hooks.extra and rejects malformed entries", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      'types: []\nhooks:\n  extra:\n    commit-msg:\n      - check "$1"\n',
    );
    expect(requireConfig(root).hooksExtra).toEqual({ "commit-msg": ['check "$1"'] });
    writeFileSync(join(root, "specfold.yaml"), "types: []\nhooks:\n  extra:\n    commit-msg: check\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
    writeFileSync(join(root, "specfold.yaml"), "types: []\nhooks:\n  extra:\n    'pre commit': [x]\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
  });

  it("defaults block_on_broken_links to true", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: []\n");
    expect(requireConfig(root).blockOnBrokenLinks).toBe(true);
  });

  it("fails with an environment error without specfold.yaml", () => {
    expect(() => requireConfig(tempDir())).toThrow(EnvError);
  });

  it("fails with an environment error on invalid YAML", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: [a\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
  });

  it("fails with an environment error when types is not a list", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: Decision\n");
    expect(() => requireConfig(root)).toThrow(/'types' must be a list/);
  });

  it("reads the task size limits", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      "tasks:\n  max_files_per_task: 3\n  max_tasks_per_group: 12\n",
    );
    expect(requireConfig(root).tasks).toEqual({ maxFilesPerTask: 3, maxTasksPerGroup: 12 });
  });

  it("fails with an environment error on a non-positive task limit", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "tasks:\n  max_files_per_task: 0\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
  });

  it("reads the agent skill targets", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      "agents:\n  targets: [.claude/skills, .config/tool/skills/]\n",
    );
    expect(requireConfig(root).agentTargets).toEqual([".claude/skills", ".config/tool/skills"]);
  });

  it("fails with an environment error on a target outside the repository", () => {
    const root = tempDir();
    for (const target of ["../skills", "/tmp/skills", "a/../../b"]) {
      writeFileSync(join(root, "specfold.yaml"), `agents:\n  targets: ['${target}']\n`);
      expect(() => requireConfig(root), target).toThrow(EnvError);
    }
  });

  it("reads the audit age limit for unverified concepts", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "audit:\n  unverified_after_days: 90\n");
    expect(requireConfig(root).unverifiedAfterDays).toBe(90);
  });

  it("reads the audit age limit for open backlog items", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: []\n");
    expect(requireConfig(root).backlogUntouchedDays).toBe(180);
    writeFileSync(join(root, "specfold.yaml"), "audit:\n  backlog_untouched_days: 60\n");
    expect(requireConfig(root).backlogUntouchedDays).toBe(60);
  });

  it("reads the test globs for trace, with defaults", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: []\n");
    expect(requireConfig(root).traceTestGlobs).toContain("**/*_test.*");
    writeFileSync(join(root, "specfold.yaml"), "trace:\n  test_globs: ['test/**/*.test.ts']\n");
    expect(requireConfig(root).traceTestGlobs).toEqual(["test/**/*.test.ts"]);
    writeFileSync(join(root, "specfold.yaml"), "trace:\n  test_globs: test\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
  });

  it("reads the upgrade settings with their defaults", () => {
    const root = tempDir();
    writeFileSync(
      join(root, "specfold.yaml"),
      "kit_version: 0.1.0-rc.1\nchannel: next\nsource:\n  github: acme/kit\n  path: ../mirror\nupgrade:\n  commit_message: 'chore(kit): upgrade to v{version}'\n",
    );
    expect(requireConfig(root)).toMatchObject({
      kitVersion: "0.1.0-rc.1",
      channel: "next",
      source: { path: "../mirror" },
      upgradeCommitMessage: "chore(kit): upgrade to v{version}",
      upgradeReminder: true,
    });
    writeFileSync(join(root, "specfold.yaml"), "upgrade:\n  reminder: false\n");
    expect(requireConfig(root).upgradeReminder).toBe(false);
    writeFileSync(
      join(root, "specfold.yaml"),
      "source:\n  url: https://mirror.example/kit\n  github: acme/kit\n",
    );
    expect(requireConfig(root).source).toEqual({ url: "https://mirror.example/kit" });
    writeFileSync(join(root, "specfold.yaml"), "source:\n  github: acme/kit\n");
    expect(requireConfig(root).source).toEqual({ github: "acme/kit" });
  });

  it("fails with an environment error on a bad channel or source", () => {
    const root = tempDir();
    for (const bad of [
      "channel: beta\n",
      "source:\n  url: http://mirror.example\n",
      "source:\n  github: acme\n",
    ]) {
      writeFileSync(join(root, "specfold.yaml"), bad);
      expect(() => requireConfig(root)).toThrow(EnvError);
    }
  });

  it("reads the refresh ignore list", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "refresh:\n  ignore: [docs/commands.md, 'scripts/*.mjs']\n");
    expect(requireConfig(root).refreshIgnore).toEqual(["docs/commands.md", "scripts/*.mjs"]);
  });

  // spec: specfold-change-check#ignore-list-that-is-not-a-list
  it("ignore list that is not a list: change check exits with 2 naming refresh.ignore", async () => {
    const root = tempDir();
    mkdirSync(join(root, "knowledge"));
    mkdirSync(join(root, "openspec", "changes", "demo"), { recursive: true });
    writeFileSync(join(root, "specfold.yaml"), "types: []\nrefresh:\n  ignore: docs/commands.md\n");
    const result = await run(["change", "check", "demo"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("'refresh.ignore' must be a list of strings");
  });

  it("reads the queue water marks, with defaults for a missing or null block or key", () => {
    const root = tempDir();
    for (const [yaml, queue] of [
      ["types: []\n", { low: 2, high: 8 }],
      ["types: []\nqueue:\n", { low: 2, high: 8 }],
      ["types: []\nqueue: null\n", { low: 2, high: 8 }],
      ["types: []\nqueue:\n  low: 0\n", { low: 0, high: 8 }],
      ["types: []\nqueue:\n  high: 3\n  other: x\n", { low: 2, high: 3 }],
      ["types: []\nqueue:\n  low: 4\n  high: 4\n", { low: 4, high: 4 }],
    ] as const) {
      writeFileSync(join(root, "specfold.yaml"), yaml);
      expect(requireConfig(root).queue, yaml).toEqual(queue);
    }
  });

  it("reports the first queue error: low before high, both before their order", () => {
    const root = tempDir();
    for (const [yaml, message] of [
      [
        "queue:\n  low: two\n  high: -1\n",
        `specfold.yaml: 'queue.low' must be a non-negative integer, not "two"`,
      ],
      ["queue:\n  low: 1.5\n", "specfold.yaml: 'queue.low' must be a non-negative integer, not 1.5"],
      [
        "queue:\n  low: 9\n  high: -1\n",
        "specfold.yaml: 'queue.high' must be a non-negative integer, not -1",
      ],
      ["queue: [1, 2]\n", "specfold.yaml: 'queue' must be a mapping with low and high"],
    ] as const) {
      writeFileSync(join(root, "specfold.yaml"), `types: []\n${yaml}`);
      expect(() => requireConfig(root), yaml).toThrow(new EnvError(message));
    }
  });

  describe("queue setting errors in specfold status", () => {
    const status = async (queue: string) => {
      const root = tempDir();
      mkdirSync(join(root, "knowledge"));
      writeFileSync(join(root, "specfold.yaml"), `types: []\n${queue}`);
      return run(["status"], root);
    };

    // spec: specfold-queue#low-above-high
    it("low above high: exits with 2 naming both keys and values", async () => {
      const result = await status("queue:\n  low: 5\n  high: 3\n");
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("'queue.low' (5) must be at most 'queue.high' (3)");
    });

    // spec: specfold-queue#low-above-the-default-high
    it("low above the default high: exits with 2 naming the default high", async () => {
      const result = await status("queue:\n  low: 10\n");
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("'queue.low' (10) must be at most 'queue.high' (8)");
    });

    // spec: specfold-queue#negative-water-mark
    it("negative water mark: exits with 2 naming the key and the value", async () => {
      const result = await status("queue:\n  high: -1\n");
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("'queue.high' must be a non-negative integer, not -1");
    });

    // spec: specfold-queue#queue-that-is-not-a-mapping
    it("queue that is not a mapping: exits with 2 naming queue", async () => {
      const result = await status("queue: 4\n");
      expect(result.code).toBe(2);
      expect(result.stderr).toContain("'queue' must be a mapping with low and high");
    });
  });

  it("reads the plan critic setting, true for a missing key or a bare plan_critic line", () => {
    const root = tempDir();
    for (const [yaml, planCritic] of [
      ["types: []\n", true],
      ["types: []\nplan_critic:\n", true],
      ["types: []\nplan_critic: true\n", true],
      ["types: []\nplan_critic: false\n", false],
    ] as const) {
      writeFileSync(join(root, "specfold.yaml"), yaml);
      expect(requireConfig(root).planCritic, yaml).toBe(planCritic);
    }
  });

  it("rejects a plan critic value that is not a boolean, naming the value", () => {
    const root = tempDir();
    for (const [yaml, value] of [
      ['plan_critic: "false"\n', '"false"'],
      ["plan_critic: 1\n", "1"],
      ["plan_critic: yes\n", '"yes"'],
    ] as const) {
      writeFileSync(join(root, "specfold.yaml"), `types: []\n${yaml}`);
      expect(() => requireConfig(root), yaml).toThrow(
        new EnvError(`specfold.yaml: 'plan_critic' must be true or false, not ${value}`),
      );
    }
  });

  // spec: specfold-plan-critic#plan-critic-value-that-is-not-a-boolean
  it("plan critic value that is not a boolean: specfold status exits with 2 naming the key and value", async () => {
    const root = tempDir();
    mkdirSync(join(root, "knowledge"));
    writeFileSync(join(root, "specfold.yaml"), 'types: []\nplan_critic: "false"\n');
    const result = await run(["status"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(`'plan_critic' must be true or false, not "false"`);
  });

  // spec: specfold-tools#omp-listed
  it("omp listed: reads the tools setting", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: []\ntools: [agents, claude, omp]\n");
    const { tools } = requireConfig(root);
    expect(tools).toEqual(["agents", "claude", "omp"]);
    expect(tools.includes("claude") && tools.includes("omp")).toBe(true);
  });

  // spec: specfold-tools#unknown-tool
  it("unknown tool: validate fails with an environment error", async () => {
    const root = tempDir();
    mkdirSync(join(root, "knowledge"));
    writeFileSync(join(root, "specfold.yaml"), "types: []\ntools: [agents, cursor]\n");
    const result = await run(["validate"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("'tools'");
    expect(result.stderr).toContain("cursor");
    expect(result.stderr).toContain("allowed entries: agents, claude, omp");
    writeFileSync(join(root, "specfold.yaml"), "types: []\ntools: [claude, omp]\n");
    expect(() => requireConfig(root)).toThrow(/'tools' does not list 'agents'; allowed entries/);
    writeFileSync(join(root, "specfold.yaml"), "types: []\ntools: omp\n");
    expect(() => requireConfig(root)).toThrow(EnvError);
  });

  // spec: specfold-tools#repository-from-an-earlier-release
  it("repository from an earlier release: derives the tools from agents.targets", () => {
    const root = tempDir();
    writeFileSync(join(root, "specfold.yaml"), "types: []\n");
    const { tools } = requireConfig(root);
    expect(tools).toEqual(["agents", "claude"]);
    expect(tools).not.toContain("omp");
    writeFileSync(
      join(root, "specfold.yaml"),
      "agents:\n  targets: [.claude/skills/, .config/tool/skills]\n",
    );
    expect(requireConfig(root).tools).toEqual(["agents", "claude"]);
    writeFileSync(join(root, "specfold.yaml"), "agents:\n  targets: [.config/tool/skills]\n");
    expect(requireConfig(root).tools).toEqual(["agents"]);
  });
});
