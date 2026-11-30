// The Decisions row an answered question adds to the change's brief. see knowledge: /decisions/rather-ask-than-assume.md
import { splitSections } from "../change/brief.ts";
import { UsageError } from "../errors.ts";

/**
 * `brief.md` text with the row `| Q<n> | question | answer | user |` after the last row of its Decisions table,
 * `<n>` one more than the highest `Q<n>` there, and that id; every other byte stays as it was. A brief without a
 * Decisions table (a header and a separator row) is a usage error.
 */
export function addDecisionRow(
  text: string,
  file: string,
  question: string,
  answer: string,
): { text: string; id: string } {
  const rows = (splitSections(text).get("Decisions")?.lines ?? []).filter((l) =>
    l.text.trim().startsWith("|"),
  );
  const last = rows.at(-1);
  if (rows.length < 2 || !last) throw new UsageError(`${file} has no Decisions table`);
  const highest = Math.max(
    0,
    ...rows.map((r) => Number(/^\|\s*Q([1-9]\d*)\s*\|/.exec(r.text.trim())?.[1] ?? 0)),
  );
  const id = `Q${highest + 1}`;
  const lines = text.split(/\r?\n/);
  lines.splice(last.line, 0, `| ${id} | ${question} | ${answer} | user |`);
  return { text: lines.join(text.includes("\r\n") ? "\r\n" : "\n"), id };
}
