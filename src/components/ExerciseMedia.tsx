import { useEffect, useState } from 'react'
import { EXERCISE_IMAGES } from '../data/exerciseImages'

/**
 * Demo photo for an exercise: start and end position from the public-domain Free Exercise DB,
 * alternating so it reads like the movement. Nothing renders for exercises without pictures.
 */
export function ExerciseMedia({ id, name }: { id: string; name: string }) {
  const [frame, setFrame] = useState(0)
  const [loaded, setLoaded] = useState(0)
  useEffect(() => {
    if (loaded < 2) return
    const t = setInterval(() => setFrame((f) => 1 - f), 1400)
    return () => clearInterval(t)
  }, [loaded])
  if (!EXERCISE_IMAGES.has(id)) return null
  return (
    <figure className={`ex-media ${loaded ? 'ready' : ''}`} aria-label={`${name} demonstration`}>
      {[0, 1].map((k) => (
        <img
          key={k}
          src={`/ex/${id}-${k}.webp`}
          alt=""
          decoding="async"
          draggable={false}
          className={frame === k ? 'on' : ''}
          onLoad={() => setLoaded((n) => n + 1)}
        />
      ))}
    </figure>
  )
}
