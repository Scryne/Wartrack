import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, RefreshCw, Search, X } from 'lucide-react';
import FeedCard from '../components/FeedCard';
import SummaryTicker from '../components/SummaryTicker';
import { useNow } from '../hooks/useNow';
import { useBookmarkStore } from '../stores/useBookmarkStore';
import { useLastLook } from '../lib/lastLook';
import { formatMoment, parseTimestamp } from '../lib/time';
import { matchedKeywords, watchedFirst } from '../lib/watch';
import { passesFilters, useFeedStore, type FeedTab } from '../stores/useFeedStore';
import { useWatchlistStore } from '../stores/useWatchlistStore';

const TABS: Array<{ id: FeedTab; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'haber', label: 'Haber' },
  { id: 'bölge', label: 'Bölge' },
  { id: 'savunma', label: 'Savunma' },
  { id: 'analiz', label: 'Analiz' },
  { id: 'bookmarks', label: 'Kayıtlı' }
];

const SEARCH_DELAY_MS = 350;

interface Empty {
  title: string;
  body: string;
  action?: { label: string; run: () => void };
}

function FeedPanel() {
  const now = useNow();
  const {
    articles, incoming, loading, error, activeTab, searchQuery, selectedSource, total, refreshing, hasMore, theatreOnly,
    fetchArticles, setTab, setSearch, setSource, setTheatreOnly, setAtTop, showIncoming, refresh, loadMore
  } = useFeedStore();
  const saved = useBookmarkStore();
  const keywords = useWatchlistStore((s) => s.keywords);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState(searchQuery);
  const showingSaved = activeTab === 'bookmarks';

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, setSearch]);

  // The palette can set the search too.
  useEffect(() => setQuery((q) => (q.trim() === searchQuery ? q : searchQuery)), [searchQuery]);

  // A new tab or query starts at its first row.
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
    setAtTop(true);
  }, [activeTab, searchQuery, theatreOnly, selectedSource, setAtTop]);

  const list = useMemo(() => {
    if (showingSaved) return saved.articles.filter((a) => passesFilters(a, { activeTab, searchQuery, selectedSource: null, theatreOnly: false }));
    return watchedFirst(articles, keywords);
  }, [showingSaved, saved.articles, activeTab, searchQuery, articles, keywords]);

  // The line falls between what arrived since the last visit and what was there.
  // Watched stories are lifted to the top, so they do not count as its place.
  const lastLook = useLastLook((s) => s.at);
  const look = useMemo(() => {
    if (lastLook === null || showingSaved) return null;
    const fresh = list.filter((a) => parseTimestamp(a.pubDate) > lastLook).length;
    const at = list.findIndex((a) => parseTimestamp(a.pubDate) <= lastLook && matchedKeywords(a, keywords).length === 0);
    return fresh > 0 && at > 0 ? { at, fresh } : null;
  }, [list, lastLook, showingSaved, keywords]);

  const failed = showingSaved ? saved.failed : error !== null;
  const waiting = showingSaved ? !saved.loaded && !saved.failed : loading;
  const retry = showingSaved ? saved.fetchBookmarks : fetchArticles;

  let empty: Empty | null = null;
  if (!waiting && !failed && list.length === 0) {
    if (searchQuery) {
      empty = {
        title: `“${searchQuery}” geçen haber yok`,
        body: showingSaved ? 'Arama yalnız kaydettiğiniz haberlerde yapıldı.' : theatreOnly ? 'Arama yalnız bölge haberlerinde yapıldı.' : 'Başka bir sözcük deneyin.',
        action: theatreOnly && !showingSaved ? { label: 'Tüm haberlerde ara', run: () => setTheatreOnly(false) } : { label: 'Aramayı temizle', run: () => setQuery('') }
      };
    } else if (showingSaved) {
      empty = { title: 'Kayıtlı haber yok', body: 'Bir haberin altındaki yer imine basın, burada saklanır ve arşivden silinmez.' };
    } else if (theatreOnly || selectedSource) {
      empty = {
        title: 'Bu süzgeçle haber yok',
        body: selectedSource ? `${selectedSource} kaynağından eşleşen haber bulunmadı.` : 'Son 7 günde bu türde bölge haberi düşmedi.',
        action: {
          label: 'Süzgeçleri kaldır',
          run: () => {
            setSource(null);
            setTheatreOnly(false);
          }
        }
      };
    } else {
      empty = { title: 'Henüz haber yok', body: 'Kaynaklar okununca haberler buraya düşer. İlk tarama yarım dakika sürer.', action: { label: 'Şimdi tara', run: () => void refresh() } };
    }
  }

  return (
    <div className="desk-pane">
      <div className="pane-tools">
        <label className="search">
          <Search size={15} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Haberlerde ara</span>
          <input type="search" name="feed-search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Başlık, özet ya da kaynak ara" />
        </label>
        <button
          type="button"
          className="icon-btn"
          disabled={refreshing}
          aria-label={refreshing ? 'Kaynaklar taranıyor' : 'Kaynakları şimdi tara'}
          title="Kaynakları şimdi tara"
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} strokeWidth={1.75} className={refreshing ? 'spin' : undefined} />
        </button>
      </div>

      <div className="filters" role="group" aria-label="Haber türü">
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" className="filter" aria-pressed={activeTab === id} onClick={() => setTab(id)}>
            {label}
            {id === 'bookmarks' && saved.ids.size > 0 ? <span className="filter-n">{saved.ids.size}</span> : null}
          </button>
        ))}
      </div>

      <div className="pane-tools pane-sub">
        <p className="pane-count" role="status">
          {waiting && list.length === 0 ? 'Haberler okunuyor…' : error && list.length === 0 ? '' : showingSaved ? `${list.length} kayıtlı haber` : `${total.toLocaleString('tr-TR')} haber`}
        </p>
        {selectedSource && !showingSaved ? (
          <button type="button" className="chip" onClick={() => setSource(null)}>
            {selectedSource}
            <X size={13} strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">süzgecini kaldır</span>
          </button>
        ) : null}
        {!showingSaved ? (
          <label className="check">
            <input type="checkbox" role="switch" className="switch" checked={theatreOnly} onChange={(e) => setTheatreOnly(e.target.checked)} />
            Yalnız bölge
          </label>
        ) : null}
      </div>

      <div
        ref={listRef}
        className="pane-list"
        role="region"
        aria-label="Haberler"
        aria-busy={waiting}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtTop(el.scrollTop < 24);
          if (!showingSaved && !error && hasMore && !loading && el.scrollHeight - el.scrollTop - el.clientHeight < 600) void loadMore();
        }}
      >
        {incoming.length > 0 && !showingSaved ? (
          <button
            type="button"
            className="incoming"
            onClick={() => {
              showIncoming();
              listRef.current?.scrollTo({ top: 0 });
            }}
          >
            <ArrowUp size={14} strokeWidth={2.25} aria-hidden="true" />
            {incoming.length} yeni haber
          </button>
        ) : null}

        {failed && list.length === 0 ? (
          <div className="empty" role="alert">
            <p className="empty-title">Haberler alınamadı</p>
            <p className="empty-body">{error ?? 'Sunucuya ulaşılamadı. Çalıştığını kontrol edip tekrar deneyin.'}</p>
            <button type="button" className="btn btn-sm" onClick={() => void retry()}>
              Tekrar dene
            </button>
          </div>
        ) : null}

        {waiting && list.length === 0 ? [0, 1, 2, 3, 4].map((n) => <div key={n} className="skeleton skeleton-card" aria-hidden="true" />) : null}

        {empty ? (
          <div className="empty">
            <p className="empty-title">{empty.title}</p>
            <p className="empty-body">{empty.body}</p>
            {empty.action ? (
              <button type="button" className="btn btn-sm" onClick={empty.action.run}>
                {empty.action.label}
              </button>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'all' && !searchQuery && list.length > 0 ? <SummaryTicker expected={list.some((a) => Boolean(a.aiSummary))} /> : null}

        {list.map((article, i) => (
          <Fragment key={article.id}>
            {look?.at === i && lastLook !== null ? (
              <p className="look-line" role="separator">
                <span>
                  Son bakışınız {formatMoment(new Date(lastLook).toISOString(), now)}, üstte <b>{look.fresh} yeni haber</b>
                </span>
              </p>
            ) : null}
            <FeedCard article={article} query={searchQuery} now={now} />
          </Fragment>
        ))}

        {list.length > 0 && !showingSaved ? (
          <p className="pane-end">
            {error ? (
              <>
                Devamı alınamadı.{' '}
                <button type="button" className="link" onClick={() => void loadMore()}>
                  Tekrar dene
                </button>
              </>
            ) : loading ? (
              'Yükleniyor…'
            ) : hasMore ? (
              ''
            ) : (
              'Listenin sonu. Haberler 7 gün saklanır.'
            )}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default FeedPanel;
