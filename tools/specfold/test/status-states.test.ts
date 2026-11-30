import { describe, expect, it } from "vitest";
import { requireConfig } from "../src/repo.ts";
import { changeRows } from "../src/tasks/states.ts";
import { commit, gateRepo, git, linkOpenspec, readyChange } from "./gate-helpers.ts";
import { run } from "./helpers.ts";

const MARK = "x-ready: { by: human:alice, at: 2026-11-30T09:00:00+01:00 }\n";

/**
 * The files of the ready `demo` change under another name, with `extraMeta` appended to its
 * `.openspec.yaml` and `deps` as its `x-depends-on`.
 */
function changeAs(name: string, extraMeta = "", deps: string[] = []): Record<string, string> {
  const meta = (content: string) =>
    content.replace("x-depends-on: []\n", `x-depends-on: [${deps.join(", ")}]\n`) + extraMeta;
  const files = Object.entries(readyChange()).map(([rel, content]) =>
    rel.startsWith("openspec/changes/demo/")
      ? [rel.replace("/demo/", `/${name}/`), rel.endsWith(".openspec.yaml") ? meta(content) : content]
      : [rel, content],
  );
  return Object.fromEntries(files);
}

/** A repository with the kit's OpenSpec whose changes are built by `files` from the sha of `main`. */
function repo(files: (base: string) => Record<string, string>): string {
  const root = gateRepo();
  linkOpenspec(root);
  commit(root, files(git(root, "rev-parse", "main").trim()), "plan");
  return root;
}

/** Commits `files` on `main` as a merge would bring them and points `origin/main` at it. */
function merge(root: string, files: Record<string, string>): void {
  git(root, "checkout", "-q", "main");
  commit(root, files, "merged");
  git(root, "update-ref", "refs/remotes/origin/main", "main");
  git(root, "checkout", "-q", "work");
}

const tick = (text: string, ids: string[]) =>
  ids.reduce((t, id) => t.replace(`- [ ] ${id} `, `- [x] ${id} `), text);

/** One `questions.md` section, answered with `answer` when given. */
function question(id: string, answer?: string): string {
  return [
    `## ${id}`,
    "",
    "```yaml",
    "category: naming",
    "question: Which name?",
    "options: [foo, bar]",
    "recommendation: foo",
    "owner: user",
    'task: "1.1"',
    "asked_at: 2026-11-30T09:00:00+01:00",
    `answer: ${answer ?? "null"}`,
    `answered_at: ${answer ? "2026-11-30T10:00:00+01:00" : "null"}`,
    "```",
    "",
  ].join("\n");
}

const questionsFile = (sections: string[]) => `# Questions\n\n${sections.join("\n")}`;

interface StatusJson {
  changes: { change: string; state: string; readyFails: string[] }[];
}

