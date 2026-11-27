import { useState } from 'react'
import { Check, Clock, Delete, History, Minus, Plus, Tag } from 'lucide-react'
import { useStore } from '../store'
import { useNav } from '../nav'
import { toast } from '../components/ui'
import { loggedSets } from '../brain/history'
import { fmtNum, fmtTime } from '../lib/format'
import { haptic } from '../lib/haptics'
import { TILE } from '../theme'

type Field = 'reps' | 'kg'
type Label = 'normal' | 'warmup' | 'drop' | 'failure'
const LABEL_TEXT: Record<Label, string> = { normal: 'Label', warmup: 'Warm-up', drop: 'Drop set', failure: 'Failure' }
const NEXT_LABEL: Record<Label, Label> = { normal: 'warmup', warmup: 'drop', drop: 'failure', failure: 'normal' }
interface PadState {
  reps: string
  kg: string
  field: Field
  fresh: boolean
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'] as const

const clampNum = (v: number) => Math.max(0, Math.round(v * 100) / 100)

/** Quick "record a set" sheet: big reps / kg readouts, steppers, own keypad, one-tap save. */
export function RecordSet({ exerciseId }: { exerciseId: string }) {
  const ex = useStore((s) => s.exercises.find((e) => e.id === exerciseId))
  const pop = useNav((s) => s.pop)
  const [prev] = useState(() => {
    const st = useStore.getState()
    return loggedSets(st.active ? [...st.sessions, st.active] : st.sessions, exerciseId).pop()?.set
  })
  // one state object + functional updates, so rapid taps never read stale values
  const [pad, setPad] = useState<PadState>({
    reps: prev ? String(prev.reps) : '',
    kg: prev ? String(prev.weight) : '',
    field: 'reps',
    fresh: true, // first key press replaces the value, like a selected field
  })
  const { reps, kg, field } = pad
  const [label, setLabel] = useState<Label>('normal')
  const [note, setNote] = useState('')

  const press = (k: (typeof KEYS)[number]) => {
    haptic()
    setPad((p) => {
      const cur = p[p.field]
      if (k === 'del') return { ...p, [p.field]: p.fresh ? '' : cur.slice(0, -1), fresh: false }
      if (k === '.' && (p.field === 'reps' || (!p.fresh && cur.includes('.')))) return p
      const base = p.fresh ? '' : cur
      const next = (base === '0' && k !== '.' ? '' : base) + k
      if (next.replace('.', '').length > 5) return p
      return { ...p, [p.field]: next === '.' ? '0.' : next, fresh: false }
    })
  }

  const focus = (f: Field) => {
    haptic()
    setPad((p) => ({ ...p, field: f, fresh: true }))
  }
  const bump = (f: Field, d: number) => {
    haptic()
    setPad((p) => ({
      ...p,
      field: f,
      fresh: true,
      [f]: f === 'reps' ? String(Math.max(0, Math.round(Number(p.reps || 0) + d))) : String(clampNum(Number(p.kg || 0) + d)),
    }))
  }

  const save = () => {
    const r = Math.round(Number(reps))
    const w = Number(kg || 0)
    if (!r || r < 1) {
      focus('reps')
      return toast('Enter reps')
    }
    const store = useStore.getState()
    const at = store.logSet(exerciseId, w, r)
    if (label !== 'normal' || note.trim()) {
      store.updateSet(at.sessionId, at.setId, {
        warmup: label === 'warmup' || undefined,
        tag: label === 'drop' || label === 'failure' ? label : undefined,
        note: note.trim() || undefined,
      })
    }
    haptic()
    toast(`${ex?.name ?? 'Set'} · ${fmtNum(w)} kg × ${r}`)
    pop()
  }

  return (
    <div className="rec">
      <div className="grabber" />
      <div className="rec-values">
        <div className={`rec-field ${field === 'reps' ? 'on' : ''}`} onClick={() => focus('reps')}>
          <span className="rec-num num">
            {reps || '0'}
            {field === 'reps' && <i className="caret" />}
          </span>
          <span className="rec-unit">rep</span>
          <div className="rec-steps">
            <button aria-label="Fewer reps" onClick={(e) => (e.stopPropagation(), bump('reps', -1))}>
              <Minus size={20} />
            </button>
            <button aria-label="More reps" onClick={(e) => (e.stopPropagation(), bump('reps', 1))}>
              <Plus size={20} />
            </button>
          </div>
        </div>
        <div className="rec-div" />
        <div className={`rec-field ${field === 'kg' ? 'on' : ''}`} onClick={() => focus('kg')}>
          <span className="rec-num num">
            {kg || '0'}
            {field === 'kg' && <i className="caret" />}
          </span>
          <span className="rec-unit">kg</span>
          <div className="rec-steps col">
            {[1, 5].map((d) => (
              <div key={d} className="hstack" style={{ gap: 6 }}>
                <button aria-label={`Minus ${d} kg`} onClick={(e) => (e.stopPropagation(), bump('kg', -d))}>
                  <Minus size={18} />
                </button>
                <span className="num tiny" style={{ width: 14, textAlign: 'center' }}>
                  {d}
                </span>
                <button aria-label={`Plus ${d} kg`} onClick={(e) => (e.stopPropagation(), bump('kg', d))}>
                  <Plus size={18} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="chips rec-chips">
        <button className={`chip outline ${label !== 'normal' ? 'on' : ''}`} onClick={() => setLabel(NEXT_LABEL[label])}>
          <Tag size={16} color={TILE.orange} /> {LABEL_TEXT[label]}
        </button>
        {prev && (
          <button
            className="chip outline"
            onClick={() => {
              setPad((p) => ({ ...p, reps: String(prev.reps), kg: String(prev.weight), fresh: true }))
            }}
          >
            <History size={16} /> Last {fmtNum(prev.weight)} × {prev.reps}
          </button>
        )}
        <span className="chip outline">
          <Clock size={16} /> Now · {fmtTime(Date.now())}
        </span>
      </div>

      <div className="rec-save">
        <input placeholder="Add note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        <button className="rec-check" aria-label="Save set" onClick={save}>
          <Check size={30} strokeWidth={2.6} />
        </button>
      </div>

      <div className="keypad">
        {KEYS.map((k) => (
          <button
            key={k}
            className={`key ${k === '.' || k === 'del' ? 'ghost' : ''}`}
            aria-label={k === 'del' ? 'Delete' : k}
            disabled={k === '.' && field === 'reps'}
            onClick={() => press(k)}
          >
            {k === 'del' ? <Delete size={26} /> : k}
          </button>
        ))}
      </div>
    </div>
  )
}
