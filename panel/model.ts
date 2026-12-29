import type {
  PanelAutomationRules,
  PanelComputerResourceReading,
  PanelComputerResources,
  PanelTaskBoard,
  PanelTaskRow,
} from "@infinitary/contracts";
import { type Entry, FULL, HOME, type Limits, NO_LIMITS, readBlock } from "./limits";

// --- where the limits are kept -----------------------------------------------------

/** The automation that holds the block, or why there is none to use. */
export type Kept =
  | { state: "reading" }
  | { state: "none" }
  | { state: "broken" }
  | { state: "two" }
  | { state: "unavailable" }
  | { state: "ok"; id: string; text: string; entries: Entry[] };

export function keptIn(rules: PanelAutomationRules | null): Kept {
  if (!rules) return { state: "reading" };
  // The app then sends the rules it last read, which may be old: not something to show or save on.
  if (rules.state !== "ready") return { state: "unavailable" };
  const holding = rules.rules.flatMap((rule) => {
    const block = readBlock(rule.prompt);
    return block.state === "none" ? [] : [{ rule, block }];
  });
  if (holding.length > 1) return { state: "two" };
  const [held] = holding;
  if (!held) return { state: "none" };
  if (held.block.state !== "ok") return { state: "broken" };
  return { state: "ok", id: held.rule.id, text: held.rule.prompt, entries: held.block.entries };
}

// --- CPU as an average -------------------------------------------------------------

const MINUTE = 60_000;
/** One reading is never enough to say CPU is over its limit. */
const ENOUGH = 10_000;

type Sample = { at: number; mark: string; busy: number };
export type Samples = ReadonlyMap<string, readonly Sample[]>;

/** The last minute of readings for each computer. A missed reading adds none and drops none. */
export function addSamples(before: Samples, resources: PanelComputerResources, now: number): Samples {
  const next = new Map<string, readonly Sample[]>();
  for (const { computerId, reading } of resources.computers) {
    const id = computerId ?? HOME;
    const kept = (before.get(id) ?? []).filter((sample) => sample.at > now - MINUTE);
    if (reading.status !== "fresh") {
      if (kept.length) next.set(id, kept);
      continue;
    }
    const { epoch, sequence, cpu } = reading.observation;
    const mark = `${epoch}:${sequence}`;
    const busy = Math.max(0, Math.min(1, 1 - cpu.idleFraction));
    next.set(id, kept.some((sample) => sample.mark === mark) ? kept : [...kept, { at: now - reading.ageMs, mark, busy }]);
  }
  return next;
}

// --- one computer ------------------------------------------------------------------

export type Load =
  | {
      state: "read";
      /** Whole percent, averaged over up to a minute. */
      cpu: number;
      cores: number;
      busyCores: number;
      /** Seconds of readings behind the average. */
      over: number;
      settled: boolean;
      totalBytes: number;
      /** Absent when the app could not read it: unknown, never zero. */
      memory?: { percent: number; usedBytes: number };
      pressure?: "warning" | "critical";
    }
  | { state: "unread"; why: string };

const UNREAD: Record<Extract<PanelComputerResourceReading, { status: "unknown" }>["reason"], string> = {
  missing: "No CPU or memory reading yet",
  stale: "The last CPU and memory reading is out of date",
  "out-of-reach": "Out of reach, so CPU and memory are not read",
  unsupported: "CPU and memory are not read on this computer",
  unavailable: "CPU and memory were not read this time",
  invalid: "The CPU and memory reading could not be used",
  timeout: "No CPU and memory answer in time",
};