describe("status: change states", () => {
  // spec: specfold-tasks#states-per-change
  // spec: specfold-queue#low-hint-in-status
  it("gives each active change its state", async () => {
    const root = repo((base) => {
      const a = changeAs("a");
      a["openspec/changes/a/tasks.md"] = tick(a["openspec/changes/a/tasks.md"] as string, ["1.1"]).replace(
        "- [ ] 3.1 Write the capability card\n  - Done when: `specfold validate` exits 0\n",
        "- [ ] 3.1 Write the capability card\n  - Done when: `specfold validate` exits 0\n- [x] 3.2 Link it\n  - Done when: `specfold validate` exits 0\n",
      );
      const b = changeAs("b");
      delete b["openspec/changes/b/tasks.md"];
      return { ...a, ...b, ...changeAs("c", `x-base: ${base}\n${MARK}`) };
    });
    const result = await run(["status", "--json"], root);
    expect(result.code).toBe(0);
    const out = JSON.parse(result.stdout) as StatusJson;
    expect(out.changes.map((c) => [c.change, c.state, c.readyFails])).toEqual([
      ["a", "in-progress", []],
      ["b", "planning", []],
      ["c", "ready", []],
    ]);
    expect(out.changes[0]).toMatchObject({ done: 2, total: 4 });
    const text = await run(["status"], root);
    expect(text).toMatchObject({
      code: 0,
      stdout: [
        "a  in-progress  2/4  next: 2.1 Mail the receipt",
        "b  planning     no tasks.md",
        "c  ready        0/3  next: 1.1 Add guest payment",
        "hint: 1 ready, below queue.low 2: plan more changes",
        "",
      ].join("\n"),
    });
  });

  // spec: specfold-queue#no-hint-between-the-marks
  it("prints no hint between the water marks", async () => {
    const root = repo((base) => ({
      ...changeAs("a", `x-base: ${base}\n${MARK}`),
      ...changeAs("b", `x-base: ${base}\n${MARK}`),
      ...changeAs("c", `x-base: ${base}\n${MARK}`),
    }));
    const text = await run(["status"], root);
    expect(text.code).toBe(0);
    expect(text.stdout.split("\n").filter((l) => l.startsWith("hint:"))).toEqual([]);
    const out = JSON.parse((await run(["status", "--json"], root)).stdout);
    expect(out.queue).toEqual({ ready: 3, low: 2, high: 8, hint: null });
  });

  it("shows a change with every task ticked as done", async () => {
    const root = repo(() => {
      const d = changeAs("d");
      d["openspec/changes/d/tasks.md"] = tick(d["openspec/changes/d/tasks.md"] as string, [
        "1.1",
        "2.1",
        "3.1",
      ]);
      return d;
    });
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes.map((c) => c.state)).toEqual(["done"]);
  });

  // spec: specfold-tasks#marked-change-that-fails
  it("shows a marked change that fails the ready check as planning with the failing rules", async () => {
    const root = gateRepo();
    linkOpenspec(root);
    git(root, "checkout", "-q", "-b", "elsewhere", "main");
    commit(root, { "src/other.ts": "export const other = 1;\n" }, "elsewhere");
    const base = git(root, "rev-parse", "HEAD").trim();
    git(root, "checkout", "-q", "work");
    commit(root, changeAs("c", `x-base: ${base}\n${MARK}`), "plan");

    const result = await run(["status"], root);
    expect(result.stdout).toBe(
      "c  planning  0/3  next: 1.1 Add guest payment  ready marker fails: R4\nhint: 0 ready, below queue.low 2: plan more changes\n",
    );
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "c", state: "planning", readyFails: ["R4"] }),
    ]);
  });

  // spec: specfold-tasks#parked-before-in-progress
  it("gives a change with an open question the state parked ahead of in-progress", async () => {
    const root = repo(() => {
      const a = changeAs("a");
      a["openspec/changes/a/tasks.md"] = tick(a["openspec/changes/a/tasks.md"] as string, ["1.1"]).replace(
        "- [ ] 3.1 Write the capability card\n  - Done when: `specfold validate` exits 0\n",
        "- [ ] 3.1 Write the capability card\n  - Done when: `specfold validate` exits 0\n- [x] 3.2 Link it\n  - Done when: `specfold validate` exits 0\n",
      );
      a["openspec/changes/a/questions.md"] = questionsFile([question("Q1")]);
      return a;
    });
    const result = await run(["status", "--json"], root);
    expect(result.code).toBe(0);
    const out = JSON.parse(result.stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "a", state: "parked", done: 2, total: 4, readyFails: [] }),
    ]);
  });

  it("does not run the ready check of a parked change", async () => {
    const root = repo(() => ({
      ...changeAs("c", `x-base: 0000000000000000000000000000000000000000\n${MARK}`),
      "openspec/changes/c/questions.md": questionsFile([question("Q1")]),
    }));
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([expect.objectContaining({ change: "c", state: "parked", readyFails: [] })]);
    expect((await run(["status", "--ready"], root)).stdout).toBe(
      "no ready changes\nhint: 0 ready, below queue.low 2: plan more changes\n",
    );
  });

  it("does not park a change whose questions are all answered", async () => {
    const root = repo(() => ({
      ...changeAs("p"),
      "openspec/changes/p/questions.md": questionsFile([question("Q1", "yes")]),
    }));
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes.map((c) => c.state)).toEqual(["planning"]);
  });

  // spec: specfold-tasks#parked-change-with-two-questions
  it("shows the number of open questions of a parked change", async () => {
    const root = repo((base) => ({
      ...changeAs("a", `x-base: ${base}\n${MARK}`),
      "openspec/changes/a/questions.md": questionsFile([
        question("Q1"),
        question("Q2", "foo"),
        question("Q3"),
      ]),
    }));
    const text = await run(["status"], root);
    expect(text).toMatchObject({
      code: 0,
      stdout:
        "a  parked  0/3  next: 1.1 Add guest payment  2 open questions\nhint: 0 ready, below queue.low 2: plan more changes\n",
    });
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "a", state: "parked", openQuestions: 2 }),
    ]);
  });

  // spec: specfold-tasks#malformed-questions-file
  it("notes a malformed questions.md of a parked change", async () => {
    const root = repo(() => ({
      ...changeAs("a"),
      "openspec/changes/a/questions.md": questionsFile(["## Q1\n\nno block here\n"]),
    }));
    const text = await run(["status"], root);
    expect(text.stdout).toBe(
      "a  parked  0/3  next: 1.1 Add guest payment  questions.md malformed\nhint: 0 ready, below queue.low 2: plan more changes\n",
    );
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "a", state: "parked", openQuestions: null }),
    ]);
  });

  it("gives no openQuestions to a change that is not parked", async () => {
    const root = repo(() => changeAs("p"));
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes[0]).not.toHaveProperty("openQuestions");
    expect((await run(["status"], root)).stdout).not.toContain("open question");
  });

  // spec: specfold-tasks#stale-plan-needs-refresh
  it("shows a marked change whose group's file changed on origin/main since x-base as needs-refresh", async () => {
    const root = repo((base) => changeAs("c", `x-base: ${base}\n${MARK}`));
    merge(root, { "src/checkout/pay.ts": "export const pay = 1;\n" });

    const result = await run(["status"], root);
    expect(result).toMatchObject({
      code: 0,
      stdout:
        "c  needs-refresh  0/3  next: 1.1 Add guest payment  ready marker fails: R7\nhint: 0 ready, below queue.low 2: plan more changes\n",
    });
    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "c", state: "needs-refresh", readyFails: ["R7"] }),
    ]);
    expect((await run(["status", "--ready"], root)).stdout).toBe(
      "no ready changes\nhint: 0 ready, below queue.low 2: plan more changes\n",
    );
  });

  it("lists the R7 paths of a needs-refresh row in refreshPaths and none for every other row", () => {
    const root = repo((base) => {
      const a = changeAs("a");
      a["openspec/changes/a/tasks.md"] = tick(a["openspec/changes/a/tasks.md"] as string, ["1.1"]);
      return { ...a, ...changeAs("c", `x-base: ${base}\n${MARK}`), ...changeAs("p") };
    });
    merge(root, {
      "src/mail/send.ts": "export const send = 1;\n",
      "src/checkout/pay.ts": "export const pay = 1;\n",
    });
    merge(root, { "src/checkout/pay.ts": "export const pay = 2;\n" });

    expect(changeRows(requireConfig(root), root).map((r) => [r.change, r.state, r.refreshPaths])).toEqual([
      ["a", "in-progress", []],
      ["c", "needs-refresh", ["src/checkout/pay.ts", "src/mail/send.ts"]],
      ["p", "planning", []],
    ]);
  });

  it("gives needs-refresh ahead of planning and lists every failing rule", async () => {
    const root = repo((base) => {
      const c = changeAs("c", `x-base: ${base}\n${MARK}`);
      c["openspec/changes/c/tasks.md"] = (c["openspec/changes/c/tasks.md"] as string).replace(
        "`specfold validate` exits 0",
        "specfold validate exits 0",
      );
      return c;
    });
    merge(root, { "src/checkout/pay.ts": "export const pay = 1;\n" });

    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "c", state: "needs-refresh", readyFails: ["R2", "R7"] }),
    ]);
  });

  // spec: specfold-tasks#parked-before-needs-refresh
  it("gives a stale change with an open question the state parked ahead of needs-refresh", async () => {
    const root = repo((base) => ({
      ...changeAs("c", `x-base: ${base}\n${MARK}`),
      "openspec/changes/c/questions.md": questionsFile([question("Q1")]),
    }));
    merge(root, { "src/checkout/pay.ts": "export const pay = 1;\n" });

    const out = JSON.parse((await run(["status", "--json"], root)).stdout) as StatusJson;
    expect(out.changes).toEqual([
      expect.objectContaining({ change: "c", state: "parked", readyFails: [], openQuestions: 1 }),
    ]);
  });
});

