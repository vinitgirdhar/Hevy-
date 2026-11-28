# How HEVY does the maths

All logic lives in `src/brain/` as pure, unit-tested functions. This page explains each number the app shows
and where the constants come from.

## Strength: estimated 1RM

`e1rm = weight × (1 + reps / 30)` (Epley). Reps are capped at 15 because every 1RM formula loses accuracy past
~10–15 reps. A single rep is the 1RM itself.

## Personal records

A set's PR score is its e1RM (bodyweight sets: rep count). A set is a PR only when it beats every **earlier day**
and every earlier set the same day. Your **first day** with an exercise is the baseline, so brand-new exercises
don't spray trophies. Warm-ups never count. Volume PR = a session's volume for that exercise beats every earlier one.

## Effort of one set

Effort is relative to **your own** best e1RM for that exercise (before that moment):

`effort = clamp(0.55 + 0.5 × setE1RM / bestE1RM, 0.5, 1.1)`

A set at your best ≈ 1.05 (a hard set); a light set at 50% ≈ 0.8. Bodyweight sets use reps:
`clamp(0.4 + reps / 20, 0.4, 1)`. This is a stand-in for proximity to failure (RIR), which most people don't log.

## To-failure sets (effort 1–5)

Some exercises (lateral raises, abs) are taken to failure without counting reps. Switch an exercise to
**Failure** in the workout and each set records how close to failure it went instead of reps, based on
reps-in-reserve (RIR):

| Level | Meaning | Effort used |
|---|---|---|
| 1 Easy | 4+ reps left | 0.6 |
| 2 Moderate | 3 reps left | 0.8 |
| 3 Hard | 2 reps left | 0.9 |
| 4 Near failure | 1 rep left | 1.0 |
| 5 Failure | nothing left | 1.1 |

Sets 0–3 RIR from failure give similar growth (Refalo et al., 2023); going all the way adds fatigue more than
stimulus, so level 5 only nudges above 1.0. A logged effort always replaces the e1RM-based estimate. These sets
count as working sets for weekly volume and calibration, but not for kg volume or PRs (no reps to multiply).

## Fractional sets

Primary movers get the full set, secondary movers half (0.5). This matches the "fractional set" counting used in
volume meta-analyses (Pelland et al., 2024).

## Recovery (Muscle Freshness)

Each set adds `effort × role` fatigue to each muscle it hits, which then decays exponentially:

`fatigue(now) = Σ effort × role × 2^(−hoursSince / halfLife)` over the last 7 days.

Half-lives: 14 h (abs, forearms) to 30 h (quads, hamstrings, lower back). Big, eccentric-heavy muscles recover
slower, in line with muscle-damage and protein-synthesis studies that put recovery from a hard session at ~48–72 h.

`freshness % = 100 × (1 − min(1, fatigue / capacity))`

- **Recovered** ≥ 80%, **Fatigued** 50–79%, **Depleted** < 50%.
- **Ready in** = hours until fatigue falls to 20% of capacity: `halfLife × log2(ratio / 0.2)`.

Example: 10 hard chest sets with default capacity 10 → 0% now, recovered in ~56 h.

## Calibration (personal capacity)

Capacity starts at a population default (7–11 hard sets per muscle). After you log, HEVY learns **your** typical
session: the median role-weighted working sets per muscle over the last 6 weeks × 1.25, kept within 0.6–1.6× the
default, once at least 2 sessions hit that muscle. So your normal session leaves a muscle about 20% fresh,
recovering in ~2 days, whether you usually do 6 sets or 16.

Until **3 finished workouts** are logged the app shows *Calibrating*: no freshness %, no "ready in", no
suggestions.

## Weekly volume

"Effective sets" = fractional working sets in the last 7 days. Target **10–20 sets per muscle per week**, the
range where the hypertrophy dose-response is well supported (Schoenfeld et al., 2017; Baz-Valle et al., 2022).
Muscular load = role-weighted `weight × reps` (bodyweight moves count as 70 kg).

## Next-set suggestions (double progression)

Once an exercise has **2 logged sessions**, starting a workout prefills its sets with a suggestion and shows the
reason under the exercise name (`src/brain/progression.ts`):

- **Rep range** comes from your usual first-set reps (median of the last 3 sessions): ≤5 → 3–6, ≤8 → 6–10,
  ≤12 → 8–12, more → 12–20.
- **Add a rep**: same weight as last time, +1 rep per set, capped at the top of the range.
- **Add weight**: when every set at your top weight reached the top of the range, add the smallest step
  (barbell 2.5 kg, 5 kg from 60 kg; dumbbell/kettlebell 2 kg, 1 kg under 10 kg; machine/cable 2.5 kg, 1 kg under
  10 kg) and go back to the bottom of the range.
- **Reset**: if your best e1RM fell two sessions running, drop ~10% and rebuild from the bottom of the range.
- Bodyweight moves only add reps. To-failure exercises get no suggestion (no reps to progress).

Double progression is the standard way to apply progressive overload in a rep range (ACSM, 2009); taking sets
close to failure in any 6–30 rep range builds similar muscle (Schoenfeld et al., 2017), so the range follows
whatever you already train in.

## Workout suggestions

Once calibrated, HEVY suggests the saved workout whose target muscles are freshest on average; otherwise the
freshest split group (push / pull / legs / core).

## Limits

These are informed estimates, not lab measurements. Sleep, nutrition, stress, age and cardio all change real
recovery and are not modelled. Listen to your body first.
