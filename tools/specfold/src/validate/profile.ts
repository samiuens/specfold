import { existsSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { type ParsedFile, parseFile } from "../bundle.ts";
import type { Finding } from "../findings.ts";
import { isActor, parseInstant, withoutAbsent } from "../okf-values.ts";
import type { BundleRule, Rule } from "./index.ts";
import { isConcept, isRecord } from "./okf.ts";

/** Frontmatter of a concept that passed OKF-1 and OKF-2, without absent top-level values, or undefined. */
function conceptData(file: ParsedFile): Record<string, unknown> | undefined {
  const data = file.frontmatter?.data;
  if (!isConcept(file.rel) || !isRecord(data)) return undefined;
  return typeof data.type === "string" && data.type.trim() !== "" ? withoutAbsent(data) : undefined;
}

function finding(rule: string, file: ParsedFile, key: string | null, message: string, fix: string): Finding {
  return {
    rule,
    severity: "error",
    path: file.rel,
    line: key === null ? 1 : (file.frontmatter?.lineOf(key) ?? 1),
    message,
    fix,
  };
}

const nonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

export const p1: Rule = (file, ctx) => {
  const data = conceptData(file);
  const types = ctx.config?.types ?? [];
  if (!data || types.includes(data.type as string)) return [];
  return [
    finding(
      "P1",
      file,
      "type",
      `type '${data.type}' is not in specfold.yaml types`,
      `use one of: ${types.join(", ")}`,
    ),
  ];
};

export const p2: Rule = (file) => {
  const data = conceptData(file);
  if (!data) return [];
  const findings: Finding[] = [];
  if (!nonEmptyString(data.title)) {
    findings.push(finding("P2", file, "title", "missing or empty 'title'", "add a short 'title'"));
  }
  const description = data.description;
  if (!nonEmptyString(description)) {
    findings.push(
      finding("P2", file, "description", "missing or empty 'description'", "add a one-line 'description'"),
    );
  } else if (/[\r\n]/.test(description.trim())) {
    findings.push(
      finding(
        "P2",
        file,
        "description",
        "'description' spans several lines",
        "write the description as one line",
      ),
    );
  } else if ([...description].length > 160) {
    findings.push(
      finding(
        "P2",
        file,
        "description",
        `'description' has ${[...description].length} characters (max 160)`,
        "shorten the description to 160 characters",
      ),
    );
  }
  return findings;
};

const STATUSES = ["draft", "stable", "deprecated"];

export const p3: Rule = (file) => {
  const data = conceptData(file);
  if (!data || STATUSES.includes(data.status as string)) return [];
  const message =
    data.status === undefined ? "missing 'status'" : `status '${String(data.status)}' is not allowed`;
  return [
    finding(
      "P3",
      file,
      data.status === undefined ? null : "status",
      message,
      `set 'status' to ${STATUSES.join(", ")}`,
    ),
  ];
};

export const p4: Rule = (file) => {
  const data = conceptData(file);
  if (!data) return [];
  if (data.generated === undefined && data.verified === undefined) {
    return [
      finding(
        "P4",
        file,
        null,
        "neither 'generated' nor 'verified' is set",
        "add 'generated: { by: <actor>, at: <timestamp> }'",
      ),
    ];
  }
  const findings: Finding[] = [];
  const checkStamp = (key: string, value: unknown) => {
    if (!isRecord(value) || value.by === undefined || value.at === undefined) {
      findings.push(
        finding(
          "P4",
          file,
          key,
          `'${key}' entries need 'by' and 'at'`,
          "write '{ by: <actor>, at: <timestamp> }'",
        ),
      );
      return;
    }
    if (typeof value.by !== "string" || !isActor(value.by)) {
      findings.push(
        finding(
          "P4",
          file,
          key,
          `actor '${String(value.by)}' in '${key}' is malformed`,
          "use '<producer>/<version>' or '<scheme>:<id>', for example 'human:ada'",
        ),
      );
    }
  };
  if (data.generated !== undefined) checkStamp("generated", data.generated);
  if (data.verified !== undefined) {
    const entries = Array.isArray(data.verified) ? data.verified : [data.verified];
    for (const entry of entries) checkStamp("verified", entry);
  }
  return findings;
};

/** An ISO 8601 date-time with seconds optional and an explicit offset or `Z`. */
export function isTimestamp(value: unknown): boolean {
  return parseInstant(value) !== undefined;
}

const DATE_TIME_FORM = "an ISO 8601 date-time with offset, like 2026-10-26T10:00:00Z";
const DATE_OR_TIME_FORM = "an ISO 8601 date-time with offset or a date (YYYY-MM-DD)";

export const p5: Rule = (file) => {
  const data = conceptData(file);
  if (!data) return [];
  const checks: { key: string; label: string; value: unknown; dateOnly: boolean }[] = [];
  const add = (key: string, label: string, value: unknown, dateOnly: boolean) => {
    if (value !== undefined) checks.push({ key, label, value, dateOnly });
  };
  if (isRecord(data.generated)) add("generated", "generated.at", data.generated.at, false);
  const verified = Array.isArray(data.verified)
    ? data.verified
    : data.verified === undefined
      ? []
      : [data.verified];
  for (const v of verified) if (isRecord(v)) add("verified", "verified[].at", v.at, false);
  add("stale_after", "stale_after", data.stale_after, true);
  const window = (key: string, label: string, value: unknown) => {
    if (!isRecord(value)) return;
    add(key, `${label}.from`, value.from, true);
    add(key, `${label}.to`, value.to, true);
  };
  window("usage_window", "usage_window", data.usage_window);
  if (Array.isArray(data.sources)) {
    for (const s of data.sources) {
      if (!isRecord(s)) continue;
      add("sources", "sources[].last_modified", s.last_modified, true);
      window("sources", "sources[].usage_window", s.usage_window);
    }
  }
  return checks
    .filter((c) => parseInstant(c.value, { dateOnly: c.dateOnly }) === undefined)
    .map((c) =>
      finding(
        "P5",
        file,
        c.key,
        `${c.label} '${String(c.value)}' is not ${c.dateOnly ? DATE_OR_TIME_FORM : DATE_TIME_FORM}`,
        c.dateOnly
          ? "write it like 2026-10-26, 2026-10-26T10:00:00Z or 2026-10-26T10:00:00+01:00"
          : "write it like 2026-10-26T10:00:00Z or 2026-10-26T10:00:00+01:00; a plain date is not enough here",
      ),
    );
};

export const p6: Rule = (file) => {
  const data = conceptData(file);
  if (!data) return [];
  if (data.sources === undefined) {
    const raw = file.frontmatter?.data;
    return data.type === "Decision"
      ? [
          finding(
            "P6",
            file,
            isRecord(raw) && raw.sources !== undefined ? "sources" : null,
            "a Decision needs 'sources'",
            "add 'sources' with at least one { id, resource } entry",
          ),
        ]
      : [];
  }
  if (!Array.isArray(data.sources) || (data.type === "Decision" && data.sources.length === 0)) {
    return [
      finding(
        "P6",
        file,
        "sources",
        "'sources' must be a non-empty list",
        "list sources as '- { id, resource }' entries",
      ),
    ];
  }
  return data.sources
    .filter((s) => !isRecord(s) || !nonEmptyString(s.resource))
    .map(() =>
      finding(
        "P6",
        file,
        "sources",
        "a 'sources' entry has no 'resource'",
        "give every source a 'resource' path or URL",
      ),
    );
};

const NEEDS_STALE_AFTER = ["Runbook", "Interface"];

export const p7: Rule = (file) => {
  const data = conceptData(file);
  if (!data || !NEEDS_STALE_AFTER.includes(data.type as string) || data.stale_after !== undefined) return [];
  return [
    finding(
      "P7",
      file,
      null,
      `a ${data.type} needs 'stale_after'`,
      "add 'stale_after: <timestamp>' for the next review",
    ),
  ];
};

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const p8: BundleRule = (ctx, inSelection) =>
  ctx.entries
    .filter((e) => inSelection(e.rel))
    .filter((e) => {
      const name = e.rel.slice(e.rel.lastIndexOf("/") + 1);
      return e.isDir ? !KEBAB.test(name) : !(name.endsWith(".md") && KEBAB.test(name.slice(0, -3)));
    })
    .map((e) => ({
      rule: "P8",
      severity: "error" as const,
      path: e.rel,
      line: null,
      message: `${e.isDir ? "folder" : "file"} name is not kebab-case${e.isDir ? "" : " Markdown"}`,
      fix: "rename it with lowercase letters, digits and single hyphens (files end in .md)",
    }));

const NORMATIVE = /\b(SHALL|MUST)\b/;

export const p9: Rule = (file) => {
  if (!conceptData(file)) return [];
  const findings: Finding[] = [];
  let fence: string | undefined;
  file.body.split("\n").forEach((text, i) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
    if (marker) {
      if (fence === undefined) fence = marker[0];
      else if (marker[0] === fence) fence = undefined;
      return;
    }
    if (fence !== undefined) return;
    const word = NORMATIVE.exec(text.replace(/`[^`]*`/g, ""))?.[1];
    if (word) {
      findings.push({
        rule: "P9",
        severity: "error",
        path: file.rel,
        line: file.bodyStartLine + i,
        message: `normative '${word}' in knowledge`,
        fix: "move the requirement into an OpenSpec spec and describe the context here instead",
      });
    }
  });
  return findings;
};

const MAX_BODY_LINES = 300;

export const p10: Rule = (file) => {
  if (!conceptData(file)) return [];
  const lines = file.body.replace(/\n+$/, "").split("\n").length;
  if (lines <= MAX_BODY_LINES) return [];
  return [
    {
      rule: "P10",
      severity: "warning",
      path: file.rel,
      line: null,
      message: `body has ${lines} lines (more than ${MAX_BODY_LINES})`,
      fix: "split the topic into a folder with its own index.md",
    },
  ];
};

const DECISIONS = ["accepted", "rejected", "superseded"];

export const p11: Rule = (file, ctx) => {
  const data = conceptData(file);
  if (!data) return [];
  const findings: Finding[] = [];
  if (data.type === "Decision" && !DECISIONS.includes(data.decision as string)) {
    findings.push(
      finding(
        "P11",
        file,
        data.decision === undefined ? null : "decision",
        data.decision === undefined
          ? "a Decision needs 'decision'"
          : `decision '${String(data.decision)}' is not allowed`,
        `set 'decision' to ${DECISIONS.join(", ")}`,
      ),
    );
  }
  if (data.supersedes !== undefined) {
    const target =
      typeof data.supersedes === "string"
        ? resolveInBundle(ctx.bundleRoot, file.rel, data.supersedes)
        : undefined;
    if (!target || !existsSync(target)) {
      findings.push(
        finding(
          "P11",
          file,
          "supersedes",
          `superseded concept '${String(data.supersedes)}' does not exist`,
          "point 'supersedes' at an existing concept, e.g. /decisions/old.md",
        ),
      );
    }
  }
  if (data.spec !== undefined) {
    const root = ctx.config?.root;
    if (typeof data.spec !== "string" || !root || !existsSync(join(root, data.spec))) {
      findings.push(
        finding(
          "P11",
          file,
          "spec",
          `spec '${String(data.spec)}' does not exist`,
          "use the repository-relative path openspec/specs/<capability>/spec.md",
        ),
      );
    }
  }
  if (data.not !== undefined) {
    const valid =
      Array.isArray(data.not) &&
      data.not.every(
        (n) => isRecord(n) && nonEmptyString(n.term) && nonEmptyString(n.why) && nonEmptyString(n.instead),
      );
    if (!valid) {
      findings.push(
        finding(
          "P11",
          file,
          "not",
          "'not' must be a list of { term, why, instead }",
          "write each misreading as '- { term, why, instead }'",
        ),
      );
    }
  }
  return findings;
};

/** Resolves a bundle-absolute (`/x.md`) or file-relative link target to an absolute path inside the bundle. */
const BACKLOG_STATES = ["open", "promoted", "dropped"];
const PRIORITIES = ["low", "medium", "high"];
const COMMITMENT_STATES = ["open", "fulfilled", "withdrawn"];
const HUMAN = /^human:\S+$/;

/** P12: the keys of a Backlog Item. */
export const p12: Rule = (file) => {
  const data = conceptData(file);
  if (data?.type !== "Backlog Item") return [];
  const findings: Finding[] = [];
  const add = (key: string | null, message: string, fix: string) =>
    findings.push(finding("P12", file, key, message, fix));
  if (!BACKLOG_STATES.includes(data.state as string))
    add(
      "state",
      `state '${String(data.state ?? "")}' is not allowed`,
      `set 'state' to ${BACKLOG_STATES.join(", ")}`,
    );
  if (!PRIORITIES.includes(data.priority as string))
    add(
      "priority",
      `priority '${String(data.priority ?? "")}' is not allowed`,
      `set 'priority' to ${PRIORITIES.join(", ")}`,
    );
  if (!nonEmptyString(data.origin))
    add(
      "origin",
      "a Backlog Item needs 'origin'",
      "name where the idea came from: interview, retro, a change id or human",
    );
  if (data.state === "promoted" && !nonEmptyString(data.change))
    add("state", "a promoted item needs 'change'", "set 'change' to the change it was promoted to");
  if (data.state === "dropped" && !nonEmptyString(data.reason))
    add("state", "a dropped item needs 'reason'", "say in 'reason' why it was dropped");
  return findings;
};

/** P13: the keys of a Deferred Commitment; a missing committed_by only warns. */
export const p13: Rule = (file, ctx) => {
  const data = conceptData(file);
  if (data?.type !== "Deferred Commitment") return [];
  const findings: Finding[] = [];
  const add = (key: string | null, message: string, fix: string) =>
    findings.push(finding("P13", file, key, message, fix));
  if (!COMMITMENT_STATES.includes(data.state as string))
    add(
      "state",
      `state '${String(data.state ?? "")}' is not allowed`,
      `set 'state' to ${COMMITMENT_STATES.join(", ")}`,
    );
  if (!nonEmptyString(data.trigger))
    add(
      "trigger",
      "a Deferred Commitment needs 'trigger'",
      "set 'trigger' to a date (2027-01-31) or a condition (before 1.0)",
    );
  if (data.committed_by === undefined)
    findings.push({
      ...finding(
        "P13",
        file,
        null,
        "no human has committed to this yet (no 'committed_by')",
        "the person who commits runs specfold new or adds committed_by: human:<login>",
      ),
      severity: "warning",
    });
  else if (typeof data.committed_by !== "string" || !HUMAN.test(data.committed_by))
    add(
      "committed_by",
      `committed_by '${String(data.committed_by)}' is not a human:<login> actor`,
      "only a human commits; write committed_by: human:<login>",
    );
  if (data.vision !== undefined) {
    const target =
      typeof data.vision === "string" ? resolveInBundle(ctx.bundleRoot, file.rel, data.vision) : undefined;
    const linked =
      target !== undefined && existsSync(target)
        ? parseFile(ctx.bundleRoot, relative(ctx.bundleRoot, target).split(sep).join("/")).frontmatter?.data
        : undefined;
    const isVision = isRecord(linked) && linked.type === "Vision";
    if (!isVision)
      add(
        "vision",
        `vision '${String(data.vision)}' is not an existing Vision concept`,
        "link a Vision concept, e.g. /vision/product.md",
      );
  }
  if (data.state === "withdrawn" && !nonEmptyString(data.reason))
    add("state", "a withdrawn commitment needs 'reason'", "say in 'reason' why it was withdrawn");
  return findings;
};

/** P14: a Vision's horizon is a string. */
export const p14: Rule = (file) => {
  const data = conceptData(file);
  if (data?.type !== "Vision" || data.horizon === undefined || typeof data.horizon === "string") return [];
  return [finding("P14", file, "horizon", "horizon must be a string", 'quote it, e.g. horizon: "2027"')];
};

export function resolveInBundle(bundleRoot: string, fromRel: string, target: string): string | undefined {
  const clean = target.split("#")[0] ?? "";
  if (clean === "") return undefined;
  const abs = clean.startsWith("/") ? join(bundleRoot, clean) : join(bundleRoot, dirname(fromRel), clean);
  const rel = relative(bundleRoot, abs);
  return rel.startsWith("..") ? undefined : abs;
}

/** P15: `superseded_by` is one path to another concept in the bundle, on a deprecated concept. */
export const p15: Rule = (file, ctx) => {
  const data = conceptData(file);
  if (!data || data.superseded_by === undefined) return [];
  const fail = (message: string, fix: string) => [finding("P15", file, "superseded_by", message, fix)];
  const value = data.superseded_by;
  const pathFix = "point 'superseded_by' at one replacement concept, e.g. /decisions/new.md";
  if (typeof value !== "string") {
    return fail("'superseded_by' must be a single path, not a list or mapping", pathFix);
  }
  const abs = resolveInBundle(ctx.bundleRoot, file.rel, value);
  if (!abs) return fail(`superseded_by '${value}' is not a path inside the bundle`, pathFix);
  if (abs === join(ctx.bundleRoot, file.rel)) {
    return fail("a concept cannot be superseded by itself", "name the replacement concept instead");
  }
  if (!existsSync(abs)) return fail(`superseded_by '${value}' does not exist`, pathFix);
  if (!statSync(abs).isFile()) {
    return fail(
      `superseded_by '${value}' is not a file`,
      "name the replacement concept's file, not a folder",
    );
  }
  const target = parseFile(ctx.bundleRoot, relative(ctx.bundleRoot, abs).split(sep).join("/"));
  const targetData = target.frontmatter?.data;
  if (!isRecord(targetData) || !nonEmptyString(targetData.type)) {
    return fail(
      `superseded_by '${value}' is not a concept (no frontmatter with a 'type')`,
      "point at a concept file with a non-empty 'type'",
    );
  }
  if (data.status !== "deprecated") {
    return fail(
      "'superseded_by' is set but the status is not 'deprecated'",
      "set 'status: deprecated' or remove 'superseded_by'",
    );
  }
  return [];
};
