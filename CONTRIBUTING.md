# Contributing to HEVY

Thanks for wanting to help! Bug fixes, new exercises, better recovery maths, design polish and docs are all welcome.

## Getting set up

```bash
git clone https://github.com/vinitgirdhar/Hevy-.git
cd Hevy-
npm install
npm run dev
```

The app runs fully offline — you don't need Supabase to work on most things.
If you do want the cloud bits, see **Backend (Supabase)** in the developer guide below.

## Making a change

1. **Open an issue first** for anything bigger than a small fix, so we can agree on the approach.
2. Create a branch: `git checkout -b feat/short-description` (or `fix/…`, `docs/…`).
3. Keep the change focused — one feature or fix per pull request.
4. Before you push:
   ```bash
   npm test          # unit tests must pass
   npm run build     # type-check + build must pass
   ```
5. Commit using [Conventional Commits](https://www.conventionalcommits.org/):
   `feat: add plate calculator`, `fix: rest timer skips on resume`, `docs: …`.
6. Open a pull request describing **what** changed and **why**, with a screenshot or short clip for UI changes
   (phone size, dark mode please).

## Guidelines

- **Mobile first.** Check your change at iPhone size (390–440 px wide) in the browser's device mode.
- **Keep it fast.** Avoid re-rendering on every touch move; prefer CSS transforms for animation.
- **Logic goes in `src/brain/`** as pure functions with a test next to it. UI goes in `src/screens/` and `src/components/`.
- **No secrets in the repo.** Only the Supabase publishable key may ever reach the browser.
- **Database changes** go in a new numbered file in `supabase/` (e.g. `08_…sql`), written so it is safe to re-run,
  with Row Level Security enabled on every new table.
- **Adding exercises:** edit `src/data/exerciseLibrary.ts` (or the core list in `src/data/exercises.ts`), then run `node scripts/gen-exercise-sql.mjs` to regenerate `supabase/11_exercise_library.sql`.

## Reporting bugs

Open an issue with: what you did, what you expected, what happened, your device + browser, and
the build number from **Settings → Version**.

## Code of conduct

Be kind and constructive. We're all here to lift.

---

# Developer guide

Everything technical lives here so the README can stay friendly.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload (http://localhost:5173) |
| `npm run build` | Type-check + production build to `dist/` (bumps the build number) |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests (recovery model, stats, plan builder, set editing) |
| `npm run icons` | Regenerate the app icons |
| `node scripts/screenshots.mjs` | Re-capture the README screenshots (needs `npm run dev` running and Chrome or Edge installed) |

## Project layout

```
src/
  brain/        recovery model, stats, plan builder, history (pure, unit-tested)
  components/   tab bar, body map, swipe rows, sheets, charts…
  screens/      Sets, Sessions, Body, Today, logger, settings, onboarding…
  data/         exercise library + program templates
  lib/          export, share sticker, AI prompt, Supabase, haptics…
supabase/       numbered SQL to run in order
api/            Vercel serverless functions (keep-alive)
docs/           README screenshots
```

## Backend (Supabase)

The app is **local-first**: everything works without a backend. Supabase adds a device-bound account and a cloud copy.

1. Create a Supabase project.
2. **Authentication → Sign In / Providers →** enable **Allow anonymous sign-ins**.
3. In the **SQL Editor**, run every file in `supabase/` **in order** (`01_…` → `11_…`).
   Every table has Row Level Security: users can only read and write their own rows.
4. Copy `.env.example` to `.env.local` and add the project URL and **publishable** key.

> 🔐 Only the `sb_publishable_…` key belongs in the app. The `sb_secret_…` key bypasses all
> security rules — never put it in a `VITE_` variable, the repo, or the browser.

**One account per device.** There is no login screen. Onboarding creates an anonymous account whose session
lives in that device's storage (marked persistent). The only way to start another account on the same device is
**Settings → Delete account** (type `DELETE`, then confirm), which calls `delete_my_account()` and wipes the device.

**Keep-alive.** Free Supabase projects pause after a week without traffic. `vercel.json` schedules a daily Vercel Cron
that calls `/api/keepalive`, which runs the tiny `ping()` function.

## Deploying (Vercel)

1. Import the repo in Vercel (framework **Vite**; `vercel.json` covers the rest).
2. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Optional: add `CRON_SECRET` so only Vercel Cron can call the keep-alive endpoint.

Every push to `main` deploys automatically.

## Credits

Body figure: `react-muscle-highlighter`. Liquid-glass refraction adapted from
[deepika-builds/liquid-glass](https://github.com/deepika-builds/liquid-glass) (MIT).
