/**
 * The limits, kept as one marked block in the text of an ordinary automation:
 *
 * [workload-limits]
 * - tasks 6, CPU 70%, memory 85% | home | "Studio desktop"
 * - tasks no limit, CPU 100%, memory 80% | 7c1e | "Travel laptop"
 * [/workload-limits]
 *
 * One line for each computer: its three limits, its id (the first mate's own computer is
 * `home`) and its name, quoted as JSON so any name fits on one line. `no limit` for tasks and
 * 100% for CPU and memory mean no limit. The order of the lines is the order of the computers.
 *
 * Reading is strict and writing is small: a block with one line that does not read is not
 * touched at all, and a save changes one computer's line and leaves every other character of
 * the text as it was.
 */

export type Limits = { tasks: number | null; cpu: number; memory: number };
export type Entry = Limits & { id: string; name: string };

export const NO_LIMITS: Limits = { tasks: null, cpu: 100, memory: 100 };
export const HOME = "home";
export const OPEN = "[workload-limits]";
export const CLOSE = "[/workload-limits]";
/** Past this a number is a slip of the hand, not a limit. */
export const MOST_TASKS = 999;

export const STEP = 5;
export const LEAST = 10;
export const FULL = 100;

const isShare = (n: number) => Number.isInteger(n) && n >= LEAST && n <= FULL && n % STEP === 0;
export const validLimits = (l: Limits): boolean =>
  (l.tasks === null || (Number.isInteger(l.tasks) && l.tasks >= 0 && l.tasks <= MOST_TASKS)) && isShare(l.cpu) && isShare(l.memory);

export const sameLimits = (a: Limits, b: Limits): boolean => a.tasks === b.tasks && a.cpu === b.cpu && a.memory === b.memory;

export const lineOf = (e: Entry): string =>
  `- tasks ${e.tasks === null ? "no limit" : e.tasks}, CPU ${e.cpu}%, memory ${e.memory}% | ${e.id} | ${JSON.stringify(e.name)}`;

const LINE = /^\s*- tasks (no limit|\d{1,3}), CPU (\d{1,3})%, memory (\d{1,3})% \| (\S+) \| (".*")\s*$/s;

function entryOf(line: string): Entry | null {
  const found = LINE.exec(line);
  if (!found) return null;
  const [, tasks, cpu, memory, id, quoted] = found as unknown as [string, string, string, string, string, string];
  let name: unknown;
  try {
    name = JSON.parse(quoted);
  } catch {
    return null;
  }
  if (typeof name !== "string") return null;
  const entry: Entry = { id, name, tasks: tasks === "no limit" ? null : Number(tasks), cpu: Number(cpu), memory: Number(memory) };
  return validLimits(entry) ? entry : null;
}

type Line = { from: number; to: number; text: string };

/** Each line with its place in the text; `to` stops before the line's own ending, `\r\n` included. */
function linesOf(text: string): Line[] {
  const lines: Line[] = [];
  let from = 0;
  while (from <= text.length) {
    const end = text.indexOf("\n", from);
    const stop = end === -1 ? text.length : end;
    const to = stop > from && text[stop - 1] === "\r" ? stop - 1 : stop;
    lines.push({ from, to, text: text.slice(from, to) });
    if (end === -1) break;
    from = end + 1;
  }
  return lines;
}

type Found =
  | { state: "none" }
  | { state: "broken" }
  | { state: "ok"; entries: (Entry & Line)[]; close: Line; ending: string };

function find(text: string): Found {
  const lines = linesOf(text);
  const opens = lines.filter((line) => line.text.trim() === OPEN);
  const closes = lines.filter((line) => line.text.trim() === CLOSE);
  if (opens.length === 0 && closes.length === 0) return { state: "none" };
  const [open] = opens;
  const [close] = closes;
  if (opens.length !== 1 || closes.length !== 1 || !open || !close || close.from < open.from) return { state: "broken" };
  const entries: (Entry & Line)[] = [];
  for (const line of lines) {
    if (line.from <= open.from || line.from >= close.from || line.text.trim() === "") continue;
    const entry = entryOf(line.text);
    if (!entry || entries.some((other) => other.id === entry.id)) return { state: "broken" };
    entries.push({ ...entry, ...line });
  }
  return { state: "ok", entries, close, ending: text.slice(open.to, text.indexOf("\n", open.to) + 1) };
}

export type Block = { state: "none" } | { state: "broken" } | { state: "ok"; entries: Entry[] };

export function readBlock(text: string): Block {
  const found = find(text);
  if (found.state !== "ok") return found;
  return { state: "ok", entries: found.entries.map(({ id, name, tasks, cpu, memory }) => ({ id, name, tasks, cpu, memory })) };
}

/**
 * The text with this one computer's line replaced, or added after the last one; null when the
 * block cannot be read or the limits are not ones, so nothing is sent.
 */
export function writeEntry(text: string, entry: Entry): string | null {
  const found = find(text);
  if (found.state !== "ok" || !validLimits(entry) || !/^\S+$/.test(entry.id)) return null;
  const line = lineOf(entry);
  const own = found.entries.find((other) => other.id === entry.id);
  if (own) return text.slice(0, own.from) + line + text.slice(own.to);
  return text.slice(0, found.close.from) + line + found.ending + text.slice(found.close.from);
}