describe("status --ready", () => {
  // spec: specfold-tasks#ready-with-a-change
  it("is a usage error together with a change", async () => {
    const root = gateRepo();
    const result = await run(["status", "my-change", "--ready"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--ready");
  });

  // spec: specfold-tasks#dependencies-first
  it("lists ready changes after the listed changes they depend on", async () => {
    const root = repo((base) => ({
      ...changeAs("a-first", `x-base: ${base}\n${MARK}`, ["b-second", "c-old"]),
      ...changeAs("b-second", `x-base: ${base}\n${MARK}`),
      ...changeAs("c-planned"),
      "openspec/changes/archive/2026-11-01-c-old/.openspec.yaml": "schema: specfold\n",
    }));
    const result = await run(["status", "--ready"], root);
    expect(result).toMatchObject({ code: 0, stdout: "b-second\na-first   after b-second\n" });
    const out = JSON.parse((await run(["status", "--ready", "--json"], root)).stdout);
    expect(out).toEqual({
      changes: [
        { change: "b-second", dependsOn: [] },
        { change: "a-first", dependsOn: ["b-second"] },
      ],
      queue: { ready: 2, low: 2, high: 8, hint: null },
      planCritic: true,
    });
  });

  // spec: specfold-queue#queue-in-status-json
  it("adds the queue summary to its JSON", async () => {
    const root = gateRepo({
      "specfold.yaml":
        "types: [Term, Decision, Reference, Capability]\nsource_globs: ['src/**']\nqueue:\n  low: 0\n  high: 1\n",
    });
    linkOpenspec(root);
    commit(root, changeAs("r", `x-base: ${git(root, "rev-parse", "main").trim()}\n${MARK}`), "plan");
    const out = JSON.parse((await run(["status", "--ready", "--json"], root)).stdout);
    expect(out).toEqual({
      changes: [{ change: "r", dependsOn: [] }],
      queue: { ready: 1, low: 0, high: 1, hint: "high" },
      planCritic: true,
    });
  });

  // spec: specfold-queue#empty-ready-list-with-hint
  it("says so when no change is ready", async () => {
    const root = repo(() => changeAs("c-planned"));
    expect(await run(["status", "--ready"], root)).toMatchObject({
      code: 0,
      stdout: "no ready changes\nhint: 0 ready, below queue.low 2: plan more changes\n",
    });
    expect(JSON.parse((await run(["status", "--ready", "--json"], root)).stdout)).toEqual({
      changes: [],
      queue: { ready: 0, low: 2, high: 8, hint: "low" },
      planCritic: true,
    });
  });
});

describe("status: plan critic setting", () => {
  const BASE = "types: [Term, Decision, Reference, Capability]\nsource_globs: ['src/**']\n";

  /** A repository with the kit's OpenSpec, one planned change and `extra` appended to `specfold.yaml`. */
  function settingRepo(extra: string): string {
    const root = gateRepo({ "specfold.yaml": BASE + extra });
    linkOpenspec(root);
    commit(root, changeAs("c-planned"), "plan");
    return root;
  }

  const json = async (args: string[], root: string) =>
    JSON.parse((await run(args, root)).stdout) as { planCritic: unknown };

  // spec: specfold-plan-critic#no-plan-critic-key
  it("is true without a plan_critic key", async () => {
    const out = await json(["status", "--ready", "--json"], settingRepo(""));
    expect(out.planCritic).toBe(true);
  });

  // spec: specfold-plan-critic#empty-plan-critic-value
  it("is true for a plan_critic line with no value", async () => {
    const out = await json(["status", "--ready", "--json"], settingRepo("plan_critic:\n"));
    expect(out.planCritic).toBe(true);
  });

  // spec: specfold-plan-critic#critic-switched-off
  it("is false when plan_critic is false", async () => {
    const root = settingRepo("plan_critic: false\n");
    expect((await json(["status", "--json"], root)).planCritic).toBe(false);
    expect((await json(["status", "--ready", "--json"], root)).planCritic).toBe(false);
  });

  // spec: specfold-plan-critic#setting-in-the-ready-list
  it("sits next to the queue in an empty ready list", async () => {
    const out = await json(["status", "--ready", "--json"], settingRepo(""));
    expect(out).toEqual({
      changes: [],
      queue: { ready: 0, low: 2, high: 8, hint: "low" },
      planCritic: true,
    });
  });

  // spec: specfold-plan-critic#setting-not-in-the-text-output
  it("is left out of the text output", async () => {
    const root = settingRepo("plan_critic: false\n");
    for (const args of [["status"], ["status", "--ready"], ["status", "c-planned"]]) {
      const result = await run(args, root);
      expect(result.code).toBe(0);
      expect(result.stdout.split("\n").filter((l) => /plan_?critic/i.test(l))).toEqual([]);
    }
  });
});
