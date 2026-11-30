import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse } from "yaml";
import { type AutonomySetting, parseAutonomy } from "./autonomy/frame.ts";
import { EnvError } from "./errors.ts";
import { resolveUnattended } from "./permissions/unattended.ts";

export const CONFIG_FILE = "specfold.yaml";

export interface FolderInfo {
  title?: string;
  description?: string;
}

/** `profile`: the full workflow, or knowledge only without OpenSpec. */
export type Profile = "full" | "knowledge";
export const PROFILES: readonly Profile[] = ["full", "knowledge"];

/** A `profile` value, or a usage error naming the allowed values. */
export function parseProfile(value: unknown, source = `${CONFIG_FILE}: 'profile'`): Profile {
  if (value === undefined) return "full";
  if (typeof value === "string" && (PROFILES as readonly string[]).includes(value)) return value as Profile;
  throw new EnvError(`${source} is '${String(value)}'; allowed values: ${PROFILES.join(", ")}`);
}

/** `tools`: the agent tools a repository is set up for; `agents` is always listed. */
export const TOOLS = ["agents", "claude", "omp"] as const;
export type Tool = (typeof TOOLS)[number];

/** A `tools` value in the order of `TOOLS`, or an environment error naming the key and the allowed entries. */
function parseToolsSetting(value: unknown, targets: string[]): Tool[] {
  if (value === undefined) return targets.includes(".claude/skills") ? ["agents", "claude"] : ["agents"];
  const allowed = `allowed entries: ${TOOLS.join(", ")}, with 'agents' always listed`;
  if (!Array.isArray(value) || !value.every((t) => typeof t === "string"))
    throw new EnvError(`${CONFIG_FILE}: 'tools' must be a list; ${allowed}`);
  const unknown = value.filter((t) => !(TOOLS as readonly string[]).includes(t));
  if (unknown.length > 0)
    throw new EnvError(`${CONFIG_FILE}: 'tools' has unknown entries '${unknown.join("', '")}'; ${allowed}`);
  if (!value.includes("agents"))
    throw new EnvError(`${CONFIG_FILE}: 'tools' does not list 'agents'; ${allowed}`);
  return TOOLS.filter((t) => value.includes(t));
}

export interface Config {
  /** Repository root: the directory holding specfold.yaml. */
  root: string;
  /** `profile`, `full` when unset. */
  profile: Profile;
  /** `tools`; without the key, `[agents, claude]` when `agents.targets` has `.claude/skills`, else `[agents]`. */
  tools: Tool[];
  types: string[];
  sourceGlobs: string[];
  blockOnBrokenLinks: boolean;
  folders: Record<string, FolderInfo>;
  /** `actors.agent_prefix`, prepended to the model for agent-written `generated.by`. */
  agentPrefix: string;
  /** Supported tool ranges from `requires:`, e.g. `openspec: ">=1.15 <2"`. */
  requires: Record<string, string>;
  /** `tasks.max_files_per_task` and `tasks.max_tasks_per_group`; both limits only warn. */
  tasks: { maxFilesPerTask: number; maxTasksPerGroup: number };
  /** `agents.targets`: repository-relative folders that receive one symlink per skill. */
  agentTargets: string[];
  /** `audit.unverified_after_days`: age after which a concept without `verified` is an audit finding. */
  unverifiedAfterDays: number;
  /** `audit.backlog_untouched_days`: age of the last commit after which an open backlog item is an audit finding. */
  backlogUntouchedDays: number;
  /** `gate.*` settings beyond `block_on_broken_links`. */
  gate: {
    requireChangeForSourceChanges: boolean;
    escapeLabel: string;
    blockOnStaleTouched: boolean;
    blockOnDrift: boolean;
  };
  /** `hooks.extra`: shell commands per git hook name, run after Specfold's own checks. */
  hooksExtra: Record<string, string[]>;
  /** `trace.test_globs`: files whose `spec:` references count as tests. */
  traceTestGlobs: string[];
  /** `stats.budget.*`: token budgets of the always-loaded set; exceeding one only warns (G11). */
  statsBudget: { agentsMd: number; total: number; skillDescription: number };
  /** `kit_version`: the installed kit release; empty when unset. */
  kitVersion: string;
  /** `channel`: `stable` offers final releases only, `next` release candidates too. */
  channel: "stable" | "next";
  /** `source`: where upgrades come from; the first of `path`, `url` and `github` that is set. */
  source: { path: string } | { url: string } | { github: string } | undefined;
  /** `upgrade.commit_message`, with `{version}` as a placeholder. */
  upgradeCommitMessage: string;
  /** `upgrade.reminder`: whether the session-start hook checks for a newer release once a day. */
  upgradeReminder: boolean;
  /** `autonomy`: the repository's frame for what agents may decide alone; level `off` when unset. */
  autonomy: AutonomySetting;
  /** `refresh.ignore`: globs of paths a merge may change without making a ready change stale (R7). */
  refreshIgnore: string[];
  /** `queue.low` and `queue.high`: water marks of ready changes for the planning hints; 2 and 8 when unset. */
  queue: { low: number; high: number };
  /** `plan_critic`: whether the planning roles have the plan critic review a plan; true when unset. */
  planCritic: boolean;
}

