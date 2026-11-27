<div align="center">

<img src="public/icons/icon-192.png" width="88" alt="HEVY logo" />

# HEVY

**A fast, good-looking gym tracker that knows what your muscles need.**

Log every set in a couple of taps, watch a live recovery heat map of your body,
keep your weekly streak, and share clean workout stickers to your story.
Installs to your home screen like a native app — no App Store needed.

[Live app](https://hevy-sage.vercel.app) · [Report a bug](../../issues) · [Request a feature](../../issues)

</div>

---

## ✨ Features

| | |
|---|---|
| 🏋️ **Workout logger** | Sets, reps and kg with "previous" hints, warm-up / drop / failure labels, rest timer, progress bar |
| 🧠 **Recovery brain** | Every set adds fatigue scaled by effort; it fades per muscle over time → a live freshness % and heat map |
| 🫀 **Body heat map** | Front + back figure coloured Recovered / Fatigued / Depleted, plus weekly volume and load views |
| 📈 **Exercise history** | Sets grouped by day, rest gaps, PR trophies, estimated-1RM chart, records |
| 🗓️ **Custom plans** | Proven splits (Full Body, Upper/Lower, PPL, hybrids) adapted to your days, goal, equipment and time |
| 🔥 **Streaks** | Weekly workout goal with a segmented progress ring |
| 📲 **Story stickers** | Transparent PNG of your session (stats + muscle radar) to paste into Instagram / Snapchat |
| 🤖 **AI coach hand-off** | Packs your log into a prompt and opens ChatGPT or Claude |
| 💾 **Your data** | Works offline (local-first), JSON/CSV export & import, Supabase cloud mirror |

## 🚀 Quick start

```bash
git clone https://github.com/vinitgirdhar/Hevy-.git
cd Hevy-
npm install
cp .env.example .env.local   # add your Supabase URL + publishable key (optional)
npm run dev                  # http://localhost:5173
```

Open it on your phone (same Wi-Fi) at `http://<your-computer-ip>:5173`, or deploy (below) and
**Share → Add to Home Screen**.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check + production build to `dist/` (bumps the build number) |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests (recovery model, stats, plan builder, set editing) |
| `npm run icons` | Regenerate the app icons |

## 🗄️ Backend (Supabase)

The app is **local-first**: everything works without a backend. Supabase adds an account and a cloud mirror.

1. Create a Supabase project.
2. **Authentication → Sign In / Providers →** enable **Allow anonymous sign-ins** (onboarding creates an account without asking for an email).
3. Open **SQL Editor** and run the files in [`supabase/`](supabase) **in order**:

   | File | Creates |
   |---|---|
   | `01_auth_profiles.sql` | `profiles` + shared `updated_at` trigger |
   | `02_exercises.sql` | exercise library (global + per-user) |
   | `03_routines.sql` | saved workouts and their exercises |
   | `04_sessions.sql` | sessions → exercises → sets |
   | `05_body_metrics.sql` | bodyweight log |
   | `06_keepalive.sql` | `ping()` used by the daily keep-alive |
   | `07_seed_exercises.sql` | the 60-exercise starter library |
   | `08_delete_account.sql` | `delete_my_account()` for self-service deletion |

   Every table has **Row Level Security** on: users can only ever read and write their own rows.

4. Put the URL and **publishable** key in `.env.local` (see `.env.example`).

> 🔐 Only the `sb_publishable_…` key belongs in the app. The `sb_secret_…` key bypasses all
> security rules — never put it in a `VITE_` variable, the repo, or the browser.

### One account per device

There is no login screen on purpose. Onboarding creates an anonymous Supabase account whose session lives in that
device's storage (and the app asks the browser to keep that storage persistent). Every visit on that device opens the
same account; the only way to start another one is **Settings → Delete account**, which needs you to type `DELETE`
and confirm, then erases the cloud data and the device.

### Keep-alive

Free Supabase projects pause after a week without traffic. `vercel.json` schedules a **daily Vercel Cron**
that calls `/api/keepalive`, which runs the tiny `ping()` function. Nothing to do once deployed.

## ☁️ Deploy (Vercel)

1. Import this repo in Vercel (framework: **Vite**, defaults are fine — `vercel.json` covers the rest).
2. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Optional: add `CRON_SECRET` so only Vercel Cron can call the keep-alive endpoint.

## 🧱 Tech

React 19 · TypeScript · Vite · Zustand (persisted) · Supabase · lucide icons ·
`react-muscle-highlighter` for the body figure · liquid-glass refraction adapted from
[deepika-builds/liquid-glass](https://github.com/deepika-builds/liquid-glass) (MIT).

```
src/
  brain/        recovery model, stats, plan builder, history (pure, unit-tested)
  components/   tab bar, body map, swipe rows, sheets, charts…
  screens/      Sets, Sessions, Body, Today, logger, settings…
  data/         exercise library + program templates
  lib/          export, share sticker, AI prompt, Supabase, haptics…
supabase/       numbered SQL to run in order
api/            Vercel serverless functions (keep-alive)
```

## 🤝 Contributing

Contributions are very welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## 📄 License

[MIT](LICENSE)
