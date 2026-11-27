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

## Suggestions

Once calibrated, HEVY suggests the saved workout whose target muscles are freshest on average; otherwise the
freshest split group (push / pull / legs / core).

## Limits

These are informed estimates, not lab measurements. Sleep, nutrition, stress, age and cardio all change real
recovery and are not modelled. Listen to your body first.
