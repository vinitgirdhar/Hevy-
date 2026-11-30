import { useEffect, useState } from 'react'
import { EXERCISE_IMAGES } from '../data/exerciseImages'

/**
 * Demo photo for an exercise: start and end position from the public-domain Free Exercise DB.
 * The start photo stays put and the end photo fades over it, so the swap never dips to the background.
 * Nothing renders for exercises without pictures.
 */
export function ExerciseMedia({ id, name }: { id: string; name: string }) {
  const [end, setEnd] = useState(false)
  const [startReady, setStartReady] = useState(false)
  const [endReady, setEndReady] = useState(false)
  useEffect(() => {
    if (!startReady || !endReady) return
    const t = setInterval(() => setEnd((f) => !f), 1400)
    return () => clearInterval(t)
  }, [startReady, endReady])
  if (!EXERCISE_IMAGES.has(id)) return null
  return (
    <figure className={`ex-media ${startReady ? 'ready' : ''}`} aria-label={`${name} demonstration`}>
      <img src={`/ex/${id}-0.webp`} alt="" decoding="async" draggable={false} className="on" onLoad={() => setStartReady(true)} />
      <img src={`/ex/${id}-1.webp`} alt="" decoding="async" draggable={false} className={end ? 'on' : ''} onLoad={() => setEndReady(true)} />
    </figure>
  )
}
