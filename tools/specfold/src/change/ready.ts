// The ready state: a change an agent can implement without the user. see knowledge: /decisions/explicit-ready-marker.md
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, parseDocument, Scalar } from "yaml";
import { effectiveFrame } from "../autonomy/effective.ts";
import { EnvError } from "../errors.ts";
import { openspecValidateChange } from "../gate/openspec.ts";
import { git, gitSucceeds } from "../git.ts";
import { localBase } from "../hooks/base.ts";
import { type OpenSpecBinary, openspecBinary } from "../openspec.ts";
import { openQuestions } from "../questions/files.ts";
import type { Config } from "../repo.ts";
import { parseTasks } from "../tasks/parse.ts";
import type { TaskFinding } from "../tasks/rules.ts";
import { knownScenarioIds } from "../tasks/scenarios.ts";
import { yamlText } from "../yaml.ts";
import { checkRefresh } from "./refresh.ts";

export const META_FILE = ".openspec.yaml";

/** The Specfold keys of a change's `.openspec.yaml`, unvalidated. */
export interface ChangeMeta {
  dependsOn: unknown;
  base: unknown;
  ready: unknown;
}

const changesDir = (config: Config) => join(config.root, "openspec", "changes");

/** `x-depends-on`, `x-base` and `x-ready` from the change's `.openspec.yaml`; all undefined when it is missing or broken. */
export function readChangeMeta(config: Config, change: string): ChangeMeta {
  const path = join(changesDir(config), change, META_FILE);
  let data: unknown;
  try {
    data = existsSync(path) ? parse(readFileSync(path, "utf8")) : undefined;
  } catch {
    data = undefined;
  }
  const get = (key: string) =>
    typeof data === "object" && data !== null && key in data
      ? (data as Record<string, unknown>)[key]
      : undefined;
  return { dependsOn: get("x-depends-on"), base: get("x-base"), ready: get("x-ready") };
}

/** The declared dependencies when `x-depends-on` is a list of names, else undefined. */
export function dependsOn(meta: ChangeMeta): string[] | undefined {
  const v = meta.dependsOn;
  return Array.isArray(v) && v.every((x) => typeof x === "string") ? v : undefined;
}

/** Names of active changes, sorted. */
export function activeChangeNames(config: Config): string[] {
  const dir = changesDir(config);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "archive" && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();
}

