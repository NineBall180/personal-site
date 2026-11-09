import { useEffect, useRef, useState } from 'react';
import '../styles/soul-tree-controls.scss';
import {
  CONTROLS_OPEN_CLASS,
  OPEN_CONTROLS_EVENT,
} from '../lib/soul-tree/events';
import {
  SoulTreeSim,
  randomTreeParams,
  WILDCARD_NAMES,
  type Pen,
  type TreeParams,
  type World,
} from '../lib/soul-tree/sim';

/**
 * Full-screen Canvas 2D renderer and controls for the Soul Tree simulation.
 *
 * How the drawing works: the canvas keeps its pixels between frames, just like
 * NetLogo's drawing layer. Each animation frame runs a few simulation ticks,
 * and each tick strokes only the new short segments. The tree is never
 * redrawn, so cost depends on how many branches are growing, not on how
 * much has been drawn.
 */

type Stats = { ticks: number; live: number };

const DEFAULT_SPEED = 2;

const canvasStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  width: '100vw',
  height: '100dvh',
  display: 'block',
  background: '#000',
};

/**
 * Full-screen Soul Tree with a collapsible control panel in the bottom-left.
 * @param initialStepSize starting value of the step size slider
 */
export default function SoulTree({
  initialStepSize = 0.5,
}: {
  initialStepSize?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // UI state (drives re-renders)
  const [stepSize, setStepSize] = useState(initialStepSize);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [interactive, setInteractive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [regrow, setRegrow] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [params, setParams] = useState<TreeParams | null>(null);
  const [stats, setStats] = useState<Stats>({ ticks: 0, live: 0 });

  // Mirrors of UI state that the animation loop reads every frame. Refs (not
  // state) so changing a slider doesn't restart the loop.
  const stepRef = useRef(stepSize);
  const speedRef = useRef(speed);
  const interactiveRef = useRef(interactive);
  const pausedRef = useRef(paused);
  useEffect(() => void (stepRef.current = stepSize), [stepSize]);
  useEffect(() => void (speedRef.current = speed), [speed]);
  useEffect(() => void (interactiveRef.current = interactive), [interactive]);
  useEffect(() => void (pausedRef.current = paused), [paused]);
  const regrowRef = useRef(regrow);
  useEffect(() => void (regrowRef.current = regrow), [regrow]);

  // Commands from buttons, picked up by the loop on its next frame.
  const commandRef = useRef<'new' | null>(null);

  // Tell the page whether the panel is open, close it with Escape, and move
  // keyboard focus into / back out of the panel.
  const firstRender = useRef(true);
  useEffect(() => {
    document.body.classList.toggle(CONTROLS_OPEN_CLASS, showControls);
    if (firstRender.current) {
      firstRender.current = false;
    } else if (showControls) {
      closeButtonRef.current?.focus();
    } else {
      openButtonRef.current?.focus();
    }
    if (!showControls) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowControls(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showControls]);

  // Let the page open the panel (e.g. the home page's "Play with Soul Tree").
  useEffect(() => {
    const open = () => setShowControls(true);
    window.addEventListener(OPEN_CONTROLS_EVENT, open);
    return () => window.removeEventListener(OPEN_CONTROLS_EVENT, open);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let world: World = { maxX: 0, maxY: 0, patchSize: 1 };
    let sim: SoulTreeSim | null = null;
    let pointer: { x: number; y: number } | null = null;
    let lastStats = 0;
    let lastNow = 0;
    let frame = 0;

    // Growth is time-based, not frame-based: "speed" means ticks per 1/60 s,
    // so a 144 Hz monitor and a 60 Hz (or 30 Hz Low Power Mode) phone grow at
    // the same rate. Fractional ticks carry over between frames.
    const FRAME_60HZ = 1000 / 60;
    const MAX_TICKS_PER_FRAME = 120; // keeps slow devices from bogging down
    let tickBudget = 0;
    // Small screens get a smaller patch size (fewer pixels per patch), so the
    // tree would cover the screen more slowly. Compensate up to 2x, relative
    // to a typical desktop's ~2 px patches.
    let tickScale = 1;

    // After a tree finishes: hold it on screen, fade it out, rest on black,
    // then grow the next one. `ending` tracks that sequence.
    const HOLD_MS = 1000; // like the original's `wait 1`
    const FADE_MS = 1500;
    const REST_MS = 400;
    // These durations are for the default speed; the Speed setting scales them
    // (2x speed = twice as fast a fade).
    let ending: { elapsed: number; snapshot: HTMLCanvasElement | null } | null =
      null;
    // Visitors who prefer reduced motion see each tree drawn all at once, and
    // trees don't cycle on their own (New tree still works).
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    // The Pen the simulation draws through, implemented with Canvas 2D.
    const pen: Pen = {
      line(x0, y0, x1, y1, width, rgba) {
        ctx.strokeStyle = rgba;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      },
      dot(x, y, diameter, rgba) {
        ctx.fillStyle = rgba;
        ctx.beginPath();
        ctx.arc(x, y, diameter / 2, 0, Math.PI * 2);
        ctx.fill();
      },
    };

    /** Size the canvas to the screen and set up world coordinates. */
    function fitCanvas() {
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      // Draw at the screen's real pixel density (capped at 2x for speed) so
      // lines stay crisp on high-DPI displays.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      // Patch size: about 450 patches tall or 700 wide, whichever is smaller,
      // so trees come out roughly the size they were in NetLogo.
      const patchSize = Math.min(
        4,
        Math.max(1, Math.min(cssW / 700, cssH / 450)),
      );
      world = { maxX: cssW / 2 / patchSize, maxY: cssH / patchSize, patchSize };
      tickScale = Math.min(2, Math.max(1, 2 / patchSize));

      // Map NetLogo world coordinates (patches, origin bottom-center, y up) to
      // canvas pixels (origin top-left, y down) with a single transform, so
      // the simulation never has to think about screen coordinates.
      const k = dpr * patchSize;
      ctx.setTransform(k, 0, 0, -k, (cssW / 2) * dpr, cssH * dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function clear() {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    function startTree(reuse: TreeParams | null) {
      clear();
      const p = reuse ?? randomTreeParams(world);
      sim = new SoulTreeSim(p, world);
      ending = null;
      setParams(p);
    }

    /** Copy of the canvas as it is now, to fade out. */
    function takeSnapshot() {
      const snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      snap.getContext('2d')!.drawImage(canvas, 0, 0);
      return snap;
    }

    /**
     * Advance the end-of-tree sequence by `dt` ms. Returns true when it's time
     * for the next tree.
     *
     * The fade redraws the snapshot over black at decreasing opacity each
     * frame. (Painting translucent black over the canvas repeatedly is the
     * usual shortcut, but 8-bit color rounding leaves faint "ghost" branches
     * that never quite reach black.)
     */
    function advanceEnding(dt: number): boolean {
      if (!ending) ending = { elapsed: 0, snapshot: null };
      ending.elapsed += dt;
      const t = ending.elapsed - HOLD_MS;
      if (t <= 0) return false; // still admiring the finished tree

      ending.snapshot ??= takeSnapshot();
      const progress = Math.min(1, t / FADE_MS);
      const eased = progress * progress * (3 - 2 * progress); // smoothstep
      clear();
      if (progress < 1) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - eased;
        ctx.drawImage(ending.snapshot, 0, 0);
        ctx.restore();
      }
      return t >= FADE_MS + REST_MS;
    }

    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      // Time since last frame, capped so returning to a background tab
      // doesn't skip the whole fade.
      const dt = lastNow ? Math.min(now - lastNow, 100) : 0;
      lastNow = now;

      const cmd = commandRef.current;
      commandRef.current = null;
      if (!sim || cmd === 'new') startTree(null);
      if (!sim) return;

      if (reducedMotion) {
        for (let i = 0; i < 20000 && !sim.finished; i++) {
          sim.tick(pen, stepRef.current, null);
        }
        return;
      }

      if (!pausedRef.current) {
        if (sim.finished) {
          // Hold, fade out, then grow the next tree. "Keep regrowing" reuses
          // the same genes, like NetLogo's regrow-tree.
          if (advanceEnding((dt * speedRef.current) / DEFAULT_SPEED))
            startTree(regrowRef.current ? sim.params : null);
        } else {
          const p = interactiveRef.current ? pointer : null;
          tickBudget += speedRef.current * tickScale * (dt / FRAME_60HZ);
          const n = Math.min(Math.floor(tickBudget), MAX_TICKS_PER_FRAME);
          tickBudget -= n;
          if (tickBudget > MAX_TICKS_PER_FRAME) tickBudget = 0; // don't build a backlog
          for (let i = 0; i < n && !sim.finished; i++) {
            sim.tick(pen, stepRef.current, p);
          }
        }
      }

      // Update the on-screen stats a few times a second, not every frame.
      if (now - lastStats > 250) {
        lastStats = now;
        setStats({ ticks: sim.ticks, live: sim.liveCount });
      }
    }

    // Pointer position in world coordinates, for interactive mode.
    function onPointerMove(e: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      // screen pixels -> patches
      pointer = {
        x: (e.clientX - rect.left - rect.width / 2) / world.patchSize,
        y: (rect.height - (e.clientY - rect.top)) / world.patchSize,
      };
    }

    // Resizing clears a canvas, so start a fresh tree at the new size.
    let resizeTimer = 0;
    let lastSize = '';
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const size = `${canvas.clientWidth}x${canvas.clientHeight}`;
        if (size === lastSize) return;
        lastSize = size;
        fitCanvas();
        commandRef.current = 'new';
      }, 250);
    }

    fitCanvas();
    lastSize = `${canvas.clientWidth}x${canvas.clientHeight}`;
    frame = requestAnimationFrame(loop);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerMove);
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerMove);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  function saveImage() {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'soul-tree.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{ ...canvasStyle, touchAction: interactive ? 'none' : 'auto' }}
        aria-label="Soul Tree: a generative tree growing on a black background"
      />

      {showControls ? (
        <div className="st-panel" role="region" aria-label="Soul Tree controls">
          <div className="st-row st-header">
            <strong>Soul Tree</strong>
            <button
              type="button"
              className="st-about-toggle"
              onClick={() => setShowAbout((v) => !v)}
              aria-expanded={showAbout}
              aria-controls="st-about"
              aria-label="About Soul Tree"
              title="About Soul Tree"
            >
              i
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setShowControls(false)}
              aria-label="Close Soul Tree controls"
            >
              ✕
            </button>
          </div>

          {showAbout && <About />}

          <label className="st-slider">
            <span>
              Step size <output>{stepSize.toFixed(2)}</output>
            </span>
            <input
              type="range"
              min={0.1}
              max={2}
              step={0.05}
              value={stepSize}
              onChange={(e) => setStepSize(Number(e.target.value))}
            />
            <small>
              Smaller = smoother, finer detail. Larger = faster, more angular.
            </small>
          </label>

          <label className="st-slider">
            <span>
              Speed <output>{speed}×</output>
            </span>
            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </label>

          <label className="st-check">
            <input
              type="checkbox"
              checked={interactive}
              onChange={(e) => setInteractive(e.target.checked)}
            />
            Interactive: branches grow toward your pointer
          </label>

          <label className="st-check">
            <input
              type="checkbox"
              checked={regrow}
              onChange={(e) => setRegrow(e.target.checked)}
            />
            Keep regrowing this tree (same genes)
          </label>

          <div className="st-row st-buttons">
            <button type="button" onClick={() => (commandRef.current = 'new')}>
              New tree
            </button>
            <button type="button" onClick={() => setPaused((p) => !p)}>
              {paused ? 'Play' : 'Pause'}
            </button>
            <button type="button" onClick={saveImage}>
              Save PNG
            </button>
            <button type="button" onClick={toggleFullscreen}>
              Fullscreen
            </button>
          </div>

          <p className="st-stats">
            Tick {stats.ticks.toLocaleString()} · {stats.live.toLocaleString()}{' '}
            growing tips
          </p>

          <button
            type="button"
            className="st-link"
            onClick={() => setShowInfo((v) => !v)}
          >
            {showInfo ? 'Hide' : 'Show'} this tree's genes
          </button>
          {showInfo && params && <TreeInfo p={params} />}
        </div>
      ) : (
        <button
          ref={openButtonRef}
          type="button"
          className="st-open"
          onClick={() => setShowControls(true)}
        >
          Soul Tree Controls
        </button>
      )}
    </>
  );
}

