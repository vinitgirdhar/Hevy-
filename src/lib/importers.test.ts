import { describe, expect, it } from 'vitest'
import { matchExercise, parseCSV, parseDate, planImport, readExport } from './importers'
import { DEFAULT_EXERCISES } from '../data/exercises'

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push Day","8 Jan 2024, 18:30","8 Jan 2024, 19:35","","Bench Press (Barbell)","","",0,"warmup",40,10,"","",""
"Push Day","8 Jan 2024, 18:30","8 Jan 2024, 19:35","","Bench Press (Barbell)","","",1,"normal",80,8,"","",8
"Push Day","8 Jan 2024, 18:30","8 Jan 2024, 19:35","","Lateral Raise (Dumbbell)","","",0,"dropset",10,12,"","",""
"Push Day","8 Jan 2024, 18:30","8 Jan 2024, 19:35","","Treadmill","","",0,"normal","","",2.1,900,""`

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2023-05-02 07:10:00,Legs,1h 5m,Squat (Barbell),W,135,5,0,0,,,
2023-05-02 07:10:00,Legs,1h 5m,Squat (Barbell),1,225,5,0,0,,,
2023-05-02 07:10:00,Legs,1h 5m,Squat (Barbell),Rest Timer,0,0,0,90,,,
2023-05-02 07:10:00,Legs,1h 5m,Leg Press,1,400,10,0,0,,,`

describe('importing other apps', () => {
  it('parses quoted CSV and semicolons', () => {
    expect(parseCSV('a,"b, c","d ""q"""\n1,2,3')).toEqual([
      ['a', 'b, c', 'd "q"'],
      ['1', '2', '3'],
    ])
    expect(parseCSV('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
  it('reads the date formats apps use', () => {
    expect(new Date(parseDate('8 Jan 2024, 18:30')!).getHours()).toBe(18)
    expect(new Date(parseDate('2023-05-02 07:10:00')!).getMonth()).toBe(4)
    expect(new Date(parseDate('Jan 8, 2024, 6:30 PM')!).getHours()).toBe(18)
    expect(parseDate('nonsense')).toBeNull()
  })
  it('reads a Hevy export: warm-ups, drop sets, skips cardio', () => {
    const f = readExport(HEVY)
    expect(f.source).toBe('Hevy')
    expect(f.unit).toBe('kg')
    expect(f.workouts).toHaveLength(1)
    const w = f.workouts[0]
    expect(w.endedAt! - w.startedAt).toBe(65 * 60000)
    expect(w.exercises.map((e) => e.name)).toEqual(['Bench Press (Barbell)', 'Lateral Raise (Dumbbell)'])
    expect(w.exercises[0].sets[0].warmup).toBe(true)
    expect(w.exercises[1].sets[0].tag).toBe('drop')
  })
  it('reads a Strong export: no unit, skips rest timers, duration', () => {
    const f = readExport(STRONG)
    expect(f.source).toBe('Strong')
    expect(f.unit).toBeNull()
    expect(f.workouts[0].exercises[0].sets).toHaveLength(2)
    expect(f.workouts[0].endedAt! - f.workouts[0].startedAt).toBe(65 * 60000)
  })
  it('matches app names to the library', () => {
    expect(matchExercise('Bench Press (Barbell)', DEFAULT_EXERCISES)?.id).toBe('bench-press')
    expect(matchExercise('Lateral Raise (Dumbbell)', DEFAULT_EXERCISES)?.id).toBe('lateral-raise')
    expect(matchExercise('Squat (Barbell)', DEFAULT_EXERCISES)?.id).toBe('squat')
    expect(matchExercise('Lat Pulldown (Cable)', DEFAULT_EXERCISES)?.id).toBe('lat-pulldown')
  })
  it('plans the import: lb to kg, duplicates skipped, unknown names created', () => {
    const f = readExport(STRONG)
    const p = planImport(f, 'lb', DEFAULT_EXERCISES, [])
    expect(p.sessions).toHaveLength(1)
    expect(p.sessions[0].exercises[0].sets[1].weight).toBeCloseTo(102.06, 1)
    const again = planImport(f, 'lb', DEFAULT_EXERCISES, p.sessions)
    expect(again.sessions).toHaveLength(0)
    expect(again.duplicates).toBe(1)
    const odd = planImport(readExport('Date,Exercise,Reps,Weight\n2024-01-01,Zercher Wobble Hold,5,20'), 'kg', DEFAULT_EXERCISES, [])
    expect(odd.newExercises[0].name).toBe('Zercher Wobble Hold')
  })
})
