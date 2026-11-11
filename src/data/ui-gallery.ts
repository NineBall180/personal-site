import type { ImageMetadata } from 'astro';
import type { Collection } from '../components/ui-gallery/CollectionCard';
import casablanca from '../assets/ui-gallery/posters/casablanca.jpg';
import jaws from '../assets/ui-gallery/posters/jaws.jpg';
import psycho from '../assets/ui-gallery/posters/psycho.jpg';
import breakfastAtTiffanys from '../assets/ui-gallery/posters/breakfast-at-tiffanys.jpg';
import singinInTheRain from '../assets/ui-gallery/posters/singin-in-the-rain.jpg';

// Sample data for the dummy collection card in the UI Gallery.
// Posters are small freely licensed thumbnails from Wikimedia Commons.

export const samplePosters: {
  key: string;
  title: string;
  image: ImageMetadata;
}[] = [
  { key: 'casablanca', title: 'Casablanca', image: casablanca },
  { key: 'jaws', title: 'Jaws', image: jaws },
  { key: 'psycho', title: 'Psycho', image: psycho },
  {
    key: 'breakfast-at-tiffanys',
    title: "Breakfast at Tiffany's",
    image: breakfastAtTiffanys,
  },
  {
    key: 'singin-in-the-rain',
    title: "Singin' in the Rain",
    image: singinInTheRain,
  },
];

export const sampleCollection: Collection = {
  name: 'Hollywood Classics',
  titleCount: 24,
  modifiedLabel: 'Modified 3 hours ago',
  effectiveDate: '01/01/2026',
  expirationDate: '12/31/2026',
  salesMarketName: 'North America',
  salesSubMarketName: 'Public Libraries',
  description:
    'Timeless favorites from the golden age of cinema, licensed for public screenings.',
};
