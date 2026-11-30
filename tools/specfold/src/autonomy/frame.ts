// The autonomy frame: what an agent may decide alone, per category. see knowledge: /decisions/agent-latitude-levels.md
import { isRecord } from "../validate/okf.ts";

export const LEVELS = ["off", "strict", "balanced", "broad"] as const;
export type Level = (typeof LEVELS)[number];

/** Category ids in table order; `balanced` decides the first five, `broad` the first seven. */
export const CATEGORIES = [
  "naming",
  "internal-structure",
  "test-layout",
  "message-wording",
  "refactor",
  "edge-case",
  "dev-dependency",
  "runtime-dependency",
  "public-interface",
  "scope",
  "foreign-files",
  "security",
  "secrets",
  "permissions",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Categories that are never delegated, through any list or level. */
export const FLOOR: readonly Category[] = ["scope", "foreign-files", "security", "secrets", "permissions"];

export type Effect = "ask" | "decide" | "park";
export type Source = "default" | "level" | "specfold.yaml" | "local" | "brief" | "floor";

export const DEFAULT_MAX_ASSUMPTIONS = 10;

/** `autonomy` from specfold.yaml, after validation. */
export interface AutonomySetting {
  level: Level;
  /** Whether `level` was set in specfold.yaml or is the default. */
  levelSet: boolean;
  decide: Category[];
  park: Category[];
  maxAssumptions: number;
}

/** `autonomy` from `.specfold/local.yaml`: may only tighten the repository frame. */
export interface LocalAutonomy {
  level?: Level;
  park: Category[];
  maxAssumptions?: number;
}

/** A change's `Agent latitude` section in brief.md. */
export interface BriefLatitude {
  decide: Category[];
  park: Category[];
}

export interface FrameEntry {
  id: Category;
  effect: Effect;
  source: Source;
}

export interface Frame {
  level: Level;
  levelSource: "default" | "specfold.yaml" | "local";
  maxAssumptions: number;
  categories: FrameEntry[];
}

export const DEFAULT_SETTING: AutonomySetting = {
  level: "off",
  levelSet: false,
  decide: [],
  park: [],
  maxAssumptions: DEFAULT_MAX_ASSUMPTIONS,
};

export const isLevel = (v: unknown): v is Level => LEVELS.includes(v as Level);
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);

/** Problems of a pair of `decide`/`park` lists, keys named `<prefix>decide`: unknown ids, floor ids in `decide`, ids in both. */
export function listErrors(
  decide: unknown[],
  park: unknown[],
  prefix: string,
): { key: "decide" | "park"; message: string }[] {
  const errors: { key: "decide" | "park"; message: string }[] = [];
  for (const [key, list] of [
    ["decide", decide],
    ["park", park],
  ] as const) {
    for (const id of list)
      if (!isCategory(id))
        errors.push({
          key,
          message: `'${prefix}${key}' has unknown category '${String(id)}'; known: ${CATEGORIES.join(", ")}`,
        });
  }
  for (const id of decide)
    if (FLOOR.includes(id as Category))
      errors.push({
        key: "decide",
        message: `'${prefix}decide' lists '${String(id)}', which is in the hard floor and never delegated`,
      });
  for (const id of decide)
    if (park.includes(id))
      errors.push({
        key: "decide",
        message: `'${String(id)}' is in both '${prefix}decide' and '${prefix}park'`,
      });
  return errors;
}

function idList(v: unknown, key: string, errors: string[]): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) {
    errors.push(`'${key}' must be a list of category ids`);
    return [];
  }
  return v;
}

/** `autonomy` from specfold.yaml; returns the setting and every problem found, the setting only when there are none. */
export function parseAutonomy(value: unknown): { setting?: AutonomySetting; errors: string[] } {
  if (value === undefined || value === null) return { setting: DEFAULT_SETTING, errors: [] };
  if (!isRecord(value)) return { errors: ["'autonomy' must be a mapping"] };
  const errors: string[] = [];
  const level = value.level ?? "off";
  if (!isLevel(level))
    errors.push(`'autonomy.level' is '${String(level)}'; allowed values: ${LEVELS.join(", ")}`);
  const decide = idList(value.decide, "autonomy.decide", errors);
  const park = idList(value.park, "autonomy.park", errors);
  errors.push(...listErrors(decide, park, "autonomy.").map((e) => e.message));
  const max = value.max_assumptions ?? DEFAULT_MAX_ASSUMPTIONS;
  if (typeof max !== "number" || !Number.isInteger(max) || max < 1)
    errors.push(`'autonomy.max_assumptions' is '${String(max)}'; it must be a positive integer`);
  if (errors.length > 0) return { errors };
  return {
    setting: {
      level: level as Level,
      levelSet: value.level !== undefined && value.level !== null,
      decide: decide as Category[],
      park: park as Category[],
      maxAssumptions: max as number,
    },
    errors,
  };
}