function loadOf(id: string, reading: PanelComputerResourceReading, samples: Samples): Load {
  if (reading.status !== "fresh") return { state: "unread", why: UNREAD[reading.reason] ?? "CPU and memory were not read this time" };
  const { cpu, memory } = reading.observation;
  const own = samples.get(id) ?? [];
  const busy = own.length ? own.reduce((sum, sample) => sum + sample.busy, 0) / own.length : 1 - cpu.idleFraction;
  const [first] = own;
  const last = own[own.length - 1];
  const span = first && last ? last.at - first.at : 0;
  const used = reading.memoryUsedBytes;
  return {
    state: "read",
    cpu: Math.round(Math.max(0, Math.min(1, busy)) * 100),
    cores: cpu.logicalCpus,
    busyCores: busy * cpu.logicalCpus,
    over: Math.round(span / 1000),
    settled: span >= ENOUGH,
    totalBytes: memory.totalBytes,
    ...(typeof used === "number" && memory.totalBytes > 0
      ? { memory: { percent: Math.round((used / memory.totalBytes) * 100), usedBytes: used } }
      : {}),
    ...(memory.memoryPressure === "warning" || memory.memoryPressure === "critical" ? { pressure: memory.memoryPressure } : {}),
  };
}

export type StillTask = { row: PanelTaskRow; why: string | null; rest: string };
/** Idle is work that stopped: interrupted, or still with no reason recorded. Waiting has a reason. */
export type Tasks = { running: PanelTaskRow[]; idle: StillTask[]; waiting: StillTask[] };

export type Computer = {
  id: string;
  name: string;
  /** null when neither the person nor the block says which mate it is: never guessed. */
  seat: string | null;
  load: Load;
  /** null while the block cannot be read: unknown, never no limit. */
  limits: Limits | null;
  /** null until the tasks are read, and for a name two computers share. */
  tasks: Tasks | null;
  /** Another work computer has the same name, so its tasks cannot be told apart. */
  unclear: boolean;
  sameName: boolean;
};

const SEATS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const seatOf = (index: number): string => (SEATS[index] ? `${SEATS[index]} mate` : `mate ${index + 1}`);

/** A task that takes a place: started and not put back, a review of another task left out. */
const takesPlace = (task: PanelTaskRow): boolean =>
  task.status === "active" && task.backlogSince === undefined && !(task.parentId !== null && task.title.startsWith("Review: "));

export const isRunning = (task: PanelTaskRow): boolean => task.activity === "running" || task.activity === "starting";

export const nameOf = (task: PanelTaskRow): string => task.shortTitle ?? task.title.split(/\s+/).slice(0, 3).join(" ");

const INTERRUPTED = "interrupted";

/** Why a task that is not running stands still, from what the app records; null when it records nothing. */
export function whyIdle(task: PanelTaskRow, nameOfKey: (key: string) => string): string | null {
  const waits = task.waits ?? [];
  const has = (kind: (typeof waits)[number]["kind"]) => waits.some((wait) => wait.kind === kind);
  if (task.waitingCardId || task.captainWait || task.answerNoteId || task.minimizedCardId || has("decision")) return "waits for you";
  if (task.requiredAction && ["ready", "deferred"].includes(task.requiredAction.state)) return "waits for you";
  if (task.place?.updating) return task.place.restarting ? "its computer restarts" : "its computer updates";
  if (task.activity === "interrupted") return INTERRUPTED;
  if (task.place?.reach === "out-of-reach") return "out of reach";
  const keys = [...new Set([...task.blockedBy, ...waits.flatMap((wait) => (wait.kind === "dependency" ? (wait.taskKeys ?? []) : []))])];
  if (keys.length === 1) return `waits for ${nameOfKey(keys[0] as string)}`;
  if (keys.length > 1) return `waits for ${keys.length} tasks`;
  if (has("dependency")) return "waits for a task";
  if (has("checks") || has("run")) return "waits for checks";
  if (has("allowance")) return "waits for allowance";
  const job = waits.find((wait) => wait.kind === "job");
  if (job) return job.next ? "checks back later" : "background work";
  // Started work with a start wait is held until a time; its own words are in the task's title text.
  if (has("start")) return "waits until a set time";
  if (has("backlog")) return "waits for a start";
  if (task.requiredAction) return "waits for a step";
  if (task.place?.catchingUpSince !== undefined || (task.place?.reach && task.place.reach !== "in-reach")) return "reconnecting";
  return null;
}

