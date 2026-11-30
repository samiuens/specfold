import { ACTION_TABLE, ACTIONS, type ActionName } from "./actions.ts";
import {
  CLAUDE_TARGET,
  type Desired,
  LEVELS,
  type Level,
  type Plan,
  planFile,
  resolveLevels,
  type Source,
  strictness,
} from "./render.ts";

// see knowledge: /decisions/agent-permissions.md
// Imports render.ts and actions.ts only, so repo.ts can import it without a cycle.

export const UNATTENDED_FILE = ".claude/settings.unattended.json";

/**
 * The unattended level and source of every action from the raw `permissions` value, and the errors of its
 * `unattended` block. No block, or a bare `unattended:`, makes every action `deny` from `missing-block`;
 * an action the block leaves unset is `deny` from `default`. An invalid entry of `permissions` itself counts
 * as `ask` here; reporting it is the sync's job.
 */
export function resolveUnattended(setting: unknown): {
  levels: Record<ActionName, Level>;
  sources: Record<ActionName, Source>;
  errors: string[];
} {
  const levels = Object.fromEntries(ACTIONS.map((a) => [a, "deny"])) as Record<ActionName, Level>;
  const block =
    typeof setting === "object" && setting !== null && "unattended" in setting
      ? setting.unattended
      : undefined;
  if (block === undefined || block === null) {
    const sources = Object.fromEntries(ACTIONS.map((a) => [a, "missing-block"])) as Record<
      ActionName,
      Source
    >;
    return { levels, sources, errors: [] };
  }
  const sources = Object.fromEntries(ACTIONS.map((a) => [a, "default"])) as Record<ActionName, Source>;
  if (typeof block !== "object" || Array.isArray(block))
    return { levels, sources, errors: ["'permissions.unattended' must map action names to a level"] };
  const unknownActions: string[] = [];
  const unknownLevels: string[] = [];
  for (const [name, level] of Object.entries(block)) {
    if (!(ACTIONS as readonly string[]).includes(name)) {
      unknownActions.push(
        `'permissions.unattended.${name}' is an unknown action; known actions: ${ACTIONS.join(", ")}`,
      );
    } else if (!(LEVELS as readonly unknown[]).includes(level)) {
      unknownLevels.push(
        `'permissions.unattended.${name}' has level '${String(level)}'; allowed levels: ${LEVELS.join(", ")}`,
      );
    } else {
      levels[name as ActionName] = level as Level;
      sources[name as ActionName] = "specfold.yaml";
    }
  }
  const attended = resolveLevels(setting).levels;
  const looser: string[] = [];
  const subLooser: string[] = [];
  for (const action of ACTION_TABLE) {
    const own = levels[action.name];
    if (strictness[own] < strictness[attended[action.name]])
      looser.push(
        `'permissions.unattended.${action.name}: ${own}' is looser than 'permissions.${action.name}: ${attended[action.name]}'; an unattended run may only tighten permissions`,
      );
    if (!action.parent) continue;
    const parent = levels[action.parent];
    if (strictness[own] < strictness[parent])
      subLooser.push(
        `'permissions.unattended.${action.name}: ${own}' is looser than 'permissions.unattended.${action.parent}: ${parent}'; the ${action.parent} rule matches it too, so set it to ${parent} or stricter`,
      );
  }
  return { levels, sources, errors: [...unknownActions, ...unknownLevels, ...looser, ...subLooser] };
}

/**
 * The owned patterns per list of the unattended file, in the order of the action table: `allow` actions
 * in `allow`, `ask` and `deny` actions both in `deny`, because nobody answers a prompt in an unattended run.
 */
export function unattendedRules(levels: Record<ActionName, Level>): Desired {
  const desired: Desired = { allow: [], ask: [], deny: [] };
  for (const action of ACTION_TABLE)
    desired[levels[action.name] === "allow" ? "allow" : "deny"].push(...action.patterns);
  return desired;
}

/**
 * Plans `.claude/settings.unattended.json` without I/O: `text` is the current file, undefined when it is
 * missing. Nothing is planned without Claude Code, or when `permissions` or its block is invalid.
 */
export function planUnattended(setting: unknown, agentTargets: string[], text: string | undefined): Plan {
  const target = agentTargets.includes(CLAUDE_TARGET) ? UNATTENDED_FILE : null;
  if (target === null) return { target, problems: [], changes: [] };
  const { problems } = resolveLevels(setting);
  if (problems.length > 0) return { target, problems, changes: [] };
  const { levels, errors } = resolveUnattended(setting);
  if (errors.length > 0)
    return {
      target,
      problems: errors.map((message) => ({ action: "permissions.unattended", message })),
      changes: [],
    };
  return planFile(target, unattendedRules(levels), text);
}
