import { useRef, useState, type CSSProperties } from 'react'
import { RatingBloom } from '../components/RatingBloom'
import { useNav } from '../nav'
import { haptic, tick } from '../lib/haptics'
import { useSpringLens } from '../lib/springLens'
import type { WorkoutRating } from '../types'

/** How a workout felt, 1–6. Six is Gandfaad: beyond your best. */
export const RATINGS: Record<WorkoutRating, { name: string; line: string; color: string }> = {
  1: { name: 'Easy', line: 'Light day, plenty left in the tank', color: '#40bef0' },
  2: { name: 'Steady', line: 'Comfortable and consistent', color: '#30d08e' },
  3: { name: 'Solid', line: 'Good, honest work', color: '#fac830' },
  4: { name: 'Hard', line: 'Pushed close to the limit', color: '#ff9232' },
  5: { name: 'All-out', line: 'Nothing left at the end', color: '#ff5a44' },
  6: { name: 'Gandfaad', line: 'Beyond your best. Legendary.', color: '#ff6a2a' },
}
const LEVELS = [1, 2, 3, 4, 5, 6] as const
const PAD = 5 // track padding, px
const THUMB = 50

interface Props {
  /** unchecked sets that finishing drops */
  dropped: number
  onFinish: (rating?: WorkoutRating) => void
}

/** Finish a workout: slide to say how it felt (optional), then save. */
export function FinishWorkout({ dropped, onFinish }: Props) {
  const { pop } = useNav.getState() // actions only: never re-render on navigation
  const [level, setLevel] = useState<WorkoutRating | undefined>()
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const fill = useRef<HTMLSpanElement>(null)
  const bloom = useRef(0) // 0 until rated, then follows the thumb between levels
  const rated = useRef(false)
  const slot = () => ((track.current?.offsetWidth ?? 0) - PAD * 2 - THUMB) / (LEVELS.length - 1)

  const { pressed, hover, handlers } = useSpringLens({
    count: LEVELS.length,
    index: level ? level - 1 : 0,
    slot,
    observe: track,
    at: (clientX) => (clientX - track.current!.getBoundingClientRect().left - PAD - THUMB / 2) / slot(),
    paint: ({ x, stretch }) => {
      if (thumb.current) thumb.current.style.transform = `translate3d(${x}px,0,0) scaleX(${stretch})`
      if (fill.current) fill.current.style.width = `${x + THUMB + PAD * 2}px`
      if (rated.current && slot() > 0) bloom.current = 1 + x / slot()
    },
    onCross: tick,
    onCommit: (i) => pick(LEVELS[i]),
  })
  const pick = (l: WorkoutRating) => {
    rated.current = true
    bloom.current = Math.max(1, bloom.current)
    if (l === 6) haptic()
    setLevel(l)
  }

  const now = pressed ? LEVELS[hover] : level
  const info = now ? RATINGS[now] : undefined
  return (
    <div className={`finish-sheet ${info ? 'rated' : ''}`} style={info && ({ '--mood': info.color } as CSSProperties)}>
      <div className="grabber" />
      <h2>How was it?</h2>
      <RatingBloom level={bloom} />
      <div className="fs-say" key={now ?? 0}>
        <b>{info?.name ?? 'Slide to rate'}</b>
        <span>{info?.line ?? 'From easy to beyond your best'}</span>
      </div>

      <div
        ref={track}
        className={`fs-track ${pressed ? 'pressed' : ''}`}
        role="slider"
        aria-label="Workout rating"
        aria-valuemin={1}
        aria-valuemax={6}
        aria-valuenow={now}
        aria-valuetext={info?.name ?? 'Not rated'}
        tabIndex={0}
        {...handlers}
        onPointerDown={(e) => {
          tick()
          rated.current = true
          handlers.onPointerDown(e)
        }}
        onPointerCancel={() => {
          if (!level) {
            rated.current = false
            bloom.current = 0
          }
          handlers.onPointerCancel()
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') pick(Math.min(6, (level ?? 0) + 1) as WorkoutRating)
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') pick(Math.max(1, (level ?? 2) - 1) as WorkoutRating)
        }}
      >
        <span ref={fill} className="fs-fill" />
        <span className="fs-stops" aria-hidden>
          {LEVELS.map((l) => (
            <i key={l} className={now && l <= now ? 'on' : ''} />
          ))}
        </span>
        <span ref={thumb} className="fs-thumb num" aria-hidden>
          <span>{now ?? ''}</span>
        </span>
      </div>
      <div className="fs-ends" aria-hidden>
        <span>{RATINGS[1].name}</span>
        <span>{RATINGS[6].name}</span>
      </div>

      <button
        className="btn fs-go"
        onClick={() => {
          pop()
          onFinish(level)
        }}
      >
        {level === 6 ? 'Finish like a legend' : 'Finish workout'}
      </button>
      {dropped > 0 && (
        <p className="tiny fs-dropped">
          {dropped} unchecked set{dropped > 1 ? 's are' : ' is'} left out
        </p>
      )}
      <button className="ob-skip" onClick={pop}>
        Keep training
      </button>
    </div>
  )
}
