import type { PanelAutomationRules, PanelComputerResources, PanelProps, PanelSummaryPart, PanelTaskBoard, StoreValue } from "@infinitary/contracts";
import { Empty } from "@infinitary/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ComputerSection } from "./computer";
import type { Limits } from "./limits";
import { type Kind, KINDS } from "./marks";
import { addSamples, type Computer, computersOf, elsewhere, isAtLimit, type Kept, keptIn, movedUp, type Samples } from "./model";
import { limitWords, type ReadNow, type Saved, saveLimits } from "./save";
import styles from "./panel.css";

const NO_SAMPLES: Samples = new Map();

export default function Panel({ reads, rail, store, settings, point }: PanelProps) {
  const [live, setLive] = useState<{ resources: PanelComputerResources; samples: Samples } | null>(null);
  const [board, setBoard] = useState<PanelTaskBoard | null>(null);
  const [rules, setRules] = useState<PanelAutomationRules | null>(null);
  const [icons, pickIcon] = useStored(store, "icon", isKind);
  const [order, setOrder] = useOrder(store);
  const [folds, setFold] = useStored(store, "open", isOpen);

  useEffect(
    () =>
      reads.subscribe("computers.resources", (resources) =>
        setLive((before) => ({ resources, samples: addSamples(before?.samples ?? NO_SAMPLES, resources, Date.now()) })),
      ),
    [reads],
  );
  useEffect(() => reads.subscribe("tasks.board", { closed: false }, setBoard), [reads]);

  useEffect(() => reads.subscribe("automation.list", setRules), [reads]);

  // The app tells a panel of a changed automation up to half a minute late, but a new
  // subscription always starts with a fresh reading, which is what a save needs.
  const readNow = useCallback<ReadNow>(
    (within) =>
      new Promise((resolve) => {
        let stop: (() => void) | undefined;
        let done = false;
        const end = (value: PanelAutomationRules | null) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          stop?.();
          if (value) setRules(value);
          resolve(keptIn(value));
        };
        const timer = setTimeout(() => end(null), within);
        stop = reads.subscribe("automation.list", end);
        if (done) stop();
      }),
    [reads],
  );

  const kept = useMemo(() => keptIn(rules), [rules]);
  const computers = useMemo(() => (live ? computersOf(live.resources, live.samples, board, kept, order) : []), [live, board, kept, order]);
  const lost = live ? elsewhere(live.resources, board) : { count: 0, names: [] };

  const counted = computers.flatMap((computer) => (computer.tasks ? [computer.tasks] : []));
  const running = counted.reduce((sum, tasks) => sum + tasks.running.length, 0);
  const idle = counted.reduce((sum, tasks) => sum + tasks.idle.length, 0);
  const waiting = counted.reduce((sum, tasks) => sum + tasks.waiting.length, 0);
  const held = computers.filter(isAtLimit).length;
  const any = counted.length > 0;
  useEffect(() => {
    if (!rail) return;
    const parts: PanelSummaryPart[] = any ? [{ text: `${running} running` }, { text: `${idle} idle` }, { text: `${waiting} waiting` }] : [];
    if (held) parts.push({ text: `${held} at a limit` });
    rail.summarize(parts.length ? parts : null);
  }, [rail, any, running, idle, waiting, held]);

  const canSave = kept.state === "ok" && settings !== undefined;
  const save = useCallback(
    (computer: Computer, opened: Limits, draft: Limits): Promise<Saved> =>
      settings
        ? saveLimits(settings.change, readNow, { id: computer.id, name: computer.name, opened, draft })
        : Promise.resolve({ ok: false, text: "Limits cannot be changed in this window." }),
    [settings, readNow],
  );
  const ask = (computer: Computer, limits: Limits) =>
    point.draft(`Set the Workload limits of ${computer.name} to ${limitWords(limits)}.`);

  return (
    <div className="wl">
      <style>{styles}</style>
      <KeptLine kept={kept} draft={point.draft} />
      {!live ? (
        <Empty>No reading of your computers yet</Empty>
      ) : (
        computers.map((computer, index) => (
          <ComputerSection
            key={computer.id}
            computer={computer}
            icon={icons[computer.id] ?? "laptop"}
            open={folds[computer.id] ?? index === 0}
            canSave={canSave}
            canChange={kept.state === "ok"}
            onIcon={(kind) => pickIcon(computer.id, kind)}
            {...(index > 1 ? { onUp: () => setOrder(movedUp(computers, computer.id)) } : {})}
            onFold={(open) => setFold(computer.id, open)}
            onSave={(opened, draft) => save(computer, opened, draft)}
            onAsk={(limits) => ask(computer, limits)}
            onTask={(id) => void point.openTask(id)}
          />
        ))
      )}
      {lost.count > 0 && (
        <p className="wl-note">
          {lost.count === 1 ? "1 more task is" : `${lost.count} more tasks are`} on {lost.names.join(", ")}, which does not match a computer above.
        </p>
      )}
    </div>
  );
}

