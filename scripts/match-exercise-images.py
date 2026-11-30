"""
Match HEVY's exercises to the public-domain Free Exercise DB (github.com/yuhonas/free-exercise-db,
Unlicense) and write public/ex/<id>-0.webp / -1.webp (start and end position) plus
src/data/exerciseImages.ts listing which exercises have pictures, and public/ex/<id>.json with form steps.

Usage: python scripts/match-exercise-images.py <exercises.json from free-exercise-db> <ours.json> [--download] [--force]
ours.json: [{id, name, equipment, staple}] dumped from DEFAULT_EXERCISES.
"""
import io, json, os, re, sys, urllib.request

FEDB, OURS = sys.argv[1], sys.argv[2]
DOWNLOAD = '--download' in sys.argv
FORCE = '--force' in sys.argv  # re-encode files that already exist
RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

fedb = json.load(open(FEDB, encoding='utf-8'))
ours = json.load(open(OURS, encoding='utf-8'))

# hand-checked picks for the everyday staples (their names differ the most)
OVERRIDES = {
    'bench-press': 'Barbell_Bench_Press_-_Medium_Grip',
    'incline-bench-press': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    'db-bench-press': 'Dumbbell_Bench_Press',
    'incline-db-press': 'Incline_Dumbbell_Press',
    'pull-up': 'Pullups',
    'chin-up': 'Chin-Up',
    'push-up': 'Pushups',
    'dips': 'Dips_-_Chest_Version',
    'deadlift': 'Barbell_Deadlift',
    'squat': 'Barbell_Full_Squat',
    'front-squat': 'Front_Barbell_Squat',
    'overhead-press': 'Standing_Military_Press',
    'db-shoulder-press': 'Dumbbell_Shoulder_Press',
    'lat-pulldown': 'Wide-Grip_Lat_Pulldown',
    'barbell-row': 'Bent_Over_Barbell_Row',
    'db-row': 'One-Arm_Dumbbell_Row',
    'seated-cable-row': 'Seated_Cable_Rows',
    't-bar-row': 'Lying_T-Bar_Row',
    'romanian-deadlift': 'Romanian_Deadlift',
    'leg-press': 'Leg_Press',
    'leg-extension': 'Leg_Extensions',
    'lying-leg-curl': 'Lying_Leg_Curls',
    'seated-leg-curl': 'Seated_Leg_Curl',
    'lateral-raise': 'Side_Lateral_Raise',
    'cable-lateral-raise': 'Cable_Seated_Lateral_Raise',
    'face-pull': 'Face_Pull',
    'tricep-pushdown': 'Triceps_Pushdown',
    'overhead-tricep-extension': 'Cable_Rope_Overhead_Triceps_Extension',
    'db-curl': 'Dumbbell_Bicep_Curl',
    'barbell-curl': 'Barbell_Curl',
    'hammer-curl': 'Hammer_Curls',
    'preacher-curl': 'Preacher_Curl',
    'cable-curl': 'Standing_Biceps_Cable_Curl',
    'cable-fly': 'Cable_Crossover',
    'pec-deck': 'Butterfly',
    'shrug': 'Dumbbell_Shrug',
    'hip-thrust': 'Barbell_Hip_Thrust',
    'bulgarian-split-squat': 'Split_Squat_with_Dumbbells',
    'standing-calf-raise': 'Standing_Calf_Raises',
    'seated-calf-raise': 'Seated_Calf_Raise',
    'hanging-leg-raise': 'Hanging_Leg_Raise',
    'plank': 'Plank',
    'crunch': 'Crunches',
    'cable-crunch': 'Cable_Crunch',
    'ab-wheel': 'Ab_Roller',
    'russian-twist': 'Russian_Twist',
    'back-extension': 'Hyperextensions_Back_Extensions',
    'goblet-squat': 'Goblet_Squat',
    'hack-squat': 'Hack_Squat',
    'straight-arm-pulldown': 'Straight-Arm_Pulldown',
    'rear-delt-fly': 'Seated_Bent-Over_Rear_Delt_Raise',
    'arnold-press': 'Arnold_Dumbbell_Press',
    'machine-chest-press': 'Machine_Bench_Press',
    'walking-lunge': 'Bodyweight_Walking_Lunge',
    'skull-crusher': 'EZ-Bar_Skullcrusher',
    'wrist-curl': 'Seated_Dumbbell_Palms-Up_Wrist_Curl',
    'adductor-machine': 'Thigh_Adductor',
    'abductor-machine': 'Thigh_Abductor',
}
# words that change the movement: a candidate that differs in one of these is a different exercise
MODS = {'reverse', 'decline', 'incline', 'split', 'front', 'close', 'wide', 'behind', 'lying', 'single', 'one', 'seated', 'kneeling', 'alternating', 'jump', 'sumo', 'hammer', 'wrist', 'side', 'box', 'deficit', 'pause'}

