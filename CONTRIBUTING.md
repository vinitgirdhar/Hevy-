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
If you do want the cloud bits, copy `.env.example` to `.env.local` and follow the
**Backend** section of the README.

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
- **Adding exercises:** edit `src/data/exercises.ts`, then regenerate `supabase/07_seed_exercises.sql`.

## Reporting bugs

Open an issue with: what you did, what you expected, what happened, your device + browser, and
the build number from **Settings → Version**.

## Code of conduct

Be kind and constructive. We're all here to lift.
