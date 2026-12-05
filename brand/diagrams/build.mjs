// Builds the README diagrams in the brand's diagram style as light and dark SVGs.
// Run: node brand/diagrams/build.mjs. Style rules: brand/README.md, section Diagrams.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const THEMES = {
  light: { bg: "#F6F3EC", fg: "#1C1B19", on: "#F6F3EC", line: "#5E5A52", acc: "#C2410C", onAcc: "#FFFFFF" },
  dark: { bg: "#151412", fg: "#EDE8DC", on: "#151412", line: "#A39D90", acc: "#F08A5D", onAcc: "#1C1B19" },
};
const SANS = "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Centered name plus up to two detail lines inside a box.
function labels(c, cx, top, h, name, subs, ink, soft) {
  const lines = 1 + subs.length;
  let y = top + h / 2 - (lines - 1) * 8 + 5;
  let out = `<text x="${cx}" y="${y}" text-anchor="middle" fill="${ink}" font-family="${SANS}" font-size="14" font-weight="600">${esc(name)}</text>`;
  for (const s of subs) {
    y += 17;
    out += `<text x="${cx}" y="${y}" text-anchor="middle" fill="${ink}" fill-opacity="${soft}" font-family="${MONO}" font-size="11">${esc(s)}</text>`;
  }
  return out;
}

// kind: "step" (solid ink), "store" (ink outline), "accent" (solid vermilion, one per diagram).
function box(c, { x, y, w, h = 56, name, subs = [], kind = "step" }) {
  if (kind === "store")
    return `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" fill="none" stroke="${c.fg}" stroke-width="2"/>` +
      labels(c, x + w / 2, y, h, name, subs, c.fg, ".75");
  const accent = kind === "accent";
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${accent ? c.acc : c.fg}"/>` +
    labels(c, x + w / 2, y, h, name, subs, accent ? c.onAcc : c.on, accent ? "1" : ".75");
}

function diamond(c, { cx, cy, w = 104, h = 80, name }) {
  const pts = `${cx - w / 2},${cy} ${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2}`;
  return `<polygon points="${pts}" fill="${c.fg}"/>` +
    `<text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="${c.on}" font-family="${SANS}" font-size="13" font-weight="600">${esc(name)}</text>`;
}

// Straight, right-angled edge with an arrowhead at the end and an optional label.
function edge(c, d, label, at = {}) {
  let out = `<path d="${d}" fill="none" stroke="${c.line}" stroke-width="1.5" marker-end="url(#arrow)"/>`;
  if (label) out += `<text x="${at.x}" y="${at.y}" text-anchor="${at.anchor ?? "middle"}" fill="${c.line}" font-family="${MONO}" font-size="11">${esc(label)}</text>`;
  return out;
}
// A bare line without arrowhead, for spines that fan out or join.
const wire = (c, d) => `<path d="${d}" fill="none" stroke="${c.line}" stroke-width="1.5"/>`;

