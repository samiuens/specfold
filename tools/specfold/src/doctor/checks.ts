import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { openspecBinary } from "../openspec.ts";
import { planPermissions, SETTINGS_FILE } from "../permissions/render.ts";
import { readPermissionsSetting } from "../permissions/sync.ts";
import { planUnattended, UNATTENDED_FILE } from "../permissions/unattended.ts";
import { type Config, findRepoRoot, loadConfig } from "../repo.ts";

export type Status = "ok" | "warn" | "fail";

export interface Check {
  id: string;
  status: Status;
  message: string;
  fix: string | null;
}

export interface DoctorEnv {
  cwd: string;
  nodeVersion: string;
  /** Runs a program and returns its stdout, or undefined when it is missing or fails. */
  exec: (cmd: string, args: string[], cwd: string) => string | undefined;
}

export const DEFAULT_OPENSPEC_RANGE = ">=1.15 <2";
const MIN_NODE = "20.19.0";

const parts = (v: string) => v.split(".").map((n) => Number.parseInt(n, 10) || 0);

export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

/** True when `version` meets every space-separated comparator in `range`, e.g. `>=1.15 <2`. */
export function satisfies(version: string, range: string): boolean {
  return range
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .every((comparator) => {
      const m = /^(>=|<=|>|<|=)?v?(\d+(?:\.\d+){0,2})$/.exec(comparator);
      if (!m) return false;
      const c = compareVersions(version, m[2] ?? "0");
      switch (m[1]) {
        case ">=":
          return c >= 0;
        case "<=":
          return c <= 0;
        case ">":
          return c > 0;
        case "<":
          return c < 0;
        default:
          return c === 0;
      }
    });
}

const firstVersion = (text: string | undefined) => (text ? /\d+\.\d+\.\d+/.exec(text)?.[0] : undefined);
const ok = (id: string, message: string): Check => ({ id, status: "ok", message, fix: null });

function hookManagerMentions(root: string): boolean {
  const files = ["lefthook.yml", "lefthook.yaml", ".lefthook.yml", ".pre-commit-config.yaml"].map((f) =>
    join(root, f),
  );
  const husky = join(root, ".husky");
  if (existsSync(husky) && statSync(husky).isDirectory()) {
    for (const f of readdirSync(husky)) files.push(join(husky, f));
  }
  return files.some(
    (f) => existsSync(f) && statSync(f).isFile() && /specfold(\.mjs)? hook/.test(readFileSync(f, "utf8")),
  );
}

/** D3: the openspec binary runs and its version is in `requires.openspec`. */
function openspecCheck(env: DoctorEnv, root: string | undefined, config: Config | undefined): Check {
  const range = config?.requires.openspec ?? DEFAULT_OPENSPEC_RANGE;
  const binary = openspecBinary(root ?? env.cwd);
  const useLocal = binary.source === "node_modules/.bin";
  const source = binary.source;
  const openspec = firstVersion(env.exec(binary.command, ["--version"], env.cwd));
  if (!openspec) {
    return {
      id: "D3",
      status: "fail",
      message: useLocal ? "node_modules/.bin/openspec does not run" : "openspec is not on the PATH",
      fix: "install OpenSpec so that `openspec` is on the PATH or in node_modules/.bin: https://github.com/Fission-AI/OpenSpec",
    };
  } else if (!satisfies(openspec, range)) {
    return {
      id: "D3",
      status: "fail",
      message: `openspec ${openspec} from ${source} does not satisfy ${range}`,
      fix: `install an OpenSpec version matching ${range}`,
    };
  } else {
    return ok("D3", `openspec ${openspec} from ${source} (${range})`);
  }
}

export function runChecks(env: DoctorEnv): Check[] {
  const checks: Check[] = [];

  checks.push(
    compareVersions(env.nodeVersion, MIN_NODE) >= 0
      ? ok("D1", `Node ${env.nodeVersion}`)
      : {
          id: "D1",
          status: "fail",
          message: `Node ${env.nodeVersion} is older than ${MIN_NODE}`,
          fix: `install Node ${MIN_NODE} or newer`,
        },
  );

  const root = findRepoRoot(env.cwd);
  let config: Config | undefined;
  if (!root) {
    checks.push({
      id: "D2",
      status: "fail",
      message: "no specfold.yaml found",
      fix: "run 'specfold init' or work inside a Specfold repository",
    });
  } else {
    try {
      config = loadConfig(root);
      checks.push(ok("D2", `specfold.yaml in ${root}`));
    } catch (error) {
      checks.push({
        id: "D2",
        status: "fail",
        message: (error as Error).message,
        fix: "fix specfold.yaml so it parses",
      });
    }
  }

  checks.push(
    config?.profile === "knowledge"
      ? ok("D3", "the knowledge profile does not use OpenSpec")
      : openspecCheck(env, root, config),
  );

  const base = root ?? env.cwd;
  const inGit = env.exec("git", ["rev-parse", "--is-inside-work-tree"], base)?.trim() === "true";
  const hooksPath = inGit ? env.exec("git", ["config", "--get", "core.hooksPath"], base)?.trim() : undefined;
  if (inGit && (hooksPath === ".specfold/hooks" || hookManagerMentions(base))) {
    checks.push(
      ok(
        "D4",
        hooksPath === ".specfold/hooks"
          ? "git hooks via core.hooksPath"
          : "git hooks via an existing hook manager",
      ),
    );
  } else {
    checks.push({
      id: "D4",
      status: "warn",
      message: inGit ? "Specfold git hooks are not installed" : "not inside a git repository",
      fix: "specfold hooks install",
    });
  }

  if (!root || !existsSync(join(root, "knowledge"))) {
    checks.push({
      id: "D5",
      status: "fail",
      message: "no knowledge/ bundle",
      fix: "create knowledge/ with a root index.md, or run 'specfold init'",
    });
  } else if (!existsSync(join(root, "knowledge", "index.md"))) {
    checks.push({
      id: "D5",
      status: "fail",
      message: "knowledge/index.md is missing",
      fix: "run 'specfold index'",
    });
  } else {
    checks.push(ok("D5", "knowledge/ bundle with index.md"));
  }

  const graphify = firstVersion(env.exec("graphify", ["--version"], env.cwd));
  checks.push(ok("D6", graphify ? `graphify ${graphify}` : "graphify not installed (optional)"));
  checks.push(requiredGate(env));
  checks.push(agentPermissions(config));
  return checks;
}

