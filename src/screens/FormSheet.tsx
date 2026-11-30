import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { ExerciseMedia } from '../components/ExerciseMedia'
import { MUSCLES } from '../brain/muscles'

/** How to do an exercise (half sheet, sized by its content and scrolling inside when the steps run long): the moving demo photo plus numbered form steps (beginners open it from the logger). */
export function FormSheet({ id }: { id: string }) {
  const ex = useStore((s) => s.exercises.find((e) => e.id === id))
  const [steps, setSteps] = useState<string[] | null>(null)
  useEffect(() => {
    let live = true
    fetch(`/ex/${id}.json`)
      .then((r) => (r.ok ? r.json() : { steps: [] }))
      .then((d: { steps?: string[] }) => live && setSteps(d.steps ?? []))
      .catch(() => live && setSteps([]))
    return () => {
      live = false
    }
  }, [id])
  if (!ex) return null

  return (
    <div className="form-sheet">
      <div className="grabber" />
      <h2>{ex.name}</h2>
      <div className="tiny form-muscles">{ex.primary.map((m) => MUSCLES[m].name).join(', ')}</div>
      <ExerciseMedia id={id} name={ex.name} />
      {steps === null ? (
        <div className="form-loading" />
      ) : steps.length ? (
        <ol className="form-steps">
          {steps.map((s, i) => (
            <li key={i} style={{ animationDelay: `${i * 50}ms` }}>
              {s}
            </li>
          ))}
        </ol>
      ) : (
        <p className="tiny">No written steps for this one yet. Follow the photo.</p>
      )}
    </div>
  )
}