function svg(c, { w, h, title, desc, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="title desc">
<title id="title">${esc(title)}</title>
<desc id="desc">${esc(desc)}</desc>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c.line}"/></marker></defs>
<rect width="${w}" height="${h}" fill="${c.bg}"/>
<text x="24" y="36" fill="${c.fg}" font-family="${SANS}" font-size="15" font-weight="600">${esc(title)}</text>
${body(c).join("\n")}
</svg>
`;
}

const diagrams = {
  workflow: {
    w: 880, h: 336,
    title: "Knowledge flows into every change and comes back after archive",
    desc: "The planning interview looks up knowledge and asks every open decision. An approved brief becomes a proposal with spec deltas, design and tasks; a rejected one is recorded as a Decision. Apply works the task groups from their packets, check runs the tests and validation, archive merges the deltas into openspec/specs, and sync writes the knowledge delta back to knowledge/.",
    body: (c) => [
      edge(c, "M84 240V146", "lookup", { x: 92, y: 200, anchor: "start" }),
      edge(c, "M144 116H174"),
      edge(c, "M280 116H310", "yes", { x: 295, y: 108 }),
      edge(c, "M228 156V238", "no → Decision", { x: 236, y: 200, anchor: "start" }),
      edge(c, "M428 116H454"),
      edge(c, "M572 116H598"),
      edge(c, "M716 116H742"),
      edge(c, "M802 144V246", "merge deltas", { x: 794, y: 200, anchor: "end" }),
      edge(c, "M708 276H574", "after archive", { x: 641, y: 268 }),
      edge(c, "M456 276H282", "write back", { x: 369, y: 268 }),
      box(c, { x: 24, y: 88, w: 120, name: "1 Interview", subs: ["asks first"] }),
      diamond(c, { cx: 228, cy: 116, name: "Approved?" }),
      box(c, { x: 312, y: 88, w: 116, name: "2 Propose", subs: ["specs · tasks"] }),
      box(c, { x: 456, y: 88, w: 116, name: "3 Apply", subs: ["task packets"] }),
      box(c, { x: 600, y: 88, w: 116, name: "4 Check", subs: ["tests · validate"] }),
      box(c, { x: 744, y: 88, w: 116, name: "5 Archive", subs: ["change → specs"] }),
      box(c, { x: 24, y: 240, w: 256, h: 72, name: "knowledge/", subs: ["decisions · terms · runbooks", "trust: draft → verified"], kind: "accent" }),
      box(c, { x: 456, y: 248, w: 116, name: "6 Sync", subs: ["knowledge delta"] }),
      box(c, { x: 708, y: 248, w: 152, name: "openspec/specs/", subs: ["behavior contract"], kind: "store" }),
    ],
  },
  "parallel-apply": {
    w: 880, h: 376,
    title: "One implementer per task group, each in its own worktree",
    desc: "The orchestrator in the main session reads tasks.md and hands each task group its packet. Implementers work in parallel worktrees with one commit per task and are merged into the change branch per round. A task that needs a file outside its group comes back as a split proposal for the spec-writer and you. The verifier then runs tests, validation and the local gate: findings go back through the orchestrator to their group, a pass leads to archive and sync.",
    body: (c) => [
      edge(c, "M120 180H142"),
      wire(c, "M264 180H280M280 120V240"),
      edge(c, "M280 120H302"),
      edge(c, "M280 180H302"),
      edge(c, "M280 240H302"),
      wire(c, "M432 120H448M432 180H448M432 240H448M448 120V240"),
      edge(c, "M448 180H470"),
      edge(c, "M592 180H614"),
      edge(c, "M728 180H746"),
      edge(c, "M800 220V290", "yes", { x: 808, y: 260, anchor: "start" }),
      edge(c, "M800 140V76H204V150", "no · findings → their group", { x: 502, y: 68 }),
      edge(c, "M368 266V296", "split proposal", { x: 376, y: 286, anchor: "start" }),
      edge(c, "M304 326H204V210", "new group", { x: 254, y: 318 }),
      box(c, { x: 24, y: 152, w: 96, name: "tasks.md", subs: ["groups"], kind: "store" }),
      box(c, { x: 144, y: 152, w: 120, name: "Orchestrator", subs: ["sends packets"] }),
      box(c, { x: 304, y: 94, w: 128, h: 52, name: "implementer 1", subs: ["worktree"] }),
      box(c, { x: 304, y: 154, w: 128, h: 52, name: "implementer 2", subs: ["worktree"] }),
      box(c, { x: 304, y: 214, w: 128, h: 52, name: "implementer 3", subs: ["worktree"] }),
      box(c, { x: 472, y: 152, w: 120, name: "Change branch", subs: ["merged per round"], kind: "store" }),
      box(c, { x: 616, y: 152, w: 112, name: "Verifier", subs: ["tests · gate"] }),
      diamond(c, { cx: 800, cy: 180, name: "Pass?" }),
      box(c, { x: 304, y: 298, w: 128, name: "spec-writer", subs: ["+ you decide"] }),
      box(c, { x: 740, y: 292, w: 120, name: "Archive · sync", subs: ["then the PR"], kind: "accent" }),
    ],
  },
  gate: {
    w: 880, h: 352,
    title: "One gate, the same rules on every machine",
    desc: "The pre-push hook, the agent stop hook (where the agent has one) and the specfold-gate CI check all run specfold gate on what the branch changes. It checks, among other rules, that source changes come with a change, that briefs are confirmed by a human, that knowledge validates, that scenarios are cited by tests, drift and token budgets. Blocking findings fail the check; otherwise the PR may merge. Warnings go to the job summary and one PR comment.",
    body: (c) => [
      wire(c, "M200 104H216M200 168H216M200 232H216M216 104V232"),
      edge(c, "M216 168H236"),
      edge(c, "M358 168H376"),
      edge(c, "M618 168H638"),
      edge(c, "M748 168H768", "no", { x: 758, y: 160 }),
      edge(c, "M694 208V270", "yes", { x: 702, y: 244, anchor: "start" }),
      edge(c, "M498 238V270", "warnings", { x: 506, y: 258, anchor: "start" }),
      box(c, { x: 24, y: 78, w: 176, h: 52, name: "pre-push hook", subs: ["on git push"] }),
      box(c, { x: 24, y: 142, w: 176, h: 52, name: "agent stop hook", subs: ["before the agent stops"] }),
      box(c, { x: 24, y: 206, w: 176, h: 52, name: "CI: specfold-gate", subs: ["on every PR"] }),
      box(c, { x: 238, y: 140, w: 120, name: "specfold gate", subs: ["branch diff"] }),
      `<rect x="379" y="99" width="238" height="138" fill="none" stroke="${c.fg}" stroke-width="2"/>`,
      `<text x="498" y="124" text-anchor="middle" fill="${c.fg}" font-family="${SANS}" font-size="14" font-weight="600">rules, for example</text>`,
      ...["source change needs a change", "brief confirmed by a human", "concepts, links, indexes valid", "new scenarios cited by tests", "drift · token budgets"].map(
        (r, i) => `<text x="395" y="${148 + i * 18}" fill="${c.fg}" fill-opacity=".75" font-family="${MONO}" font-size="11">${esc(r)}</text>`,
      ),
      diamond(c, { cx: 694, cy: 168, w: 108, name: "Blocking?" }),
      box(c, { x: 770, y: 140, w: 96, name: "Merge", subs: ["allowed"], kind: "accent" }),
      box(c, { x: 634, y: 272, w: 120, name: "Check fails", subs: ["fix, push again"] }),
      box(c, { x: 418, y: 272, w: 160, name: "Job summary", subs: ["+ one PR comment"] }),
    ],
  },
};

for (const [name, d] of Object.entries(diagrams))
  for (const [mode, c] of Object.entries(THEMES))
    writeFileSync(join(here, `${name}-${mode}.svg`), svg(c, d));
console.log(`wrote ${Object.keys(diagrams).length * 2} diagrams`);