/** Background on the project, shown from the panel's "i" button. */
function About() {
  return (
    <section id="st-about" className="st-about" aria-label="About Soul Tree">
      <p>
        I first built Soul Tree in NetLogo as a <a
          href="https://www.linkedin.com/feed/update/urn:li:activity:6933564920173146112/">
          projection art piece  for
          Middlebury College's Nocturne Festival
        </a>
        , where I used my laptop and a
        school projector to paint it onto the walls of Middlebury Chapel.
      </p>
      <p>
        Each branch is a little independent agent. Branches grow upward, split
        into new branches, and eventually stop and bloom into a berry. Every
        tree gets its own random set of genes (see "Show this tree's genes"), so
        no two trees ever come out the same.
      </p>
      <p>
        This version is a port of the original NetLogo model to the web, drawn
        with the HTML Canvas API.
      </p>
    </section>
  );
}

/** The tree's randomized parameters, like the NetLogo model's output window. */
function TreeInfo({ p }: { p: TreeParams }) {
  const c = p.initColor;
  const rows: [string, string][] = [
    ['Branch angle', `${p.branchAngle}°`],
    ['Branching chance / tick', `${(p.lambda * 100).toFixed(2)}%`],
    ['Twistiness', p.randangle.toFixed(2)],
    ['Grow direction', `${p.growAngle.toFixed(1)}°`],
    ['Grow direction strength', p.correctionStrength.toFixed(4)],
    ['Hue variance per branch', `${p.hueVariance}°`],
    ['Berry hue offset', `${p.berryColorDiff}°`],
    ['Spiral amount', p.cumulativeAngle.toFixed(2)],
    ['Trunk strength', p.trunkStrength.toFixed(2)],
    ['Wildcard', WILDCARD_NAMES[p.wildcard]],
  ];
  return (
    <dl className="st-info">
      <dt>Trunk color</dt>
      <dd>
        <span
          className="st-swatch"
          style={{
            background: `hsl(${c.h} ${Math.max(c.s, 10)}% ${Math.max(c.b / 2, 25)}%)`,
          }}
        />
        HSB {Math.round(c.h)}, {Math.round(c.s)}, {Math.round(c.b)}
      </dd>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