function isArchived(config: Config, change: string): boolean {
  const dir = join(changesDir(config), "archive");
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some(
    (name) => name === change || new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${change}$`).test(name),
  );
}

/** True when following `x-depends-on` among active changes from `change` leads back to it. */
function inCycle(config: Config, change: string): boolean {
  const seen = new Set<string>();
  const stack = [...(dependsOn(readChangeMeta(config, change)) ?? [])];
  while (stack.length > 0) {
    const next = stack.pop() as string;
    if (next === change) return true;
    if (seen.has(next) || !existsSync(join(changesDir(config), next))) continue;
    seen.add(next);
    stack.push(...(dependsOn(readChangeMeta(config, next)) ?? []));
  }
  return false;
}

const CODE_SPAN = /`[^`]+`/;
const SCENARIO_ID = /[a-z0-9][a-z0-9/-]*#[a-z0-9][a-z0-9-]*/g;

export interface ReadyOptions {
  /** The OpenSpec binary for R1; the repository's by default. */
  openspec?: OpenSpecBinary;
  /** A base to check in place of a missing `x-base`, as `--mark` will write it. */
  base?: string | undefined;
  /** The change is being marked (`--mark`), so R7 checks it although it carries no `x-ready` yet. */
  marking?: boolean | undefined;
  /** `--refresh`: `base` replaces a recorded `x-base` for R4 and R7. */
  refreshing?: boolean | undefined;
}

/** Rules R1-R7 for one active change. */
export function checkReady(config: Config, change: string, opts: ReadyOptions = {}): TaskFinding[] {
  const dir = join(changesDir(config), change);
  const rel = `openspec/changes/${change}`;
  const out: TaskFinding[] = [];
  const add = (rule: string, file: string, message: string, fix: string, extra: Partial<TaskFinding> = {}) =>
    out.push({ rule, severity: "error", file, group: null, task: null, line: null, message, fix, ...extra });

  const binary = opts.openspec ?? openspecBinary(config.root);
  const issues = openspecValidateChange(config.root, binary, change);
  if (issues === undefined) throw new EnvError(`openspec could not be started (${binary.command})`);
  for (const issue of issues)
    add(
      "R1",
      rel,
      `openspec validate --strict: ${issue.message}`,
      `run openspec validate ${change} --strict`,
    );

  const tasksPath = join(dir, "tasks.md");
  if (existsSync(tasksPath)) {
    const known = knownScenarioIds(config.root, dir);
    for (const group of parseTasks(readFileSync(tasksPath, "utf8")).groups)
      for (const task of group.tasks) {
        const done = task.doneWhen ?? "";
        const checkable =
          CODE_SPAN.test(done) || [...done.matchAll(SCENARIO_ID)].some((m) => known.has(m[0]));
        if (!checkable)
          add(
            "R2",
            `${rel}/tasks.md`,
            `task ${task.id}: 'Done when:' names no command in backticks and no known scenario id`,
            "name the test or command in backticks, or a scenario id <capability>#<scenario>",
            { group: group.number, task: task.id, line: task.line },
          );
      }
  }

  const meta = readChangeMeta(config, change);
  const metaFile = `${rel}/${META_FILE}`;
  const deps = dependsOn(meta);
  if (deps === undefined)
    add(
      "R3",
      metaFile,
      "'x-depends-on' is not declared",
      "list the changes this one depends on, or write 'x-depends-on: []'",
    );
  else {
    for (const dep of deps)
      if (!existsSync(join(changesDir(config), dep)) && !isArchived(config, dep))
        add(
          "R3",
          metaFile,
          `'x-depends-on' names '${dep}', which is neither an active nor an archived change`,
          "fix the change name",
        );
    if (inCycle(config, change))
      add("R3", metaFile, `'x-depends-on' leads back to '${change}'`, "break the dependency cycle");
  }

  const base = !opts.refreshing && typeof meta.base === "string" && meta.base !== "" ? meta.base : opts.base;
  if (base === undefined)
    add(
      "R4",
      metaFile,
      "'x-base' is not recorded",
      "run specfold change check --ready --mark, or set the commit the change was planned against",
    );
  else if (
    !gitSucceeds(config.root, ["cat-file", "-e", `${base}^{commit}`]) ||
    !gitSucceeds(config.root, ["merge-base", "--is-ancestor", base, "HEAD"])
  )
    add(
      "R4",
      metaFile,
      `'x-base' ${base} is not a commit that HEAD contains`,
      "re-plan against the current branch and record the new base",
    );

  const brief = `${rel}/brief.md`;
  for (const error of effectiveFrame(config, change).errors.filter((e) => e.file !== brief))
    add("R5", error.file, error.message, "fix the autonomy frame", { line: error.line });

  const questions = openQuestions(config, change);
  for (const problem of questions.problems)
    add(
      "R6",
      problem.file,
      `${problem.message}; a malformed questions.md parks the change`,
      "fix questions.md",
      {
        line: problem.line,
      },
    );
  for (const question of questions.open)
    add(
      "R6",
      questions.file,
      `${question.id} is open: ${question.question}`,
      `answer it with specfold questions answer ${change} ${question.id} "<answer>"`,
      { line: question.line },
    );
  out.push(...checkRefresh(config, change, { base, marking: opts.marking }));
  return out;
}

/** The merge base of HEAD with origin/HEAD, else origin/main. */
export function plannedBase(config: Config): string {
  const ref = localBase(config.root);
  if (!ref)
    throw new EnvError("no origin/HEAD or origin/main to compute 'x-base' from; set 'x-base' by hand");
  return git(config.root, ["merge-base", ref, "HEAD"]).trim();
}

/** Writes `x-ready` (and `x-base` when given) into the change's `.openspec.yaml`, keeping its other keys; the marker's values are double-quoted. */
export function writeReadyMarker(
  config: Config,
  change: string,
  marker: { by: string; at: string; base?: string | undefined },
): void {
  const path = join(changesDir(config), change, META_FILE);
  const doc = parseDocument(existsSync(path) ? readFileSync(path, "utf8") : "");
  if (doc.errors[0]) throw new EnvError(`${change}/${META_FILE}: ${doc.errors[0].message.split("\n")[0]}`);
  if (marker.base !== undefined) doc.set("x-base", marker.base);
  // Quoted values: YAML 1.1 parsers such as PyYAML reject a plain `by: process:x` inside a flow map.
  const quoted = (value: string) => Object.assign(new Scalar(value), { type: Scalar.QUOTE_DOUBLE });
  doc.set("x-ready", doc.createNode({ by: quoted(marker.by), at: quoted(marker.at) }, { flow: true }));
  writeFileSync(path, yamlText(doc));
}
