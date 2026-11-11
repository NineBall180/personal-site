import type { CSSProperties } from 'react';

/**
 * A messy stack of movie posters that fans out when you hover it.
 * React port of PosterStackRandom.vue + PosterStackPoster.vue.
 *
 * All the motion is CSS (see collection-card.scss): each poster gets its
 * resting rotation and offsets as custom properties, and `:hover` / `:has()`
 * selectors on the stack move the posters around. No JavaScript runs in the
 * browser.
 */

export type Poster = { key: string; src: string; title: string };

type Props = {
  posters: Poster[];
  totalTitleCount: number;
  /** Seed for the "random" tilt, so the build output is stable. */
  seed?: number;
  /** Total tilt range in degrees: posters lean up to half this either way. */
  maxTiltDeg?: number;
  /** Total angle of the arc the posters fan out along on hover (0 = flat). */
  fanDeg?: number;
};

const SCALE = 1.1;
const WIDTH = Math.round(100 * SCALE);
const HEIGHT = Math.round(136 * SCALE);
const MAX_POSTERS_TO_DISPLAY = 5;

// Spacing between posters, at rest (dense) and fanned out (splayed).
const DENSE = { maxXOffsetPx: 20, maxXDiffPx: 5 };
const SPLAYED = { maxXOffsetPx: 80, maxXDiffPx: 20 };
export const DEFAULT_MAX_TILT_DEG = 25;

// Distance from the stack down to the fan's pivot. Smaller = tighter arc.
const FAN_RADIUS_PX = 200;
// How far the posters before the hovered one slide left to reveal it.
const REVEAL_SLIDE_PX = 90;
// At rest, the stack fans out by this fraction of the fan-out angle.
const COLLAPSED_FAN_FRACTION = 0.3;

// Small seeded PRNG (mulberry32): random-looking but the same on every build.
function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function xStep(shown: number, cfg: typeof DENSE) {
  return Math.min((2 * cfg.maxXOffsetPx) / shown, cfg.maxXDiffPx);
}

function xOffset(index: number, shown: number, cfg: typeof DENSE) {
  return `${index * xStep(shown, cfg)}px`;
}

export default function PosterStack({
  posters,
  totalTitleCount,
  seed = 1,
  maxTiltDeg = DEFAULT_MAX_TILT_DEG,
  fanDeg = 0,
}: Props) {
  const random = seededRandom(seed);
  const shown = Math.min(posters.length, MAX_POSTERS_TO_DISPLAY);
  const moreCount = totalTitleCount - shown;

  // Fan: every card rotates around one shared pivot below the middle of the
  // splayed stack, spreading the posters along an arc like a hand of cards.
  const count = shown + (moreCount > 0 ? 1 : 0);
  const middle = (count - 1) / 2;
  const fanPivotX = middle * xStep(shown, SPLAYED);
  const fanStepDeg = count > 1 ? fanDeg / (count - 1) : 0;
  const fanRotation = (index: number) => fanStepDeg * (index - middle);

  // Collapsed fan: the same arc at rest, just smaller, pivoting under the
  // middle of the tighter resting stack.
  const restPivotX = middle * xStep(shown, DENSE);
  const restRotation = (index: number) =>
    fanRotation(index) * COLLAPSED_FAN_FRACTION;

  // The arc already pushes neighbors apart (by the chord between them), so
  // the reveal slide shrinks by that much. Otherwise a gap opens left of the
  // hovered poster, and moving the cursor into it un-hovers the stack.
  const arcSpacing =
    2 * FAN_RADIUS_PX * Math.sin(((fanStepDeg / 2) * Math.PI) / 180);
  const revealSlide = Math.max(0, REVEAL_SLIDE_PX - arcSpacing);

  const styleFor = (index: number) =>
    ({
      width: WIDTH,
      height: HEIGHT,
      zIndex: 100 - index,
      '--dense-rotation': `${((random() - 0.5) * maxTiltDeg).toFixed(1)}deg`,
      '--dense-x': xOffset(index, shown, DENSE),
      '--splayed-x': xOffset(index, shown, SPLAYED),
      '--fan-rotation': `${fanRotation(index).toFixed(1)}deg`,
      '--fan-pivot-x': `${fanPivotX}px`,
      '--rest-fan-rotation': `${restRotation(index).toFixed(1)}deg`,
      '--rest-fan-pivot-x': `${restPivotX}px`,
      '--fan-radius': `${FAN_RADIUS_PX}px`,
      '--reveal-slide': `${revealSlide.toFixed(1)}px`,
    }) as CSSProperties;

  return (
    <div className="poster-stack-area">
      <div className="poster-stack">
        {posters.slice(0, shown).map((p, i) => (
          <img
            key={p.key}
            className="poster-stack__poster"
            style={styleFor(i)}
            src={p.src}
            alt={`${p.title} poster`}
            width={WIDTH}
            height={HEIGHT}
            loading="lazy"
            decoding="async"
          />
        ))}
        {moreCount > 0 && (
          <div
            className="poster-stack__poster poster-stack__more"
            style={styleFor(shown)}
          >
            +{moreCount}
          </div>
        )}
      </div>
    </div>
  );
}
