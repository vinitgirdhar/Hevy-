import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXERCISES } from '../data/exercises'
import type { Exercise, Session, SetEntry } from '../types'
import { saveFile, sessionsCSV } from './exporters'
import { hevyTitle } from './hevyNames'
import { matchExercise, parseCSV, planImport, readExport } from './importers'

const mine: Exercise = { id: 'mine', name: 'Sled, "heavy"', equipment: 'other', custom: true } as Exercise
const list = [...DEFAULT_EXERCISES, mine]
const map = Object.fromEntries(list.map((e) => [e.id, e]))
let n = 0
const set = (x: Partial<SetEntry>): SetEntry => ({ id: `s${n++}`, weight: 0, reps: 0, done: true, ...x })
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()

const bench = [
  set({ weight: 40, reps: 10, warmup: true }),
  set({ weight: 80.005, reps: 8, note: 'slow,\n"clean"' }),
  set({ weight: 60, reps: 12, tag: 'drop' }),
]
const push: Session = {
  id: 'a',
  name: 'Push',
  startedAt: at(7, 0, 5), // just after midnight: must stay on the 7th
  endedAt: at(7, 1, 10),
  exercises: [
    { id: 'e1', exerciseId: 'bench-press', sets: bench, supersetWith: 'lateral-raise' },
    { id: 'e2', exerciseId: 'lateral-raise', supersetOf: 'e1', sets: [set({ weight: 10, reps: 15, tag: 'failure', pairedWith: bench[1].id })] },
    { id: 'e3', exerciseId: 'pull-up', sets: [set({ reps: 9 })] },
    { id: 'e4', exerciseId: 'mine', sets: [set({ weight: 100, effort: 4 })] },
  ],
}
const pull: Session = {
  id: 'b',
  name: 'Pull',
  startedAt: at(9, 18),
  endedAt: at(9, 20),
  exercises: [{ id: 'f1', exerciseId: 'pull-up', sets: [set({ weight: 10, reps: 5 })] }],
}

afterEach(() => vi.unstubAllGlobals())

describe('workouts in the Hevy app’s own format', () => {
  it('matches a real Hevy file character for character', () => {
    const w = '"Push","7 Dec 2026, 00:05","7 Dec 2026, 01:10",""'
    expect(sessionsCSV([push, pull], map).split('\r\n')).toEqual([
      '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
      '"Pull","9 Dec 2026, 18:00","9 Dec 2026, 20:00","","Pull Up (Weighted)",,"",0,"normal",10,5,,,',
      `${w},"Bench Press (Barbell)",0,"slow, ""clean""",0,"warmup",40,10,,,`,
      `${w},"Bench Press (Barbell)",0,"slow, ""clean""",1,"normal",80.01,8,,,`,
      `${w},"Bench Press (Barbell)",0,"slow, ""clean""",2,"dropset",60,12,,,`,
      `${w},"Lateral Raise (Dumbbell)",0,"",0,"failure",10,15,,,`,
      `${w},"Pull Up",,"",0,"normal",,9,,,`,
      `${w},"Sled, ""heavy""",,"",0,"normal",100,,,,9`,
    ])
  })

  it('writes pounds and leaves warm-ups out when asked', () => {
    const rows = parseCSV(sessionsCSV([push], map, { unit: 'lb', warmups: false }))
    expect(rows[0].slice(9, 12)).toEqual(['weight_lbs', 'reps', 'distance_miles'])
    expect(rows[1].slice(7, 11)).toEqual(['0', 'normal', '176.38', '8'])
  })

  it('reads back as the same workouts', () => {
    const file = readExport(sessionsCSV([push, pull], map))
    expect(file.source).toBe('Hevy')
    const back = planImport(file, 'kg', list, [])
    expect(back.newExercises).toEqual([])
    const plain = (all: Session[]) =>
      all.map((s) => [
        s.name,
        Math.floor(s.startedAt / 60000),
        s.endedAt! - s.startedAt,
        s.exercises.map((e) => [e.exerciseId, e.sets.map((x) => [Math.round(x.weight * 100) / 100, x.reps, x.warmup, x.tag, x.effort])]),
      ])
    expect(plain(back.sessions)).toEqual(plain([push, pull]))
  })
})

describe('exercise names', () => {
  it('every library exercise comes back as itself from its Hevy name', () => {
    // Hevy has one entry for these pairs of ours
    const same = new Set(['Plate Russian Twist', 'Weighted Push Up', 'Weighted Dip', 'Weighted Pull Up', 'Weighted Chin Up', 'Machine Preacher Curl'])
    const lost = DEFAULT_EXERCISES.filter((e) => !same.has(e.name) && matchExercise(hevyTitle(e), DEFAULT_EXERCISES)?.id !== e.id)
    expect(lost.map((e) => e.name)).toEqual([])
  })
  it('your own exercises keep your name', () => expect(hevyTitle(mine)).toBe('Sled, "heavy"'))
})

describe('saving', () => {
  const downloads = () => {
    const click = vi.fn()
    vi.stubGlobal('document', { createElement: () => ({ click }) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    return click
  }
  it('downloads the file, without a share sheet, everywhere but iOS', async () => {
    const share = vi.fn()
    vi.stubGlobal('navigator', { canShare: () => true, share })
    const click = downloads()
    expect(await saveFile('workout_data.csv', 'x', 'text/csv')).toBe(true)
    expect([click.mock.calls.length, share.mock.calls.length]).toEqual([1, 0])
  })
  it('on iOS shares only the file, and says so when the sheet was closed', async () => {
    const share = vi.fn(async (_: ShareData) => {})
    vi.stubGlobal('navigator', { userAgent: 'iPhone', canShare: () => true, share })
    const click = downloads()
    vi.resetModules()
    const ios = await import('./exporters')
    expect(await ios.saveFile('workout_data.csv', 'x', 'text/csv')).toBe(true)
    expect(Object.keys(share.mock.calls[0][0])).toEqual(['files'])
    share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'))
    expect(await ios.saveFile('workout_data.csv', 'x', 'text/csv')).toBe(false)
    expect(click).not.toHaveBeenCalled()
    // sharing refused: the file is still saved
    share.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'))
    expect(await ios.saveFile('workout_data.csv', 'x', 'text/csv')).toBe(true)
    expect(click).toHaveBeenCalledOnce()
  })
})
