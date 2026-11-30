import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { computeDiff } from "../src/gate/diff.ts";
import { type GateContext, g21, runGate } from "../src/gate/rules.ts";
import { requireConfig } from "../src/repo.ts";
import { commit, demoChange, gateRepo } from "./gate-helpers.ts";

const QUESTIONS = "openspec/changes/demo/questions.md";
const ASSUMPTIONS = "openspec/changes/demo/assumptions.md";

const ctx = (root: string): GateContext => ({
  config: requireConfig(root),
  bundleRoot: join(root, "knowledge"),
  diff: computeDiff(root, "main", false),
  local: true,
  labels: [],
  prBody: undefined,
  openspec: { command: "openspec-not-installed", source: "PATH" },
  pr: undefined,
  now: new Date(),
});

const question = (id: string, answer: string | null) => `## ${id}

\`\`\`yaml
category: runtime-dependency
question: Which mail library?
options: [nodemailer, smtp]
recommendation: nodemailer
owner: user
task: "1.1"
asked_at: 2026-11-30T09:00:00Z
answer: ${answer === null ? "null" : answer}
answered_at: ${answer === null ? "null" : "2026-11-30T10:00:00Z"}
\`\`\`
`;

const assumption = (id: string) => `## ${id}

\`\`\`yaml
category: naming
question: What is the module called?
choice: mail
reason: It sends mail.
task: "1.1"
at: 2026-11-30T09:00:00Z
\`\`\`
`;

describe("gate: G21", () => {
  // spec: specfold-gate#parked-change-warns
  it("warns for a touched change with an open question, without blocking", () => {
    const root = gateRepo();
    commit(root, {
      ...demoChange(),
      [QUESTIONS]: `# Questions\n\n${question("Q1", "smtp")}\n${question("Q2", null)}`,
    });
    const findings = g21(ctx(root));
    expect(findings).toEqual([
      expect.objectContaining({ rule: "G21", effect: "warn", path: QUESTIONS, line: 17 }),
    ]);
    expect(findings[0]?.message).toBe("demo is parked with 1 open question");
    expect(runGate(ctx(root)).filter((f) => f.rule === "G21" && f.effect === "block")).toEqual([]);
  });

  // spec: specfold-gate#malformed-assumption-log-warns
  it("warns with the file and line of a malformed assumption", () => {
    const root = gateRepo();
    const text = `# Assumptions\n\n${assumption("A1")}\n## A2\n\nno block here\n`;
    commit(root, { ...demoChange(), [ASSUMPTIONS]: text });
    const findings = g21(ctx(root));
    expect(findings).toEqual([
      expect.objectContaining({ rule: "G21", effect: "warn", path: ASSUMPTIONS, line: 14 }),
    ]);
    expect(text.split("\n")[13]).toBe("## A2");
    expect(findings[0]?.message).toMatch(/^demo: A2: no yaml block/);
  });

  // spec: specfold-gate#answered-questions-quiet
  it("stays quiet when every question is answered and both logs are well-formed", () => {
    const root = gateRepo();
    commit(root, {
      ...demoChange(),
      [QUESTIONS]: `# Questions\n\n${question("Q1", "smtp")}`,
      [ASSUMPTIONS]: `# Assumptions\n\n${assumption("A1")}`,
    });
    expect(g21(ctx(root))).toEqual([]);
  });
});
