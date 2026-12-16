import { useShallow } from 'zustand/react/shallow'
import { plural } from '../lib/format'
import { useRef, useState } from 'react'
import {
  Bot,
  Camera,
  Download,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Flame,
  Info,
  Moon,
  MoonStar,
  Palette,
  Sparkle,
  ChevronRight,
  CloudDownload,
  KeyRound,
  ShieldAlert,
  Timer,
  Upload,
  UserX,
} from 'lucide-react'
import { parseBackup, useExerciseMap, useStore } from '../store'
import { useNav } from '../nav'
import { NavHeader, Row, Segmented, Stepper, toast } from '../components/ui'
import { Avatar } from './SetsTab'
import { PersonalSection } from './PersonalSection'
import { LogoMark } from '../components/Boot'
import { exportDataset, exportSessionsCSV } from '../lib/exporters'
import type { Finish, Theme } from '../types'
import { BACKDROPS, TILE, backdropPreview, changeTheme, resolveAccent, reveal } from '../theme'
import { HueSlider } from '../components/HueSlider'
import { isIOS, promptInstall, useInstall } from '../lib/install'
import { ask } from '../components/Confirm'
import { deleteAccountEverywhere, formatCode, supabase } from '../lib/cloud'
import { RestoreSheet } from '../components/RestoreSheet'

