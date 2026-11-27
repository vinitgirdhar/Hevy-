import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Profile } from '../types'

// ponytail: local-first. The app works fully offline; Supabase only mirrors the profile for now.
// Sessions/routines sync lands with the backend work (tables already exist, see supabase/*.sql).
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null

/** Signed-in user id; creates an anonymous account on first use (needs "Anonymous sign-ins" enabled). */
async function userId(): Promise<string> {
  if (!supabase) throw new Error('Cloud not configured')
  const { data } = await supabase.auth.getSession()
  if (data.session) return data.session.user.id
  const { data: anon, error } = await supabase.auth.signInAnonymously()
  if (error || !anon.user) throw new Error(error?.message ?? 'Could not create an account')
  return anon.user.id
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

/** Permanently deletes the cloud account (cascades all rows), then wipes this device. */
export async function deleteAccountEverywhere(): Promise<void> {
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    if (data.session) {
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw new Error(`Cloud delete failed: ${error.message}`)
      await supabase.auth.signOut().catch(() => undefined)
    }
  }
  localStorage.clear()
  sessionStorage.clear()
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k)
}
