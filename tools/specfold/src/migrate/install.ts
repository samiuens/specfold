import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { parse } from "yaml";
import { applyLinks, applyOmp, listSkills, planLinks, planOmp } from "../agents/sync.ts";
import { parseText } from "../bundle.ts";
import { EnvError, UsageError } from "../errors.ts";
import { installHooks, writeIfChanged } from "../hooks/install.ts";
import { OMP_CONFIG } from "../omp/config.ts";
import { openspecBinary } from "../openspec.ts";
import { SETTINGS_FILE } from "../permissions/render.ts";
import { planLines, syncPermissions } from "../permissions/sync.ts";
import { UNATTENDED_FILE } from "../permissions/unattended.ts";
import { profileFiles } from "../profile.ts";
import {
  CONFIG_FILE,
  type Config,
  loadConfig,
  type Profile,
  parseProfile,
  TOOLS,
  type Tool,
} from "../repo.ts";
import { applyBlock, blockStyle, type Merged } from "./blocks.ts";
import { detect } from "./detect.ts";
import { fillStack, mergeOpenspecConfig, mergeSettings } from "./merge.ts";

export const MANIFEST_PATH = ".specfold/manifest.json";
/** `--tools` without the flag: Claude Code and every tool that reads `.agents/skills/`. */
export const DEFAULT_TOOLS: Tool[] = ["agents", "claude"];

/** The weekly upgrade workflow: shipped inactive, turned on by copying it to `active`. */
export const UPGRADE_WORKFLOW = {
  shipped: ".specfold/workflows/specfold-upgrade.yml",
  active: ".github/workflows/specfold-upgrade.yml",
} as const;
export const UPGRADE_WORKFLOW_NOTE =
  "add the SPECFOLD_TOKEN secret (Settings > Secrets and variables > Actions): a token that can read the Specfold kit's releases and write contents, pull requests and workflows in this repository; a fine-grained token works when both repositories have the same owner, otherwise use a classic token with repo and workflow";

/** The omp hook adapter: shipped inactive, installed as `active` when `tools` lists omp. see knowledge: /references/omp.md */
export const OMP_ADAPTER = {
  shipped: ".specfold/tools/omp/hooks/pre/specfold.ts",
  active: ".omp/hooks/pre/specfold.ts",
} as const;

/** The `--tools` value of migrate install and init: a comma-separated list of `TOOLS` that includes `agents`. */
export function parseTools(value: string | undefined): Tool[] {
  if (value === undefined) return [...DEFAULT_TOOLS];
  const tools = value.split(",").map((t) => t.trim());
  const unknown = tools.filter((t) => !(TOOLS as readonly string[]).includes(t));
  if (unknown.length > 0 || !tools.includes("agents"))
    throw new UsageError(
      `--tools takes a comma-separated list of ${TOOLS.join(", ")} that includes 'agents', got '${value}'`,
    );
  return TOOLS.filter((t) => tools.includes(t));
}

/** The tools `openspec init` knows; omp reads `.agents/skills/` and has no OpenSpec tool id. */
export const openspecTools = (tools: Tool[]) => tools.filter((t) => t !== "omp");

/** The omp part of agents sync, for init and install: role files and task settings, as actions. */
export function syncOmp(config: Config): { path: string; action: string }[] {
  const plan = planOmp(config);
  applyOmp(config.root, plan);
  return [
    ...plan.roles.filter((r) => r.action !== "kept").map((r) => ({ path: r.path, action: r.action })),
    ...(plan.configText === undefined
      ? []
      : [{ path: OMP_CONFIG, action: `set ${plan.settings.map((s) => s.target).join(", ")}` }]),
  ];
}