EQUIP = {'body only': 'bodyweight', 'dumbbell': 'dumbbell', 'barbell': 'barbell', 'cable': 'cable', 'machine': 'machine',
         'kettlebells': 'kettlebell', 'e-z curl bar': 'barbell'}
SYN = {'pullup': 'pull up', 'pullups': 'pull up', 'chinup': 'chin up', 'pushup': 'push up', 'pushups': 'push up',
       'situp': 'sit up', 'db': 'dumbbell', 'bb': 'barbell', 'curls': 'curl', 'raises': 'raise', 'rows': 'row',
       'extensions': 'extension', 'crunches': 'crunch', 'flyes': 'fly', 'flye': 'fly', 'flys': 'fly'}
DROP = {'medium', 'grip', 'the', 'a', 'with', 'to', 'version', 'on', 'of', 'and'}


def toks(name):
    s = re.sub(r'[^a-z0-9 ]+', ' ', name.lower().replace('-', ' '))
    out = []
    for w in s.split():
        w = SYN.get(w, w)
        for x in w.split():
            if len(x) > 3 and x.endswith('s') and not x.endswith('ss'):
                x = x[:-1]
            if x not in DROP:
                out.append(x)
    return set(out)


by_id = {f['id']: f for f in fedb}
index = [(f, toks(f['name']), EQUIP.get(f.get('equipment') or '', 'other')) for f in fedb if f.get('images')]


def best(e):
    if e['id'] in OVERRIDES:
        f = by_id.get(OVERRIDES[e['id']])
        return (f, 1.0) if f and f.get('images') else (None, 0)
    mine = toks(e['name'])
    if e['equipment'] not in ('bodyweight', 'other'):
        mine_eq = mine | {e['equipment']}
    else:
        mine_eq = mine
    top, score = None, 0.0
    for f, t, eq in index:
        if e['equipment'] != 'other' and eq != 'other' and eq != e['equipment']:
            continue
        if (mine_eq ^ t) & MODS:
            continue
        j = len(mine_eq & t) / len(mine_eq | t)
        if j > score:
            top, score = f, j
    return (top, score) if score >= 0.75 else (None, score)


matches = {}
for e in ours:
    f, s = best(e)
    if f:
        matches[e['id']] = f
        print(f"{'*' if e['staple'] else ' '} {e['name']:<38} -> {f['name']}  ({s:.2f})")
print(f'\nmatched {len(matches)} of {len(ours)}; staples {sum(1 for e in ours if e["staple"] and e["id"] in matches)} of {sum(1 for e in ours if e["staple"])}')
missing = [e['name'] for e in ours if e['staple'] and e['id'] not in matches]
print('staples without a picture:', ', '.join(missing) or 'none')

if DOWNLOAD:
    from PIL import Image
    os.makedirs('public/ex', exist_ok=True)
    done = []
    for i, (eid, f) in enumerate(sorted(matches.items())):
        ok = True
        for k, rel in enumerate(f['images'][:2]):
            out = f'public/ex/{eid}-{k}.webp'
            if os.path.exists(out) and not FORCE:
                continue
            try:
                data = urllib.request.urlopen(RAW + rel, timeout=30).read()
                im = Image.open(io.BytesIO(data)).convert('RGB')
                im.thumbnail((760, 760))  # sharp at ~350 CSS px on 2-3x phone screens
                im.save(out, 'WEBP', quality=68, method=6)
            except Exception as err:  # keep going; a missing pair just means no picture
                print('failed', eid, rel, err)
                ok = False
        if ok and os.path.exists(f'public/ex/{eid}-0.webp'):
            done.append(eid)
            # step-by-step form cues, loaded on demand by the Form sheet
            steps = [t.strip() for t in f.get('instructions') or [] if t.strip()]
            with open(f'public/ex/{eid}.json', 'w', encoding='utf-8') as fh:
                json.dump({'steps': steps, 'level': f.get('level'), 'source': f['id']}, fh, ensure_ascii=False)
        if i % 25 == 0:
            print(f'{i}/{len(matches)}')
    two = [eid for eid in done if os.path.exists(f'public/ex/{eid}-1.webp')]
    with open('src/data/exerciseImages.ts', 'w', encoding='utf-8') as fh:
        fh.write('// Generated by scripts/match-exercise-images.py from the public-domain Free Exercise DB\n')
        fh.write('// (github.com/yuhonas/free-exercise-db, Unlicense). Files: public/ex/<id>-0.webp (start) and -1.webp (end).\n')
        fh.write('export const EXERCISE_IMAGES: ReadonlySet<string> = new Set(' + json.dumps(sorted(two)) + ')\n')
    print('wrote', len(two), 'exercises with pictures')