export function Settings() {
  const store = useStore()
  const { profile, setProfile } = store
  const { deferred, installed } = useInstall()
  const push = useNav((s) => s.push)
  const file = useRef<HTMLInputElement>(null)
  const [restoring, setRestoring] = useState(false)
  const backdrop = BACKDROPS.find((b) => b.id === profile.backdrop)
  const copyCode = async () => {
    if (!profile.recoveryCode) return toast('Your code appears after the first cloud backup. Go online and try again')
    try {
      await navigator.clipboard.writeText(formatCode(profile.recoveryCode))
      toast('Copied. Keep it somewhere safe, like your notes')
    } catch {
      toast(formatCode(profile.recoveryCode))
    }
  }

  const onImport = async (f?: File) => {
    if (!f) return
    try {
      const data = parseBackup(await f.text())
      if (!(await ask(`Replace all local data with this backup (${plural(data.sessions.length, 'session')})?`, { ok: 'Replace', destructive: true }))) return
      store.importData(data)
      toast('Backup restored')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not read that file')
    }
  }

  return (
    <div className="scroll">
      <NavHeader title="Settings" />

      <button className="card hstack" style={{ width: '100%', textAlign: 'left', gap: 14 }} onClick={() => push({ kind: 'account' })}>
        <Avatar size={60} />
        <b style={{ flex: 1, fontSize: 21 }} className="ellipsis">
          {profile.name}
        </b>
        <ChevronRight size={20} color="var(--text-3, var(--text-2))" />
      </button>

      <div className="section-title">Personal</div>
      <PersonalSection />

      <div className="section-title">Appearance</div>
      <div className="card stack">
        <div className="hstack">
          <Moon size={20} />
          <b style={{ flex: 1 }}>Theme</b>
        </div>
        <Segmented<Theme>
          value={profile.theme}
          onChange={(theme) => changeTheme(theme, (t) => setProfile({ theme: t }))}
          options={[
            ['dark', 'Dark'],
            ['light', 'Light'],
            ['system', 'System'],
          ]}
        />
        {/* a background brings its own accent, so the picker only exists without one */}
        {!backdrop && (
          <>
            <div className="hstack" style={{ marginTop: 6 }}>
              <Palette size={20} />
              <b style={{ flex: 1 }}>Accent</b>
            </div>
            <HueSlider value={resolveAccent(profile).hex} onChange={(hex) => setProfile({ accentHex: hex })} />
          </>
        )}
        <div className="hstack" style={{ marginTop: 6 }}>
          <Sparkle size={20} />
          <b style={{ flex: 1 }}>Finish</b>
        </div>
        <Segmented<Finish>
          value={profile.finish ?? 'vivid'}
          onChange={(finish) => reveal(() => setProfile({ finish }))}
          options={[
            ['vivid', 'Vivid'],
            ['matte', 'Matte'],
          ]}
        />
        <button className="bd-open" onClick={() => push({ kind: 'backdrops' })}>
          <i
            style={
              profile.backdrop
                ? { background: backdropPreview(BACKDROPS.find((b) => b.id === profile.backdrop)?.colors ?? ['#000', '#000', '#000']) }
                : undefined
            }
          />
          <span>
            <b>Background</b>
            <small>{BACKDROPS.find((b) => b.id === profile.backdrop)?.label ?? 'Plain'}</small>
          </span>
          <ChevronRight size={20} color="var(--text-3, var(--text-2))" />
        </button>
      </div>

      <div className="section-title">Training</div>
      <div className="group">
        <Row
          tint={TILE.orange}
          icon={<Flame />}
          label="Weekly streak goal"
          sub="Workouts per week to keep the streak"
          value={<Stepper value={profile.weeklyGoal} min={1} max={7} onChange={(weeklyGoal) => setProfile({ weeklyGoal })} />}
        />
        <Row
          tint={TILE.cyan}
          icon={<Timer />}
          label="Rest timer"
          value={
            <select
              className="field"
              style={{ height: 36, width: 96, padding: '0 10px', fontSize: 16 }}
              value={profile.restSeconds}
              onChange={(e) => setProfile({ restSeconds: Number(e.target.value) })}
            >
              {[45, 60, 90, 120, 150, 180, 240].map((s) => (
                <option key={s} value={s}>
                  {s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ''}`}
                </option>
              ))}
            </select>
          }
        />
        <Row
          tint={TILE.violet}
          icon={<MoonStar />}
          label="Workout screensaver"
          sub="Black screen with the timer when you stop touching"
          value={
            <select
              className="field"
              style={{ height: 36, width: 96, padding: '0 10px', fontSize: 16 }}
              value={profile.idleSeconds ?? 15}
              onChange={(e) => setProfile({ idleSeconds: Number(e.target.value) })}
            >
              {[0, 10, 15, 30, 60].map((s) => (
                <option key={s} value={s}>
                  {s === 0 ? 'Off' : s < 60 ? `${s}s` : '1m'}
                </option>
              ))}
            </select>
          }
        />
      </div>

      <div className="section-title">AI Coach</div>
      <div className="group">
        <Row
          tint={TILE.violet}
          icon={<Bot />}
          label="Send data to AI"
          sub="Get coaching from ChatGPT or Claude"
          chevron
          onClick={() => push({ kind: 'ai' }, 'sheet')}
        />
      </div>

      <div className="section-title">Data</div>
      <div className="group">
        <Row
          tint={TILE.blue}
          icon={<FileJson />}
          label="Export dataset"
          sub="Backup file: choose what to include"
          chevron
          onClick={() => push({ kind: 'export', format: 'json' })}
        />
        <Row
          tint={TILE.green}
          icon={<FileSpreadsheet />}
          label="Export session data"
          sub={`${plural(store.sessions.length, 'session')} as CSV: choose the months`}
          chevron
          onClick={() => push({ kind: 'export', format: 'csv' })}
        />
        <Row
          tint={TILE.orange}
          icon={<FileUp />}
          label="Import from other apps"
          sub="Hevy, Strong, FitNotes and more (CSV)"
          chevron
          onClick={() => push({ kind: 'importApps' })}
        />
        <Row tint={TILE.mint} icon={<Upload />} label="Import backup" chevron onClick={() => file.current?.click()} />
        {supabase && (
          <>
            <Row
              tint={TILE.blue}
              icon={<KeyRound />}
              label="Recovery code"
              sub={profile.recoveryCode ? `${formatCode(profile.recoveryCode)} · tap to copy` : 'Ready after your first cloud backup'}
              onClick={copyCode}
            />
            <Row
              tint={TILE.green}
              icon={<CloudDownload />}
              label="Restore from cloud"
              sub="Bring your data from another phone"
              chevron
              onClick={() => setRestoring(true)}
            />
          </>
        )}
        <Row
          tint={TILE.red}
          icon={<UserX />}
          tone="danger"
          label="Delete account"
          sub="Erases this device and the cloud copy"
          chevron
          onClick={() => push({ kind: 'deleteAccount' }, 'sheet')}
        />
      </div>
      {restoring && <RestoreSheet onClose={() => setRestoring(false)} />}
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => onImport(e.target.files?.[0])} />

      <div className="section-title">More</div>
      <div className="group">
        {!installed && (
          <Row
            tint={TILE.green}
            icon={<Download />}
            label={deferred ? 'Install app' : 'Add to Home Screen'}
            sub={deferred ? 'Runs full-screen, works offline' : isIOS ? 'Safari: Share → Add to Home Screen' : 'Browser menu → Install app'}
            chevron
            onClick={() => {
              if (deferred) promptInstall().then((ok) => ok && toast('HEVY installed'))
              else toast(isIOS ? 'Tap Share, then “Add to Home Screen”' : 'Use your browser menu → Install app')
            }}
          />
        )}
        <Row tint={TILE.gray} icon={<Info />} label="About HEVY" value={`v${__BUILD__.split(' ')[0]}`} chevron onClick={() => push({ kind: 'about' })} />
      </div>

      <div style={{ textAlign: 'center', marginTop: 34, opacity: 0.6 }} className="boot-static">
        <LogoMark size={40} />
        <div className="tiny" style={{ marginTop: 6, letterSpacing: '0.3em', fontWeight: 700 }}>
          HEVY
        </div>
      </div>
    </div>
  )
}

/** Downscales a picked photo to a 256px JPEG so it fits comfortably in local storage. */
function toAvatar(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const size = 256
      const c = document.createElement('canvas')
      c.width = c.height = size
      const s = Math.min(img.width, img.height)
      c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => reject(new Error('Could not read that image'))
    img.src = URL.createObjectURL(f)
  })
}

export function Account() {
  const { profile, setProfile } = useStore(useShallow((s) => ({ profile: s.profile, setProfile: s.setProfile })))
  const pop = useNav((s) => s.pop)
  const [name, setName] = useState(profile.name)
  const file = useRef<HTMLInputElement>(null)

  return (
    <div className="scroll">
      <NavHeader
        title="Account"
        right={
          <button
            className="gbtn accent"
            onClick={() => {
              if (!name.trim()) return toast('Username can’t be empty')
              setProfile({ name: name.trim().slice(0, 32) })
              toast('Profile updated')
              pop()
            }}
          >
            Save
          </button>
        }
      />
      <div style={{ display: 'grid', placeItems: 'center', margin: '18px 0 26px' }}>
        <button style={{ position: 'relative' }} onClick={() => file.current?.click()} aria-label="Change profile photo">
          <Avatar size={112} />
          <span className="gbtn icon accent" style={{ position: 'absolute', right: -4, bottom: -4, width: 40, height: 40, minWidth: 40 }}>
            <Camera size={19} />
          </span>
        </button>
        {profile.avatar && (
          <button className="link" style={{ marginTop: 14, fontSize: 15, color: 'var(--bad)' }} onClick={() => setProfile({ avatar: undefined })}>
            Remove photo
          </button>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try {
            setProfile({ avatar: await toAvatar(f) })
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Could not use that image')
          }
        }}
      />
      <div className="section-title">Username</div>
      <input className="field" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
      <p className="tiny" style={{ margin: '10px 6px' }}>
        Your name and photo are backed up privately to your HEVY account.
      </p>
    </div>
  )
}

const CONFIRM_WORD = 'DELETE'

/**
 * Two deliberate steps so nobody deletes by accident: type DELETE, then confirm in a sheet.
 * Afterwards the device is free and onboarding starts fresh (this is the only way to switch accounts).
 */
export function DeleteAccount() {
  const store = useStore()
  const exMap = useExerciseMap()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = typed.trim().toUpperCase() === CONFIRM_WORD

  const run = async () => {
    if (!ready || busy) return
    if (!(await ask('Last check: your account, workouts and history will be gone for good.', { ok: 'Delete my account', destructive: true }))) return
    setBusy(true)
    try {
      await deleteAccountEverywhere()
      location.replace('/')
    } catch (e) {
      setBusy(false)
      toast(e instanceof Error ? e.message : 'Could not delete — check your connection')
    }
  }

  return (
    <div className="scroll">
      <NavHeader title="Delete account" />
      <div style={{ textAlign: 'center', margin: '6px 0 18px' }}>
        <span className="tile" style={{ background: TILE.red, width: 64, height: 64, borderRadius: 20, margin: '0 auto' }}>
          <ShieldAlert style={{ width: 32, height: 32 }} />
        </span>
        <h2 style={{ margin: '16px 0 6px', fontSize: 24 }}>This can’t be undone</h2>
        <p className="muted" style={{ margin: '0 10px', lineHeight: 1.45 }}>
          Your profile, {plural(store.sessions.length, 'session')}, {plural(store.routines.length, 'workout')} and custom exercises are erased from this device
          and the cloud. This device then becomes free for a new account.
        </p>
      </div>

      <div className="group">
        <Row tint={TILE.blue} icon={<FileJson />} label="Export a backup first" sub="Recommended" chevron onClick={() => exportDataset(store)} />
        <Row tint={TILE.green} icon={<FileSpreadsheet />} label="Export sessions (CSV)" chevron onClick={() => exportSessionsCSV(store.sessions, exMap)} />
      </div>

      <p className="tiny" style={{ margin: '22px 6px 8px', fontSize: 14 }}>
        Type <b style={{ color: 'var(--bad)' }}>{CONFIRM_WORD}</b> to continue
      </p>
      <input
        className="field delete-input"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder={CONFIRM_WORD}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-label={`Type ${CONFIRM_WORD} to confirm`}
      />
      <button className="btn danger" style={{ marginTop: 16, opacity: ready ? 1 : 0.4 }} disabled={!ready || busy} onClick={run}>
        <UserX size={19} /> {busy ? 'Deleting…' : 'Delete account'}
      </button>
    </div>
  )
}
