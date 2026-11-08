import { animate } from 'motion';

// Clicking the name tag flings it around and moves the centers of the two
// striped backgrounds, creating a moiré effect. Ported from the original site.
const nametag = document.querySelector<HTMLElement>('#nametag');
const bg1 = document.querySelector<HTMLElement>('.radial-background-1');
const bg2 = document.querySelector<HTMLElement>('.radial-background-2');

let clicks = 0;

nametag?.addEventListener('click', () => {
  clicks++;
  const gx1 = Math.random() * 100;
  const gy1 = Math.random() * 100;
  const gx2 = gx1 + Math.random() * 4;
  const gy2 = gy1 + Math.random() * 4;

  animate(
    nametag,
    {
      x: 200 - 400 * Math.random(),
      y: 200 - 400 * Math.random(),
      rotate: clicks * 310,
    },
    { type: 'spring', stiffness: 3000, mass: 400, damping: 500 },
  );

  if (bg2) {
    animate(
      bg2,
      {
        '--stripe-width-2': `${5 + Math.random() * 2}px`,
        '--gx2': `${gx2}%`,
        '--gy2': `${gy2}%`,
      },
      { type: 'spring', stiffness: 1000, mass: 200, damping: 200 },
    );
  }
  if (bg1) {
    animate(
      bg1,
      { '--gx1': `${gx1}%`, '--gy1': `${gy1}%` },
      { type: 'spring', stiffness: 1000, mass: 100, damping: 200 },
    );
  }
});
