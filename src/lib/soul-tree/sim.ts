/**
 * Soul Tree: a port of Peter Sergay's NetLogo model (original-files/soul-tree.nlogo).
 *
 * This file is pure simulation logic with no DOM access. It reproduces NetLogo's
 * "turtle with a pen" model: every tick, each living branch (turtle) moves a
 * little, and draws a translucent line segment onto a drawing layer that is
 * never cleared. Rendering is delegated to a `Pen`, so the same simulation could
 * draw to Canvas 2D, SVG, WebGL, or nothing at all (for tests).
 *
 * Conventions copied from NetLogo:
 * - Headings are in degrees, 0 = north (up), increasing clockwise.
 *   Moving forward d means x += d*sin(heading), y += d*cos(heading).
 * - World coordinates are in patches: x in [-maxX, maxX], y in [0, maxY],
 *   y pointing up. The page picks a patch size so the world fills the screen.
 * - Pen sizes are in patches. The original mixed units: the trunk was
 *   `6 * patch-size` pixels (6 patches), but the minimum pen size (2) and the
 *   berry size constant (4) were raw pixels. Those two are converted using
 *   `patchSize` so they look the same as in NetLogo.
 * - Colors use the Palette extension's HSB: hue 0-360, saturation and
 *   brightness 0-100, alpha 0-255.
 */

export interface World {
  maxX: number;
  maxY: number;
  /** CSS pixels per patch */
  patchSize: number;
}

/** Rendering interface the simulation draws through. */
export interface Pen {
  line(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    rgba: string,
  ): void;
  dot(x: number, y: number, diameter: number, rgba: string): void;
}

export type Rng = () => number;

/** Per-tree parameters: randomized once in `setup`, constant while the tree grows. */
export interface TreeParams {
  branchAngle: number;
  randangle: number;
  lambda: number;
  lambdaChange: number;
  randangleChange: number;
  correctionStrength: number;
  growAngle: number;
  brightVariance: number;
  satVariance: number;
  hueVariance: number;
  branchPenSizeCoeff: number;
  deathLambdaChange: number;
  berrySizeCoeff: number;
  berrySizeConstant: number;
  twoWayHue: number;
  berryColorDiff: number;
  wildcard: number;
  cumulativeAngle: number;
  cumulativeAngleChange: number;
  maxCumulativeAngle: number;
  branchGoalAngle: number;
  trunkStrength: number;
  minHeightFraction: number;
  minXFraction: number;
  initX: number;
  initColor: { h: number; s: number; b: number };
  initAlpha: number;
  initPenSize: number;
  penSizeVariance: number;
}

/** One growing branch tip (a NetLogo turtle) and its `turtles-own` variables. */
interface Turtle {
  x: number;
  y: number;
  heading: number;
  penSize: number;
  // current color (HSB + alpha)
  h: number;
  s: number;
  b: number;
  alpha: number;
  // turtles-own
  myRandangle: number;
  myLambda: number;
  myDeathLambda: number;
  myDeathLambdaModifier: number;
  myAge: number;
  isDead: boolean;
  finalBerrySize: number;
  myAngle: number;
  myCumulativeAngle: number;
  myBranchGoalAngle: number;
  myHue: number; // kept separately because hue is lost when saturation gets very low
  myGrowAngle: number;
  isTrunk: boolean;
}

export const WILDCARD_NAMES = [
  'none',
  'weeps left',
  'weeps right',
  'grows sideways',
  'squiggles (by height)',
  'squiggles (over time)',
  'branches seek an angle',
];

// Safety valve for the browser: stop new branching past this many live tips.
// (NetLogo had no cap; real trees in this model rarely get near it.)
const MAX_TURTLES = 6000;

// ---------- NetLogo-style math helpers ----------

const DEG = Math.PI / 180;
const sinD = (deg: number) => Math.sin(deg * DEG);
const cosD = (deg: number) => Math.cos(deg * DEG);
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const mod360 = (v: number) => ((v % 360) + 360) % 360;

/** NetLogo `subtract-headings a b`: the smallest signed angle from b to a, in [-180, 180]. */
function subtractHeadings(a: number, b: number): number {
  const d = mod360(a - b);
  return d > 180 ? d - 360 : d;
}

