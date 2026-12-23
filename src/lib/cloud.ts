import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AppData, Exercise, Profile, Routine, Session } from '../types'
import { DEFAULT_EXERCISES } from '../data/exercises'
import { newRecoveryCode, normalizeCode } from './recoveryCode'
export { formatCode, normalizeCode } from './recoveryCode'
import { storage, useStore } from '../store'

// ponytail: local-first. The phone is the source of truth and works fully offline; Supabase keeps a
// mirror (profile row, one backup row with everything else, and the profile photo). A new phone gets a new
// anonymous id; it pulls the old backup with the recovery code (fetchBackupByCode), no live merge.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null

let signingIn: Promise<string> | null = null
/** Signed-in user id; creates an anonymous account on first use. Shared so parallel callers never make two accounts. */
function userId(): Promise<string> {
  if (!supabase) return Promise.reject(new Error('Cloud not configured'))
  signingIn ??= (async () => {
    const { data } = await supabase.auth.getSession()
    if (data.session) return data.session.user.id
    const { data: anon, error } = await supabase.auth.signInAnonymously()
    if (error || !anon.user) throw new Error(error?.message ?? 'Could not create an account')
    return anon.user.id
  })().finally(() => (signingIn = null))
  return signingIn
}

/** Upsert the profile row. Throws with a readable message on failure; callers decide how loud to be. */
export async function syncProfile(p: Profile): Promise<void> {
  if (!supabase) return
  const id = await userId()
  const { error } = await supabase.from('profiles').upsert({
    id,
    name: p.name,
    age: p.age ?? null,
    sex: p.bodyModel,
    height_cm: p.heightCm ?? null,
    weight_kg: p.weightKg ?? null,
    goal: p.goal ?? null,
    experience: p.experience ?? null,
    weekly_goal: p.weeklyGoal,
  })
  if (error) throw new Error(error.message)
}

// ---------- profile photo: avatars/<user id>/avatar.jpg ----------
const AVATAR_SYNCED = 'hevy-avatar-synced'
const fingerprint = (dataUrl: string) => `${dataUrl.length}:${dataUrl.slice(-48)}`

async function syncAvatar(id: string, avatar: string | undefined): Promise<void> {
  if (!supabase) return
  const done = localStorage.getItem(AVATAR_SYNCED)
  const path = `${id}/avatar.jpg`
  if (!avatar) {
    if (!done) return
    await supabase.storage.from('avatars').remove([path])
    await supabase.from('profiles').update({ avatar_path: null }).eq('id', id)
    localStorage.removeItem(AVATAR_SYNCED)
    return
  }
  if (done === fingerprint(avatar)) return // this exact photo is already up
  const blob = await (await fetch(avatar)).blob()
  const { error } = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  const { error: e2 } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', id)
  if (e2) throw new Error(e2.message)
  localStorage.setItem(AVATAR_SYNCED, fingerprint(avatar))
}

// ---------- full backup ----------
/** Mirror everything on this phone to Supabase: profile, photo, workouts, history, own exercises, settings. */
export async function backupNow(): Promise<void> {
  if (!supabase || !navigator.onLine) return
  const s = useStore.getState()
  if (!s.profile.onboarded) return
  let code = s.profile.recoveryCode
  if (!code) {
    code = newRecoveryCode()
    s.setProfile({ recoveryCode: code })
  }
  const { avatar, recoveryCode: _code, ...settings } = s.profile
  const id = await userId()
  await syncProfile(s.profile)
  const row = {
    owner: id,
    routines: s.routines,
    sessions: s.sessions,
    custom_exercises: s.exercises.filter((e) => e.custom || e.toFailure || e.edited),
    settings,
    app_version: __BUILD__,
    updated_at: new Date().toISOString(),
  }
  let { error } = await supabase.from('user_data').upsert({ ...row, recovery_hash: await sha256(code) })
  // 13_recovery_code.sql not run yet: never let the missing column stop the backup itself
  if (error && /recovery_hash/.test(error.message)) ({ error } = await supabase.from('user_data').upsert(row))
  if (error) throw new Error(error.message)
  await syncAvatar(id, avatar)
}

// ---------- recovery code: restore on a new phone ----------
async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Fetch the newest backup saved under this recovery code. Throws a readable message. */
export async function fetchBackupByCode(raw: string): Promise<AppData> {
  if (!supabase) throw new Error('Cloud is not set up in this build')
  if (!navigator.onLine) throw new Error("You're offline. Connect and try again")
  const code = normalizeCode(raw)
  if (code.length !== 16) throw new Error('A recovery code has 16 characters')
  await userId()
  const { data, error } = await supabase.rpc('restore_backup', { code })
  if (error) throw new Error(/function/i.test(error.message) ? "Restore isn't available yet. Try again later" : `Restore failed: ${error.message}`)
  if (!data) throw new Error('No backup found for that code')
  const d = data as { routines: Routine[]; sessions: Session[]; custom_exercises: Exercise[]; settings: Profile }
  const mine = new Set(d.custom_exercises.map((e) => e.id))
  return {
    // the code moves to this phone, so the next backup lands under it again
    profile: { ...d.settings, recoveryCode: code, onboarded: true },
    routines: d.routines,
    sessions: d.sessions,
    exercises: [...d.custom_exercises, ...DEFAULT_EXERCISES.filter((e) => !mine.has(e.id))],
  }
}

/**
 * Back up on launch (so photos and history saved before this existed go up without re-uploading),
 * a few seconds after any change, when the connection returns and when the app is put away.
 */
export function watchCloudBackup(): void {
  if (!supabase) return
  let timer = 0
  const run = () => {
    clearTimeout(timer)
    timer = 0
    backupNow().catch(() => undefined) // offline / not set up yet: the next change or launch retries
  }
  const soon = () => {
    clearTimeout(timer)
    timer = window.setTimeout(run, 4000)
  }
  useStore.subscribe((s, prev) => {
    if (s.profile !== prev.profile || s.routines !== prev.routines || s.sessions !== prev.sessions || s.exercises !== prev.exercises) soon()
  })
  window.addEventListener('online', soon)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && timer && run())
  soon()
}

/**
 * Device lock: one account per browser/home-screen app. The anonymous session lives in this device's
 * storage, there is no sign-in screen, so nobody can open another account here until this one is deleted.
 * Ask the browser to keep that storage (no automatic eviction under storage pressure).
 */
export async function lockStorageToDevice(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}

/** Permanently deletes the cloud account (cascades all rows, removes the photo), then wipes this device. */
export async function deleteAccountEverywhere(): Promise<void> {
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    if (data.session) {
      // storage files don't cascade with the user, so remove the photo first
      await supabase.storage
        .from('avatars')
        .remove([`${data.session.user.id}/avatar.jpg`])
        .catch(() => undefined)
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw new Error(`Cloud delete failed: ${error.message}`)
      await supabase.auth.signOut().catch(() => undefined)
    }
  }
  storage.block() // nothing pending may be written back after the wipe
  localStorage.clear()
  sessionStorage.clear()
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k)
}