const KEPT_WORDS: Partial<Record<Kept["state"], { said: string; button: string; words: string }>> = {
  none: {
    said: "No limits are set up yet.",
    button: "Set up limits",
    words: "Set up Workload limits for my computers.",
  },
  broken: {
    said: "The limits in your automation cannot be read, so this panel leaves them alone.",
    button: "Ask to repair them",
    words: "Repair the Workload limits block in my automation.",
  },
  two: {
    said: "More than one automation holds limits, so this panel uses none of them.",
    button: "Ask to keep one",
    words: "Keep the Workload limits block in one automation only.",
  },
};

/** What is wrong with where the limits are kept, and the words that ask the first mate to help. */
function KeptLine({ kept, draft }: { kept: Kept; draft: (words: string) => unknown }) {
  if (kept.state === "unavailable") return <p className="wl-note">Your automations cannot be read now, so the limits are not known.</p>;
  const line = KEPT_WORDS[kept.state];
  if (!line) return null;
  return (
    <div className="wl-kept">
      <p className="wl-note" data-tone={kept.state === "none" ? undefined : "warn"}>
        {line.said}
      </p>
      <button type="button" className="wl-button" onClick={() => void draft(line.words)}>
        {line.button}
      </button>
    </div>
  );
}

const isKind = (value: StoreValue): value is Kind => KINDS.some((kind) => kind === value);
const isOpen = (value: StoreValue): value is boolean => typeof value === "boolean";

const ORDER = "order";
const isOrder = (value: StoreValue | undefined): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string");

/** The person's own order of their computers, as ids, kept in the panel's own store. */
function useOrder(store: PanelProps["store"]) {
  const [order, setOrder] = useState<string[]>([]);
  useEffect(() => {
    let gone = false;
    const read = () =>
      void store.get(ORDER).then((value) => {
        if (!gone) setOrder(isOrder(value) ? value : []);
      });
    read();
    const stop = store.subscribe(read);
    return () => {
      gone = true;
      stop();
    };
  }, [store]);
  const set = (ids: string[]) => {
    setOrder(ids);
    void store.set(ORDER, ids);
  };
  return [order, set] as const;
}

/** One choice for each computer, kept in the panel's own store. */
function useStored<T extends StoreValue>(store: PanelProps["store"], name: string, is: (value: StoreValue) => value is T) {
  const [values, setValues] = useState<Record<string, T>>({});
  useEffect(() => {
    let gone = false;
    const prefix = `${name}:`;
    const read = () =>
      void store.list(prefix).then((entries) => {
        if (gone) return;
        setValues(Object.fromEntries(entries.flatMap(({ key, value }) => (is(value) ? [[key.slice(prefix.length), value]] : []))));
      });
    read();
    const stop = store.subscribe(read);
    return () => {
      gone = true;
      stop();
    };
  }, [store, name, is]);
  const set = (id: string, value: T) => {
    setValues((before) => ({ ...before, [id]: value }));
    void store.set(`${name}:${id}`, value);
  };
  return [values, set] as const;
}
