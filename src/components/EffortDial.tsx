import { EFFORT, EFFORT_LEVELS, type EffortLevel } from "../brain/effort";
import { haptic } from "../lib/haptics";

const START = 135; // degrees, clockwise from 3 o'clock: a 270° gauge open at the bottom
const SWEEP = 270;
const SEG = SWEEP / 5;

function arc(cx: number, r: number, from: number, to: number): string {
  const p = (a: number) => {
    const t = (a * Math.PI) / 180;
    return `${(cx + r * Math.cos(t)).toFixed(2)} ${(cx + r * Math.sin(t)).toFixed(2)}`;
  };
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
}

interface RingProps {
  value?: EffortLevel;
  size: number;
  stroke: number;
  gap: number;
  cap?: "round" | "butt";
  onPick?: (n: EffortLevel) => void;
}

function Ring({
  value = 0 as unknown as EffortLevel,
  size,
  stroke,
  gap,
  cap = "round",
  onPick,
}: RingProps) {
  const c = size / 2;
  const r = c - stroke / 2 - 1;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="effort-ring"
      aria-hidden={!onPick}
    >
      {EFFORT_LEVELS.map((n, i) => {
        const from = START + i * SEG + gap / 2;
        const on = n <= value;
        return (
          <path
            key={n}
            d={arc(c, r, from, from + SEG - gap)}
            strokeWidth={stroke}
            strokeLinecap={cap}
            fill="none"
            className={`effort-seg ${on ? "on" : ""}`}
            // later segments read stronger, so the meter "fills up" towards failure
            style={on ? { opacity: 0.45 + (0.55 * i) / 4 } : undefined}
            role={onPick ? "button" : undefined}
            aria-label={onPick ? `${n} – ${EFFORT[n].label}` : undefined}
            onClick={onPick ? () => onPick(n) : undefined}
          />
        );
      })}
    </svg>
  );
}

/** Big tappable 1–5 "how close to failure" meter. */
export function EffortDial({
  value,
  onChange,
}: {
  value?: EffortLevel;
  onChange: (n: EffortLevel) => void;
}) {
  const pick = (n: EffortLevel) => {
    if (n !== value) haptic();
    onChange(n);
  };
  const info = value ? EFFORT[value] : undefined;
  return (
    <div className="effort-dial">
      <Ring
        value={value}
        size={236}
        stroke={24}
        gap={3}
        cap="butt"
        onPick={pick}
      />
      <div className="effort-center">
        <span key={value} className="effort-num num">
          {value ?? "–"}
        </span>
        <b>{info?.label ?? "Tap the ring"}</b>
        <span className="tiny">{info?.sub ?? "How close to failure?"}</span>
      </div>
      <div className="effort-ends tiny">
        <span>Easy</span>
        <span>Failure</span>
      </div>
    </div>
  );
}

/** Small read-only meter for set rows. */
export function EffortBadge({ value }: { value?: EffortLevel }) {
  return (
    <span className="effort-badge">
      <Ring value={value} size={34} stroke={4} gap={14} />
      <span className="num">{value ?? "–"}</span>
    </span>
  );
}
