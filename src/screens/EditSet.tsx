import { EffortDial } from "../components/EffortDial";
import type { EffortLevel } from "../brain/effort";
import { useState } from "react";
import { Check, ChevronLeft, ChevronsUpDown, Tag, Trash2 } from "lucide-react";
import { useStore } from "../store";
import { useNav } from "../nav";
import { toast } from "../components/ui";
import { loggedSets } from "../brain/history";
import { haptic } from "../lib/haptics";
import type { SetEntry } from "../types";
import { ask } from "../components/Confirm";

type Label = "normal" | "warmup" | "drop" | "failure";
const LABELS: Array<[Label, string]> = [
  ["normal", "None"],
  ["warmup", "Warm-up"],
  ["drop", "Drop set"],
  ["failure", "To failure"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const toDateInput = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toTimeInput = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** Combine date + time inputs, keeping the original seconds so an untouched time stays exact. */
function fromInputs(date: string, time: string, seconds: number): number {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min, seconds).getTime();
}

interface Props {
  exerciseId: string;
  sessionId?: string;
  setId?: string;
}

/** Create or edit one logged set: exercise, reps, weight, note, label and exact time. */
export function EditSet({ exerciseId, sessionId, setId }: Props) {
  const exercises = useStore((s) => s.exercises);
  // select the session (stable reference), derive the set outside the selector
  const sess = useStore((s) =>
    s.active?.id === sessionId
      ? s.active
      : s.sessions.find((x) => x.id === sessionId),
  );
  const found = sess?.exercises
    .flatMap((e) => e.sets)
    .find((x) => x.id === setId);
  const existing =
    found && sess
      ? { set: found, t: found.completedAt ?? sess.startedAt }
      : undefined;
  const pop = useNav((s) => s.pop);

  // new set: prefill from the last time this exercise was logged
  const [seed] = useState<{ set?: SetEntry; t: number }>(() => {
    if (existing) return existing;
    const st = useStore.getState();
    const prev = loggedSets(
      st.active ? [...st.sessions, st.active] : st.sessions,
      exerciseId,
    ).pop();
    return { set: prev?.set, t: Date.now() };
  });
  const [exId, setExId] = useState(exerciseId);
  const [reps, setReps] = useState(seed.set?.reps ? String(seed.set.reps) : "");
  const [weight, setWeight] = useState(seed.set ? String(seed.set.weight) : "");
  const [effort, setEffort] = useState<EffortLevel | undefined>(
    seed.set?.effort,
  );
  const failure = !!exercises.find((e) => e.id === exId)?.toFailure || !!effort;
  const [note, setNote] = useState(existing?.set.note ?? "");
  const [label, setLabel] = useState<Label>(
    existing?.set.warmup ? "warmup" : (existing?.set.tag ?? "normal"),
  );
  const [date, setDate] = useState(toDateInput(seed.t));
  const [time, setTime] = useState(toTimeInput(seed.t));
  const seconds = new Date(seed.t).getSeconds();
  const when = date && time ? fromInputs(date, time, seconds) : seed.t;

  const save = () => {
    const r = Math.round(Number(reps || 0));
    const w = Number(weight.replace(",", "."));
    if (failure && !r && !effort) return toast("Pick how close to failure");
    if (!failure && (!Number.isFinite(r) || r < 1))
      return toast("Enter at least 1 rep");
    if (!Number.isFinite(w) || w < 0) return toast("Weight must be 0 or more");
    if (when > Date.now() + 60_000) return toast("That time is in the future");
    const patch = {
      reps: r,
      weight: w,
      effort: failure ? effort : undefined,
      note: note.trim() || undefined,
      warmup: label === "warmup" || undefined,
      tag: label === "drop" || label === "failure" ? label : undefined,
      completedAt: when,
    };
    const store = useStore.getState();
    if (existing && sessionId && setId)
      store.updateSet(sessionId, setId, patch, exId);
    else {
      const at = store.logSet(exId, w, r);
      store.updateSet(at.sessionId, at.setId, patch);
    }
    haptic();
    toast(existing ? "Set updated" : "Set logged");
    pop();
  };

  const remove = async () => {
    if (
      !sessionId ||
      !setId ||
      !(await ask("Delete this set? This cannot be undone.", {
        ok: "Delete",
        destructive: true,
      }))
    )
      return;
    useStore.getState().deleteSet(sessionId, setId);
    haptic();
    pop();
  };

  const sorted = [...exercises].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="scroll edit-set">
      <div className="topbar">
        <button className="gbtn icon glass" aria-label="Back" onClick={pop}>
          <ChevronLeft size={26} />
        </button>
        <h1>{existing ? "Edit Set" : "New Set"}</h1>
        <button
          className="gbtn icon accent"
          aria-label="Save set"
          onClick={save}
        >
          <Check size={26} strokeWidth={2.6} />
        </button>
      </div>

      <label className="es-card es-row">
        <span>Exercise</span>
        <span className="es-select">
          <select value={exId} onChange={(e) => setExId(e.target.value)}>
            {sorted.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <span className="muted ellipsis">
            {exercises.find((e) => e.id === exId)?.name}
          </span>
          <ChevronsUpDown size={16} className="chev" />
        </span>
      </label>

      <div className="es-card es-fields">
        <label>
          <input
            inputMode="numeric"
            placeholder="0"
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/[^\d]/g, ""))}
            autoFocus={!existing}
          />
          <span>{failure ? "Reps (optional)" : "Repetitions"}</span>
        </label>
        <label>
          <input
            inputMode="decimal"
            placeholder="0"
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, ""))}
          />
          <span>Weight (kg)</span>
        </label>
      </div>

      {failure && (
        <>
          <div className="section-title">How close to failure</div>
          <div className="es-card" style={{ padding: "14px 0 18px" }}>
            <EffortDial value={effort} onChange={setEffort} />
          </div>
        </>
      )}

      <div className="section-title">Notes</div>
      <input
        className="es-card es-input"
        placeholder="Comment"
        value={note}
        maxLength={200}
        onChange={(e) => setNote(e.target.value)}
      />

      <label className="es-card es-row" style={{ marginTop: 22 }}>
        <span className="hstack" style={{ gap: 12 }}>
          <Tag size={20} className="muted" /> Label
        </span>
        <span className="es-select">
          <select
            value={label}
            onChange={(e) => setLabel(e.target.value as Label)}
          >
            {LABELS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <span className="muted">
            {label === "normal"
              ? "Label"
              : LABELS.find(([v]) => v === label)?.[1]}
          </span>
          <ChevronsUpDown size={16} className="chev" />
        </span>
      </label>

      <div className="es-card es-row" style={{ marginTop: 22 }}>
        <span>Date</span>
        <span className="hstack" style={{ gap: 8 }}>
          <input
            className="es-pill"
            type="date"
            value={date}
            max={toDateInput(Date.now())}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Date"
          />
          <input
            className="es-pill"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-label="Time"
          />
        </span>
      </div>
      <div className="tiny" style={{ margin: "10px 20px 0" }}>
        Exact time:{" "}
        {new Date(when).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          second: "2-digit",
        })}
      </div>

      {existing && (
        <button
          className="es-card es-row danger-row"
          style={{ marginTop: 22, width: "100%" }}
          onClick={remove}
        >
          <span className="hstack" style={{ gap: 12 }}>
            <Trash2 size={20} /> Delete
          </span>
        </button>
      )}
    </div>
  );
}
