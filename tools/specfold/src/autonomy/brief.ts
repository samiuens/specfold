import { parse } from "yaml";
import type { Section } from "../change/brief.ts";
import { type BriefLatitude, type Category, listErrors } from "./frame.ts";

export const LATITUDE_SECTION = "Agent latitude";

export interface LatitudeProblem {
  line: number;
  message: string;
}

/** The `Agent latitude` section's `decide: [...]` and `park: [...]` lines; the latitude only when there is no problem. */
export function parseLatitude(section: Section): { latitude?: BriefLatitude; problems: LatitudeProblem[] } {
  const problems: LatitudeProblem[] = [];
  const lists: Partial<Record<"decide" | "park", { ids: unknown[]; line: number }>> = {};
  for (const { text, line } of section.lines) {
    if (text.trim() === "") continue;
    const m = /^\s*(decide|park):(.*)$/.exec(text);
    let value: unknown;
    try {
      value = m ? (parse((m[2] as string).trim() || "[]") ?? []) : undefined;
    } catch {
      value = undefined;
    }
    if (!m || !Array.isArray(value) || !value.every((x) => typeof x === "string")) {
      problems.push({ line, message: `'${text.trim()}' is not 'decide: [<ids>]' or 'park: [<ids>]'` });
      continue;
    }
    const key = m[1] as "decide" | "park";
    if (lists[key]) problems.push({ line, message: `'${key}' appears more than once` });
    else lists[key] = { ids: value, line };
  }
  const decide = lists.decide?.ids ?? [];
  const park = lists.park?.ids ?? [];
  const at = section.line;
  for (const { key, message } of listErrors(decide, park, ""))
    problems.push({ line: lists[key]?.line ?? at, message: `Agent latitude: ${message}` });
  if (problems.length > 0) return { problems };
  return { latitude: { decide: decide as Category[], park: park as Category[] }, problems };
}
