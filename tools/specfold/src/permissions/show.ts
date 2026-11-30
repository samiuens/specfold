import { ACTION_TABLE, type ActionName } from "./actions.ts";
import { type Level, type Problem, resolveLevels, type Source } from "./render.ts";
import { resolveUnattended } from "./unattended.ts";

// see knowledge: /decisions/agent-permissions.md

export interface ActionLevel {
  action: ActionName;
  level: Level;
  source: Source;
}

/**
 * The level and source of every action, in the order of the action table: the attended ones, or with
 * `unattended` those of the unattended profile. The problems of `permissions` come first; with any,
 * no action is listed.
 */
export function showPermissions(
  setting: unknown,
  unattended: boolean,
): { actions: ActionLevel[]; problems: Problem[] } {
  const attended = resolveLevels(setting);
  if (attended.problems.length > 0) return { actions: [], problems: attended.problems };
  const { levels, sources } = unattended ? resolveUnattended(setting) : attended;
  const actions = ACTION_TABLE.map(({ name }) => ({
    action: name,
    level: levels[name],
    source: sources[name],
  }));
  return { actions, problems: [] };
}

/** One line per action and per problem. */
export function showLines(shown: { actions: ActionLevel[]; problems: Problem[] }): string[] {
  return [
    ...shown.actions.map((a) => `${a.action}: ${a.level} (${a.source})`),
    ...shown.problems.map((p) => `${p.action}: ${p.message}`),
  ];
}