function rgbToHsb(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return {
    h: mod360(h),
    s: max === 0 ? 0 : (d / max) * 100,
    b: (max / 255) * 100,
  };
}

function hsbToRgba(h: number, s: number, b: number, alpha: number): string {
  const v = b / 100;
  const c = v * (s / 100);
  const hp = mod360(h) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] =
    hp < 1
      ? [c, x, 0]
      : hp < 2
        ? [x, c, 0]
        : hp < 3
          ? [0, c, x]
          : hp < 4
            ? [0, x, c]
            : hp < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = v - c;
  const to255 = (n: number) => Math.round((n + m) * 255);
  return `rgba(${to255(r1)},${to255(g1)},${to255(b1)},${(alpha / 255).toFixed(4)})`;
}

// ---------- setup ----------

/** NetLogo `setup`: randomize a brand-new tree's parameters. */
export function randomTreeParams(
  world: World,
  rng: Rng = Math.random,
): TreeParams {
  const random = (n: number) => Math.floor(rng() * n); // NetLogo `random n` (integer)
  const randomFloat = (n: number) => rng() * n; // NetLogo `random-float n`

  const lambda = 0.002 + randomFloat(0.001);
  const randangle = 2 + randomFloat(11);
  const growAngle = -90 + randomFloat(180);
  const correctionStrength = randomFloat(0.006);
  const trunkStrength = randomFloat(0.75);
  const { maxX } = world;

  return {
    branchAngle: 10 + random(80),
    lambda,
    lambdaChange: 0,
    deathLambdaChange: lambda / 15,
    berrySizeCoeff: 0,
    berrySizeConstant: 1 / world.patchSize, // 4 pixels
    randangle,
    randangleChange: 0,
    growAngle,
    correctionStrength,
    // Start the trunk off-center, opposite its lean, so it has room to grow.
    initX: Math.max(
      -maxX + 20,
      Math.min(
        maxX - 20,
        ((-160 * correctionStrength) / 0.004) * sinD(growAngle),
      ),
    ),
    branchGoalAngle: 90,
    wildcard: random(7),
    cumulativeAngle: .3 * Math.max(0, randomFloat(15) - randangle * 0.5),
    cumulativeAngleChange: 0,
    maxCumulativeAngle: 5 + randomFloat(5),
    minHeightFraction: 0.05,
    minXFraction: 0.2,
    initColor: rgbToHsb(random(255), random(255), random(255)),
    initAlpha: 15,
    berryColorDiff: random(160),
    brightVariance: 5,
    satVariance: 5,
    hueVariance: -30 + random(60),
    twoWayHue: 1, // 0 = one-way, 1 = two-way. One-way results in a more noticeable change because the hue can only shift one direction.
    trunkStrength,
    branchPenSizeCoeff: 0.83 - 0.2 * trunkStrength,
    initPenSize: 11,
    penSizeVariance: 0,
  };
}

// ---------- the simulation ----------

export class SoulTreeSim {
  readonly params: TreeParams;
  readonly world: World;
  ticks = 0;
  private turtles: Turtle[] = [];
  private rng: Rng;

  constructor(params: TreeParams, world: World, rng: Rng = Math.random) {
    this.params = params;
    this.world = world;
    this.rng = rng;
    this.turtles = [this.makeTrunk()];
  }

  get liveCount() {
    return this.turtles.length;
  }

  get finished() {
    return this.turtles.length === 0;
  }

  /** The trunk: the single turtle every tree starts from. */
  private makeTrunk(): Turtle {
    const p = this.params;
    return {
      x: p.initX,
      y: 0,
      heading: 0,
      penSize: p.initPenSize,
      h: p.initColor.h,
      s: p.initColor.s,
      b: p.initColor.b,
      alpha: p.initAlpha,
      myRandangle: p.randangle,
      myLambda: p.lambda,
      myDeathLambda: 0,
      myDeathLambdaModifier: 0,
      myAge: 0,
      isDead: false,
      finalBerrySize: 0,
      myAngle: 0,
      myCumulativeAngle: p.cumulativeAngle,
      myBranchGoalAngle: 0,
      myHue: p.initColor.h,
      myGrowAngle: p.growAngle,
      isTrunk: true,
    };
  }

