import type { PanelTaskRow } from "@infinitary/contracts";
import { type ReactNode, useId, useRef, useState } from "react";
import { FULL, LEAST, type Limits, MOST_TASKS, sameLimits, STEP } from "./limits";
import { type Arc, type Kind, KINDS, Mark, Ring } from "./marks";
import { atLimit, type Computer, gigabytes, holdOf, type Load, nameOf, taken, type Tasks } from "./model";
import { limitWords, rebase, type Saved } from "./save";

type Props = {
  computer: Computer;
  icon: Kind;
  open: boolean;
  canSave: boolean;
  canChange: boolean;
  onIcon: (kind: Kind) => void;
  /** Absent when there is no place above it. */
  onUp?: () => void;
  onFold: (open: boolean) => void;
  onSave: (opened: Limits, draft: Limits) => Promise<Saved>;
  onAsk: (limits: Limits) => void;
  onTask: (id: string) => void;
};

export function ComputerSection({ computer, icon, open, canSave, canChange, onIcon, onUp, onFold, onSave, onAsk, onTask }: Props) {
  const { name, seat, load, limits, tasks } = computer;
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const change = useRef<HTMLButtonElement>(null);
  const listId = useId();
  // What a save said is about the numbers it left; once they change elsewhere it is old news.
  const said = saved?.now && limits && !sameLimits(saved.now, limits) ? null : saved;
  const hold = holdOf(computer);
  const close = () => {
    setEditing(false);
    change.current?.focus();
  };
  const nextIcon = KINDS[(KINDS.indexOf(icon) + 1) % KINDS.length] as Kind;

  return (
    <section className="wl-computer" aria-label={seat ? `${name} - ${seat}` : name} data-computer={computer.id}>
      <div className="wl-head">
        <button
          type="button"
          className="wl-button wl-icon"
          aria-label={`Icon for ${name}: ${icon}. Press for ${nextIcon}.`}
          title={`Change to ${nextIcon}`}
          onClick={() => onIcon(nextIcon)}
        >
          <Mark name={icon} size={16} />
        </button>
        <span className="wl-title" title={seat ? `${name} - ${seat}` : name}>
          <span className="wl-name">{name}</span>
          {seat && <span className="wl-seat"> - {seat}</span>}
        </span>
        {onUp && (
          <button type="button" className="wl-button wl-icon wl-up" aria-label={`Move ${name} up`} title="Move up, which also changes which mate it is" onClick={onUp}>
            <Mark name="up" size={14} />
          </button>
        )}
      </div>
      {computer.sameName && (
        <p className="wl-note" data-tone="warn">
          {computer.unclear
            ? "Another computer has this name, so its tasks cannot be told apart. Rename one in Settings."
            : "Another computer has this name. Rename one in Settings to tell them apart."}
        </p>
      )}
      <div className="wl-gauges">
        <CpuGauge load={load} limit={limits?.cpu} />
        <MemoryGauge load={load} limit={limits?.memory} />
        <TaskGauge tasks={tasks} limits={limits} />
        {canChange && limits && (
          <button
            ref={change}
            type="button"
            className="wl-button wl-change"
            aria-expanded={editing}
            onClick={() => {
              setSaved(null);
              setEditing(!editing);
            }}
          >
            Change limits
          </button>
        )}
      </div>
      <p className="wl-limits" data-limits="">
        Limits: {limits ? limitWords(limits) : "not read"}
      </p>
      {load.state === "unread" && <p className="wl-note">{load.why}.</p>}
      {load.state === "read" && load.pressure && (
        <p className="wl-note" data-tone="warn">
          Memory pressure is {load.pressure === "critical" ? "critical" : "high"}.
        </p>
      )}
      {hold && (
        <p className="wl-hold" data-hold="">
          {hold}
        </p>
      )}
      {editing && limits && (
        <Editor
          name={name}
          limits={limits}
          load={load}
          canSave={canSave}
          onCancel={close}
          onAsk={(draft) => {
            onAsk(draft);
            close();
          }}
          onSave={async (opened, draft) => {
            const answer = await onSave(opened, draft);
            setSaved(answer);
            if (answer.ok) close();
            return answer;
          }}
        />
      )}
      <p className="wl-note" role="status" data-saved={said ? String(said.ok) : undefined} data-tone={said && !said.ok ? "danger" : undefined}>
        {said?.text}
      </p>
      {tasks && taken(tasks) > 0 && (
        <>
          <button type="button" className="wl-fold" aria-expanded={open} aria-controls={listId} onClick={() => onFold(!open)}>
            <i className="wl-triangle" aria-hidden="true" />
            {tasks.running.length} running, {tasks.idle.length} idle, {tasks.waiting.length} waiting
          </button>
          {open && (
            <div className="wl-lists" id={listId}>
              <TaskList label="Running" rows={tasks.running.map((row) => ({ row, why: row.activity === "starting" ? "starting" : "", rest: "" }))} onTask={onTask} />
              <TaskList label="Idle" rows={tasks.idle} onTask={onTask} />
              <TaskList label="Waiting" rows={tasks.waiting} onTask={onTask} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

// --- the rings ---------------------------------------------------------------------

function Gauge(props: { icon: "cpu" | "memory" | "tasks"; label: string; value: string; note: string; tone?: "warn"; unread?: boolean; arcs: Arc[]; limit?: number; words: string }) {
  const { icon, label, value, note, tone, unread, arcs, limit, words } = props;
  return (
    <div className="wl-gauge" role="img" aria-label={words} title={words} data-gauge={icon}>
      <Ring arcs={arcs} {...(limit === undefined ? {} : { limit })}>
        <Mark name={icon} size={13} />
      </Ring>
      <span className="wl-words">
        <span className="wl-line">
          <span className="wl-label">{label}</span>
          <span className="wl-value" data-tone={unread ? "unread" : tone}>
            {value}
          </span>
        </span>
        <span className="wl-detail">{note}</span>
      </span>
    </div>
  );
}

const limitPart = (limit: number | undefined): string => (limit === undefined ? "limit not read" : limit < FULL ? `limit ${limit}%` : "no limit");
const markAt = (limit: number | undefined) => (limit !== undefined && limit < FULL ? { limit: limit / FULL } : {});

function CpuGauge({ load, limit }: { load: Load; limit: number | undefined }) {
  if (load.state === "unread")
    return <Gauge icon="cpu" label="CPU" value="–" note="not read" unread arcs={[]} {...markAt(limit)} words={`CPU not read, ${limitPart(limit)}`} />;
  const over = load.settled && limit !== undefined && atLimit(load.cpu, limit);
  return (
    <Gauge
      icon="cpu"
      label="CPU"
      value={`${load.cpu}%`}
      note={load.settled ? `${load.busyCores.toFixed(1)} of ${load.cores} cores` : "still measuring"}
      {...(over ? { tone: "warn" as const } : {})}
      arcs={[{ tone: over ? "over" : "used", from: 0, to: load.cpu / FULL }]}
      {...markAt(limit)}
      words={`CPU ${load.cpu}%, ${!load.settled ? "still being measured" : `average of the last ${Math.min(60, load.over)} seconds`}, ${limitPart(limit)}`}
    />
  );
}

function MemoryGauge({ load, limit }: { load: Load; limit: number | undefined }) {
  if (load.state === "unread" || !load.memory)
    return (
      <Gauge
        icon="memory"
        label="Memory"
        value="–"
        note={load.state === "read" ? `of ${gigabytes(load.totalBytes)} GB` : "not read"}
        unread
        arcs={[]}
        {...markAt(limit)}
        words={`Memory in use not read, ${limitPart(limit)}`}
      />
    );
  const { percent, usedBytes } = load.memory;
  const over = limit !== undefined && atLimit(percent, limit);
  const note = `${gigabytes(usedBytes)} of ${gigabytes(load.totalBytes)} GB`;
  return (
    <Gauge
      icon="memory"
      label="Memory"
      value={`${percent}%`}
      note={note}
      {...(over ? { tone: "warn" as const } : {})}
      arcs={[{ tone: over ? "over" : "used", from: 0, to: Math.min(1, percent / FULL) }]}
      {...markAt(limit)}
      words={`Memory ${percent}%, ${note}, ${limitPart(limit)}`}
    />
  );
}

function TaskGauge({ tasks, limits }: { tasks: Tasks | null; limits: Limits | null }) {
  const limit = limits?.tasks;
  const most = limit === undefined ? "limit not read" : limit === null ? "No limit" : `limit ${limit}`;
  if (!tasks) return <Gauge icon="tasks" label="Tasks" value="–" note={most} unread arcs={[]} words={`Tasks not read, ${most}`} />;
  const count = taken(tasks);
  if (limit === undefined || limit === null)
    return <Gauge icon="tasks" label="Tasks" value={String(count)} note={most} arcs={[]} words={`${count} tasks, ${tasks.running.length} running, ${most}`} />;
  const whole = Math.max(limit, count, 1);
  const edge = Math.min(count, limit) / whole;
  const run = Math.min(tasks.running.length / whole, edge);
  const free = limit - count;
  const note = free < 0 ? `${-free} over the limit` : free === 0 ? "At the limit" : `${free} free ${free === 1 ? "place" : "places"}`;
  return (
    <Gauge
      icon="tasks"
      label="Tasks"
      value={`${count} of ${limit}`}
      note={note}
      {...(free < 0 ? { tone: "warn" as const } : {})}
      arcs={[
        { tone: "used", from: 0, to: run },
        { tone: "idle", from: run, to: edge },
        { tone: "over", from: edge, to: count / whole },
      ]}
      words={`${count} of ${limit} tasks, ${tasks.running.length} running, ${note}`}
    />
  );
}

// --- the tasks ---------------------------------------------------------------------

function TaskList({ label, rows, onTask }: { label: string; rows: { row: PanelTaskRow; why: string | null; rest: string }[]; onTask: (id: string) => void }) {
  if (!rows.length) return null;
  return (
    <div role="group" aria-label={label}>
      <p className="wl-label">{label}</p>
      {rows.map(({ row, why, rest }) => (
        <button
          key={row.id}
          type="button"
          className="wl-task"
          title={[`${row.key} ${row.title}`, rest].filter(Boolean).join("\n")}
          onClick={() => onTask(row.id)}
        >
          <i className="wl-dot" data-tone={label.toLowerCase()} aria-hidden="true" />
          <span className="wl-task-name">{nameOf(row)}</span>
          {why !== "" && (
            <span className="wl-why" data-tone={why === null ? "warn" : undefined}>
              {why ?? "no reason recorded"}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// --- the editor --------------------------------------------------------------------

type EditorProps = {
  name: string;
  limits: Limits;
  load: Load;
  canSave: boolean;
  onCancel: () => void;
  onAsk: (limits: Limits) => void;
  onSave: (opened: Limits, draft: Limits) => Promise<Saved>;
};

/** Where a limit starts when No limit is turned off and there was no number before. */
const FIRST_LIMIT = 10;

function Editor({ name, limits, load, canSave, onCancel, onAsk, onSave }: EditorProps) {
  const [opened, setOpened] = useState(limits);
  const [draft, setDraft] = useState(limits);
  const [saving, setSaving] = useState(false);
  const number = useRef(limits.tasks ?? FIRST_LIMIT);
  const share = (key: "cpu" | "memory", by: number) => setDraft({ ...draft, [key]: Math.max(LEAST, Math.min(FULL, draft[key] + by)) });
  const count = (by: number) => {
    if (draft.tasks === null) return;
    number.current = Math.max(0, Math.min(MOST_TASKS, draft.tasks + by));
    setDraft({ ...draft, tasks: number.current });
  };
  const now = (percent: number | undefined, limit: number) => (limit === FULL ? "no limit" : percent === undefined ? "not read" : `now ${percent}%`);
  const none = draft.tasks === null;
  return (
    <div className="wl-editor" role="group" aria-label={`Limits for ${name}`}>
      <Stepper label="Tasks" value={none ? "–" : String(draft.tasks)} less={() => count(-1)} more={() => count(1)} least={none || draft.tasks === 0} most={none || draft.tasks === MOST_TASKS}>
        <button
          type="button"
          className="wl-button"
          aria-pressed={none}
          onClick={() => setDraft({ ...draft, tasks: none ? number.current : null })}
        >
          No limit
        </button>
      </Stepper>
      <Stepper label="CPU" value={`${draft.cpu}%`} less={() => share("cpu", -STEP)} more={() => share("cpu", STEP)} least={draft.cpu === LEAST} most={draft.cpu === FULL}>
        <span className="wl-detail">{now(load.state === "read" ? load.cpu : undefined, draft.cpu)}</span>
      </Stepper>
      <Stepper label="Memory" value={`${draft.memory}%`} less={() => share("memory", -STEP)} more={() => share("memory", STEP)} least={draft.memory === LEAST} most={draft.memory === FULL}>
        <span className="wl-detail">{now(load.state === "read" ? load.memory?.percent : undefined, draft.memory)}</span>
      </Stepper>
      <div className="wl-editor-end">
        <button type="button" className="wl-button" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        {canSave ? (
          <button
            type="button"
            className="wl-button wl-save"
            disabled={saving || sameLimits(draft, opened)}
            aria-busy={saving}
            onClick={() => {
              setSaving(true);
              void onSave(opened, draft)
                .then(({ ok, now }) => {
                  if (ok || !now) return;
                  setDraft(rebase({ opened, draft }, now));
                  setOpened(now);
                })
                .finally(() => setSaving(false));
            }}
          >
            {saving ? "Saving" : "Save"}
          </button>
        ) : (
          <button type="button" className="wl-button wl-save" disabled={sameLimits(draft, limits)} onClick={() => onAsk(draft)}>
            Ask to save
          </button>
        )}
      </div>
    </div>
  );
}

function Stepper(props: { label: string; value: string; less: () => void; more: () => void; least: boolean; most: boolean; children: ReactNode }) {
  const { label, value, less, more, least, most, children } = props;
  return (
    <div className="wl-step-row" role="group" aria-label={label} data-limit={label.toLowerCase()}>
      <span>{label}</span>
      <button type="button" className="wl-button wl-step" aria-label={`Lower the ${label} limit`} disabled={least} onClick={less}>
        −
      </button>
      <output className="wl-step-value">{value}</output>
      <button type="button" className="wl-button wl-step" aria-label={`Raise the ${label} limit`} disabled={most} onClick={more}>
        +
      </button>
      <span className="wl-step-end">{children}</span>
    </div>
  );
}
