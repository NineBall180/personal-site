import { useState } from 'react';
import CollectionCard, { type Collection } from './CollectionCard';
import type { Poster } from './PosterStack';

/**
 * The collection card plus playground controls: a "sloppiness" slider for how
 * far the posters tilt, a "fan-out angle" slider for the hover arc, and a
 * button that reshuffles the posters' order and tilt.
 *
 * The page renders this with the initial seed at build time, then hydrates
 * it. The PRNG is seeded, so the first client render matches the HTML.
 */

type Props = {
  collection: Collection;
  posters: Poster[];
  initialSeed?: number;
};

const MAX_SLOPPINESS = 90;
const MAX_FAN_DEG = 45;
const INITIAL_SLOPPINESS = 15;
const INITIAL_FAN_DEG = 15;

// Fisher–Yates shuffle (returns a new array).
function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default function CollectionCardDemo({
  collection,
  posters,
  initialSeed = 1,
}: Props) {
  const [seed, setSeed] = useState(initialSeed);
  const [maxTiltDeg, setMaxTiltDeg] = useState(INITIAL_SLOPPINESS);
  const [fanDeg, setFanDeg] = useState(INITIAL_FAN_DEG);
  // Starts in the original order so the first render matches the HTML.
  const [order, setOrder] = useState(posters);

  return (
    <div className="card-demo">
      <CollectionCard
        collection={collection}
        posters={order}
        seed={seed}
        maxTiltDeg={maxTiltDeg}
        fanDeg={fanDeg}
      />

      <div className="card-demo__controls">
        <label className="card-demo__field">
          <span className="card-demo__label">
            Sloppiness
            <output>{maxTiltDeg}°</output>
          </span>
          <input
            type="range"
            // Stop the browser restoring the old position on reload, which
            // would leave the slider out of sync with the reset state.
            autoComplete="off"
            min={0}
            max={MAX_SLOPPINESS}
            step={1}
            value={maxTiltDeg}
            onChange={(e) => setMaxTiltDeg(Number(e.target.value))}
          />
        </label>

        <label className="card-demo__field">
          <span className="card-demo__label">
            Fan-out angle
            <output>{fanDeg}°</output>
          </span>
          <input
            type="range"
            // Stop the browser restoring the old position on reload, which
            // would leave the slider out of sync with the reset state.
            autoComplete="off"
            min={0}
            max={MAX_FAN_DEG}
            step={1}
            value={fanDeg}
            onChange={(e) => setFanDeg(Number(e.target.value))}
          />
        </label>

        <button
          type="button"
          className="card-demo__shuffle"
          onClick={() => {
            setSeed(Math.floor(Math.random() * 2 ** 31));
            setOrder(shuffled(posters));
          }}
        >
          Shuffle
        </button>
      </div>
    </div>
  );
}
