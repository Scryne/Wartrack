import { memo, useMemo } from 'react';
import { Bookmark, MapPin } from 'lucide-react';
import type { Article } from '../types';
import { newsCategory } from '../data/categories';
import { findAll } from '../lib/fold';
import { realSummary } from '../lib/places';
import { toSafeHref } from '../lib/safeUrl';
import { EVENT_SEVERITY, SEVERITY_LABEL, toLevel } from '../lib/threat';
import { formatFull, formatRelativeTime } from '../lib/time';
import { matchedKeywords, watchRanges } from '../lib/watch';
import { useBookmarkStore } from '../stores/useBookmarkStore';
import { isInTheatre } from '../stores/useFeedStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { useWatchlistStore } from '../stores/useWatchlistStore';
import Highlight from './Highlight';

function reliabilityText(article: Article): string | null {
  if (typeof article.reliabilityScore !== 'number') return null;
  return article.insufficientData ? 'Güvenilirlik için veri yetersiz' : `Güvenilirlik %${article.reliabilityScore}`;
}

function FeedCard({ article, query, now }: { article: Article; query: string; now: number }) {
  const toggle = useBookmarkStore((s) => s.toggle);
  const saved = useBookmarkStore((s) => s.ids.has(article.id));
  const keywords = useWatchlistStore((s) => s.keywords);
  const watched = useMemo(() => matchedKeywords(article, keywords), [article, keywords]);
  const category = newsCategory(article.category);
  const level = article.severity ? toLevel(article.severity) : null;

  const mark = (text: string) => {
    const ranges = query ? findAll(text, query) : watchRanges(text, watched);
    return <Highlight text={text} ranges={ranges} kind={query ? 'search' : 'watch'} />;
  };

  // article.link is third-party feed content. React renders a javascript: href
  // verbatim (it only warns), so the scheme has to be checked here. An
  // unusable link drops href entirely rather than rendering a dead anchor.
  const safeHref = toSafeHref(article.link);
  const summary = realSummary(article.aiSummary);
  const reliability = reliabilityText(article);
  const sources = article.corroborationCount ?? 1;
  const placed = isInTheatre(article) && typeof article.lat === 'number' && typeof article.lng === 'number';

  const showOnMap = () => {
    useOverlayStore.getState().setMobileView('map');
    useMapStore.getState().goTo({ kind: 'point', lat: article.lat as number, lng: article.lng as number, articleId: article.id, wide: article.placePrecision === 'country' });
    useMapStore.getState().setHoveredArticle(article.id);
  };

  const where = article.placeName ? (article.placePrecision === 'country' ? `${article.placeName} geneli` : article.placeName) : null;
  const headline = safeHref ? (
    <a href={safeHref} target="_blank" rel="noopener noreferrer">
      {mark(article.title || 'Başlıksız haber')}
    </a>
  ) : (
    mark(article.title || 'Başlıksız haber')
  );

  return (
    <article
      className="card"
      data-level={level ?? 1}
      onPointerEnter={placed ? () => useMapStore.getState().setHoveredArticle(article.id) : undefined}
      onPointerLeave={placed ? () => useMapStore.getState().setHoveredArticle(null) : undefined}
    >
      <p className="card-meta">
        {where ? <b>{where}</b> : null}
        {level !== null && level >= EVENT_SEVERITY ? (
          <span className="sev" data-level={level}>
            {SEVERITY_LABEL[level]}
          </span>
        ) : null}
        {watched.length > 0 ? <span className="card-watch">İzleniyor: {watched.join(', ')}</span> : null}
        <time dateTime={article.pubDate} title={formatFull(article.pubDate)}>
          {formatRelativeTime(article.pubDate, now)}
        </time>
      </p>

      {/* The Turkish line is written by a model from the source text, and it can
          be wrong: it says so, and the source's own words stay right under it. */}
      {summary ? (
        <>
          <h3 className="card-title">{mark(summary)}</h3>
          <p className="card-original">
            <span lang="en">{headline}</span> <span className="card-by">Makine özeti</span>
          </p>
        </>
      ) : (
        <h3 className="card-title" lang="en">
          {headline}
        </h3>
      )}

      <p className="card-source">
        {article.source}, <span className="card-cat">{category.label.toLocaleLowerCase('tr')}</span>
      </p>

      <div className="card-foot">
        {reliability ? (
          <details className="card-why">
            <summary>
              {reliability}
              {sources > 1 ? `, ${sources} bağımsız kaynak` : ''}
            </summary>
            {article.reliabilitySignals && article.reliabilitySignals.length > 0 ? (
              <ul>
                {article.reliabilitySignals.map((signal) => (
                  <li key={signal}>{signal}</li>
                ))}
              </ul>
            ) : (
              <p>Bu puan için ayrıntı gönderilmedi.</p>
            )}
          </details>
        ) : (
          <span />
        )}
        {placed ? (
          <button type="button" className="icon-btn icon-btn-sm" aria-label="Haritada göster" title="Haritada göster" onClick={showOnMap}>
            <MapPin size={15} strokeWidth={1.75} />
          </button>
        ) : null}
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-pressed={saved}
          aria-label={saved ? 'Kaydedilenlerden çıkar' : 'Haberi kaydet'}
          title={saved ? 'Kaydedilenlerden çıkar' : 'Haberi kaydet'}
          onClick={() => void toggle(article)}
        >
          <Bookmark size={15} strokeWidth={1.75} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
    </article>
  );
}

export default memo(FeedCard);