function tasksOf(rows: PanelTaskRow[], nameOfKey: (key: string) => string): Tasks {
  const oldest = (a: PanelTaskRow, b: PanelTaskRow) => a.priority - b.priority || a.createdAt - b.createdAt;
  const still = rows
    .filter((row) => !isRunning(row))
    .sort(oldest)
    .map((row) => ({
      row,
      why: whyIdle(row, nameOfKey),
      rest: (row.waits ?? []).map((wait) => (wait.kind === "dependency" ? `Waits for ${wait.label}` : wait.label)).join(". "),
    }));
  return {
    running: rows.filter(isRunning).sort(oldest),
    idle: [...still.filter((task) => task.why === null), ...still.filter((task) => task.why === INTERRUPTED)],
    waiting: still.filter((task) => task.why !== null && task.why !== INTERRUPTED),
  };
}

type Listed = PanelComputerResources["computers"][number];
const idOf = (computer: Listed): string => computer.computerId ?? HOME;

/**
 * Which mate each computer is. The first mate's own computer is always the first. The others
 * follow the order the person set in the panel, then the order of the block. Without either
 * they have no number, unless there is only one of them.
 */
function seated(computers: Listed[], order: readonly string[], entries: Entry[]): { computer: Listed; seat: string | null }[] {
  const known = [...new Set([...order, ...entries.map((entry) => entry.id)])].filter((id) => id !== HOME);
  const others = computers.filter((one) => one.computerId !== null);
  const place = (computer: Listed) => known.indexOf(idOf(computer));
  const numbered = others.filter((one) => place(one) !== -1).sort((a, b) => place(a) - place(b));
  const rest = others.filter((one) => place(one) === -1);
  return [
    ...computers.filter((one) => one.computerId === null).map((computer) => ({ computer, seat: seatOf(0) })),
    ...numbered.map((computer, index) => ({ computer, seat: seatOf(index + 1) })),
    ...rest.map((computer) => ({ computer, seat: others.length === 1 ? seatOf(1) : null })),
  ];
}

/** The order with this computer one place earlier, as ids without the first mate's own. */
export function movedUp(computers: readonly Pick<Computer, "id">[], id: string): string[] {
  const ids = computers.map((one) => one.id).filter((one) => one !== HOME);
  const at = ids.indexOf(id);
  if (at > 0) ids.splice(at - 1, 2, id, ids[at - 1] as string);
  return ids;
}

const USER_LABEL = "Running as ";

/**
 * The listed label a task's computer goes by. Another user of the first mate's computer is
 * labelled in English in the list, but the board names it in the app's language, so the user's
 * name joins the two. Only such a place has words about where it is that leave its name out.
 */
function labelOf(place: NonNullable<PanelTaskRow["place"]>, labels: readonly string[]): string {
  if (labels.includes(place.name) || place.where.includes(place.name)) return place.name;
  const users = labels.filter((label) => label.startsWith(USER_LABEL) && place.name.includes(label.slice(USER_LABEL.length)));
  return users.sort((a, b) => b.length - a.length)[0] ?? place.name;
}

const otherLabels = (resources: PanelComputerResources) => resources.computers.filter((one) => one.computerId !== null).map((one) => one.label);

