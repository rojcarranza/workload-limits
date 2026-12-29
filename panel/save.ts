import type { PanelMoveResult, PanelSettingChanges } from "@infinitary/contracts";
import { type Entry, FULL, type Limits, NO_LIMITS, sameLimits, writeEntry } from "./limits";
import type { Kept } from "./model";

export function limitWords(l: Limits): string {
  if (sameLimits(l, NO_LIMITS)) return "no limit";
  const share = (name: string, percent: number) => (percent === FULL ? `no ${name} limit` : `${name} ${percent}%`);
  const tasks = l.tasks === null ? "no task limit" : l.tasks === 1 ? "1 task" : `${l.tasks} tasks`;
  return [tasks, share("CPU", l.cpu), share("memory", l.memory)].join(", ");
}

/** `now` is what the automation holds, when it was read. */
export type Saved = { ok: boolean; text: string; now?: Limits };

/** One computer's limits as the editor opened with them, and as the person left them. */
export type Edit = { id: string; name: string; opened: Limits; draft: Limits };

const FIELDS = ["tasks", "cpu", "memory"] as const;
const WORDS = { tasks: "The task limit", cpu: "The CPU limit", memory: "The memory limit" };

/** The person's own changes on top of the limits as they are now; the rest stays as it is now. */
export function rebase({ opened, draft }: Pick<Edit, "opened" | "draft">, now: Limits): Limits {
  const pick = <K extends keyof Limits>(key: K): Limits[K] => (draft[key] === opened[key] ? now[key] : draft[key]);
  return { tasks: pick("tasks"), cpu: pick("cpu"), memory: pick("memory") };
}

/** Limits the person changed here while something else changed them to another number. */
const clashes = ({ opened, draft }: Edit, now: Limits) =>
  FIELDS.filter((key) => draft[key] !== opened[key] && now[key] !== opened[key] && now[key] !== draft[key]);

const READ_BACK = 8_000;
const AGAIN = 500;

/** Reads the automations again, right now; `reading` when no answer came in time. */
export type ReadNow = (within: number) => Promise<Kept>;

/**
 * One Save: only the numbers the person changed go into this computer's line, in the text as the
 * app has it at that moment. A number that also changed elsewhere stops the save, so neither
 * change is lost unseen. Then the panel reads the automation again and says what it holds.
 */
export async function saveLimits(change: PanelSettingChanges["change"], readNow: ReadNow, edit: Edit): Promise<Saved> {
  const unread: Saved = { ok: false, text: "The limits could not be read, so nothing was changed." };
  const kept = await readNow(READ_BACK);
  if (kept.state !== "ok") return unread;
  const line = kept.entries.find((one) => one.id === edit.id);
  const now: Limits = line ? { tasks: line.tasks, cpu: line.cpu, memory: line.memory } : NO_LIMITS;
  const clash = clashes(edit, now);
  if (clash.length)
    return {
      ok: false,
      now,
      text: `${clash.map((key) => WORDS[key]).join(" and ")} changed since you opened this, so nothing was saved. Now set: ${limitWords(now)}. Press Save again to use your numbers.`,
    };
  const entry: Entry = { id: edit.id, name: edit.name, ...rebase(edit, now) };
  const text = writeEntry(kept.text, entry);
  if (text === null) return unread;
  if (text !== kept.text) {
    // With no answer the change may still have landed, so what follows reads it back either way.
    const answer: PanelMoveResult = await change("automation-edit", { id: kept.id, prompt: text }).catch(() => ({ ok: true }));
    if (!answer.ok) return { ok: false, text: answer.text };
  }
  const until = Date.now() + READ_BACK;
  for (;;) {
    const read = await readNow(Math.max(AGAIN, until - Date.now()));
    const own = read.state === "ok" && read.id === kept.id ? read.entries.find((one) => one.id === entry.id) : undefined;
    if (own && sameLimits(own, entry)) return { ok: true, now: own, text: "Saved." };
    if (Date.now() + AGAIN >= until) {
      if (own) return { ok: false, now: own, text: `Not kept. The automation still says ${limitWords(own)}.` };
      if (read.state !== "ok") return { ok: false, text: "It could not be read back, so check the numbers before you rely on them." };
      return { ok: false, text: "Not kept. The automation has no limits for this computer." };
    }
    await new Promise((resolve) => setTimeout(resolve, AGAIN));
  }
}
