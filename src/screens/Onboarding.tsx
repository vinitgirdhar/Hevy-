import { useState } from 'react'
import { ArrowRight, ChevronLeft } from 'lucide-react'
import { useStore } from '../store'
import { Segmented, Stepper, toast } from '../components/ui'
import { LogoMark } from '../components/Boot'
import { syncProfile } from '../lib/cloud'
import { haptic } from '../lib/haptics'
import type { Profile } from '../types'

type Goal = NonNullable<Profile['goal']>
type Xp = NonNullable<Profile['experience']>

const STEPS = 4

/** Four quick screens: welcome → name → body → goal. Everything stays editable in Settings. */
export function Onboarding() {
  const profile = useStore((s) => s.profile)
  const setProfile = useStore((s) => s.setProfile)
  const [step, setStep] = useState(0)
  const [name, setName] = useState(profile.name === 'Athlete' ? '' : profile.name)
  const [age, setAge] = useState(profile.age ? String(profile.age) : '')
  const [sex, setSex] = useState<Profile['bodyModel']>(profile.bodyModel)
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '')
  const [weight, setWeight] = useState(profile.weightKg ? String(profile.weightKg) : '')
  const [goal, setGoal] = useState<Goal>(profile.goal ?? 'muscle')
  const [xp, setXp] = useState<Xp>(profile.experience ?? 'intermediate')
  const [weekly, setWeekly] = useState(profile.weeklyGoal)

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
  const bodyError = (() => {
    const a = num(age)
    const h = num(height)
    const w = num(weight)
    if (a !== undefined && !(a >= 10 && a <= 100)) return 'Age should be between 10 and 100'
    if (h !== undefined && !(h >= 100 && h <= 250)) return 'Height should be 100–250 cm'
    if (w !== undefined && !(w >= 25 && w <= 300)) return 'Weight should be 25–300 kg'
    return undefined
  })()

  const next = () => {
    if (step === 1 && !name.trim()) return toast('What should we call you?')
    if (step === 2 && bodyError) return toast(bodyError)
    haptic()
    if (step < STEPS - 1) return setStep(step + 1)
    const p: Partial<Profile> = {
      name: name.trim().slice(0, 32),
      age: num(age),
      bodyModel: sex,
      heightCm: num(height),
      weightKg: num(weight),
      goal,
      experience: xp,
      weeklyGoal: weekly,
      onboarded: true,
    }
    setProfile(p)
    // cloud is a mirror: never block starting the app on it
    syncProfile({ ...useStore.getState().profile }).catch(() => toast('Saved on this device — will sync to the cloud next launch'))
  }

  return (
    <div className="onboard">
      <div className="ob-top">
        {step > 0 ? (
          <button className="gbtn icon glass" aria-label="Back" onClick={() => setStep(step - 1)}>
            <ChevronLeft size={24} />
          </button>
        ) : (
          <span style={{ width: 48 }} />
        )}
        <div className="ob-dots">
          {Array.from({ length: STEPS }, (_, i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <span style={{ width: 48 }} />
      </div>

      <div className="ob-body" key={step}>
        {step === 0 && (
          <div className="ob-welcome">
            <LogoMark size={96} animate />
            <h1>Train smarter.</h1>
            <p>Log every set, see what each muscle needs, and keep your streak alive. Takes 30 seconds to set up.</p>
          </div>
        )}

        {step === 1 && (
          <>
            <h2>What should we call you?</h2>
            <input className="field ob-big" placeholder="Your name" value={name} maxLength={32} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && next()} />
          </>
        )}

        {step === 2 && (
          <>
            <h2>About you</h2>
            <p className="tiny" style={{ margin: '-6px 0 18px' }}>
              Used for recovery and load estimates. Skip anything you like.
            </p>
            <div className="group">
              <label className="row plain ob-row">
                <span className="label">Age</span>
                <input inputMode="numeric" placeholder="—" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <span className="unit">yrs</span>
              </label>
              <label className="row plain ob-row">
                <span className="label">Height</span>
                <input inputMode="decimal" placeholder="—" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
                <span className="unit">cm</span>
              </label>
              <label className="row plain ob-row">
                <span className="label">Weight</span>
                <input inputMode="decimal" placeholder="—" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
                <span className="unit">kg</span>
              </label>
            </div>
            <div className="section-title">Body model</div>
            <Segmented value={sex} onChange={setSex} options={[['male', 'Male'], ['female', 'Female']]} />
          </>
        )}

        {step === 3 && (
          <>
            <h2>Your goal</h2>
            <Segmented<Goal> value={goal} onChange={setGoal} options={[['muscle', 'Build muscle'], ['strength', 'Strength'], ['general', 'Fitness']]} />
            <div className="section-title">Experience</div>
            <Segmented<Xp> value={xp} onChange={setXp} options={[['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]} />
            <div className="section-title">Workouts per week</div>
            <div className="card hstack" style={{ justifyContent: 'space-between' }}>
              <span>Weekly streak goal</span>
              <Stepper value={weekly} min={1} max={7} onChange={setWeekly} />
            </div>
          </>
        )}
      </div>

      <div className="ob-cta">
        <button className="btn" onClick={next}>
          {step === 0 ? 'Get started' : step === STEPS - 1 ? "Let's go" : 'Continue'} <ArrowRight size={19} />
        </button>
      </div>
    </div>
  )
}
