// R7: a ready change whose plan merges on the default branch have overtaken since `x-base`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gitSucceeds } from "../git.ts";
import { matchesAny } from "../glob.ts";
import { localBase } from "../hooks/base.ts";
import type { Config } from "../repo.ts";
import { readCommits } from "../tasks/git.ts";
import { parseTasks } from "../tasks/parse.ts";
import type { TaskFinding } from "../tasks/rules.ts";
import { checkKnowledge, deltaCapabilities } from "./knowledge.ts";
import { readChangeMeta } from "./ready.ts";

/** The knowledge bundle folder under the repository root; its concepts count only through knowledge.md. */
const BUNDLE = "knowledge";

/** Generated files nearly every merge touches; they never make a plan stale. */
export const DEFAULT_REFRESH_IGNORE = ["knowledge/**/index.md", "knowledge/log.md"];

export interface RefreshOptions {
  /** The base the ready check resolved: the recorded `x-base`, else the one `--mark` will write. */
  base: string | undefined;
  /** The change is being marked, so it is checked although it carries no `x-ready` yet. */
  marking?: boolean | undefined;
}

/** Rule R7 for one active change: merges on the default branch since its base that touch what it plans. */
export function checkRefresh(config: Config, change: string, opts: RefreshOptions): TaskFinding[] {
  const dir = join(config.root, "openspec", "changes", change);
  const meta = readChangeMeta(config, change);
  if (meta.ready === undefined && !opts.marking) return [];
  const tasksPath = join(dir, "tasks.md");
  const tasks = existsSync(tasksPath) ? parseTasks(readFileSync(tasksPath, "utf8")) : undefined;
  if (tasks && [...tasks.groups.flatMap((g) => g.tasks), ...tasks.orphanTasks].some((t) => t.done)) return [];
  const base = opts.base;
  if (base === undefined || !gitSucceeds(config.root, ["cat-file", "-e", `${base}^{commit}`])) return [];

  const ref = localBase(config.root);
  if (!ref) return [];
  const commits = readCommits(config.root, `${base}..${ref}`);

  const specs = new Map(deltaCapabilities(dir).map((cap) => [`openspec/specs/${cap}/spec.md`, cap]));
  const concepts = new Set(
    checkKnowledge(config, join(config.root, BUNDLE), dir, { relDir: `openspec/changes/${change}` }).ops.map(
      (op) => `${BUNDLE}/${op.path}`,
    ),
  );
  const ignored = [...DEFAULT_REFRESH_IGNORE, ...config.refreshIgnore];
  const why = (path: string): string | undefined => {
    if (matchesAny(path, ignored)) return undefined;
    const group = path.startsWith(`${BUNDLE}/`)
      ? undefined
      : tasks?.groups.find((g) => g.meta && matchesAny(path, g.meta.files));
    if (group) return `owned by group ${group.number}`;
    const cap = specs.get(path);
    if (cap !== undefined) return `main spec of ${cap}`;
    return concepts.has(path) ? "concept in knowledge.md" : undefined;
  };

  const hits = new Map<string, { why: string; shas: string[] }>();
  for (const commit of commits)
    for (const path of commit.files) {
      const reason = hits.get(path)?.why ?? why(path);
      if (reason === undefined) continue;
      const hit = hits.get(path) ?? { why: reason, shas: [] };
      hit.shas.push(commit.sha.slice(0, 7));
      hits.set(path, hit);
    }

  return [...hits.keys()].sort().map((path) => {
    const hit = hits.get(path) as { why: string; shas: string[] };
    return {
      rule: "R7",
      severity: "error",
      file: path,
      group: null,
      task: null,
      line: null,
      message: `${path} changed on ${ref} since x-base ${base.slice(0, 7)}: ${hit.shas.join(", ")}; ${hit.why}`,
      fix: `review the plan against these commits, merge ${ref}, then run specfold change check ${change} --ready --mark --refresh`,
    };
  });
}
