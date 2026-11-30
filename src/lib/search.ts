import type { Exercise } from '../types'
import { MUSCLES } from '../brain/muscles'
import { EQUIPMENT_LABEL, STAPLE_IDS } from '../data/exercises'

/**
 * Exercise search that behaves like people type in a gym:
 * - word order doesn't matter, every word has to hit something ("press chest" = "chest press")
 * - gym shorthand: db, bb, kb, ohp, rdl, lats, tris, bis, delts, pecs, quads, hams…
 * - plurals and hyphens: "pull-ups", "pullups", "pull up" all find Pull Up
 * - one or two typos on longer words ("tricep pushdwon", "laterl raise")
 * - a word can also match the muscles or equipment ("chest press" also finds Bench Press, ranked below names)
 * Ranking: exact name, then names starting with what you typed, then all words in the name,
 * then muscle / equipment matches; familiar staples and shorter names win ties.
 */

const SYNONYMS: Record<string, string[]> = {
  db: ['dumbbell'],
  dbs: ['dumbbell'],
  bb: ['barbell'],
  kb: ['kettlebell'],
  ohp: ['overhead', 'press'],
  rdl: ['romanian', 'deadlift'],
  sldl: ['stiff', 'leg', 'deadlift'],
  pullup: ['pull', 'up'],
  pushup: ['push', 'up'],
  chinup: ['chin', 'up'],
  situp: ['sit', 'up'],
  pec: ['chest'],
  pecs: ['chest'],
  lat: ['lat'],
  lats: ['lat'],
  tri: ['tricep'],
  tris: ['tricep'],
  triceps: ['tricep'],
  bi: ['bicep'],
  bis: ['bicep'],
  biceps: ['bicep'],
  delt: ['delt'],
  delts: ['delt'],
  shoulders: ['shoulder'],
  quads: ['quad'],
  hams: ['hamstring'],
  glutes: ['glute'],
  abs: ['ab'],
  calves: ['calf'],
  bench: ['bench'],
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** curls → curl, raises → raise, presses → press, but press / glass stay */
const singular = (w: string) =>
  w.length > 3 && w.endsWith('sses') ? w.slice(0, -2) : w.length > 2 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w

const words = (s: string) => norm(s).split(' ').filter(Boolean).map(singular)

/** Query words, with shorthand expanded and glued words ("pullups") split. */
function queryWords(q: string): string[][] {
  return norm(q)
    .split(' ')
    .filter(Boolean)
    // every expanded word must match too: "pullups" needs pull AND up, so Push Up doesn't qualify
    .flatMap((w) => (SYNONYMS[w] ?? SYNONYMS[singular(w)] ?? [singular(w)]).map((x) => [x]))
}

function editDistanceAtMost(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return false
    prev = cur
  }
  return prev[b.length] <= max
}

interface Indexed {
  e: Exercise
  name: string
  nameWords: string[]
  joined: string // name without spaces: "pullup"
  extra: string[] // muscles + equipment words
}

const cache = new WeakMap<Exercise, Indexed>()
function index(e: Exercise): Indexed {
  let x = cache.get(e)
  if (!x) {
    const name = norm(e.name)
    x = {
      e,
      name,
      nameWords: words(e.name),
      joined: name.replace(/ /g, ''),
      extra: [...e.primary.flatMap((m) => [...words(MUSCLES[m]?.name ?? m), ...words(m)]), ...words(EQUIPMENT_LABEL[e.equipment] ?? e.equipment)],
    }
    cache.set(e, x)
  }
  return x
}

/** How well one query word (with its synonyms) hits this exercise: 0 = not at all. */
function wordScore(alts: string[], x: Indexed): number {
  let best = 0
  for (const w of alts) {
    for (const nw of x.nameWords) {
      if (nw === w) best = Math.max(best, 3)
      else if (w.length >= 3 && nw.startsWith(w))
        best = Math.max(best, 2.5) // "ab" must not find "abduction"
      else if (w.length >= 3 && nw.includes(w)) best = Math.max(best, 1.8)
      else if (w.length >= 4 && editDistanceAtMost(w, nw, w.length >= 8 ? 2 : 1)) best = Math.max(best, 1.6)
    }
    if (best < 1.8 && w.length >= 3 && x.joined.includes(w)) best = Math.max(best, 1.8) // "pullup" in "pull up"
    if (best < 1.2 && x.extra.some((m) => m === w || (w.length >= 3 && m.startsWith(w)))) best = Math.max(best, 1.2)
  }
  return best
}

export function searchExercises(query: string, list: Exercise[]): Exercise[] {
  const q = norm(query)
  if (!q) return list
  const qs = queryWords(query)
  const glued = q.replace(/ /g, '')
  const scored: Array<{ e: Exercise; score: number }> = []
  for (const e of list) {
    const x = index(e)
    let score = 0
    let ok = true
    for (const alts of qs) {
      const s = wordScore(alts, x)
      if (!s) {
        ok = false
        break
      }
      score += s
    }
    if (!ok) continue
    if (x.name === q) score += 20
    else if (x.name.startsWith(q) || x.joined.startsWith(glued)) score += 6
    else if (x.name.includes(q)) score += 4
    if (STAPLE_IDS.has(e.id)) score += 0.8
    if (/^band /.test(x.name)) score -= 0.6 // band versions after the gym ones
    scored.push({ e, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name)).map((s) => s.e)
}
