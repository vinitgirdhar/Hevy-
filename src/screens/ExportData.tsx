import { useMemo, useState } from 'react'
import { FileJson, FileSpreadsheet } from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { NavHeader, Segmented, toast } from '../components/ui'
import { exportDataset, exportSessionsCSV } from '../lib/exporters'
import { weightUnit } from '../lib/units'
import { plural } from '../lib/format'
import type { AppData } from '../types'

type Format = 'csv' | 'json'
type Range = '1' | '3' | '6' | '12' | 'all'
const RANGES: Array<[Range, string]> = [
  ['1', '1M'],
  ['3', '3M'],
  ['6', '6M'],
  ['12', '1Y'],
  ['all', 'All'],
]

function Toggle({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row">
      <span className="label">
        {label}
        {sub && <small>{sub}</small>}
      </span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Choose what to export before anything is saved: format, how far back, and what to include. */
export function ExportData({ format: initial = 'csv' }: { format?: Format }) {
  const store = useStore()
  const exMap = useExerciseMap()
  const [format, setFormat] = useState<Format>(initial)
  const [range, setRange] = useState<Range>('all')
  const [warmups, setWarmups] = useState(true)
  const [lb, setLb] = useState(weightUnit() === 'lb')
  const [inc, setInc] = useState({ history: true, routines: true, exercises: true, profile: true })

  const sessions = useMemo(() => {
    if (range === 'all') return store.sessions
    const from = new Date()
    from.setMonth(from.getMonth() - Number(range))
    return store.sessions.filter((s) => s.startedAt >= from.getTime())
  }, [store.sessions, range])
  const sets = sessions.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets.filter((x) => warmups || !x.warmup).length, 0), 0)

  const csv = format === 'csv'
  const nothing = csv ? !sessions.length : !Object.values(inc).some(Boolean)

  const run = async () => {
    if (csv) {
      const kept = warmups ? sessions : sessions.map((s) => ({ ...s, exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => !x.warmup) })) }))
      await exportSessionsCSV(kept, exMap, lb ? 'lb' : 'kg')
    } else {
      // the exercise list always goes along so history and workouts keep their names
      const d: Partial<AppData> = { exercises: inc.exercises ? store.exercises : store.exercises.filter((e) => !e.custom) }
      if (inc.history) d.sessions = sessions
      if (inc.routines) d.routines = store.routines
      if (inc.profile) d.profile = store.profile
      await exportDataset(d)
    }
    toast('Export ready')
  }

  return (
    <div className="scroll export-page">
      <NavHeader title="Export data" />

      <div className="section-title">Format</div>
      <Segmented
        value={format}
        onChange={setFormat}
        options={[
          ['csv', 'Spreadsheet (CSV)'],
          ['json', 'Backup (JSON)'],
        ]}
      />
      <p className="tiny" style={{ margin: '8px 6px 0' }}>
        {csv ? 'One row per set: opens in Excel, Numbers or Google Sheets.' : 'A file you can import back into HEVY later.'}
      </p>

      {(csv || inc.history) && (
        <>
          <div className="section-title">Workout history</div>
          <Segmented value={range} onChange={setRange} options={RANGES} />
          <p className="tiny num" style={{ margin: '8px 6px 0' }}>
            {range === 'all'
              ? 'All time'
              : `Last ${RANGES.find(([r]) => r === range)?.[1]
                  .replace('M', ' months')
                  .replace('1Y', '12 months')
                  .replace('1 months', 'month')}`}{' '}
            · {plural(sessions.length, 'workout')}
            {csv && ` · ${plural(sets, 'set')}`}
          </p>
        </>
      )}

      <div className="section-title">{csv ? 'Options' : 'Include'}</div>
      <div className="group">
        {csv ? (
          <>
            <Toggle label="Warm-up sets" checked={warmups} onChange={setWarmups} />
            <Toggle label="Weights in pounds" sub={lb ? 'lb' : 'kg'} checked={lb} onChange={setLb} />
          </>
        ) : (
          <>
            <Toggle label="Workout history" sub={plural(sessions.length, 'workout')} checked={inc.history} onChange={(v) => setInc({ ...inc, history: v })} />
            <Toggle
              label="My Workouts"
              sub={plural(store.routines.length, 'workout')}
              checked={inc.routines}
              onChange={(v) => setInc({ ...inc, routines: v })}
            />
            <Toggle
              label="Custom exercises"
              sub={plural(store.exercises.filter((e) => e.custom).length, 'exercise')}
              checked={inc.exercises}
              onChange={(v) => setInc({ ...inc, exercises: v })}
            />
            <Toggle label="Profile & settings" checked={inc.profile} onChange={(v) => setInc({ ...inc, profile: v })} />
          </>
        )}
      </div>
      {!csv && !(inc.history && inc.routines && inc.profile && range === 'all') && (
        <p className="tiny" style={{ margin: '8px 6px 0' }}>
          Partial backup: to restore everything later, export all time with everything included.
        </p>
      )}

      <button className="btn" style={{ marginTop: 24 }} disabled={nothing} onClick={run}>
        {csv ? <FileSpreadsheet size={20} /> : <FileJson size={20} />}
        {nothing ? (csv ? 'No workouts in this range' : 'Pick something to export') : 'Export'}
      </button>
    </div>
  )
}
