import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { effectiveFrame } from "../src/autonomy/effective.ts";
import type { Frame } from "../src/autonomy/frame.ts";
import { EnvError } from "../src/errors.ts";
import { requireConfig } from "../src/repo.ts";
import { tempDir } from "./helpers.ts";

/** A repository with `autonomy` set to `yaml`, an optional personal override and an optional change brief. */
function repo(autonomy: string, opts: { local?: string; brief?: string } = {}): string {
  const root = tempDir();
  writeFileSync(join(root, "specfold.yaml"), `types: [Decision]\n${autonomy}`);
  if (opts.local !== undefined) {
    mkdirSync(join(root, ".specfold"), { recursive: true });
    writeFileSync(join(root, ".specfold", "local.yaml"), opts.local);
  }
  if (opts.brief !== undefined) {
    mkdirSync(join(root, "openspec", "changes", "demo"), { recursive: true });
    writeFileSync(join(root, "openspec", "changes", "demo", "brief.md"), opts.brief);
  }
  return root;
}

const entry = (frame: Frame | undefined, id: string) => frame?.categories.find((c) => c.id === id);

function frameOf(root: string, change?: string): Frame | undefined {
  const { frame, errors } = effectiveFrame(requireConfig(root), change);
  expect(errors).toEqual([]);
  return frame;
}

const loadError = (root: string): string => {
  try {
    requireConfig(root);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvError);
    return (error as Error).message;
  }
  throw new Error("expected the settings to fail");
};