  /**
   * NetLogo `grow` + `tick`: advance every turtle one step.
   * @param stepSize distance each branch grows per tick (NetLogo's step-size slider)
   * @param pointer world-space pointer position when interactive mode is on
   */
  tick(
    pen: Pen,
    stepSize: number,
    pointer: { x: number; y: number } | null = null,
  ) {
    const p = this.params;
    const rng = this.rng;
    const randomFloat = (n: number) => rng() * n;
    const { maxX, maxY } = this.world;

    const s = stepSize / 0.1; // multiples of the original 0.1 step size
    const sqrtS = Math.sqrt(s);
    const ticks = this.ticks;
    const minHeight = p.minHeightFraction * maxY;
    const minX = p.minXFraction * maxX;
    const berrytime = Math.ceil(100 / s);
    const minPen = 2 / this.world.patchSize; // 2 pixels

    // NetLogo's `ask turtles` visits agents in random order, and turtles
    // hatched during this tick don't move until the next tick.
    const current = shuffle(this.turtles, rng);
    const born: Turtle[] = [];
    const survivors: Turtle[] = [];

    for (const t of current) {
      // Fainter strokes for small steps, stronger for big steps, so trees look
      // similar at any step size (overlapping segments add up).
      t.alpha = Math.min(255, p.initAlpha * sqrtS);

      if (!t.isDead) {
        // Smooth spiraling: a bounded random walk on the per-tick turn amount.
        if (ticks > 300 / s) {
          t.myAngle = clamp(
            t.myAngle +
            0.01 *
            s *
            (-t.myCumulativeAngle / 2 + randomFloat(t.myCumulativeAngle)),
            -s * p.maxCumulativeAngle,
            s * p.maxCumulativeAngle,
          );
        }

        // fd step-size, drawing with the pen
        const x0 = t.x;
        const y0 = t.y;
        t.x += stepSize * sinD(t.heading);
        t.y += stepSize * cosD(t.heading);
        pen.line(
          x0,
          y0,
          t.x,
          t.y,
          t.penSize,
          hsbToRgba(t.h, t.s, t.b, t.alpha),
        );

        // random jitter
        t.heading = mod360(
          t.heading +
          t.myAngle +
          sqrtS * (-t.myRandangle / 2 + randomFloat(t.myRandangle)),
        );

        // t.penSize = clamp(
        //   t.penSize + sqrtS * (-p.penSizeVariance / 2 + randomFloat(p.penSizeVariance)),
        //   minPen,
        //   100
        // );

        // steer toward the tree's grow angle (or toward the pointer in interactive mode)
        let correction = p.correctionStrength;
        if (pointer) {
          t.myGrowAngle = mod360(
            Math.atan2(pointer.x - t.x, pointer.y - t.y) / DEG,
          );
          correction *= 2;
        }
        t.heading = mod360(
          t.heading -
          s * subtractHeadings(t.heading, t.myGrowAngle) * correction,
        );

        // wildcards: each tree gets one special growth behavior
        if (ticks > 400 / s) {
          switch (p.wildcard) {
            case 1: // weep left
              t.heading -= sqrtS * 2e-4 * t.x * subtractHeadings(t.heading, 0);
              break;
            case 2: // weep right
              t.heading -= sqrtS * 2e-4 * -t.x * subtractHeadings(t.heading, 0);
              break;
            case 3: // go sideways
              t.heading -=
                sqrtS * 5e-5 * t.x * subtractHeadings(t.heading, -90);
              break;
            case 4: // squiggle based on height
              t.heading -= s * 0.2 * sinD(4 * t.y);
              break;
            case 5: // squiggle based on time
              t.heading -= s * 0.4 * sinD(s * ticks);
              break;
            case 6: // branches (not the trunk) follow their branch goal angle
              if (!t.isTrunk)
                t.heading -=
                  s * 5e-3 * subtractHeadings(t.heading, t.myBranchGoalAngle);
              break;
          }
          t.heading = mod360(t.heading);
        }

        // more likely to die near the top of the world
        if (maxY - t.y < 10) t.myDeathLambdaModifier = 0.01;

        // Steer upward near the ground; die eventually if stuck there.
        // Change from the original: these two "keep in bounds" steering forces
        // are multiplied by s (capped at a full correction) like every other
        // steering force, so trees behave the same at any step size. In the
        // original they weren't, so big steps made trees crawl along the ground.
        if (t.y < minHeight) {
          const k = Math.min(
            1,
            0.05 * s * (Math.abs(t.y - minHeight) / minHeight),
          );
          t.heading = mod360(t.heading - k * subtractHeadings(t.heading, 0));
          if (ticks > 3000 / s) t.myDeathLambdaModifier = 0.01;
        }

        // steer upward near the left and right edges
        if (Math.abs(t.x) > maxX - minX) {
          const k = Math.min(
            1,
            0.05 * s * ((Math.abs(t.x) - (maxX - minX)) / minX),
          );
          t.heading = mod360(t.heading - k * subtractHeadings(t.heading, 0));
        }

        // (The original also nudged the trunk hue every N ticks, but the next
        // line always reset it to my-hue, so that step had no visible effect.)

        if (
          rng() < (t.myDeathLambda + t.myDeathLambdaModifier) * s &&
          ticks > 500 / s
        )
          t.isDead = true;

        // bounded random walk on brightness (60-100) and saturation (1-60)
        t.h = t.myHue;
        t.b = clamp(
          t.b + sqrtS * (-p.brightVariance / 2 + randomFloat(p.brightVariance)),
          60,
          100,
        );
        t.s = clamp(
          t.s + sqrtS * (-p.satVariance / 2 + randomFloat(p.satVariance)),
          1,
          60,
        );

        // branch!
        if (
          rng() < t.myLambda * s &&
          this.turtles.length + born.length < MAX_TURTLES
        ) {
          const splitAngle = p.branchAngle * (rng() < 0.5 ? -1 : 1);

          const child: Turtle = { ...t, isTrunk: false };
          child.myRandangle += p.randangleChange;
          child.myCumulativeAngle += p.cumulativeAngleChange;
          child.myAngle = -child.myAngle; // spiral the opposite way from the parent
          child.myDeathLambda += p.deathLambdaChange; // later generations die sooner
          child.heading = mod360(child.heading + splitAngle);
          child.myBranchGoalAngle = p.branchGoalAngle * (rng() < 0.5 ? -1 : 1);
          child.myHue = mod360(
            t.h -
            (p.twoWayHue * p.hueVariance) / 2 +
            randomFloat(p.hueVariance),
          );
          child.penSize = Math.max(minPen, t.penSize * p.branchPenSizeCoeff);
          born.push(child);

          // the parent acts more like a smaller branch afterward
          t.myRandangle += (1 - p.trunkStrength) * p.randangleChange;
          t.myCumulativeAngle +=
            (1 - p.trunkStrength) * p.cumulativeAngleChange;
          t.myDeathLambda += p.deathLambdaChange;
          t.myHue = clamp(
            t.h -
            (p.twoWayHue * p.hueVariance) / 2 +
            randomFloat(p.hueVariance),
            0,
            360,
          );
          // strong trunks barely thin out or turn away when they split
          t.penSize = Math.max(
            minPen,
            t.penSize -
            (1 - p.trunkStrength) * (t.penSize * (1 - p.branchPenSizeCoeff)),
          );
          t.heading = mod360(t.heading - (1 - p.trunkStrength) * splitAngle);
        }

        // Not in the original: drop tips that wander far off-screen to save CPU.
        if (t.x < -maxX - 50 || t.x > maxX + 50 || t.y < -50 || t.y > maxY + 50)
          continue;
      }

      if (t.isDead) {
        // a dead branch becomes a berry that swells over `berrytime` ticks
        if (t.myAge < 1) {
          t.finalBerrySize = t.penSize * p.berrySizeCoeff + p.berrySizeConstant;
          t.alpha *= 0.75;
          t.s = clamp(
            t.s - p.satVariance / 2 + randomFloat(p.satVariance),
            30,
            100,
          );
          t.b = 100; // berries are brighter and more saturated than branches
          t.h = mod360(t.h + p.berryColorDiff); // a fixed distance around the color wheel
        }
        pen.dot(t.x, t.y, t.penSize, hsbToRgba(t.h, t.s, t.b, t.alpha));
        t.penSize += t.finalBerrySize / berrytime;
        t.myAge += 1;
        if (t.myAge > berrytime) continue; // die
      }

      survivors.push(t);
    }

    this.turtles = survivors.concat(born);
    this.ticks++;
  }
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
