import { useMemo, useRef, useState } from 'react'
import { Check, FileUp } from 'lucide-react'
import { useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Segmented, toast } from '../components/ui'
import { planImport, readExport, type ParsedFile } from '../lib/importers'
import { fmtDate, plural } from '../lib/format'
import { weightUnit } from '../lib/units'
import { haptic } from '../lib/haptics'

const HOW: Array<[string, string]> = [
  ['Hevy', 'Profile → Settings → Export & Import data → Export workouts'],
  ['Strong', 'Settings → Export Strong data'],
  ['FitNotes', 'Settings → Spreadsheet export'],
  ['Others', 'Any CSV with a date, exercise and reps column'],
]

/** Bring workout history in from another gym app's CSV export: read, preview, then add. */
export function ImportWorkouts() {
  const exercises = useStore((s) => s.exercises)
  const sessions = useStore((s) => s.sessions)
  const importSessions = useStore((s) => s.importSessions)
  const { pop, setTab } = useNav.getState() // actions only: never re-render on navigation
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<(ParsedFile & { fileName: string }) | null>(null)
  const [unit, setUnit] = useState<'kg' | 'lb'>(weightUnit())
  const [error, setError] = useState<string>()
  const [done, setDone] = useState<number | null>(null)

  const plan = useMemo(() => (file ? planImport(file, unit, exercises, sessions) : null), [file, unit, exercises, sessions])

  const pick = async (f?: File) => {
    if (!f) return
    setError(undefined)
    setDone(null)
    try {
      const parsed = readExport(await f.text())
      setFile({ ...parsed, fileName: f.name })
      if (parsed.unit) setUnit(parsed.unit)
      haptic()
    } catch (e) {
      setFile(null)
      setError(e instanceof Error ? e.message : 'Couldn’t read this file.')
    }
    if (input.current) input.current.value = '' // the same file can be picked again
  }

  const run = () => {
    if (!plan || !plan.sessions.length) return
    importSessions(plan.sessions, plan.newExercises)
    haptic()
    setDone(plan.sessions.length)
    setFile(null)
    toast(`Imported ${plural(plan.sessions.length, 'workout')}`)
  }

  const first = file?.workouts[0]
  const last = file?.workouts.at(-1)

  return (
    <div className="scroll import-page">
      <NavHeader title="Import workouts" />
      <p className="tiny" style={{ margin: '0 6px 16px' }}>
        Bring your history from another gym app. Your records, charts and recovery pick it up straight away.
      </p>

      {done !== null ? (
        <div className="card imp-done">
          <span className="imp-done-ic">
            <Check size={26} strokeWidth={2.6} />
          </span>
          <b>{plural(done, 'workout')} imported</b>
          <span className="tiny">They’re in your Sessions, oldest first.</span>
          <button
            className="btn"
            onClick={() => {
              setTab('sessions')
              pop()
            }}
          >
            See my sessions
          </button>
        </div>
      ) : !file ? (
        <>
          <div className="section-title">Export from your app first</div>
          <div className="group">
            {HOW.map(([app, how]) => (
              <div key={app} className="row plain imp-how">
                <span className="label">
                  {app}
                  <small>{how}</small>
                </span>
              </div>
            ))}
          </div>
          <button className="btn" style={{ marginTop: 22 }} onClick={() => input.current?.click()}>
            <FileUp size={20} /> Choose CSV file
          </button>
          {error && <p className="imp-error">{error}</p>}
        </>
      ) : (
        plan && (
          <>
            <div className="card imp-preview">
              <span className="recap-k">From {file.source}</span>
              <b className="imp-big num">{plural(plan.sessions.length, 'workout')}</b>
              <span className="tiny num">
                {plural(plan.sets, 'set')}
                {first &&
                  last &&
                  ` · ${fmtDate(first.startedAt, { month: 'short', year: 'numeric' })} – ${fmtDate(last.startedAt, { month: 'short', year: 'numeric' })}`}
              </span>
              <div className="imp-lines">
                {plan.matched > 0 && (
                  <span>
                    <Check size={15} /> {plural(plan.matched, 'exercise')} matched to HEVY’s library
                  </span>
                )}
                {plan.newExercises.length > 0 && (
                  <span>
                    <Check size={15} /> {plural(plan.newExercises.length, 'exercise')} added as your own
                  </span>
                )}
                {plan.duplicates > 0 && <span className="dim">{plural(plan.duplicates, 'workout')} already in your history, skipped</span>}
              </div>
            </div>

            <div className="section-title">Weights in this file are in</div>
            <Segmented
              value={unit}
              onChange={setUnit}
              options={[
                ['kg', 'kg'],
                ['lb', 'lbs'],
              ]}
            />
            <p className="tiny" style={{ margin: '8px 6px 0' }}>
              {file.unit ? `Read from the file (${file.unit === 'lb' ? 'lbs' : 'kg'}).` : 'This file doesn’t say, so check it matches your old app.'}
            </p>

            <button className="btn" style={{ marginTop: 24 }} disabled={!plan.sessions.length} onClick={run}>
              {plan.sessions.length ? `Import ${plural(plan.sessions.length, 'workout')}` : 'Nothing new to import'}
            </button>
            <button className="ob-skip" onClick={() => setFile(null)}>
              Choose a different file
            </button>
          </>
        )
      )}
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel"
        hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
    </div>
  )
}