interface BranchRule {
  type?: unknown;
  parameters?: { required_status_checks?: { context?: unknown }[] };
}

/** D7: whether an active rule on the default branch requires specfold-gate; read through gh, skipped without it. */
function requiredGate(env: DoctorEnv): Check {
  const skipped = (why: string) => ok("D7", `required gate not checked: ${why}`);
  const view = env.exec("gh", ["repo", "view", "--json", "nameWithOwner,defaultBranchRef"], env.cwd);
  let repo: unknown;
  let branch: unknown;
  try {
    const data = JSON.parse(view ?? "") as { nameWithOwner?: unknown; defaultBranchRef?: { name?: unknown } };
    repo = data.nameWithOwner;
    branch = data.defaultBranchRef?.name;
  } catch {
    // handled below
  }
  if (typeof repo !== "string" || typeof branch !== "string")
    return skipped("gh is missing or not logged in, or this is not a GitHub repository");
  const answer = env.exec(
    "gh",
    ["api", `repos/${repo}/rules/branches/${encodeURIComponent(branch)}`],
    env.cwd,
  );
  let rules: unknown;
  try {
    rules = JSON.parse(answer ?? "");
  } catch {
    // handled below
  }
  if (!Array.isArray(rules)) return skipped(`the rules of ${branch} could not be read`);
  const required = (rules as BranchRule[]).some(
    (r) =>
      r.type === "required_status_checks" &&
      (r.parameters?.required_status_checks ?? []).some((c) => c.context === "specfold-gate"),
  );
  return required
    ? ok("D7", `specfold-gate is a required check on ${branch}`)
    : {
        id: "D7",
        status: "warn",
        message: `specfold-gate is not a required check on ${branch}`,
        fix: "node scripts/specfold.mjs gate require",
      };
}

/**
 * D8: whether the rules in .claude/settings.json and .claude/settings.unattended.json follow `permissions`
 * in specfold.yaml, as `permissions sync --check`.
 */
function agentPermissions(config: Config | undefined): Check {
  if (!config) return ok("D8", "agent permissions not checked: no readable specfold.yaml");
  const read = (target: string) => {
    const file = join(config.root, target);
    return existsSync(file) ? readFileSync(file, "utf8") : undefined;
  };
  const setting = readPermissionsSetting(config.root);
  const plan = planPermissions(setting, config.agentTargets, read(SETTINGS_FILE));
  const sync = "node scripts/specfold.mjs permissions sync";
  if (plan.problems.length > 0)
    return {
      id: "D8",
      status: "fail",
      message: `invalid 'permissions' in specfold.yaml: ${plan.problems.map((p) => p.message).join("; ")}`,
      fix: "fix 'permissions' in specfold.yaml, then run permissions sync",
    };
  if (plan.target === null) return ok("D8", "agent permissions: no tool needs rendered rules");
  const plans = [plan, planUnattended(setting, config.agentTargets, read(UNATTENDED_FILE))];
  for (const p of plans)
    if (p.conflict)
      return {
        id: "D8",
        status: "warn",
        message: `agent permissions not checked: ${p.target} ${p.conflict}`,
        fix: `fix ${p.target} so it parses, then run ${sync}`,
      };
  const changed = plans.filter((p) => p.changes.length > 0);
  const count = changed.reduce((n, p) => n + p.changes.length, 0);
  if (count > 0)
    return {
      id: "D8",
      status: "warn",
      message: `${count} agent permission rule${count === 1 ? "" : "s"} in ${changed.map((p) => p.target).join(" and ")} out of date`,
      fix: sync,
    };
  return ok("D8", `agent permissions in ${SETTINGS_FILE} and ${UNATTENDED_FILE} follow specfold.yaml`);
}
