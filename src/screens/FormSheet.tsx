import { Fragment } from 'react'
import { useStore } from '../store'
import { ExerciseMedia } from '../components/ExerciseMedia'
import { MUSCLES } from '../brain/muscles'
import { FORM_CUES } from '../data/formCues'

/** **bold** in a cue → <b>; the rest stays plain. */
function Cue({ text }: { text: string }) {
  return <>{text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{part}</Fragment>))}</>
}

/** How to do an exercise: the moving demo photo and 3–4 short cues, the key point in bold (beginners, from the logger). */
export function FormSheet({ id }: { id: string }) {
  const ex = useStore((s) => s.exercises.find((e) => e.id === id))
  const cues = FORM_CUES[id] ?? []
  if (!ex) return null
  return (
    <div className="form-sheet">
      <div className="grabber" />
      <h2>{ex.name}</h2>
      <div className="tiny form-muscles">{ex.primary.map((m) => MUSCLES[m].name).join(', ')}</div>
      <ExerciseMedia id={id} name={ex.name} />
      <ol className="form-steps">
        {cues.map((c, i) => (
          <li key={i} style={{ animationDelay: `${i * 60}ms` }}>
            <Cue text={c} />
          </li>
        ))}
      </ol>
    </div>
  )
}
