import { useState } from 'react'
import { Cake, PersonStanding, Ruler, Scale, Weight } from '../components/icons'
import { useStore } from '../store'
import { Row, Segmented, toast } from '../components/ui'
import { TILE } from '../theme'
import { syncProfile } from '../lib/cloud'
import { LB_PER_KG, cmToFtIn, ftInToCm, type HeightUnit, type WeightUnit } from '../lib/units'
import type { Profile } from '../types'

const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')))
const round1 = (n: number) => Math.round(n * 10) / 10

/** Save to the device now and mirror to the cloud quietly (same as onboarding). */
function save(p: Partial<Profile>) {
  useStore.getState().setProfile(p)
  syncProfile({ ...useStore.getState().profile }).catch(() => undefined)
}

/**
 * Settings › Personal: gender, age, height and body weight, each with its unit right on the row.
 * Values are typed freely and saved when you leave the box; out-of-range entries are refused with a note.
 */
export function PersonalSection() {
  const profile = useStore((s) => s.profile)
  const hUnit: HeightUnit = profile.heightUnit ?? 'cm'
  const wUnit: WeightUnit = profile.weightUnit ?? 'kg'

  const [age, setAge] = useState(profile.age ? String(profile.age) : '')
  const [cm, setCm] = useState(profile.heightCm ? String(profile.heightCm) : '')
  const startFt = profile.heightCm ? cmToFtIn(profile.heightCm) : undefined
  const [ft, setFt] = useState(startFt ? String(startFt.ft) : '')
  const [inch, setInch] = useState(startFt ? String(startFt.inch) : '')
  const shownW = (kg?: number) => (kg ? String(round1(wUnit === 'lb' ? kg * LB_PER_KG : kg)) : '')
  const [w, setW] = useState(shownW(profile.weightKg))

  const saveAge = () => {
    const a = num(age)
    if (a !== undefined && !(a >= 10 && a <= 100)) {
      setAge(profile.age ? String(profile.age) : '')
      return toast('Age should be between 10 and 100')
    }
    save({ age: a })
  }
  const saveHeight = () => {
    const h = hUnit === 'cm' ? num(cm) : ft.trim() || inch.trim() ? ftInToCm(num(ft) ?? 0, num(inch) ?? 0) : undefined
    if (h !== undefined && !(h >= 100 && h <= 250)) return toast(hUnit === 'cm' ? 'Height should be 100–250 cm' : 'Height should be 3\'3"–8\'2"')
    save({ heightCm: h })
    if (h) {
      const f = cmToFtIn(h)
      setCm(String(h))
      setFt(String(f.ft))
      setInch(String(f.inch))
    }
  }
  const saveWeight = () => {
    const v = num(w)
    const kg = v === undefined ? undefined : round1(wUnit === 'lb' ? v / LB_PER_KG : v)
    if (kg !== undefined && !(kg >= 25 && kg <= 300)) return toast(wUnit === 'kg' ? 'Weight should be 25–300 kg' : 'Weight should be 55–660 lb')
    save({ weightKg: kg })
  }
  // switching the unit re-shows the saved value in the new unit (weight unit is also used for lifts)
  const switchW = (u: WeightUnit) => {
    save({ weightUnit: u })
    const kg = profile.weightKg
    setW(kg ? String(round1(u === 'lb' ? kg * LB_PER_KG : kg)) : '')
  }

  const field = (value: string, set: (v: string) => void, commit: () => void, label: string, width = 56, digits = false) => (
    <input
      className="pers-input num"
      inputMode={digits ? 'numeric' : 'decimal'}
      placeholder="—"
      aria-label={label}
      style={{ width }}
      value={value}
      onChange={(e) => set(e.target.value.replace(digits ? /\D/g : /[^\d.,]/g, '').slice(0, 5))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )

  return (
    <div className="group personal">
      <Row
        tint={TILE.indigo}
        icon={<PersonStanding />}
        label="Gender"
        value={
          <div style={{ width: 150 }}>
            <Segmented
              value={profile.bodyModel}
              onChange={(bodyModel) => save({ bodyModel })}
              options={[
                ['male', 'Male'],
                ['female', 'Female'],
              ]}
            />
          </div>
        }
      />
      <Row
        tint={TILE.pink}
        icon={<Cake />}
        label="Age"
        value={
          <span className="pers-val">
            {field(age, setAge, saveAge, 'Age', 44, true)}
            <i>yrs</i>
          </span>
        }
      />
      <Row
        tint={TILE.mint}
        icon={<Ruler />}
        label="Height"
        value={
          <span className="pers-val">
            {hUnit === 'cm' ? (
              field(cm, setCm, saveHeight, 'Height in centimetres', 50)
            ) : (
              <>
                {field(ft, setFt, saveHeight, 'Feet', 34, true)}
                <i>′</i>
                {field(inch, setInch, saveHeight, 'Inches', 40, true)}
                <i>″</i>
              </>
            )}
            <span className="pers-unit">
              <Segmented<HeightUnit>
                size="sm"
                value={hUnit}
                onChange={(heightUnit) => save({ heightUnit })}
                options={[
                  ['cm', 'cm'],
                  ['ft', 'ft'],
                ]}
              />
            </span>
          </span>
        }
      />
      <Row
        tint={TILE.orange}
        icon={<Weight />}
        label="Body weight"
        value={
          <span className="pers-val">
            {field(w, setW, saveWeight, 'Body weight', 56)}
            <i>{wUnit}</i>
          </span>
        }
      />
      {/* one unit for everything: body weight, every lift, volume and charts */}
      <Row
        tint={TILE.blue}
        icon={<Scale />}
        label="Weight unit"
        sub="Body weight and all lifts"
        value={
          <div style={{ width: 110 }}>
            <Segmented<WeightUnit>
              value={wUnit}
              onChange={switchW}
              options={[
                ['kg', 'kg'],
                ['lb', 'lbs'],
              ]}
            />
          </div>
        }
      />
    </div>
  )
}
