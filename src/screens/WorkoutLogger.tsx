import { useShallow } from 'zustand/react/shallow'
import { Fragment, useEffect, useMemo, useState, type MouseEvent } from 'react'
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Ellipsis,
  Flame,
  Hash,
  Link2,
  Minus,
  PlayCircle,
  Plus,
  SquarePen,
  Timer,
  Trash2,
  Trophy,
  Unlink2,
} from '../components/icons'
import { useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { toast } from '../components/ui'
import { SwipeRow } from '../components/SwipeRow'
import { TILE } from '../theme'
import { exerciseHistory, previousAt, previousSets, summarize } from '../brain/stats'
import { MUSCLES } from '../brain/muscles'
import { fmtClock, fmtNum, fmtSet, uid } from '../lib/format'
import { haptic, tick } from '../lib/haptics'
import type { Session, SessionExercise, SetEntry, WorkoutRating } from '../types'
import { ask } from '../components/Confirm'
import { EffortBadge } from '../components/EffortDial'
import { IdleDim } from '../components/IdleDim'
import { plannedSets, suggestFor } from '../brain/progression'
import type { EffortLevel } from '../brain/effort'
import { fmtVolume, fromShown, toShown, weightSteps, weightUnit } from '../lib/units'
import {
  addDropSet,
  addSet,
  addSupersetSet,
  editSetCatchUp,
  hasFollowUp,
  hasPartner,
  isPartner,
  linkSuperset,
  nextSet,
  ownSets,
  pairedSets,
  removeExercise,
  removeSet,
  unlinkSuperset,
} from '../lib/setChains'
import { supersetPicks } from '../brain/superset'
import { EXERCISE_IMAGES } from '../data/exerciseImages'
import { FORM_CUES } from '../data/formCues'
import { bodyweightFor, bodyweightShare, stampBodyweight } from '../brain/bodyweight'
import { setE1rm } from '../brain/recap'
import { celebrate } from '../components/Confetti'
import { GlassDiv } from '../components/GlassDiv'
import { ExerciseMenu, type ExerciseMenuItem } from '../components/ExerciseMenu'
import { KIND_OF, num, SetKindMenu, WeightCell, type SetKind } from '../components/SetCells'
import { useNow } from '../lib/useNow'

// the clock ticks in these two small parts only: ticking the whole logger redrew every set each second
function Clock({ since }: { since: number }) {
  const now = useNow()
  return <h1 className="num">{fmtClock(now - since)}</h1>
}

function RestPill({ restEnd, total, setRestEnd }: { restEnd: number | null; total: number; setRestEnd: (t: number | null) => void }) {
  const now = useNow()
  // the pill stays on screen for a short exit animation after rest ends or is skipped
  const [shown, setShown] = useState(restEnd)
  useEffect(() => {
    if (restEnd) {
      setShown(restEnd)
      return
    }
    const t = setTimeout(() => setShown(null), 320)
    return () => clearTimeout(t)
  }, [restEnd])
  useEffect(() => {
    if (restEnd && now >= restEnd) {
      // it ran out while you were elsewhere: clear it quietly
      if (now - restEnd < 5000) {
        haptic()
        toast('Rest over, next set')
      }
      setRestEnd(null)
    }
  }, [now, restEnd]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null
  const left = restEnd ? Math.max(0, restEnd - now) : 0
  return (
    <GlassDiv className={`rest-pill glass ${restEnd ? '' : 'closing'}`}>
      <div className="fill" style={{ transform: `scaleX(${Math.min(1, left / total)})` }} />
      <Timer size={22} color="var(--accent-text)" />
      <b className="num">{fmtClock(left)}</b>
      <button className="gbtn glass" style={{ height: 44 }} onClick={() => restEnd && setRestEnd(Math.max(Date.now(), restEnd - 15000))}>
        −15
      </button>
      <button className="gbtn glass" style={{ height: 44 }} onClick={() => restEnd && setRestEnd(restEnd + 15000)}>
        +15
      </button>
      <button className="gbtn accent" style={{ height: 44 }} onClick={() => setRestEnd(null)}>
        Skip
      </button>
    </GlassDiv>
  )
}

const mapEx = (s: Session, exId: string, fn: (e: SessionExercise) => SessionExercise): Session => ({
  ...s,
  exercises: s.exercises.map((e) => (e.id === exId ? fn(e) : e)),
})
const mapSet = (s: Session, exId: string, setId: string, patch: Partial<SetEntry>): Session =>
  mapEx(s, exId, (e) => ({
    ...e,
    sets: e.sets.map((x) => (x.id === setId ? { ...x, ...patch } : x)),
  }))

/** ticked in the last moment: plays the burst once, not again when the logger redraws later */
const justNow = (x: SetEntry): boolean => x.done && Date.now() - (x.completedAt ?? 0) < 700

const TAG_HINT_KEY = 'hevy-tag-hint-seen'
interface TagMenu {
  exId: string
  setId: string
  current: SetKind
  /** superset rows can't become drop sets (a drop set hangs off its own exercise) */
  noDrop: boolean
  /** the number this set gets as a working set */
  num: number
  x: number
  y: number
}

// scroll spot carried across the remount that a unit switch causes (App keys the logger by unit)
let keptScroll = 0
const restoreScroll = (el: HTMLDivElement | null) => {
  if (el && keptScroll) {
    el.scrollTop = keptScroll
    keptScroll = 0
  }
}

export function WorkoutLogger() {
  const active = useStore((s) => s.active)!
  const { sessions, updateActive, finishWorkout, discardWorkout, profile } = useStore(
    useShallow((s) => ({
      sessions: s.sessions,
      updateActive: s.updateActive,
      finishWorkout: s.finishWorkout,
      discardWorkout: s.discardWorkout,
      profile: s.profile,
    })),
  )
  const exMap = useExerciseMap()
  const { openWorkout, push } = useNav.getState() // actions only: never re-render on navigation
  const [closing, setClosing] = useState(false)
  const [standby, setStandby] = useState(false)
  const [tagMenu, setTagMenu] = useState<TagMenu | null>(null)
  const [exMenu, setExMenu] = useState<{ x: number; y: number; items: ExerciseMenuItem[] } | null>(null)
  // one-time hint under the first exercise until the set-type menu has been opened once
  const [tagHint, setTagHint] = useState(() => !localStorage.getItem(TAG_HINT_KEY))
  const openTags = (ev: MouseEvent, ex: SessionExercise, set: SetEntry, noDrop: boolean, num: number) => {
    tick()
    if (tagHint) {
      localStorage.setItem(TAG_HINT_KEY, '1')
      setTagHint(false)
    }
    const r = ev.currentTarget.getBoundingClientRect()
    setTagMenu({ exId: ex.id, setId: set.id, current: KIND_OF(set), noDrop, num, x: r.left, y: r.bottom + 6 })
  }
  // rest timer lives on the session itself, so it survives closing / reopening the app
  const restEnd = active.restEnd ?? null
  const setRestEnd = (t: number | null) => updateActive((s) => ({ ...s, restEnd: t ?? undefined }))
  // tap KG / LB above the weights to switch units; the logger redraws in the new unit at the same scroll spot
  const flipUnit = (ev: MouseEvent) => {
    haptic()
    keptScroll = ev.currentTarget.closest('.scroll')?.scrollTop ?? 0
    const u = weightUnit() === 'kg' ? 'lb' : 'kg'
    useStore.getState().setProfile({ weightUnit: u })
    toast(u === 'lb' ? 'Weights in lbs' : 'Weights in kg')
  }
  // history lookups depend only on which exercises are here, not on what's typed: key them on the ids so
  // a keystroke doesn't rescan the whole log
  const exIds = active.exercises.map((e) => e.exerciseId).join(',')
  const prevByEx = useMemo(
    () =>
      Object.fromEntries(
        exIds
          .split(',')
          .filter(Boolean)
          .map((id) => [id, previousSets(sessions, id, active.startedAt)]),
      ),
    [sessions, exIds, active.startedAt],
  )
  // best estimated 1RM per exercise before today, to spot a record the moment it's ticked
  const bestByEx = useMemo(
    () =>
      Object.fromEntries(
        exIds
          .split(',')
          .filter(Boolean)
          .map((id) => [id, Math.max(0, ...exerciseHistory(sessions, id).map((h) => h.best.e1rm))]),
      ),
    [sessions, exIds],
  )
  const [record, setRecord] = useState<{ key: string; name: string; text: string } | null>(null)
  const suggestions = useMemo(
    () =>
      Object.fromEntries(
        exIds
          .split(',')
          .filter(Boolean)
          .map((id) => [id, suggestFor(sessions, exMap[id], active.startedAt)]),
      ),
    [sessions, exIds, active.startedAt, exMap],
  )
  // live volume already counts body weight on bodyweight moves (stamped for real when the workout is saved)
  const sum = summarize([stampBodyweight({ ...active, endedAt: Date.now() }, exMap, profile.weightKg)])
  const totalSets = active.exercises.reduce((a, e) => a + e.sets.length, 0)
  const progress = totalSets ? sum.sets / totalSets : 0

  const close = (after?: () => void) => {
    setClosing(true)
    setTimeout(() => {
      openWorkout(false)
      after?.()
    }, 300)
  }

  const [nudge, setNudge] = useState<string>()
  const failureOf = (ex: SessionExercise) => !!exMap[ex.exerciseId]?.toFailure
  /** A set has its numbers in: reps typed (or carried from the plan), or an effort level on to-failure lifts. */
  const filled = (ex: SessionExercise, x: SetEntry) => (failureOf(ex) ? !!x.effort : x.reps > 0)
  const isMain = (x: SetEntry) => !x.warmup && x.tag !== 'drop' && !x.pairedWith
  const setLabel = (ex: SessionExercise, j: number) => {
    const x = ex.sets[j]
    if (x.warmup) return 'the warm-up'
    if (x.tag === 'drop') return 'the drop set'
    if (x.pairedWith) return 'the superset'
    return `set ${ex.sets.slice(0, j + 1).filter(isMain).length}`
  }

  /**
   * Sets lock in order. Ticking set N also locks any earlier unticked sets that already have their numbers;
   * if one is still empty, nothing is locked and that set is pointed out instead.
   */
  const blockedBy = (ex: SessionExercise, i: number): number =>
    ex.sets[i].pairedWith ? -1 : ex.sets.findIndex((x, j) => j < i && !x.done && !x.pairedWith && !filled(ex, x))

  const completeThrough = (ex: SessionExercise, i: number, patch: Partial<SetEntry>) => {
    const now = Date.now() // same stamp for catch-up sets, so they don't count as 0-second rests
    updateActive((s) =>
      mapEx(s, ex.id, (e) => ({
        ...e,
        sets: e.sets.map((x, j) => {
          if (j > i || (x.done && j < i) || (j < i && (x.pairedWith || e.sets[i].pairedWith))) return x
          const prev = previousAt(prevByEx[e.exerciseId], e.sets, j) ?? e.sets[j - 1]
          const base = { ...x, done: true, completedAt: now, weight: x.weight || prev?.weight || 0 }
          return j === i ? { ...base, ...patch } : base
        }),
      })),
    )
    // straight into a drop set or the superset partner: rest starts after the last one
    const cur = useStore.getState().active
    const curEx = cur?.exercises.find((e) => e.id === ex.id)
    setRestEnd(cur && curEx && hasFollowUp(cur, curEx, i) ? null : now + profile.restSeconds * 1000)
    if (curEx) cheer(ex, curEx)
  }

  /** Beat your best on this exercise: say so on the spot (once per exercise a workout). */
  const cheer = (was: SessionExercise, is: SessionExercise) => {
    const before = bestByEx[is.exerciseId] ?? 0
    if (!before) return
    const e = exMap[is.exerciseId]
    const bw = bodyweightFor(e, profile.weightKg)
    const est = (x: SetEntry) => (x.done && !x.warmup ? setE1rm({ ...x, bw }) : 0)
    if (was.sets.some((x) => est(x) > before)) return
    const top = is.sets.reduce((a, b) => (est(b) > est(a) ? b : a))
    if (est(top) <= before) return
    setRecord({ key: top.id, name: e?.name ?? 'Exercise', text: `${fmtSet(top)} · est. 1RM +${Math.max(1, Math.round((est(top) / before - 1) * 100))}%` })
    celebrate({ y: 0.12, count: 60, power: 620 })
  }

  // typing into a later set ticks the filled sets above it (see editSetCatchUp)
  const editSet = (ex: SessionExercise, set: SetEntry, patch: Partial<SetEntry>) => {
    const now = Date.now()
    updateActive((s) => mapEx(s, ex.id, (e) => ({ ...e, sets: editSetCatchUp(e.sets, set.id, patch, (x) => filled(e, x), now) })))
  }

  const addDrop = (ex: SessionExercise, set: SetEntry) => {
    haptic()
    updateActive((s) => addDropSet(s, ex.id, set.id, fromShown(weightSteps()[0])))
    setRestEnd(null)
  }
  const addSuperset = (ex: SessionExercise, set: SetEntry, partnerId: string) => {
    haptic()
    const guess = plannedSets(suggestFor(sessions, exMap[partnerId], active.startedAt), 1, 10)[0]
    updateActive((s) => addSupersetSet(s, ex.id, set.id, partnerId, guess))
    setRestEnd(null)
  }
  const pickSuperset = (ex: SessionExercise, set: SetEntry) =>
    push(
      {
        kind: 'picker',
        title: `Superset with ${exMap[ex.exerciseId]?.name ?? 'exercise'}`,
        single: true,
        suggest: exMap[ex.exerciseId]
          ? supersetPicks(exMap[ex.exerciseId], useStore.getState().exercises, {
              sessions,
              inWorkout: active.exercises.map((e) => e.exerciseId),
            })
          : undefined,
        onPick: (ids) => {
          const id = ids.find((x) => x !== ex.exerciseId && useStore.getState().exercises.some((y) => y.id === x))
          if (id) addSuperset(ex, set, id)
        },
      },
      'sheet',
    )

  /** Pair two whole exercises up front: every set left gets a partner set under it. */
  const pairExercises = (ex: SessionExercise) => {
    const e = exMap[ex.exerciseId]
    const others = active.exercises.filter((x) => x.id !== ex.id && !isPartner(x) && !hasPartner(active, x) && exMap[x.exerciseId])
    const here = others.map((x) => ({ id: x.exerciseId, reason: 'In this workout' }))
    const taken = new Set(active.exercises.map((x) => x.exerciseId))
    const more = e ? supersetPicks(e, useStore.getState().exercises, { sessions }).filter((p) => !taken.has(p.id)) : []
    push(
      {
        kind: 'picker',
        title: `Superset with ${e?.name ?? 'exercise'}`,
        single: true,
        suggest: [...here, ...more],
        onPick: ([id]) => {
          const cur = useStore.getState().active
          const own = cur?.exercises.find((x) => x.id === ex.id)
          if (!cur || !own) return
          if (id === ex.exerciseId) return toast('Pick a different exercise')
          const next = linkSuperset(cur, ex.id, id, (n) =>
            plannedSets(
              suggestFor(
                sessions,
                useStore.getState().exercises.find((x) => x.id === id),
                cur.startedAt,
              ),
              n,
              10,
            ),
          )
          if (next !== cur) {
            haptic()
            return updateActive(() => next)
          }
          const partner = cur.exercises.find((x) => x.exerciseId === id)
          if (partner && (isPartner(partner) || hasPartner(cur, partner))) return toast('Already in another superset')
          // every set is done: hang one more partner set under the last one
          const last = ownSets(own).at(-1)?.set
          if (last) addSuperset(own, last, id)
          else toast('Add a set first')
        },
      },
      'sheet',
    )
  }

  const openExMenu = (ev: MouseEvent, ex: SessionExercise) => {
    tick()
    const r = ev.currentTarget.getBoundingClientRect()
    const e = exMap[ex.exerciseId]
    const items: ExerciseMenuItem[] = [
      ...(isPartner(ex)
        ? []
        : hasPartner(active, ex)
          ? [{ icon: Unlink2, label: 'Remove superset', onClick: () => updateActive((s) => unlinkSuperset(s, ex.id)) }]
          : [{ icon: Link2, label: 'Superset with…', onClick: () => pairExercises(ex) }]),
      ...(e ? [{ icon: SquarePen, label: 'Edit exercise', onClick: () => push({ kind: 'exerciseNew', id: e.id }, 'sheet') }] : []),
      {
        icon: Trash2,
        label: 'Remove',
        danger: true,
        onClick: async () => {
          if (await ask(`Remove ${e?.name ?? 'exercise'}?`, { ok: 'Remove', destructive: true })) updateActive((s) => removeExercise(s, ex.id))
        },
      },
    ]
    setExMenu({ x: r.right, y: r.bottom + 6, items })
  }

  const pointAt = (ex: SessionExercise, j: number, self = false) => {
    toast(self ? `Enter reps for ${setLabel(ex, j)}` : `Fill in ${setLabel(ex, j)} first`)
    setNudge(ex.sets[j].id)
    setTimeout(() => setNudge(undefined), 650)
  }

  const pickEffort = (ex: SessionExercise, set: SetEntry, i: number, thenDone: boolean) =>
    push(
      {
        kind: 'effort',
        title: `${exMap[ex.exerciseId]?.name ?? 'Set'} · ${setLabel(ex, i)}`,
        value: set.effort,
        onPick: (n: EffortLevel) => {
          if (!thenDone) return updateActive((s) => mapSet(s, ex.id, set.id, { effort: n }))
          // re-read: the session may have changed while the sheet was open
          const cur = useStore.getState().active?.exercises.find((e) => e.id === ex.id)
          if (!cur) return
          const j = blockedBy(cur, i)
          if (j >= 0) return (updateActive((s) => mapSet(s, ex.id, set.id, { effort: n })), pointAt(cur, j))
          completeThrough(cur, i, { effort: n, reps: 0 })
        },
      },
      'half',
    )

  const toggleDone = (ex: SessionExercise, set: SetEntry, i: number) => {
    haptic()
    if (set.done) {
      // unticking the set you just did also stops the rest it started
      const newest = Math.max(...active.exercises.flatMap((e) => e.sets.map((x) => x.completedAt ?? 0)))
      const undo = restEnd !== null && set.completedAt === newest
      return updateActive((s) => ({ ...mapSet(s, ex.id, set.id, { done: false, completedAt: undefined }), ...(undo ? { restEnd: undefined } : {}) }))
    }
    const j = blockedBy(ex, i)
    if (j >= 0) return pointAt(ex, j)
    // to-failure exercises log an effort level instead of reps: ask for it first
    if (failureOf(ex)) return set.effort ? completeThrough(ex, i, { reps: 0 }) : pickEffort(ex, set, i, true)
    // an empty first cell can take last time's numbers, else the set above (same as the placeholders)
    const prev = previousAt(prevByEx[ex.exerciseId], ex.sets, i) ?? ex.sets[i - 1]
    const reps = set.reps || prev?.reps || 0
    if (!reps) return pointAt(ex, i, true)
    completeThrough(ex, i, { reps })
  }

  const finish = async () => {
    if (!sum.sets) {
      if (
        await ask('No sets completed. Discard this workout?', {
          ok: 'Discard',
          destructive: true,
        })
      )
        close(discardWorkout)
      return
    }
    // rate it on the dial, then save (the sheet calls back with the rating, or none)
    push({ kind: 'finishWorkout', dropped: totalSets - sum.sets, onFinish: (rating) => saveAndClose(rating) }, 'half')
  }
  const saveAndClose = (rating?: WorkoutRating) => {
    const saved = finishWorkout(rating)
    close(() => {
      if (!saved) return
      useNav.getState().setTab('sessions')
      push({ kind: 'session', id: saved.id })
      // what it earned, with Share one tap away
      push({ kind: 'victory', id: saved.id }, 'sheet')
    })
  }

  /** One set row. Drop and superset rows sit indented under the set they follow. */
  const renderSet = (ex: SessionExercise, set: SetEntry, i: number, kind: 'main' | 'drop' | 'superset', label: number) => {
    const e = exMap[ex.exerciseId]
    const bwOn = bodyweightShare(e) > 0
    const p = kind === 'main' ? previousAt(prevByEx[ex.exerciseId], ex.sets, i) : undefined
    const hint = p ?? ex.sets[i - 1] // placeholder: last time, else the set above
    return (
      <SwipeRow
        key={set.id}
        className="swipe-set"
        start={{
          label: set.done ? 'Undo' : 'Done',
          icon: <Check />,
          color: TILE.green,
          onTrigger: () => toggleDone(ex, set, i),
        }}
        end={{
          label: 'Delete',
          icon: <Trash2 />,
          color: TILE.red,
          destructive: true,
          onTrigger: () => updateActive((s) => removeSet(s, ex.id, set.id)),
        }}
      >
        <div className={`set-grid set-row ${set.done ? 'done' : ''} ${nudge === set.id ? 'nudge' : ''} ${kind !== 'main' ? `sub ${kind}` : ''}`}>
          {kind === 'main' ? (
            <button
              className={`set-num ${KIND_OF(set)}`}
              aria-label={`Set type: ${KIND_OF(set)}. Tap to change`}
              onClick={(ev) => openTags(ev, ex, set, false, label)}
            >
              {set.warmup ? 'W' : set.tag === 'failure' ? 'F' : label}
            </button>
          ) : (
            // drop and superset rows can be tagged too (a warm-up superset, a superset to failure)
            <button
              className={`set-num sub ${KIND_OF(set)}`}
              aria-label={`Set type: ${KIND_OF(set)}. Tap to change`}
              onClick={(ev) => openTags(ev, ex, set, kind === 'superset', label)}
            >
              {set.warmup ? 'W' : set.tag === 'failure' ? 'F' : set.tag === 'drop' ? 'D' : <span className="sub-elbow" aria-hidden />}
            </button>
          )}
          <button
            className="prev num"
            style={{ textAlign: 'left' }}
            onClick={() =>
              kind === 'main' &&
              p &&
              updateActive((s) =>
                mapSet(s, ex.id, set.id, {
                  weight: p.weight,
                  reps: p.reps,
                }),
              )
            }
          >
            {kind === 'superset' ? (
              <span className="sub-name">
                <small>Superset</small>
                <span className="ellipsis">{e?.name ?? 'Exercise'}</span>
              </span>
            ) : kind === 'drop' ? (
              <span className="sub-name">
                <small>Drop set</small>
              </span>
            ) : p ? (
              p.reps ? (
                `${bwOn ? (p.weight ? `BW+${fmtNum(toShown(p.weight))}` : 'BW') : fmtNum(toShown(p.weight))} × ${p.reps}`
              ) : (
                `${fmtNum(toShown(p.weight))} · ${p.effort ?? '–'}/5`
              )
            ) : (
              '—'
            )}
          </button>
          <WeightCell kg={set.weight} hint={hint?.weight} bw={bwOn} onChange={(kg) => editSet(ex, set, { weight: kg })} />
          {e?.toFailure ? (
            <button className="cell effort-cell" aria-label="How close to failure" onClick={() => pickEffort(ex, set, i, false)}>
              <EffortBadge value={set.effort} />
            </button>
          ) : (
            <input
              className="cell"
              inputMode="numeric"
              placeholder={hint?.reps ? String(hint.reps) : '0'}
              value={set.reps || ''}
              onChange={(ev) => editSet(ex, set, { reps: Math.round(num(ev.target.value)) })}
              aria-label="Reps"
            />
          )}
          <button className={`check ${set.done ? 'on' : ''} ${justNow(set) ? 'pop' : ''}`} aria-label="Complete set" onClick={() => toggleDone(ex, set, i)}>
            <Check size={22} />
          </button>
        </div>
      </SwipeRow>
    )
  }

  const idleStatus = () => {
    const next = nextSet(active)
    return `${sum.sets} of ${totalSets} sets · ${next ? `Next: ${exMap[next.ex.exerciseId]?.name ?? 'Exercise'}, ${setLabel(next.ex, next.i)}` : 'all done'}`
  }

  return (
    <div className={`logger ${closing ? 'closing' : ''} ${standby ? 'standby' : ''}`}>
      <div className="scroll" ref={restoreScroll} style={{ paddingBottom: 'calc(var(--safe-bottom) + 120px)' }}>
        {/* timer and Finish stay pinned while the sets scroll under them */}
        <div className="log-head">
          <div className="topbar">
            <button className="gbtn icon glass" aria-label="Minimize" onClick={() => close()}>
              <ChevronDown size={26} />
            </button>
            <Clock since={active.startedAt} />
            <div className="topbar-end">
              <button className="gbtn icon glass" aria-label="Reorder exercises" onClick={() => push({ kind: 'reorderWorkout' }, 'half')}>
                <ArrowUpDown size={20} />
              </button>
              <button className={`gbtn accent ${progress === 1 ? 'ready-go' : ''}`} onClick={finish}>
                Finish
              </button>
            </div>
          </div>
          <div className={`progress ${progress === 1 ? 'full' : ''}`} aria-label={`${sum.sets} of ${totalSets} sets done`}>
            <i style={{ transform: `scaleX(${progress})` }} />
          </div>
        </div>
        <input
          className="field"
          style={{
            fontSize: 26,
            fontWeight: 750,
            background: 'none',
            padding: '0 4px',
            height: 44,
          }}
          value={active.name}
          onChange={(e) => updateActive((s) => ({ ...s, name: e.target.value }))}
          aria-label="Workout name"
        />
        <div className="hstack" style={{ gap: 22, margin: '6px 4px 18px' }}>
          <div>
            <div className="tiny">Volume</div>
            <b className="num">{fmtVolume(sum.volume)}</b>
          </div>
          <div>
            <div className="tiny">Sets</div>
            <b className="num">{sum.sets}</b>
          </div>
          <div>
            <div className="tiny">Rest timer</div>
            <b className="num">{profile.restSeconds}s</b>
          </div>
        </div>

        <div className="stack">
          {active.exercises.map((ex, exIndex) => {
            const e = exMap[ex.exerciseId]
            if (ex.supersetOf && !ownSets(ex).length) return null // shown under its partner's sets
            return (
              <div key={ex.id} className={`card ex-card ${ex.sets.length && ex.sets.every((x) => x.done) ? 'all-done' : ''}`} style={{ padding: '14px 12px' }}>
                <div
                  className="hstack"
                  style={{
                    justifyContent: 'space-between',
                    marginBottom: 8,
                    padding: '0 4px',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <b
                      style={{
                        fontSize: 18,
                        color: 'var(--accent-text)',
                        display: 'block',
                      }}
                    >
                      {e?.name ?? 'Exercise'}
                    </b>
                    <div className="ex-sub tiny">
                      <span>{e?.primary.map((m) => MUSCLES[m].name).join(', ')}</span>
                      {suggestions[ex.exerciseId] && (
                        <span className={`sugg ${suggestions[ex.exerciseId]!.kind}`}>
                          <b>{suggestions[ex.exerciseId]!.head}</b>
                          {suggestions[ex.exerciseId]!.detail && ` · ${suggestions[ex.exerciseId]!.detail}`}
                        </span>
                      )}
                    </div>
                    {bodyweightShare(e) > 0 && (
                      <div className="bw-note tiny">
                        {profile.weightKg
                          ? `Counts ${fmtNum(Math.round(toShown(bodyweightShare(e) * profile.weightKg)))} ${weightUnit()} of body weight`
                          : 'Set body weight in Settings to count it'}
                      </div>
                    )}
                  </div>
                  <button
                    className={`mode-chip ${e?.toFailure ? 'on' : ''}`}
                    aria-label={e?.toFailure ? 'Logging to failure, switch to reps' : 'Logging reps, switch to failure'}
                    onClick={() => {
                      if (!e) return
                      haptic()
                      useStore.getState().saveExercise({
                        ...e,
                        toFailure: !e.toFailure || undefined,
                      })
                      toast(e.toFailure ? `${e.name}: counting reps` : `${e.name}: logging how close to failure`)
                    }}
                  >
                    {e?.toFailure ? <Flame size={14} /> : <Hash size={14} />}
                    {e?.toFailure ? 'Failure' : 'Reps'}
                  </button>
                  <button className="ex-more" aria-label={`More for ${e?.name ?? 'exercise'}`} onClick={(ev) => openExMenu(ev, ex)}>
                    <Ellipsis size={20} />
                  </button>
                </div>
                <div className="set-grid head">
                  <span style={{ textAlign: 'center' }}>Set</span>
                  <span>Previous</span>
                  <button className="unit-flip" aria-label={`Weights in ${weightUnit()}, tap to switch`} onClick={flipUnit}>
                    {bodyweightShare(e) > 0 ? `+${weightUnit()}` : weightUnit()}
                  </button>
                  <span style={{ textAlign: 'center' }}>{e?.toFailure ? 'Effort' : 'Reps'}</span>
                  <span />
                </div>
                {tagHint && exIndex === 0 && ex.sets.length > 0 && <p className="tag-hint">Tap a set number to mark it Warm-up, Failure or Drop set</p>}
                {(() => {
                  const own = ownSets(ex)
                  const lastDone = own.filter(({ set }) => set.done).at(-1)?.set
                  // the buttons go under the whole chain: past any drop sets that follow the last done set
                  let k = own.findIndex(({ set }) => set === lastDone)
                  while (k >= 0 && own[k + 1]?.set.tag === 'drop') k++
                  const chainEnd = own[k]?.set
                  const partner = ex.supersetWith ? exMap[ex.supersetWith] : undefined
                  let working = 0
                  return own.map(({ set, i }) => {
                    const kind = set.tag === 'drop' ? 'drop' : 'main'
                    if (kind === 'main' && !set.warmup) working++
                    return (
                      <Fragment key={set.id}>
                        {/* a warm-up shows W; its number is the one it would take as a working set */}
                        {renderSet(ex, set, i, kind, set.warmup ? working + 1 : working)}
                        {pairedSets(active, set.id).map((x) => renderSet(x.ex, x.set, x.i, 'superset', working))}
                        {lastDone && set === chainEnd && (
                          <div className="chain-chips">
                            <button onClick={() => addDrop(ex, set)}>
                              <Plus size={15} /> Drop Set
                            </button>
                            <button onClick={() => (partner ? addSuperset(ex, lastDone, partner.id) : pickSuperset(ex, lastDone))}>
                              <Plus size={15} />
                              <span className="cc-label">{partner ? `Superset · ${partner.name}` : 'Superset'}</span>
                            </button>
                            {partner && (
                              <button className="change" onClick={() => pickSuperset(ex, lastDone)}>
                                Change
                              </button>
                            )}
                          </div>
                        )}
                      </Fragment>
                    )
                  })
                })()}
                <div className="hstack" style={{ marginTop: 10 }}>
                  <button className="btn secondary" style={{ height: 40, fontSize: 15 }} onClick={() => updateActive((s) => addSet(s, ex.id))}>
                    <Plus size={18} /> Add Set
                  </button>
                  {/* beginners only: how to do it (demo photo + steps); sits in the bottom row so the header stays as it was */}
                  {profile.experience === 'beginner' && e && EXERCISE_IMAGES.has(e.id) && FORM_CUES[e.id] && (
                    <button
                      className="btn secondary form-btn"
                      aria-label={`How to do ${e.name}`}
                      onClick={() => {
                        haptic()
                        push({ kind: 'form', id: e.id }, 'half')
                      }}
                    >
                      <PlayCircle size={17} /> Form
                    </button>
                  )}
                  <button
                    className="btn secondary"
                    style={{ height: 40, width: 64, flex: 'none' }}
                    aria-label="Remove last set"
                    disabled={!ownSets(ex).length}
                    onClick={() => updateActive((s) => removeSet(s, ex.id, ownSets(ex).at(-1)!.set.id))}
                  >
                    <Minus size={18} />
                  </button>
                </div>
              </div>
            )
          })}

          <button
            className="btn"
            onClick={() =>
              push(
                {
                  kind: 'picker',
                  onPick: (ids) =>
                    updateActive((s) => ({
                      ...s,
                      exercises: [
                        ...s.exercises,
                        ...ids.map((exerciseId) => ({
                          id: uid(),
                          exerciseId,
                          sets: plannedSets(suggestFor(sessions, exMap[exerciseId], s.startedAt), 3, 10).map((p) => ({
                            id: uid(),
                            ...p,
                            done: false,
                          })),
                        })),
                      ],
                    })),
                },
                'sheet',
              )
            }
          >
            <Plus size={20} /> Add Exercise
          </button>
          <button
            className="btn danger"
            onClick={async () =>
              (await ask('Discard this workout? Nothing will be saved.', {
                ok: 'Discard',
                destructive: true,
              })) && close(discardWorkout)
            }
          >
            Discard Workout
          </button>
        </div>
      </div>

      <IdleDim
        startedAt={active.startedAt}
        restEnd={restEnd}
        restTotal={profile.restSeconds * 1000}
        status={idleStatus()}
        idleMs={(profile.idleSeconds ?? 15) * 1000}
        onChange={setStandby}
      />
      <RestPill restEnd={restEnd} total={profile.restSeconds * 1000} setRestEnd={setRestEnd} />
      {record && (
        <div key={record.key} className="record-pop" role="status" onAnimationEnd={(e) => e.animationName === 'recordPop' && setRecord(null)}>
          <Trophy size={22} />
          <span>
            <b className="ellipsis">New record · {record.name}</b>
            <small className="num">{record.text}</small>
          </span>
        </div>
      )}
      {tagMenu && (
        <SetKindMenu
          x={tagMenu.x}
          y={tagMenu.y}
          current={tagMenu.current}
          noDrop={tagMenu.noDrop}
          num={tagMenu.num}
          onPick={(patch) => updateActive((s) => mapSet(s, tagMenu.exId, tagMenu.setId, patch))}
          onClose={() => setTagMenu(null)}
        />
      )}
      {exMenu && <ExerciseMenu {...exMenu} onClose={() => setExMenu(null)} />}
    </div>
  )
}
