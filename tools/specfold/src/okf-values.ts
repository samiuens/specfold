// OKF v0.3 value semantics shared by validate, lookup, audit and gate.
// see knowledge: /index.md

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for null, an empty string and an empty list: the key counts as absent. */
export function isAbsent(value: unknown): boolean {
  return value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

/** A shallow copy without top-level absent values; nested values stay as they are. */
export function withoutAbsent(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => !isAbsent(value)));
}

/** `<producer>/<version>`, or `<scheme>:<id>` with a lowercase word as scheme. */
export function isActor(by: unknown): boolean {
  if (typeof by !== "string") return false;
  return /^[^/\s:]+\/\S+$/.test(by) || /^[a-z]+:\S+$/.test(by);
}