describe("autonomy frame", () => {
  // spec: specfold-autonomy#balanced-defaults
  it("decides the first five categories and parks the rest at balanced", () => {
    const frame = frameOf(repo("autonomy:\n  level: balanced\n"));
    expect(entry(frame, "naming")).toEqual({ id: "naming", effect: "decide", source: "level" });
    expect(entry(frame, "refactor")?.effect).toBe("decide");
    expect(entry(frame, "edge-case")).toEqual({ id: "edge-case", effect: "park", source: "level" });
    expect(entry(frame, "secrets")).toEqual({ id: "secrets", effect: "park", source: "floor" });
  });

  // spec: specfold-autonomy#broad-defaults
  it("decides dependencies for development but not at run time at broad", () => {
    const frame = frameOf(repo("autonomy:\n  level: broad\n"));
    expect(entry(frame, "dev-dependency")?.effect).toBe("decide");
    expect(entry(frame, "runtime-dependency")?.effect).toBe("park");
    expect(entry(frame, "public-interface")?.effect).toBe("park");
  });

  it("asks for every category at off, the default", () => {
    const frame = frameOf(repo(""));
    expect(frame?.level).toBe("off");
    expect(frame?.levelSource).toBe("default");
    expect(frame?.maxAssumptions).toBe(10);
    expect(new Set(frame?.categories.map((c) => c.effect))).toEqual(new Set(["ask"]));
  });

  // spec: specfold-autonomy#floor-category-in-decide
  it("refuses a floor category in decide", () => {
    const message = loadError(repo("autonomy:\n  level: broad\n  decide: [secrets]\n"));
    expect(message).toContain("secrets");
    expect(message).toContain("hard floor");
  });

  // spec: specfold-autonomy#unknown-category-id
  it("refuses an unknown category id, naming it and the key", () => {
    const message = loadError(repo("autonomy:\n  decide: [naming, colours]\n"));
    expect(message).toContain("colours");
    expect(message).toContain("autonomy.decide");
  });

  // spec: specfold-autonomy#category-in-both-lists
  it("refuses a category in both lists, also at off", () => {
    expect(loadError(repo("autonomy:\n  decide: [naming]\n  park: [naming]\n"))).toContain("naming");
  });

  // spec: specfold-autonomy#unknown-level
  it("refuses an unknown level, naming the allowed ones", () => {
    const message = loadError(repo("autonomy:\n  level: yolo\n"));
    for (const word of ["yolo", "off", "strict", "balanced", "broad"]) expect(message).toContain(word);
  });

  it("refuses a max_assumptions that is not a positive integer", () => {
    expect(loadError(repo("autonomy:\n  max_assumptions: 0\n"))).toContain("autonomy.max_assumptions");
  });

  // spec: specfold-autonomy#settings-list-overrides-the-level
  it("lets the settings lists override the level", () => {
    const frame = frameOf(repo("autonomy:\n  level: strict\n  decide: [naming]\n  park: [refactor]\n"));
    expect(entry(frame, "naming")).toEqual({ id: "naming", effect: "decide", source: "specfold.yaml" });
    expect(entry(frame, "refactor")).toEqual({ id: "refactor", effect: "park", source: "specfold.yaml" });
    expect(entry(frame, "test-layout")).toEqual({ id: "test-layout", effect: "park", source: "level" });
  });

  // spec: specfold-autonomy#brief-overrides-the-settings
  it("lets the brief override the settings for its change", () => {
    const root = repo("autonomy:\n  level: balanced\n  decide: [dev-dependency]\n", {
      brief: "## Wish\n\nx\n\n## Agent latitude\n\ndecide: [edge-case]\npark: [dev-dependency]\n",
    });
    const frame = frameOf(root, "demo");
    expect(entry(frame, "dev-dependency")).toEqual({ id: "dev-dependency", effect: "park", source: "brief" });
    expect(entry(frame, "edge-case")).toEqual({ id: "edge-case", effect: "decide", source: "brief" });
    expect(entry(frameOf(root), "dev-dependency")?.source).toBe("specfold.yaml");
  });

  // spec: specfold-autonomy#brief-without-the-section
  it("uses the repository frame for a brief without the section", () => {
    const frame = frameOf(repo("autonomy:\n  level: balanced\n", { brief: "## Wish\n\nx\n" }), "demo");
    expect(frame?.categories.some((c) => c.source === "brief")).toBe(false);
  });

  it("reports a floor category delegated in a brief with its line", () => {
    const root = repo("autonomy:\n  level: broad\n", {
      brief: "## Wish\n\nx\n\n## Agent latitude\n\ndecide: [naming, security]\n",
    });
    const { frame, errors } = effectiveFrame(requireConfig(root), "demo");
    expect(frame).toBeUndefined();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ file: "openspec/changes/demo/brief.md", line: 7 });
    expect(errors[0]?.message).toContain("security");
  });

  // spec: specfold-autonomy#stricter-personal-level
  it("lets a personal override tighten the frame", () => {
    const root = repo("autonomy:\n  level: balanced\n  max_assumptions: 8\n", {
      local: "autonomy:\n  level: strict\n  max_assumptions: 3\n",
    });
    const frame = frameOf(root);
    expect(frame?.level).toBe("strict");
    expect(frame?.levelSource).toBe("local");
    expect(frame?.maxAssumptions).toBe(3);
    expect(entry(frame, "naming")).toEqual({ id: "naming", effect: "park", source: "local" });
  });

  it("parks a category the personal override lists, even when the brief decides it", () => {
    const root = repo("autonomy:\n  level: broad\n", {
      local: "autonomy:\n  park: [edge-case]\n",
      brief: "## Agent latitude\n\ndecide: [edge-case]\n",
    });
    expect(entry(frameOf(root, "demo"), "edge-case")).toEqual({
      id: "edge-case",
      effect: "park",
      source: "local",
    });
  });

  it("reports a personal override that loosens the frame", () => {
    const root = repo("autonomy:\n  level: strict\n", {
      local: "autonomy:\n  level: broad\n  decide: [naming]\n  max_assumptions: 50\n",
    });
    const { frame, errors } = effectiveFrame(requireConfig(root));
    expect(frame).toBeUndefined();
    expect(errors.map((e) => e.file)).toEqual([
      ".specfold/local.yaml",
      ".specfold/local.yaml",
      ".specfold/local.yaml",
    ]);
  });
});
