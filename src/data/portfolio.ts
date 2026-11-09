import type { ImageMetadata } from 'astro';
import items from './portfolio-items.json';

// Imported from the old Portfoliobox site (petersergay.portfoliobox.net).
// Still images live in src/assets/portfolio/ so Astro can make optimized,
// responsive versions. Animated GIFs live in public/portfolio/ and are served
// as-is, because image optimization would drop the animation.

export type PortfolioImage = {
  hidden?: boolean;
  file: string;
  title?: string;
  description?: string;
  gif?: boolean;
  width?: number;
  height?: number;
};

const assets = import.meta.glob<{ default: ImageMetadata }>(
  '../assets/portfolio/**/*.{png,jpg,jpeg,webp}',
  { eager: true },
);

export function assetFor(file: string): ImageMetadata {
  const mod = assets[`../assets/portfolio/${file}`];
  if (!mod) throw new Error(`Missing portfolio image: ${file}`);
  return mod.default;
}

export const graphicDesign: PortfolioImage[] = items['graphic-design'].filter(
  (item) => !item.hidden,
);
export const dancePhotography: PortfolioImage[] = items['dance-photography'];
export const monomerMenagerie: PortfolioImage = items.games[0];

export const sections = [
  { id: 'graphic-design', title: 'Graphic Design & 3D' },
  { id: 'dance-photography', title: 'Dance Photography' },
  { id: 'game-design', title: 'Game Design' },
  { id: 'music', title: 'Music' },
  { id: 'dance', title: 'Dance' },
  { id: 'acting', title: 'Acting' },
] as const;
