import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Profile } from '../types'
import { storage, useStore } from '../store'

// ponytail: local-first. The phone is the source of truth and works fully offline; Supabase keeps a
// mirror (profile row, one backup row with everything else, and the profile photo). No pull/merge yet:
// with anonymous accounts a reinstall gets a new id, so there is nothing to restore from until recovery exists.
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
  const { avatar, ...settings } = s.profile
  const id = await userId()
  await syncProfile(s.profile)
  const { error } = await supabase.from('user_data').upsert({
    owner: id,
    routines: s.routines,
    sessions: s.sessions,
    custom_exercises: s.exercises.filter((e) => e.custom || e.toFailure),
    settings,
    app_version: __BUILD__,
    updated_at: new Date().toISOString(),
  })
  if (error) throw new Error(error.message)
  await syncAvatar(id, avatar)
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
