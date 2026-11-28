// Writes supabase/11_exercise_library.sql from src/data/exercises.ts (run: node scripts/gen-exercise-sql.mjs)
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

// load the TypeScript source through Vite, so the SQL always matches what the app ships
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const { DEFAULT_EXERCISES } = await vite.ssrLoadModule('/src/data/exercises.ts')
await vite.close()

const q = (s) => `'${s.replace(/'/g, "''")}'`
const arr = (a) => (a.length ? `array[${a.map(q).join(', ')}]::text[]` : `'{}'::text[]`)
const rows = DEFAULT_EXERCISES.map((e) => `  (${q(e.id)}, null, ${q(e.name)}, ${q(e.equipment)}, ${arr(e.primary)}, ${arr(e.secondary)})`)

writeFileSync(
  'supabase/11_exercise_library.sql',
  `-- 11 · Full global exercise library (${rows.length} exercises, owner = null)
-- Generated from src/data/exercises.ts by scripts/gen-exercise-sql.mjs. Replaces 07's 60-exercise seed.
-- Safe to re-run: existing rows are updated, nothing is deleted.

insert into public.exercises (id, owner, name, equipment, primary_muscles, secondary_muscles) values
${rows.join(',\n')}
on conflict (id) do update set
  name = excluded.name,
  equipment = excluded.equipment,
  primary_muscles = excluded.primary_muscles,
  secondary_muscles = excluded.secondary_muscles
where public.exercises.owner is null;
`,
)
console.log(`supabase/11_exercise_library.sql: ${rows.length} exercises`)