/** `tools` in specfold.yaml set by a line edit, keeping comments: the existing line replaced, else added before `agents:`. */
export function setTools(text: string, tools: Tool[]): string {
  const line = `tools: [${tools.join(", ")}]`;
  if (/^tools:.*$/m.test(text)) return text.replace(/^tools:.*?(?=[ \t]+#|$)/m, line);
  if (/^agents:/m.test(text)) return text.replace(/^((?:#.*\n)*)agents:/m, `${line}\n\n$1agents:`);
  return `${text.endsWith("\n") ? text : `${text}\n`}${line}\n`;
}

export interface InstallOptions {
  /** Git root of the repository being migrated. */
  root: string;
  /** Unpacked template folder. */
  from: string;
  tools: Tool[];
  /** `--profile`; the file set and block variants to install. Defaults to full. */
  profile?: Profile | undefined;
  stack?: string | undefined;
  sourceGlobs?: string[] | undefined;
  ref?: string | undefined;
  /** `--upgrade-workflow`: turn on the weekly upgrade workflow. */
  upgradeWorkflow?: boolean | undefined;
}

export interface InstallResult {
  actions: { path: string; action: string }[];
  conflicts: { path: string; reason: string }[];
  /** What the user still has to run, such as `lefthook install`. */
  notes: string[];
}

const REQUIRED = [CONFIG_FILE, "scripts/specfold.mjs", "openspec/schemas/specfold"];
export const BLOCK_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  ".github/pull_request_template.md",
  ".gitignore",
  ".github/CODEOWNERS",
  ".gitattributes",
  ".worktreeinclude",
];
export const sha256 = (data: string | Buffer) => `sha256:${createHash("sha256").update(data).digest("hex")}`;

/** Every file below `dir` (dot files included) as a path relative to `base`, sorted. */
export function filesUnder(base: string, dir: string): string[] {
  const abs = join(base, dir);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [dir];
  return readdirSync(abs, { withFileTypes: true })
    .flatMap((d) =>
      d.isDirectory() ? filesUnder(base, `${dir}/${d.name}`) : d.isFile() ? [`${dir}/${d.name}`] : [],
    )
    .sort();
}

/**
 * The files only the kit changes: the CLI, the schema, the skills, the gate workflows, the inactive
 * upgrade workflow and omp adapter, the profile block variants and the subagents (the source of the
 * omp roles too), limited to the profile's file set.
 */
export function kitOwned(from: string, tools: Tool[], profile: Profile = "full"): string[] {
  const paths = [
    "scripts/specfold.mjs",
    "openspec/schemas/specfold",
    ".agents/skills",
    ".specfold/workflows",
    ".specfold/profiles",
    ".specfold/tools",
    ".github/workflows/specfold-gate.yml",
    ".github/workflows/specfold-gate-comment.yml",
    ...(tools.includes("claude") || tools.includes("omp") ? [".claude/agents"] : []),
  ].flatMap((p) => filesUnder(from, p));
  return profileFiles(paths, profile);
}

export interface Manifest {
  files: Record<string, string>;
  blocks: Record<string, string>;
  /** The installed profile; a manifest without one is a full install. */
  profile?: Profile;
}

/** The file and block hashes of an earlier install; empty when there is none or it cannot be read. */
export function readManifest(path: string): Manifest {
  try {
    const data = JSON.parse(readFileSync(path, "utf8")) as Partial<Manifest>;
    return {
      files: data.files ?? {},
      blocks: data.blocks ?? {},
      ...(data.profile === "knowledge" || data.profile === "full" ? { profile: data.profile } : {}),
    };
  } catch {
    return { files: {}, blocks: {} };
  }
}

/** The profile to install: `--profile`, else the existing settings' value, else full; a differing flag fails. */
export function installProfile(root: string, flag: Profile | undefined): Profile {
  const path = join(root, CONFIG_FILE);
  if (!existsSync(path)) return flag ?? "full";
  const data = parse(readFileSync(path, "utf8")) as { profile?: unknown } | null;
  const current = parseProfile(data?.profile);
  if (flag !== undefined && flag !== current)
    throw new EnvError(
      `${CONFIG_FILE} sets profile '${current}' but --profile is '${flag}'; switching profiles at install is not supported`,
    );
  return current;
}

/** Fails before any write when the template folder is incomplete or OpenSpec is needed but missing. */
function preflight(o: InstallOptions, profile: Profile): void {
  const missing = REQUIRED.filter((p) => !existsSync(join(o.from, p)));
  if (missing.length > 0)
    throw new EnvError(`--from ${o.from} is not a Specfold template folder: missing ${missing.join(", ")}`);
  if (profile === "knowledge" || existsSync(join(o.root, "openspec/config.yaml"))) return;
  const bin = openspecBinary(o.root);
  try {
    execFileSync(bin.command, ["--version"], { stdio: "ignore" });
  } catch {
    throw new EnvError(
      `openspec is not installed (looked for ${bin.command}); it sets up openspec/ for this repository`,
    );
  }
}

/** Runs `openspec init` with the tools OpenSpec knows (`openspecTools`). */
export function openspecInit(root: string, tools: Tool[]): void {
  const bin = openspecBinary(root);
  try {
    execFileSync(bin.command, ["init", "--tools", openspecTools(tools).join(",")], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NO_COLOR: "1" },
    });
  } catch (error) {
    const reason = String((error as { stderr?: unknown }).stderr ?? "")
      .trim()
      .split("\n")
      .at(-1);
    throw new EnvError(`openspec init failed${reason ? `: ${reason}` : ""}`);
  }
}

// line edits keep the template's comments and its JSON-style lists
export const setSourceGlobs = (text: string, globs: string[]) =>
  text.replace(/^source_globs:.*$/m, `source_globs: ${JSON.stringify(globs)}`);

/** No skill link targets: the repository does not use Claude Code. */
export const clearAgentTargets = (text: string) =>
  text.replace(/^(agents:\n(?:#.*\n)*\s+targets:).*$/m, "$1 []");

/** `profile` set to a value: the existing line replaced, or a line added after `kit_version`. */
export function setProfile(text: string, profile: Profile): string {
  if (/^profile:.*$/m.test(text)) return text.replace(/^profile:[^\n#]*/m, `profile: ${profile}`);
  return text.replace(/^(kit_version:.*\n)/m, `$1profile: ${profile}\n`);
}

/** `gate.escape_label` set to a value, keeping the line's comment. */
export const setEscapeLabel = (text: string, label: string) =>
  text.replace(/^(\s+escape_label:)[ \t]*[^\s#]+/m, `$1 ${label}`);

/** Types and top-level folders of an existing bundle's concepts, in order of first appearance by path. */
export function bundleSettings(root: string): { types: string[]; folders: string[] } {
  const types: string[] = [];
  const folders: string[] = [];
  for (const p of filesUnder(root, "knowledge")) {
    const name = p.split("/").at(-1) as string;
    if (!p.endsWith(".md") || name === "index.md" || name === "log.md") continue;
    const data = parseText(p, readFileSync(join(root, p), "utf8")).frontmatter?.data as
      | { type?: unknown }
      | undefined;
    if (typeof data?.type !== "string" || data.type.trim() === "") continue;
    if (!types.includes(data.type)) types.push(data.type);
    const parts = p.split("/");
    const folder = parts.length > 2 ? (parts[1] as string) : undefined;
    if (folder !== undefined && !folders.includes(folder)) folders.push(folder);
  }
  return { types, folders };
}

/** `types` and `folders` with an existing bundle's extra entries appended by line edits, keeping comments. */
export function addBundleSettings(text: string, bundle: { types: string[]; folders: string[] }): string {
  const data = parse(text) as { types?: unknown; folders?: unknown } | null;
  const types = Array.isArray(data?.types) ? data.types.map(String) : [];
  const folders = data?.folders && typeof data.folders === "object" ? Object.keys(data.folders) : [];
  const extraTypes = bundle.types.filter((t) => !types.includes(t));
  const extraFolders = bundle.folders.filter((f) => !folders.includes(f));
  const lines = text.split("\n");
  /** The index after the last indented line of the top-level block `key:`. */
  const blockEnd = (key: string) => {
    const start = lines.findIndex((l) => l === `${key}:`);
    if (start === -1) return -1;
    let end = start + 1;
    while (end < lines.length && /^\s+\S/.test(lines[end] as string)) end++;
    return end;
  };
  const insert = (key: string, added: string[]) => {
    if (added.length === 0) return;
    const at = blockEnd(key);
    if (at === -1) lines.push(`${key}:`, ...added);
    else lines.splice(at, 0, ...added);
  };
  const scalar = (t: string) => (/^[\w][\w .-]*$/.test(t) ? t : JSON.stringify(t));
  insert(
    "types",
    extraTypes.map((t) => `  - ${scalar(t)}`),
  );
  insert(
    "folders",
    extraFolders.map((f) => `  ${f}: {}`),
  );
  return lines.join("\n");
}

/** The template's specfold.yaml with this repository's source globs, tools and profile, and no skill targets without Claude Code. */
function projectSettings(text: string, globs: string[], tools: Tool[], profile: Profile): string {
  let out = setTools(setSourceGlobs(text, globs), tools);
  if (profile === "knowledge") out = setEscapeLabel(setProfile(out, profile), "no-knowledge");
  return tools.includes("claude") ? out : clearAgentTargets(out);
}

/** The manifest's text: sorted keys and no time, so an unchanged install writes the same bytes. */
export function manifestText(
  kitVersion: string,
  ref: string | undefined,
  m: Manifest,
  profile: Profile = "full",
): string {
  const sorted = (r: Record<string, string>) =>
    Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify(
    {
      manifest_version: 1,
      kit_version: kitVersion,
      profile,
      ...(ref ? { ref } : {}),
      files: sorted(m.files),
      blocks: sorted(m.blocks),
    },
    null,
    2,
  )}\n`;
}

/** Folder of the template holding a profile's block variants. */
export const profileDir = (profile: Profile) => `.specfold/profiles/${profile}`;

/** The template's block content for a profile: its variant when the template ships one, else the full file. */
export function blockContent(from: string, path: string, profile: Profile): string {
  const variant = join(from, profileDir(profile), path);
  return readFileSync(profile !== "full" && existsSync(variant) ? variant : join(from, path), "utf8");
}

/** Whether a line `@AGENTS.md` stands outside Specfold's managed block. */
function importsAgentsOutside(text: string): boolean {
  let inside = false;
  for (const l of text.split("\n").map((x) => x.trim())) {
    if (l === "<!-- specfold:start -->") inside = true;
    else if (l === "<!-- specfold:end -->") inside = false;
    else if (!inside && l === "@AGENTS.md") return true;
  }
  return false;
}

/** Installs the kit into `o.root` without overwriting anything the repository already has. */
export function installKit(o: InstallOptions): InstallResult {
  const profile = installProfile(o.root, o.profile);
  preflight(o, profile);
  const result: InstallResult = { actions: [], conflicts: [], notes: [] };
  const act = (path: string, action: string) => result.actions.push({ path, action });
  const conflict = (path: string, reason: string) => result.conflicts.push({ path, reason });
  const abs = (p: string) => join(o.root, p);
  const read = (p: string) => (existsSync(abs(p)) ? readFileSync(abs(p), "utf8") : undefined);
  const template = (p: string) => readFileSync(join(o.from, p), "utf8");
  const put = (p: string, data: string | Buffer, mode?: number) => {
    mkdirSync(dirname(abs(p)), { recursive: true });
    writeFileSync(abs(p), data);
    if (mode !== undefined) chmodSync(abs(p), mode);
  };
  const merged = (p: string, m: Merged, action: string) => {
    if ("conflict" in m) conflict(p, m.conflict);
    else if (m.changed) {
      put(p, m.text);
      act(p, action);
    }
    return !("conflict" in m);
  };
  const manifest = { files: {} as Record<string, string>, blocks: {} as Record<string, string> };
  // a file in conflict keeps the hash it was installed with: the base of a later three-way upgrade
  const previous = readManifest(abs(MANIFEST_PATH));
  const claude = o.tools.includes("claude");
  const found = detect(o.root);
  const stack = o.stack ?? (found.stack.length > 0 ? found.stack.join(", ") : undefined);

  // openspec init runs on a repository without openspec/ before anything else is written there;
  // the knowledge profile leaves openspec/ alone
  const openspec = profile === "full";
  const freshOpenspec = openspec && !existsSync(abs("openspec/config.yaml"));
  if (freshOpenspec) {
    openspecInit(o.root, o.tools);
    act("openspec/", `run openspec init --tools ${openspecTools(o.tools).join(",")}`);
  }

  for (const p of kitOwned(o.from, o.tools, profile)) {
    const data = readFileSync(join(o.from, p));
    if (!existsSync(abs(p))) {
      put(p, data, statSync(join(o.from, p)).mode & 0o777);
      act(p, "write");
    } else if (!readFileSync(abs(p)).equals(data)) {
      conflict(p, "differs from the kit's copy; left unchanged");
      if (previous.files[p]) manifest.files[p] = previous.files[p];
      continue;
    }
    manifest.files[p] = sha256(data);
  }

  /** A shipped inactive file copied to its active path; a differing local copy keeps its earlier hash. */
  const activate = (shipped: string, p: string, note?: string) => {
    const data = readFileSync(join(o.from, shipped));
    if (!existsSync(abs(p))) {
      put(p, data);
      act(p, "write");
      if (note) result.notes.push(note);
      manifest.files[p] = sha256(data);
    } else if (!readFileSync(abs(p)).equals(data)) {
      conflict(p, "differs from the kit's copy; left unchanged");
      if (previous.files[p]) manifest.files[p] = previous.files[p];
    } else manifest.files[p] = sha256(data);
  };
  // the upgrade workflow is on with the flag, or when an earlier install turned it on
  if (
    (o.upgradeWorkflow || previous.files[UPGRADE_WORKFLOW.active]) &&
    existsSync(join(o.from, UPGRADE_WORKFLOW.shipped))
  )
    activate(UPGRADE_WORKFLOW.shipped, UPGRADE_WORKFLOW.active, UPGRADE_WORKFLOW_NOTE);
  if (o.tools.includes("omp") && existsSync(join(o.from, OMP_ADAPTER.shipped)))
    activate(OMP_ADAPTER.shipped, OMP_ADAPTER.active);

  for (const p of BLOCK_FILES) {
    if (p === "CLAUDE.md" && !claude) continue;
    const content = blockContent(o.from, p, profile);
    const existing = read(p);
    // a bare import outside the block already does the block's job; text outside the markers stays untouched
    const body =
      p === "CLAUDE.md" && existing !== undefined && importsAgentsOutside(existing)
        ? content.replace(/^@AGENTS\.md\n+/m, "")
        : content;
    if (merged(p, applyBlock(existing, body, blockStyle(p)), "block")) manifest.blocks[p] = sha256(content);
    else if (previous.blocks[p]) manifest.blocks[p] = previous.blocks[p];
  }
  if (claude) {
    const current = read(".claude/settings.json");
    const settings = mergeSettings(current, template(".claude/settings.json"));
    merged(".claude/settings.json", settings, current === undefined ? "write" : "merge");
  }

  if (read(CONFIG_FILE) === undefined) {
    put(
      CONFIG_FILE,
      addBundleSettings(
        projectSettings(template(CONFIG_FILE), o.sourceGlobs ?? found.sourceGlobs, o.tools, profile),
        bundleSettings(o.root),
      ),
    );
    act(CONFIG_FILE, "write");
  }
  for (const p of filesUnder(o.from, "knowledge"))
    if (!existsSync(abs(p))) {
      put(p, readFileSync(join(o.from, p)));
      act(p, "write");
    }

  const config = template("openspec/config.yaml");
  if (freshOpenspec) {
    put("openspec/config.yaml", fillStack(config, stack));
    act("openspec/config.yaml", "write");
  } else if (openspec) {
    merged(
      "openspec/config.yaml",
      mergeOpenspecConfig(read("openspec/config.yaml") as string, config, stack),
      "merge",
    );
  }

  const settings = loadConfig(o.root);
  const skills = listSkills(o.root);
  if (skills) {
    const links = planLinks(o.root, skills, settings.agentTargets).filter((l) => l.action !== "kept");
    applyLinks(o.root, links);
    for (const l of links) act(l.path, l.action);
  }
  for (const a of syncOmp(settings)) act(a.path, a.action);
  // the sync settles the rules it owns after the merge; an invalid setting leaves the file as merged
  if (claude || o.tools.includes("omp")) {
    const permissions = syncPermissions(settings, false);
    const target = claude ? SETTINGS_FILE : OMP_CONFIG;
    if (permissions.conflict) conflict(SETTINGS_FILE, `permissions sync: ${permissions.conflict}`);
    else if (permissions.unattended.conflict)
      conflict(UNATTENDED_FILE, `permissions sync: ${permissions.unattended.conflict}`);
    else if (permissions.problems.length > 0)
      conflict(target, `permissions sync: ${planLines(permissions).join("; ")}`);
    else {
      if (permissions.text !== undefined) act(SETTINGS_FILE, "run permissions sync");
      if (permissions.unattended.text !== undefined) act(UNATTENDED_FILE, "run permissions sync");
      if (permissions.omp?.text !== undefined) act(OMP_CONFIG, "run permissions sync");
    }
  }
  try {
    const hooks = installHooks(settings);
    for (const a of hooks.actions) act(a.path, a.action);
    if (hooks.next) result.notes.push(hooks.next);
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    conflict("git hooks", error.message);
  }

  const kitVersion = String((parse(template(CONFIG_FILE)) as { kit_version?: unknown }).kit_version ?? "");
  const text = manifestText(kitVersion, o.ref, manifest, profile);
  if (writeIfChanged(abs(MANIFEST_PATH), text)) act(MANIFEST_PATH, "write");
  return result;
}
