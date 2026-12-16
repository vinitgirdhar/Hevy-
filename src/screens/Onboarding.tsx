import { useRef, useState } from 'react'
import { ArrowRight, Check, ChevronLeft, Dumbbell, HeartPulse, Menu, Minus, Plus, Share, SquarePlus, Trophy } from 'lucide-react'
import { useStore } from '../store'
import { Segmented, toast } from '../components/ui'
import { LogoMark } from '../components/Boot'
import { supabase, syncProfile } from '../lib/cloud'
import { RestoreSheet } from '../components/RestoreSheet'
import { haptic } from '../lib/haptics'
import type { Finish, Profile, Theme } from '../types'
import { changeTheme, resolveAccent, reveal } from '../theme'
import { HueSlider } from '../components/HueSlider'
import { isIOS, promptInstall, useInstall } from '../lib/install'
import { markWhatsNewSeen } from '../components/WhatsNew'
import { LB_PER_KG, cmToFtIn, ftInToCm, type HeightUnit, type WeightUnit } from '../lib/units'

type Goal = NonNullable<Profile['goal']>
type Xp = NonNullable<Profile['experience']>

type StepKey = 'welcome' | 'app' | 'name' | 'body' | 'goal' | 'style'

/**
 * Quick screens: welcome → get the app (browser only) → name → body → goal → style.
 * Getting the app comes first: on iPhone the Home Screen app keeps its own storage, so a setup done in
 * Safari would be lost after installing. Everything stays editable in Settings.
 */
const GOALS: Array<{ id: Goal; label: string; Icon: typeof Dumbbell }> = [
  { id: 'muscle', label: 'Build muscle', Icon: Dumbbell },
  { id: 'strength', label: 'Strength', Icon: Trophy },
  { id: 'general', label: 'Fitness', Icon: HeartPulse },
]
const XPS: Array<{ id: Xp; label: string; level: number }> = [
  { id: 'beginner', label: 'Beginner', level: 1 },
  { id: 'intermediate', label: 'Intermediate', level: 2 },
  { id: 'advanced', label: 'Advanced', level: 3 },
]

/** Three-segment ring: filled segments = experience level. */
function LevelRing({ level }: { level: number }) {
  const r = 24
  const c = 2 * Math.PI * r
  const seg = c / 3 - 6
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" className="level-ring">
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx="30"
          cy="30"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className={i < level ? 'lit' : ''}
          strokeDasharray={`${seg} ${c}`}
          strokeDashoffset={-(i * (seg + 6)) - 3}
          transform="rotate(-90 30 30)"
        />
      ))}
    </svg>
  )
}

/** Big dial: 7 segments, `value` of them lit, number in the middle. */
function WeekRing({ value }: { value: number }) {
  const r = 62
  const c = 2 * Math.PI * r
  const gap = 8
  const seg = c / 7 - gap
  return (
    <div className="week-ring">
      <svg width="150" height="150" viewBox="0 0 150 150">
        {Array.from({ length: 7 }, (_, i) => (
          <circle
            key={i}
            cx="75"
            cy="75"
            r={r}
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
            className={i < value ? 'lit' : ''}
            strokeDasharray={`${seg} ${c}`}
            strokeDashoffset={-(i * (seg + gap)) - gap / 2}
            transform="rotate(-90 75 75)"
          />
        ))}
      </svg>
      <div className="week-ring-label">
        <b className="num">{value}</b>
        <span>days / week</span>
      </div>
    </div>
  )
}