export const DEFAULT_UPGRADE_MESSAGE = "chore: upgrade Specfold to v{version}";

/** The nearest directory at or above `cwd` that contains specfold.yaml. */
export function findRepoRoot(cwd: string): string | undefined {
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, CONFIG_FILE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const positiveInt = (v: unknown, key: string, fallback: number): number => {
  if (v === undefined) return fallback;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
    throw new EnvError(`${CONFIG_FILE}: '${key}' must be a positive integer`);
  }
  return v;
};

/** A repository-relative folder: not absolute, no `..` segment. */
function repoFolder(path: string, key: string): string {
  const clean = path.replace(/\/+$/, "");
  if (clean === "" || clean.startsWith("/") || /^[A-Za-z]:/.test(clean) || clean.split("/").includes(".."))
    throw new EnvError(`${CONFIG_FILE}: '${key}' entry '${path}' must be a folder inside the repository`);
  return clean;
}

/** Default `trace.test_globs`: common test file names and folders. */
export const DEFAULT_TEST_GLOBS = [
  "**/*.test.*",
  "**/*.spec.*",
  "**/*_test.*",
  "**/test/**",
  "**/tests/**",
  "**/spec/**",
];

/** `source:` as a release source: `path`, then `url` (https, or http to this machine), then `github`. */
function releaseSource(v: unknown): Config["source"] {
  if (v === undefined) return undefined;
  if (!isRecord(v)) throw new EnvError(`${CONFIG_FILE}: 'source' must be a mapping`);
  const text = (key: string) => {
    const value = v[key];
    if (value === undefined) return undefined;
    if (typeof value !== "string" || value === "")
      throw new EnvError(`${CONFIG_FILE}: 'source.${key}' must be a string`);
    return value;
  };
  const [path, url, github] = [text("path"), text("url"), text("github")];
  if (path !== undefined) return { path };
  if (url !== undefined) {
    if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url))
      throw new EnvError(`${CONFIG_FILE}: 'source.url' must be an https URL`);
    return { url };
  }
  if (github !== undefined) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(github))
      throw new EnvError(`${CONFIG_FILE}: 'source.github' must be owner/repository`);
    return { github };
  }
  return undefined;
}

/** `queue:` as water marks: non-negative integers, `low` at most `high`, 2 and 8 for a missing block or key. */
function queueSetting(v: unknown): Config["queue"] {
  if (v === undefined || v === null) return { low: 2, high: 8 };
  if (!isRecord(v)) throw new EnvError(`${CONFIG_FILE}: 'queue' must be a mapping with low and high`);
  const mark = (key: string, fallback: number): number => {
    const value = v[key];
    if (value === undefined) return fallback;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
      throw new EnvError(
        `${CONFIG_FILE}: 'queue.${key}' must be a non-negative integer, not ${JSON.stringify(value)}`,
      );
    return value;
  };
  const low = mark("low", 2);
  const high = mark("high", 8);
  if (low > high)
    throw new EnvError(`${CONFIG_FILE}: 'queue.low' (${low}) must be at most 'queue.high' (${high})`);
  return { low, high };
}

/** `plan_critic:` as a boolean, true for a missing key or a bare `plan_critic:` line. */
function planCriticSetting(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v !== "boolean")
    throw new EnvError(`${CONFIG_FILE}: 'plan_critic' must be true or false, not ${JSON.stringify(v)}`);
  return v;
}

const stringList = (v: unknown, key: string): string[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) {
    throw new EnvError(`${CONFIG_FILE}: '${key}' must be a list of strings`);
  }
  return v;
};

