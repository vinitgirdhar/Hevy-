import { useState } from 'react'
import { ArrowDown, ArrowUp, Flame, Library, Play, Plus, Sparkles, Trash2, WandSparkles } from 'lucide-react'
import { startRoutine } from './Routines'
import { SwipeRow } from '../components/SwipeRow'
import { toast } from '../components/ui'
import { useStore } from '../store'
import { useNav } from '../nav'
import { Row } from '../components/ui'
import { RoutineIcon } from '../components/RoutineIcon'
import { weeklyStreak } from '../brain/stats'
import { haptic } from '../lib/haptics'
import { TILE } from '../theme'
import { ask } from '../components/Confirm'
import { useMyExerciseCount } from './Exercises'

export function Avatar({ size = 48 }: { size?: number }) {
  const { name, avatar } = useStore((s) => s.profile)
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {avatar ? <img src={avatar} alt="" /> : name.trim().charAt(0).toUpperCase() || 'A'}
    </span>
  )
}

export function SetsTab() {
  const { routines, sessions, profile, deleteRoutine, moveRoutine, restoreRoutine } = useStore()
  const myCount = useMyExerciseCount()
  const push = useNav((s) => s.push)
  const [editing, setEditing] = useState(false)
  const streak = weeklyStreak(sessions, profile.weeklyGoal, Date.now())

  return (
    <div className="scroll">
      <div className="topbar">
        <button aria-label="Settings" onClick={() => push({ kind: 'settings' }, 'sheet')} className="avatar-btn">
          <Avatar size={46} />
        </button>
        <div className="spacer" />
        <button className="gbtn glass" aria-label="Weekly streak" onClick={() => push({ kind: 'streak' }, 'sheet')}>
          <Flame size={22} color={streak.current ? 'var(--accent-text)' : undefined} />
          <span className="badge num">{streak.current}</span>
        </button>
        <button className="gbtn icon glass" aria-label="Send data to AI" onClick={() => push({ kind: 'ai' }, 'sheet')}>
          <Sparkles size={21} />
        </button>
        <button
          className="gbtn glass"
          onClick={() => {
            haptic()
            setEditing(!editing)
          }}
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>

      <div className="section-title">My Workouts</div>
      <div className="group">
        <Row tint={TILE.green} icon={<Play />} label="Quick Start" sub="Empty workout, add exercises as you go" onClick={() => startRoutine()} />
        <Row tone="accent" icon={<Plus size={24} />} label="New Workout…" onClick={() => push({ kind: 'routineEdit' }, 'sheet')} />
        <Row tone="accent" icon={<WandSparkles size={22} />} label="New Custom Plan…" onClick={() => push({ kind: 'plan' }, 'sheet')} />
        <Row tint={TILE.blue} icon={<Library />} label="My Exercises" value={myCount} chevron onClick={() => push({ kind: 'exercises' })} />
        {routines.map((r, i) =>
          editing ? (
            <div key={r.id} className="row">
              <span className="ic">
                <RoutineIcon routine={r} />
              </span>
              <span className="label ellipsis">{r.name}</span>
              <button aria-label="Move up" disabled={i === 0} onClick={() => moveRoutine(r.id, -1)} style={{ opacity: i === 0 ? 0.3 : 1 }}>
                <ArrowUp size={20} />
              </button>
              <button
                aria-label="Move down"
                disabled={i === routines.length - 1}
                onClick={() => moveRoutine(r.id, 1)}
                style={{ opacity: i === routines.length - 1 ? 0.3 : 1 }}
              >
                <ArrowDown size={20} />
              </button>
              <button
                aria-label={`Delete ${r.name}`}
                onClick={async () => (await ask(`Delete "${r.name}"?`, { ok: 'Delete', destructive: true })) && deleteRoutine(r.id)}
              >
                <Trash2 size={20} color="var(--bad)" />
              </button>
            </div>
          ) : (
            <SwipeRow
              key={r.id}
              start={{ label: 'Start', icon: <Play />, color: TILE.green, onTrigger: () => startRoutine(r.id) }}
              end={{
                label: 'Delete',
                icon: <Trash2 />,
                color: TILE.red,
                destructive: true,
                onTrigger: () => {
                  deleteRoutine(r.id)
                  toast(`Deleted ${r.name}`, { label: 'Undo', onClick: () => restoreRoutine(r, i) })
                },
              }}
            >
              <Row icon={<RoutineIcon routine={r} />} label={r.name} value={r.exercises.length} chevron onClick={() => push({ kind: 'routine', id: r.id })} />
            </SwipeRow>
          ),
        )}
      </div>
      {!routines.length && (
        <p className="tiny" style={{ textAlign: 'center', marginTop: 16 }}>
          Create a workout or let a custom plan build your split.
        </p>
      )}
    </div>
  )
}