export function computersOf(resources: PanelComputerResources, samples: Samples, board: PanelTaskBoard | null, kept: Kept, order: readonly string[] = []): Computer[] {
  const entries = kept.state === "ok" ? kept.entries : [];
  const names = new Map((board?.tasks ?? []).map((task) => [task.key, nameOf(task)]));
  const nameOfKey = (key: string) => names.get(key) ?? key;
  const labels = otherLabels(resources);
  const placed = (board?.tasks ?? []).filter(takesPlace);
  return seated(resources.computers, order, entries).map(({ computer: { computerId, label, reading }, seat }) => {
    const id = computerId ?? HOME;
    const sameName = resources.computers.some((other) => other.computerId !== computerId && other.label === label);
    // The board names a task's computer only when it is not the first mate's own, and by name alone.
    const unclear = computerId !== null && resources.computers.filter((other) => other.computerId !== null && other.label === label).length > 1;
    const own = placed.filter((task) => (computerId === null ? !task.place : task.place && labelOf(task.place, labels) === label));
    const entry = entries.find((one) => one.id === id);
    return {
      id,
      name: label,
      seat,
      load: loadOf(id, reading, samples),
      limits: entry
        ? { tasks: entry.tasks, cpu: entry.cpu, memory: entry.memory }
        : kept.state === "ok" || kept.state === "none"
          ? NO_LIMITS
          : null,
      tasks: board && !unclear ? tasksOf(own, nameOfKey) : null,
      unclear,
      sameName,
    };
  });
}

/** Tasks on a computer the app no longer lists, so no count leaves them out unsaid. */
export function elsewhere(resources: PanelComputerResources, board: PanelTaskBoard | null): { count: number; names: string[] } {
  const labels = otherLabels(resources);
  const lost = (board?.tasks ?? []).filter((task) => takesPlace(task) && task.place && !labels.includes(labelOf(task.place, labels)));
  return { count: lost.length, names: [...new Set(lost.map((task) => task.place?.name ?? ""))] };
}

// --- what holds new tasks back -----------------------------------------------------

export const taken = (tasks: Tasks): number => tasks.running.length + tasks.idle.length + tasks.waiting.length;
export const atLimit = (percent: number, limit: number): boolean => limit < FULL && percent >= limit;

type Held = Pick<Computer, "load" | "limits" | "tasks" | "unclear">;

/** Whether a figure that was read is at or over its limit; one not read holds tasks, but is at no limit. */
export function isAtLimit({ load, limits, tasks }: Held): boolean {
  if (!limits) return false;
  return (
    (load.state === "read" &&
      ((load.settled && atLimit(load.cpu, limits.cpu)) || (load.memory !== undefined && atLimit(load.memory.percent, limits.memory)))) ||
    (limits.tasks !== null && tasks !== null && taken(tasks) >= limits.tasks)
  );
}

/** Why new tasks wait on this computer, or null when every limit allows a start. */
export function holdOf({ load, limits, tasks, unclear }: Held): string | null {
  if (!limits) return null;
  const why: string[] = [];
  const over = (what: string, percent: number, limit: number) =>
    atLimit(percent, limit) ? why.push(`${what} is ${percent > limit ? "over" : "at"} ${limit}%`) : 0;
  if (load.state === "read") {
    if (load.settled) over("CPU", load.cpu, limits.cpu);
    if (load.memory) over("memory", load.memory.percent, limits.memory);
    else if (limits.memory < FULL) why.push("memory is not read");
  } else {
    const unread = [limits.cpu < FULL ? "CPU" : "", limits.memory < FULL ? "memory" : ""].filter(Boolean);
    if (unread.length) why.push(`${unread.join(" and ")} ${unread.length > 1 ? "are" : "is"} not read`);
  }
  if (limits.tasks !== null) {
    if (tasks && taken(tasks) >= limits.tasks) why.push(limits.tasks === 0 ? "the task limit is 0" : "no place is free");
    else if (unclear) why.push("its tasks are not counted");
  }
  if (!why.length) return null;
  const said = why.length > 1 ? `${why.slice(0, -1).join(", ")} and ${why[why.length - 1]}` : why[0];
  return `New tasks wait: ${said}.`;
}

const GIB = 1024 ** 3;
export function gigabytes(bytes: number): string {
  const value = bytes / GIB;
  return value >= 100 || Math.abs(value - Math.round(value)) < 0.05 ? String(Math.round(value)) : value.toFixed(1);
}