/** Get-the-app step: platform steps to add HEVY to the Home Screen (one-tap Install where the browser allows). */
function GetApp() {
  const { deferred, installed } = useInstall()
  const android = /android/i.test(navigator.userAgent)
  const steps: React.ReactNode[] = isIOS
    ? [
        <>
          Tap <Menu size={16} strokeWidth={2.4} /> in the Safari address bar
        </>,
        <>
          Tap <Share size={15} /> <b>Share</b>
        </>,
        <>
          Choose <SquarePlus size={15} /> <b>Add to Home Screen</b>
        </>,
        <>
          Open <b>HEVY</b> from your Home Screen
        </>,
      ]
    : [
        <>
          Open the browser menu <b>{android ? '⋮' : '⋮ / ⋯'}</b>
        </>,
        <>
          Tap <b>Install app</b> or <b>Add to Home screen</b>
        </>,
        <>
          Open <b>HEVY</b> from your home screen
        </>,
      ]
  return (
    <>
      <h2>Get the app first</h2>
      <p className="tiny" style={{ margin: '-6px 0 18px' }}>
        Full screen, works offline, free. Your setup and workouts then live in the app.
      </p>
      <div className="install-card">
        <div className="ic-head">
          <img src="/icons/icon-192.png" alt="" className="ic-icon" />
          <div className="ic-text">
            <b>HEVY</b>
            <span>{installed ? 'Installed' : 'Gym tracker'}</span>
          </div>
          {deferred && !installed && (
            <button className="ic-btn" onClick={() => promptInstall()}>
              Install
            </button>
          )}
          {installed && <Check size={22} color="var(--accent-text)" />}
        </div>
        {installed ? (
          <p className="ic-done">Done! Open HEVY from your home screen to finish setting up there.</p>
        ) : (
          <ol className="ic-steps">
            {(deferred ? steps.slice(-1) : steps).map((st, i) => (
              <li key={i}>
                <span className="ic-num num">{deferred ? 2 : i + 1}</span>
                <span>{st}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="tiny ob-note">{isIOS ? 'Setup continues in the app. ' : ''}Prefer the browser? Continue below.</p>
    </>
  )
}

// the US, Liberia and Myanmar use feet and pounds day to day
const IMPERIAL = /-(US|LR|MM)$/i.test(navigator.language)

/** Small two-option glass switch at the end of a row (cm | ft, kg | lb). */
function UnitToggle<T extends string>({ value, options, onChange }: { value: T; options: [T, T]; onChange: (v: T) => void }) {
  return (
    <span className="unit-toggle" onClick={(e) => e.preventDefault()}>
      <Segmented<T> size="sm" value={value} onChange={onChange} options={options.map((o) => [o, o] as [T, string])} />
    </span>
  )
}

export function Onboarding() {
  const profile = useStore((s) => s.profile)
  const setProfile = useStore((s) => s.setProfile)
  // the app step only shows in the browser; inside the installed app it's skipped
  const inApp = useRef(useInstall.getState().installed).current
  const STEPS: StepKey[] = inApp ? ['welcome', 'name', 'body', 'goal', 'style'] : ['welcome', 'app', 'name', 'body', 'goal', 'style']
  const [step, setStep] = useState(0)
  const [restoring, setRestoring] = useState(false)
  const at = STEPS[step]
  const [name, setName] = useState(profile.name === 'Athlete' ? '' : profile.name)
  const [age, setAge] = useState(profile.age ? String(profile.age) : '')
  const [sex, setSex] = useState<Profile['bodyModel']>(profile.bodyModel)
  // imperial by default where people think in feet and pounds; switchable right on the row
  const [hUnit, setHUnit] = useState<HeightUnit>(profile.heightUnit ?? (IMPERIAL ? 'ft' : 'cm'))
  const [wUnit, setWUnit] = useState<WeightUnit>(profile.weightUnit ?? (IMPERIAL ? 'lb' : 'kg'))
  const [height, setHeight] = useState(profile.heightCm ? String(profile.heightCm) : '')
  const startFt = profile.heightCm ? cmToFtIn(profile.heightCm) : undefined
  const [ft, setFt] = useState(startFt ? String(startFt.ft) : '')
  const [inch, setInch] = useState(startFt ? String(startFt.inch) : '')
  const [weight, setWeight] = useState(profile.weightKg ? String(Math.round((wUnit === 'lb' ? profile.weightKg * LB_PER_KG : profile.weightKg) * 10) / 10) : '')
  const [goal, setGoal] = useState<Goal>(profile.goal ?? 'muscle')
  const [xp, setXp] = useState<Xp>(profile.experience ?? 'intermediate')
  const [weekly, setWeekly] = useState(profile.weeklyGoal)

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
  // everything is checked and saved in cm / kg whatever you typed in
  const heightCm = hUnit === 'cm' ? num(height) : ft.trim() || inch.trim() ? ftInToCm(num(ft) ?? 0, num(inch) ?? 0) : undefined
  const typedW = num(weight)
  const weightKg = typedW === undefined ? undefined : Math.round((wUnit === 'lb' ? typedW / LB_PER_KG : typedW) * 10) / 10
  const bodyError = (() => {
    const a = num(age)
    if (a !== undefined && !(a >= 10 && a <= 100)) return 'Age should be between 10 and 100'
    if (heightCm !== undefined && !(heightCm >= 100 && heightCm <= 250)) return hUnit === 'cm' ? 'Height should be 100–250 cm' : 'Height should be 3\'3"–8\'2"'
    if (weightKg !== undefined && !(weightKg >= 25 && weightKg <= 300)) return wUnit === 'kg' ? 'Weight should be 25–300 kg' : 'Weight should be 55–660 lb'
    return undefined
  })()
  // flipping a unit converts what's already typed
  const switchH = (u: HeightUnit) => {
    if (u === hUnit) return
    if (u === 'ft' && heightCm) {
      const f = cmToFtIn(heightCm)
      setFt(String(f.ft))
      setInch(String(f.inch))
    }
    if (u === 'cm' && heightCm) setHeight(String(heightCm))
    setHUnit(u)
  }
  const switchW = (u: WeightUnit) => {
    if (u === wUnit) return
    if (weightKg) setWeight(String(Math.round((u === 'lb' ? weightKg * LB_PER_KG : weightKg) * 10) / 10))
    setWUnit(u)
  }

  const next = () => {
    if (at === 'name' && !name.trim()) return toast('What should we call you?')
    if (at === 'body' && bodyError) return toast(bodyError)
    haptic()
    if (step < STEPS.length - 1) return setStep(step + 1)
    const p: Partial<Profile> = {
      name: name.trim().slice(0, 32),
      age: num(age),
      bodyModel: sex,
      heightCm,
      weightKg,
      heightUnit: hUnit,
      weightUnit: wUnit,
      goal,
      experience: xp,
      weeklyGoal: weekly,
      onboarded: true,
    }
    setProfile(p)
    markWhatsNewSeen() // new users start on the latest version: nothing to announce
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
          {STEPS.map((_, i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <span style={{ width: 48 }} />
      </div>

      <div className="ob-body" key={step}>
        {at === 'welcome' && (
          <div className="ob-welcome">
            <LogoMark size={96} animate />
            <h1>Train smarter.</h1>
            <p>Log every set, see what each muscle needs, and keep your streak alive. Takes 30 seconds to set up.</p>
          </div>
        )}

        {at === 'app' && <GetApp />}

        {at === 'name' && (
          <>
            <h2>What should we call you?</h2>
            <input
              className="field ob-big"
              placeholder="Your name"
              value={name}
              maxLength={32}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && next()}
            />
          </>
        )}

        {at === 'body' && (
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
                {hUnit === 'cm' ? (
                  <input inputMode="decimal" placeholder="—" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
                ) : (
                  <span className="ob-ftin">
                    <input
                      inputMode="numeric"
                      placeholder="—"
                      aria-label="Feet"
                      value={ft}
                      onChange={(e) => setFt(e.target.value.replace(/\D/g, '').slice(0, 1))}
                    />
                    <i>ft</i>
                    <input
                      inputMode="numeric"
                      placeholder="—"
                      aria-label="Inches"
                      value={inch}
                      onChange={(e) => setInch(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    />
                    <i>in</i>
                  </span>
                )}
                <UnitToggle value={hUnit} options={['cm', 'ft']} onChange={switchH} />
              </label>
              <label className="row plain ob-row">
                <span className="label">Weight</span>
                <input inputMode="decimal" placeholder="—" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
                <UnitToggle value={wUnit} options={['kg', 'lb']} onChange={switchW} />
              </label>
            </div>
            <div className="section-title">Body model</div>
            <Segmented
              value={sex}
              onChange={setSex}
              options={[
                ['male', 'Male'],
                ['female', 'Female'],
              ]}
            />
          </>
        )}

        {at === 'goal' && (
          <>
            <h2>Your goal</h2>
            <div className="ring-pick">
              {GOALS.map(({ id, label, Icon }) => (
                <button key={id} className={`ring-opt ${goal === id ? 'on' : ''}`} onClick={() => (haptic(), setGoal(id))}>
                  <span className="ring-circle">
                    <Icon size={26} />
                  </span>
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="section-title">Experience</div>
            <div className="ring-pick">
              {XPS.map(({ id, label, level }) => (
                <button key={id} className={`ring-opt small ${xp === id ? 'on' : ''}`} onClick={() => (haptic(), setXp(id))}>
                  <LevelRing level={level} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="section-title">Workouts per week</div>
            <div className="week-dial">
              <button aria-label="Fewer" onClick={() => (haptic(), setWeekly(Math.max(1, weekly - 1)))}>
                <Minus size={22} />
              </button>
              <WeekRing value={weekly} />
              <button aria-label="More" onClick={() => (haptic(), setWeekly(Math.min(7, weekly + 1)))}>
                <Plus size={22} />
              </button>
            </div>
          </>
        )}
        {at === 'style' && (
          <>
            <h2>Make it yours</h2>
            <p className="tiny" style={{ margin: '-6px 0 16px' }}>
              Optional — change any of this later in Settings.
            </p>

            <div className="perso-preview">
              <div className="pp-ring">
                <svg width="54" height="54" viewBox="0 0 54 54">
                  <circle cx="27" cy="27" r="22" fill="none" strokeWidth="5" className="pp-track" />
                  <circle
                    cx="27"
                    cy="27"
                    r="22"
                    fill="none"
                    strokeWidth="5"
                    strokeLinecap="round"
                    className="pp-fill"
                    strokeDasharray="138"
                    strokeDashoffset="40"
                    transform="rotate(-90 27 27)"
                  />
                </svg>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b className="ellipsis" style={{ display: 'block' }}>
                  Hey {name.trim() || 'there'} 👋
                </b>
                <span className="tiny">3 of {weekly} workouts this week</span>
              </div>
              <span className="pp-btn">Start</span>
            </div>

            <div className="section-title">Accent colour</div>
            <HueSlider value={resolveAccent(profile).hex} onChange={(hex) => setProfile({ accentHex: hex })} />

            <div className="section-title">Appearance</div>
            <Segmented<Theme>
              value={profile.theme}
              onChange={(theme) => changeTheme(theme, (t) => setProfile({ theme: t }))}
              options={[
                ['dark', 'Dark'],
                ['light', 'Light'],
                ['system', 'Auto'],
              ]}
            />

            <div className="section-title">Rest between sets</div>
            <Segmented<string>
              value={String(profile.restSeconds)}
              onChange={(v) => setProfile({ restSeconds: Number(v) })}
              options={[
                ['60', '1 min'],
                ['90', '1.5 min'],
                ['120', '2 min'],
                ['180', '3 min'],
              ]}
            />

            <div className="section-title">Finish</div>
            <Segmented<Finish>
              value={profile.finish ?? 'vivid'}
              onChange={(finish) => reveal(() => setProfile({ finish }))}
              options={[
                ['vivid', 'Vivid'],
                ['matte', 'Matte'],
              ]}
            />
          </>
        )}
      </div>

      <div className="ob-cta">
        <button className={`btn ${at === 'app' ? 'secondary' : ''}`} onClick={next}>
          {at === 'welcome' ? 'Get started' : at === 'app' ? 'Continue in browser' : at === 'style' ? "Let's go" : 'Continue'} <ArrowRight size={19} />
        </button>
        {at === 'style' && (
          <button className="ob-skip" onClick={next}>
            Skip for now
          </button>
        )}
        {at === 'welcome' && supabase && (
          <button className="ob-skip" onClick={() => setRestoring(true)}>
            Have a recovery code? Restore
          </button>
        )}
      </div>
      {restoring && <RestoreSheet onClose={() => setRestoring(false)} />}
    </div>
  )
}
