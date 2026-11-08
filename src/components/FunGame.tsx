import { useEffect, useState } from 'react';

const GAME_SECONDS = 20;

type Target = { x: number; y: number };

function randomTarget(): Target {
  return { x: 5 + Math.random() * 85, y: 5 + Math.random() * 80 };
}

export default function FunGame() {
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS);
  const [target, setTarget] = useState<Target>(randomTarget);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setTimeLeft((t) => Math.max(t - 1, 0));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const finished = running && timeLeft === 0;
  if (finished) setRunning(false);

  function start() {
    setScore(0);
    setTimeLeft(GAME_SECONDS);
    setTarget(randomTarget());
    setRunning(true);
  }

  function hit() {
    setScore((s) => s + 1);
    setTarget(randomTarget());
  }

  return (
    <div>
      <p>
        <strong>Score:</strong> {score} &nbsp; <strong>Time:</strong>{' '}
        {`${timeLeft}s`}
      </p>
      <div
        style={{
          position: 'relative',
          height: '22rem',
          borderRadius: '20px',
          background: 'var(--secondary-color)',
          overflow: 'hidden',
        }}
      >
        {running && !finished ? (
          <button
            type="button"
            aria-label="Target"
            onClick={hit}
            style={{
              position: 'absolute',
              left: `${target.x}%`,
              top: `${target.y}%`,
              width: '2.5rem',
              height: '2.5rem',
              borderRadius: '50%',
              border: '6px solid white',
              background: 'var(--primary-color)',
              cursor: 'pointer',
            }}
          />
        ) : (
          <div
            style={{ display: 'grid', placeItems: 'center', height: '100%' }}
          >
            <button
              type="button"
              onClick={start}
              style={{ fontSize: '1.25rem', padding: '0.75rem 1.5rem' }}
            >
              {timeLeft === 0 ? `You scored ${score}! Play again` : 'Start'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