/** `autonomy` from `.specfold/local.yaml`, checked against the repository setting: it may only tighten. */
export function parseLocalAutonomy(
  value: unknown,
  repo: AutonomySetting,
  file: string,
): { local?: LocalAutonomy; errors: string[] } {
  if (value === undefined || value === null) return { local: { park: [] }, errors: [] };
  if (!isRecord(value)) return { errors: [`${file}: 'autonomy' must be a mapping`] };
  const errors: string[] = [];
  if (value.decide !== undefined)
    errors.push(`${file}: 'autonomy.decide' is not allowed; a personal override may only tighten the frame`);
  let level: Level | undefined;
  if (value.level !== undefined) {
    if (!isLevel(value.level))
      errors.push(
        `${file}: 'autonomy.level' is '${String(value.level)}'; allowed values: ${LEVELS.join(", ")}`,
      );
    else if (LEVELS.indexOf(value.level) > LEVELS.indexOf(repo.level))
      errors.push(
        `${file}: 'autonomy.level' is '${value.level}', above the repository's '${repo.level}'; a personal override may only tighten the frame`,
      );
    else level = value.level;
  }
  const park = idList(value.park, `${file}: autonomy.park`, errors);
  for (const id of park)
    if (!isCategory(id))
      errors.push(
        `${file}: 'autonomy.park' has unknown category '${String(id)}'; known: ${CATEGORIES.join(", ")}`,
      );
  let maxAssumptions: number | undefined;
  if (value.max_assumptions !== undefined) {
    const max = value.max_assumptions;
    if (typeof max !== "number" || !Number.isInteger(max) || max < 1)
      errors.push(`${file}: 'autonomy.max_assumptions' is '${String(max)}'; it must be a positive integer`);
    else if (max > repo.maxAssumptions)
      errors.push(
        `${file}: 'autonomy.max_assumptions' is ${max}, above the repository's ${repo.maxAssumptions}; a personal override may only tighten the frame`,
      );
    else maxAssumptions = max;
  }
  if (errors.length > 0) return { errors };
  return {
    local: {
      ...(level !== undefined ? { level } : {}),
      park: park as Category[],
      ...(maxAssumptions !== undefined ? { maxAssumptions } : {}),
    },
    errors,
  };
}

function levelEffect(level: Level, id: Category): Effect {
  if (level === "off") return "ask";
  const i = CATEGORIES.indexOf(id);
  if (level === "balanced" && i < 5) return "decide";
  if (level === "broad" && i < 7) return "decide";
  return "park";
}

/**
 * The effective frame. With a level other than off: the brief, then specfold.yaml's lists, then the level;
 * the personal override tightens after that, and the hard floor applies last. With off, every category asks.
 */
export function resolveFrame(setting: AutonomySetting, local?: LocalAutonomy, brief?: BriefLatitude): Frame {
  const level = local?.level ?? setting.level;
  const levelSource = local?.level !== undefined ? "local" : setting.levelSet ? "specfold.yaml" : "default";
  const maxAssumptions = Math.min(setting.maxAssumptions, local?.maxAssumptions ?? setting.maxAssumptions);
  const categories = CATEGORIES.map((id): FrameEntry => {
    if (level === "off") return { id, effect: "ask", source: levelSource };
    if (FLOOR.includes(id)) return { id, effect: "park", source: "floor" };
    let entry: FrameEntry;
    if (brief?.decide.includes(id)) entry = { id, effect: "decide", source: "brief" };
    else if (brief?.park.includes(id)) entry = { id, effect: "park", source: "brief" };
    else if (setting.decide.includes(id)) entry = { id, effect: "decide", source: "specfold.yaml" };
    else if (setting.park.includes(id)) entry = { id, effect: "park", source: "specfold.yaml" };
    else entry = { id, effect: levelEffect(setting.level, id), source: "level" };
    // the personal override only tightens: a lower level or an extra park entry turns decide into park
    if (entry.effect === "decide" && local) {
      const lowered = local.level !== undefined && levelEffect(local.level, id) !== "decide";
      if (lowered || local.park.includes(id)) entry = { id, effect: "park", source: "local" };
    }
    return entry;
  });
  return { level, levelSource, maxAssumptions, categories };
}
