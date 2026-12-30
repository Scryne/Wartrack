import { memo, useMemo } from 'react';
import { Bookmark, MapPin } from 'lucide-react';
import type { Article } from '../types';
import { newsCategory } from '../data/categories';
import { findAll } from '../lib/fold';
import { toSafeHref } from '../lib/safeUrl';
import { CRITICAL_SEVERITY, SEVERITY_LABEL, toLevel } from '../lib/threat';
import { formatFull, formatRelativeTime } from '../lib/time';
import { matchedKeywords, watchRanges } from '../lib/watch';
import { useBookmarkStore } from '../stores/useBookmarkStore';
import { isInTheatre } from '../stores/useFeedStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { useWatchlistStore } from '../stores/useWatchlistStore';
import Highlight from './Highlight';

/** The summarizer's answer for stories outside the theatre; not a summary. */
const OFF_TOPIC_SUMMARY = 'Bölgesel çatışmayla doğrudan ilgisi yok.';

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
  const summary = article.aiSummary && article.aiSummary.trim() !== OFF_TOPIC_SUMMARY ? article.aiSummary : null;
  const reliability = reliabilityText(article);
  const sources = article.corroborationCount ?? 1;
  const placed = isInTheatre(article) && typeof article.lat === 'number' && typeof article.lng === 'number';

  const showOnMap = () => {
    useOverlayStore.getState().setMobileView('map');
    useMapStore.getState().goTo({ kind: 'point', lat: article.lat as number, lng: article.lng as number, articleId: article.id });
  };

  return (
    <article
      className="card"
      onPointerEnter={placed ? () => useMapStore.getState().setHoveredArticle(article.id) : undefined}
      onPointerLeave={placed ? () => useMapStore.getState().setHoveredArticle(null) : undefined}
    >
      <p className="card-meta">
        <span className="card-source">{article.source}</span>
        <span className="card-cat" style={{ '--c': category.color } as React.CSSProperties}>
          {category.label}
        </span>
        {level !== null && level >= CRITICAL_SEVERITY ? (
          <span className="sev" data-level={level}>
            {SEVERITY_LABEL[level]}
          </span>
        ) : null}
        {watched.length > 0 ? <span className="card-watch">İzleniyor: {watched.join(', ')}</span> : null}
        <time dateTime={article.pubDate} title={formatFull(article.pubDate)}>
          {formatRelativeTime(article.pubDate, now)}
        </time>
      </p>

      <h3 className="card-title" lang="en">
        {safeHref ? (
          <a href={safeHref} target="_blank" rel="noopener noreferrer">
            {mark(article.title)}
          </a>
        ) : (
          mark(article.title)
        )}
      </h3>

      {/* Written by a model from the source text, and it can be wrong: say so. */}
      {summary ? (
        <p className="card-summary">
          {mark(summary)} <span className="card-by">Makine özeti</span>
        </p>
      ) : null}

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
