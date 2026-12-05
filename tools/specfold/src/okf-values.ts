// OKF v0.3 value semantics shared by validate, lookup, audit and gate.
// see knowledge: /decisions/shared-okf-value-semantics.md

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

const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function validDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Epoch milliseconds for an offset date-time (and a plain date with `dateOnly`), else undefined. */
export function parseInstant(value: unknown, options: { dateOnly?: boolean } = {}): number | undefined {
  if (typeof value !== "string") return undefined;
  const date = DATE.exec(value);
  if (date) {
    const [y, mo, d] = date.slice(1).map(Number) as [number, number, number];
    return options.dateOnly && validDate(y, mo, d) ? Date.UTC(y, mo - 1, d) : undefined;
  }
  const m = DATE_TIME.exec(value);
  if (!m) return undefined;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map((part) => (part === undefined ? 0 : Number(part))) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!validDate(y, mo, d) || h > 23 || mi > 59 || s > 59) return undefined;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : ms;
}

/** True when a `human:` verification is at or after `generated.at` (or `generated.at` is unusable). */
export function currentHumanVerification(data: Record<string, unknown>): boolean {
  const generated = isRecord(data.generated) ? data.generated : undefined;
  const generatedAt = parseInstant(generated?.at);
  const raw = data.verified;
  const events = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return events.some((event) => {
    if (!isRecord(event)) return false;
    if (typeof event.by !== "string" || !event.by.startsWith("human:")) return false;
    const at = parseInstant(event.at);
    if (at === undefined) return false;
    return generatedAt === undefined || at >= generatedAt;
  });
}