export function loadConfig(root: string): Config {
  let data: unknown;
  try {
    data = parse(readFileSync(join(root, CONFIG_FILE), "utf8"));
  } catch (error) {
    throw new EnvError(`${CONFIG_FILE}: ${(error as Error).message.split("\n")[0]}`);
  }
  if (!isRecord(data)) throw new EnvError(`${CONFIG_FILE}: expected a mapping at the top level`);
  const gate = isRecord(data.gate) ? data.gate : {};
  const actors = isRecord(data.actors) ? data.actors : {};
  const tasks = isRecord(data.tasks) ? data.tasks : {};
  const agents = isRecord(data.agents) ? data.agents : {};
  const audit = isRecord(data.audit) ? data.audit : {};
  const hooks = isRecord(data.hooks) ? data.hooks : {};
  const trace = isRecord(data.trace) ? data.trace : {};
  const stats = isRecord(data.stats) ? data.stats : {};
  const budget = isRecord(stats.budget) ? stats.budget : {};
  const upgrade = isRecord(data.upgrade) ? data.upgrade : {};
  const refresh = isRecord(data.refresh) ? data.refresh : {};
  const channel = data.channel ?? "stable";
  if (channel !== "stable" && channel !== "next")
    throw new EnvError(`${CONFIG_FILE}: 'channel' must be 'stable' or 'next'`);
  const extra = hooks.extra === undefined ? {} : hooks.extra;
  if (!isRecord(extra))
    throw new EnvError(`${CONFIG_FILE}: 'hooks.extra' must map hook names to command lists`);
  const hooksExtra: Record<string, string[]> = {};
  for (const [name, commands] of Object.entries(extra)) {
    if (!/^[a-z]+(?:-[a-z]+)*$/.test(name))
      throw new EnvError(`${CONFIG_FILE}: '${name}' in 'hooks.extra' is not a hook name`);
    hooksExtra[name] = stringList(commands, `hooks.extra.${name}`);
  }
  const folders: Record<string, FolderInfo> = {};
  if (isRecord(data.folders)) {
    for (const [path, info] of Object.entries(data.folders)) {
      if (!isRecord(info)) continue;
      folders[path] = {
        ...(typeof info.title === "string" ? { title: info.title } : {}),
        ...(typeof info.description === "string" ? { description: info.description } : {}),
      };
    }
  }
  const agentTargets =
    agents.targets === undefined
      ? [".claude/skills"]
      : stringList(agents.targets, "agents.targets").map((t) => repoFolder(t, "agents.targets"));
  const autonomy = parseAutonomy(data.autonomy);
  if (!autonomy.setting) throw new EnvError(`${CONFIG_FILE}: ${autonomy.errors.join("; ")}`);
  const unattended = resolveUnattended(data.permissions).errors;
  if (unattended.length > 0) throw new EnvError(`${CONFIG_FILE}: ${unattended.join("; ")}`);
  const queue = queueSetting(data.queue);
  const planCritic = planCriticSetting(data.plan_critic);
  return {
    root,
    profile: parseProfile(data.profile),
    tools: parseToolsSetting(data.tools, agentTargets),
    types: stringList(data.types, "types"),
    sourceGlobs: stringList(data.source_globs, "source_globs"),
    blockOnBrokenLinks: gate.block_on_broken_links !== false,
    folders,
    agentPrefix: typeof actors.agent_prefix === "string" ? actors.agent_prefix : "",
    requires: Object.fromEntries(
      Object.entries(isRecord(data.requires) ? data.requires : {}).filter(
        (e): e is [string, string] => typeof e[1] === "string",
      ),
    ),
    tasks: {
      maxFilesPerTask: positiveInt(tasks.max_files_per_task, "tasks.max_files_per_task", 5),
      maxTasksPerGroup: positiveInt(tasks.max_tasks_per_group, "tasks.max_tasks_per_group", 8),
    },
    agentTargets,
    unverifiedAfterDays: positiveInt(audit.unverified_after_days, "audit.unverified_after_days", 30),
    backlogUntouchedDays: positiveInt(audit.backlog_untouched_days, "audit.backlog_untouched_days", 180),
    gate: {
      requireChangeForSourceChanges: gate.require_change_for_source_changes !== false,
      escapeLabel:
        typeof gate.escape_label === "string" && gate.escape_label !== "" ? gate.escape_label : "no-spec",
      blockOnStaleTouched: gate.block_on_stale_touched !== false,
      blockOnDrift: gate.block_on_drift === true,
    },
    hooksExtra,
    traceTestGlobs:
      trace.test_globs === undefined ? DEFAULT_TEST_GLOBS : stringList(trace.test_globs, "trace.test_globs"),
    statsBudget: {
      agentsMd: positiveInt(budget.agents_md, "stats.budget.agents_md", 2000),
      total: positiveInt(budget.total, "stats.budget.total", 4000),
      skillDescription: positiveInt(budget.skill_description, "stats.budget.skill_description", 60),
    },
    kitVersion: typeof data.kit_version === "string" ? data.kit_version : "",
    channel,
    source: releaseSource(data.source),
    upgradeCommitMessage:
      typeof upgrade.commit_message === "string" && upgrade.commit_message.trim() !== ""
        ? upgrade.commit_message
        : DEFAULT_UPGRADE_MESSAGE,
    upgradeReminder: upgrade.reminder !== false,
    autonomy: autonomy.setting,
    refreshIgnore: stringList(refresh.ignore, "refresh.ignore"),
    queue,
    planCritic,
  };
}

/** Finds and loads the repository configuration, or fails with an environment error. */
export function requireConfig(cwd: string): Config {
  const root = findRepoRoot(cwd);
  if (!root) throw new EnvError(`no ${CONFIG_FILE} found in ${resolve(cwd)} or any parent directory`);
  return loadConfig(root);
}

/** The bundle root: `--bundle` relative to cwd, or knowledge/ under the repository root. */
export function resolveBundleRoot(
  cwd: string,
  bundle: string | undefined,
  config: Config | undefined,
): string {
  let root: string;
  if (bundle) {
    root = resolve(cwd, bundle);
  } else {
    const repo = config?.root ?? findRepoRoot(cwd);
    if (!repo)
      throw new EnvError(
        "no bundle found: pass --bundle <dir> or run inside a repository with specfold.yaml",
      );
    root = join(repo, "knowledge");
  }
  if (!existsSync(root) || !statSync(root).isDirectory())
    throw new EnvError(`bundle root not found: ${root}`);
  return root;
}
