import { useState } from "react";
import { useNav } from "../nav";
import { EffortDial } from "../components/EffortDial";
import type { EffortLevel } from "../brain/effort";

/** Half sheet: pick how close to failure a set went. Closes itself a beat after a pick. */
export function EffortSheet({
  title,
  value,
  onPick,
}: {
  title: string;
  value?: EffortLevel;
  onPick: (n: EffortLevel) => void;
}) {
  const pop = useNav((s) => s.pop);
  const [v, setV] = useState(value);
  const [done, setDone] = useState(false);
  return (
    <div className="effort-sheet">
      <div className="grabber" />
      <div className="tiny" style={{ textAlign: "center" }}>
        {title}
      </div>
      <h2 style={{ textAlign: "center", margin: "2px 0 6px" }}>
        How close to failure?
      </h2>
      <EffortDial
        value={v}
        onChange={(n) => {
          if (done) return;
          setV(n);
          setDone(true);
          onPick(n);
          setTimeout(pop, 380); // let the ring fill before the sheet drops
        }}
      />
    </div>
  );
}
