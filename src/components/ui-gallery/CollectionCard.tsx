import PosterStack, { type Poster } from './PosterStack';
import './collection-card.scss';

/**
 * "Dummy" React version of the collection card from a movie licensing app:
 * same layout and poster-stack behavior, but fed static sample data instead
 * of GraphQL, and the button doesn't do anything.
 */

export type Collection = {
  name: string;
  titleCount: number;
  modifiedLabel: string;
  effectiveDate: string;
  expirationDate: string;
  salesMarketName: string;
  salesSubMarketName?: string;
  description?: string;
};

type Props = {
  collection: Collection;
  posters: Poster[];
  seed?: number;
  maxTiltDeg?: number;
  fanDeg?: number;
};

export default function CollectionCard({
  collection,
  posters,
  seed,
  maxTiltDeg,
  fanDeg,
}: Props) {
  const c = collection;
  return (
    <div className="collection-card">
      <div className="collection-card__body">
        <PosterStack
          posters={posters}
          totalTitleCount={c.titleCount}
          seed={seed}
          maxTiltDeg={maxTiltDeg}
          fanDeg={fanDeg}
        />
        <div className="collection-card__row">
          <div className="collection-card__name">{c.name}</div>
          <span className="collection-card__caption">
            {c.titleCount} titles
          </span>
        </div>
        <div className="collection-card__row collection-card__caption">
          <span>{c.modifiedLabel}</span>
          <span>
            {c.effectiveDate} – {c.expirationDate}
          </span>
        </div>
        <div className="collection-card__caption">
          Sales market: {c.salesMarketName}
        </div>
        {c.salesSubMarketName && (
          <div className="collection-card__caption">
            Sales sub-market: {c.salesSubMarketName}
          </div>
        )}
        <p className="collection-card__description">
          {c.description || 'No description.'}
        </p>
      </div>
      <div className="collection-card__actions">
        <button type="button" className="collection-card__use">
          Use collection
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9Z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
