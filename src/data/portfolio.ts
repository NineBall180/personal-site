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

// Set `show` to false to hide a section (and its nav link) without deleting it.
export const allSections = [
  { id: 'ui-gallery', title: 'UI Gallery', show: true },
  { id: 'graphic-design', title: 'Graphic Design & 3D', show: true },
  { id: 'dance-photography', title: 'Dance Photography', show: true },
  { id: 'game-design', title: 'Game Design', show: false },
  { id: 'music', title: 'Music', show: false },
  { id: 'dance', title: 'Dance', show: true },
  { id: 'acting', title: 'Acting', show: true },
] as const;

export type SectionId = (typeof allSections)[number]['id'];

export const sections = allSections.filter((s) => s.show);

export const showSection = Object.fromEntries(
  allSections.map((s) => [s.id, s.show]),
) as Record<SectionId, boolean>;

// Individual cards that can be toggled on and off.
export const showCard = {
  puffyDancer: false, // 3D motion capture dance short (Dance section)
};
