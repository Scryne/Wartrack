import RssParser from 'rss-parser';
import db from '../db';
import { describePlace, extractGeoFromText } from '../lib/geoExtract';
import { computeReliability } from './reliability.service';
import { validateTurkishOutput } from '../lib/languageGuard';
import { toIsoOrNull } from '../lib/time';
import { dropByline, htmlToText } from '../lib/htmlText';
import { foldTurkish } from '../lib/fold';
import { detectSeverity } from '../lib/severity';
import { validateUrlShape } from '../lib/ssrfGuard';
import { CONNECT_TIMEOUT_MS, safeFetch } from '../lib/safeFetch';
import { THEATRE_SQL, THEATRE_THRESHOLD } from './relevance.service';
import { corroborationByArticle } from './corroboration.service';

export interface RssSource {
  name: string;
  url: string;
  category: string;
  fallbackUrls?: string[];
  userAgent?: string;
}

export const RSS_SOURCES: RssSource[] = [
  // Replaced Reuters World: feeds.reuters.com no longer resolves (domain
  // retired) and the reutersagency.com fallback 404s. Reuters moved to the
  // licensed Reuters Connect product; no free public RSS remains.
  { name: 'CBS News World', url: 'https://www.cbsnews.com/latest/rss/world', category: 'haber' },
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', category: 'haber' },
  { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', category: 'haber' },
  // Replaced AP News: apnews.com/index.rss (their own autodiscovery target)
  // returns 401 "Invalid client credentials", the rsshub proxy sits behind a
  // Cloudflare challenge, and the Feedburner fallback 404s.
  { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', category: 'haber' },
  { name: 'Guardian World', url: 'https://www.theguardian.com/world/rss', category: 'haber' },
  { name: 'France24 EN', url: 'https://www.france24.com/en/rss', category: 'haber' },
  { name: 'DW World', url: 'https://rss.dw.com/rdf/rss-en-world', category: 'haber' },
  // Replaced Times of Israel: the whole domain sits behind a Cloudflare managed
  // JS challenge (cf-mitigated: challenge), homepage included. No HTTP client
  // can pass it without a headless browser, and UA rotation makes no difference.
  {
    name: 'Ynetnews',
    url: 'https://www.ynetnews.com/Integration/StoryRss3082.xml',
    category: 'bölge'
  },
  { name: 'Jerusalem Post', url: 'https://www.jpost.com/rss/rssfeedsfrontpage.aspx', category: 'bölge' },
  // /en/rss returns the site's HTML app shell with 200 OK, which the parser
  // then choked on. /en/feed is the actual RSS endpoint.
  { name: "Iran Int'l", url: 'https://www.iranintl.com/en/feed', category: 'bölge' },
  { name: 'Middle East Eye', url: 'https://www.middleeasteye.net/rss', category: 'bölge' },
  // haaretz-main-feed.xml now 404s (empty body from their edge).
  { name: 'Haaretz EN', url: 'https://www.haaretz.com/srv/all-headlines-rss', category: 'bölge' },
  { name: 'Defense One', url: 'https://www.defenseone.com/rss/all/', category: 'savunma' },
  { name: 'War on the Rocks', url: 'https://warontherocks.com/feed/', category: 'analiz' },
  {
    // /rss.xml is 403 at the edge on both hosts (path-specific: the homepage
    // returns 200 with identical headers). Bare /feed/ redirects to the
    // homepage; the query parameter is what yields the real WordPress feed.
    name: 'ISW',
    url: 'https://understandingwar.org/feed/?post_type=post',
    category: 'analiz'
  }
];

export interface Article {
  id?: number;
  guid: string;
  title: string;
  description: string | null;
  link: string;
  pubDate: string | null;
  source: string;
  category: string;
  lat?: number | null;
  lng?: number | null;
  aiSummary?: string | null;
  createdAt?: string;
}

export type ArticleScope = 'all' | 'theatre';

export interface GetArticlesOpts {
  limit?: number;
  offset?: number;
  category?: string;
  search?: string;
  source?: string;
  /**
   * 'theatre' keeps only articles the gazetteer placed in the monitored region.
   * World feeds (Guardian, BBC, Al Jazeera) mix in domestic politics, tech and
   * culture; about half of a typical cycle has nothing to do with the theatre.
   * The gazetteer only knows regional places, so "has coordinates" is the
   * explainable test for "is about the region".
   */
  scope?: ArticleScope;
}

export interface SourceStats {
  name: string;
  url: string;
  category: string;
  articleCount: number;
  lastArticle: string | null;
  health: 'healthy' | 'degraded' | 'open';
  failCount: number;
  lastError: string | null;
}

export interface FetchResult {
  sourcesScanned: number;
  newArticles: number;
  insertedArticles: Article[];
  /** Sources that gave nothing, after the retry. */
  failedSources: string[];
}

const parser = new RssParser({
  timeout: 15_000,
  maxRedirects: 4,
  customFields: {
    item: [['media:content', 'mediaContent'], ['content:encoded', 'contentEncoded']]
  }
});

/**
 * This reader says what it is. It used to retry a refusal as desktop Chrome;
 * a publisher that turns away feed readers has answered, and pretending to be
 * a browser is not a retry.
 */
const USER_AGENT = 'Wartracker/3.0 (RSS reader; +https://github.com/Scryne/Wartrack)';

/** A bad connection may recover within a second; a refusal or a 404 does not. */
class PermanentFeedError extends Error {}

const sourceHealth = new Map<string, { failCount: number; openUntil: number; lastError: string | null }>();
const feedMetrics = {
  feed_fetch_403_total: 0,
  feed_parse_error_total: 0,
  source_circuit_open_total: 0,
  // Real attempt/success counters. feed_success_rate previously reported the
  // share of sources whose circuit breaker was closed, which reads 100% while
  // a source fails every fetch (the breaker only opens after 3 in a row).
  feed_fetch_attempt_total: 0,
  feed_fetch_success_total: 0
};

function getSourceState(sourceName: string) {
  const current = sourceHealth.get(sourceName);
  if (current) return current;
  const initial = { failCount: 0, openUntil: 0, lastError: null };
  sourceHealth.set(sourceName, initial);
  return initial;
}


const insertManyArticles = db.transaction((articles: Article[]) => {
  const insertArticleStmt = db.prepare(`
    INSERT OR IGNORE INTO articles (guid, title, description, link, pubDate, source, category, lat, lng)
    VALUES (@guid, @title, @description, @link, @pubDate, @source, @category, @lat, @lng)
  `);

  const getArticleByGuidStmt = db.prepare(`
    SELECT id, guid, title, description, link, pubDate, source, category, lat, lng, aiSummary, createdAt
    FROM articles WHERE guid = ?
  `);

  const insertedRows: Article[] = [];
  for (const article of articles) {
    const result = insertArticleStmt.run(article);
    if (result.changes > 0) {
      const inserted = getArticleByGuidStmt.get(article.guid) as Article | undefined;
      if (inserted) insertedRows.push(inserted);
    }
  }
  return insertedRows;
});

/** How long an article is kept, counted from publication. */
export const RETENTION_DAYS = 7;

function retentionCutoff(): string {
  return new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString();
}

// By publication, matching what saveArticles refuses to take in. Counting from
// ingestion deleted a slow feed's old posts and read them back as new a cycle
// later, with a second event each. Saved articles stay until they are unsaved.
const cleanupStmt = db.prepare(`
  DELETE FROM articles
  WHERE COALESCE(pubDate, createdAt) < ?
    AND NOT EXISTS (SELECT 1 FROM bookmarks b WHERE b.articleId = articles.id)
`);
const countBySourceStmt = db.prepare(`
  SELECT source, COUNT(*) as cnt, MAX(pubDate) as lastPub
  FROM articles
  GROUP BY source
`);

async function fetchSingleSource(source: RssSource): Promise<Article[]> {
  const state = getSourceState(source.name);
  if (state.openUntil > Date.now()) {
    feedMetrics.source_circuit_open_total += 1;
    throw new Error(`Circuit open: ${source.name}`);
  }

  feedMetrics.feed_fetch_attempt_total += 1;
  const feed = await fetchWithFallback(source);
  feedMetrics.feed_fetch_success_total += 1;
  const items = feed.items.slice(0, 50);

  state.failCount = 0;
  state.openUntil = 0;
  state.lastError = null;

  return items.map((item) => {
    const guid = item.guid || item.link || `${source.name}-${item.pubDate}-${item.title?.slice(0, 20)}`;
    // toIsoOrNull, not new Date(x).toISOString(): an unparseable feed date
    // makes toISOString() throw RangeError, which rejects the whole source.
    //
    // Clamped to now: Jerusalem Post labels Israeli local time as "GMT", so its
    // items arrived up to three hours in the future and, sorted by pubDate,
    // pinned themselves to the top of the feed until the clock caught up.
    const nowIso = new Date().toISOString();
    const parsedPubDate = toIsoOrNull(item.isoDate) ?? toIsoOrNull(item.pubDate) ?? nowIso;
    const pubDate = parsedPubDate < nowIso ? parsedPubDate : nowIso;
    const title = htmlToText(item.title ?? '', 300) || '(başlıksız)';
    const description = dropByline(htmlToText(item.contentSnippet || item.content || ''), title);
    const coords = extractGeoFromText(title, description);

    return {
      guid,
      title,
      description,
      link: item.link ?? '',
      pubDate,
      source: source.name,
      category: source.category,
      lat: coords?.[0] ?? null,
      lng: coords?.[1] ?? null
    };
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Per-request deadline.
 *
 * The RssParser above is constructed with `timeout: 15_000`, but that only
 * applies to parser.parseURL(), which this code does not use — it fetches the
 * body itself and calls parseString(). So these requests had no deadline at
 * all: a publisher that accepts the connection and then stalls would hold a
 * fetch open indefinitely. fetchAllFeeds() runs all sources through
 * Promise.allSettled, so one hung source pins the whole ingestion cycle, and
 * runRssCycle's `rssJobRunning` guard then blocks every later cron tick.
 *
 * Kept above safeFetch's CONNECT_TIMEOUT_MS so a slow resolver fails as a
 * connect timeout with a clear cause, and a connected feed still has time to
 * send its body.
 */
const FEED_FETCH_TIMEOUT_MS = CONNECT_TIMEOUT_MS + 15_000;

/** A feed is text; anything this large is a misconfiguration or an attack. */
const MAX_FEED_BYTES = 5 * 1024 * 1024;

/**
 * The charset the server or the XML declaration names; UTF-8 otherwise. Reading
 * every body as UTF-8 turned the accents of an ISO-8859-1 feed into "�".
 */
export function decodeFeedBody(body: Uint8Array, contentType: string | null): string {
  const head = Buffer.from(body.subarray(0, 200)).toString('latin1');
  const charset = contentType?.match(/charset=["']?([\w-]+)/i)?.[1] ?? head.match(/encoding=["']([\w-]+)["']/i)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder().decode(body);
  }
}

async function fetchFeedText(initialUrl: string, source: RssSource): Promise<string> {
  let currentUrl = initialUrl;
  let redirectCount = 0;
  const MAX_REDIRECTS = 4;

  while (true) {
    // Addresses are checked at connect time by safeFetch's guarded lookup;
    // this rejects what is unsafe before any DNS query is made.
    const safeCheck = validateUrlShape(currentUrl);
    if (!safeCheck.valid) {
      throw new Error(`SSRF Blocked: URL for ${source.name} is unsafe (${safeCheck.reason})`);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FEED_FETCH_TIMEOUT_MS);

    try {
      const response = await safeFetch(currentUrl, {
        headers: {
          'User-Agent': source.userAgent ?? USER_AGENT,
          Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, text/html;q=0.5',
          'Accept-Language': 'en-US,en;q=0.8,tr;q=0.6',
          'Cache-Control': 'no-cache'
        },
        signal: controller.signal,
        redirect: 'manual'
      });

      // Handle redirects manually to prevent SSRF bypass via 3xx redirect to private/metadata IPs
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        redirectCount++;
        if (redirectCount > MAX_REDIRECTS) {
          throw new Error(`Too many redirects (max ${MAX_REDIRECTS}) for ${source.name}`);
        }
        const locationHeader = response.headers.get('location');
        if (!locationHeader) {
          throw new Error(`Redirect ${response.status} missing Location header for ${source.name}`);
        }
        currentUrl = new URL(locationHeader, currentUrl).toString();
        continue;
      }

      if (response.status === 403) {
        feedMetrics.feed_fetch_403_total += 1;
        throw new PermanentFeedError(`HTTP 403 for ${source.name}`);
      }
      if (!response.ok) {
        const message = `HTTP ${response.status} for ${source.name}`;
        const retryable = response.status >= 500 || response.status === 408;
        throw retryable ? new Error(message) : new PermanentFeedError(message);
      }

      // Checked before reading the body: a declared length lets us refuse without
      // buffering. The post-read check below covers a response that omits it or
      // lies, since the source is third-party either way.
      const declaredLength = Number(response.headers.get('content-length') ?? NaN);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_FEED_BYTES) {
        throw new Error(`Feed too large for ${source.name}: ${declaredLength} bytes`);
      }

      // Counted while it arrives: text() would buffer an endless body first and
      // measure it afterwards.
      const chunks: Uint8Array[] = [];
      let received = 0;
      for await (const chunk of (response.body ?? []) as AsyncIterable<Uint8Array>) {
        received += chunk.byteLength;
        if (received > MAX_FEED_BYTES) throw new Error(`Feed too large for ${source.name}: over ${MAX_FEED_BYTES} bytes`);
        chunks.push(chunk);
      }
      return decodeFeedBody(Buffer.concat(chunks), response.headers.get('content-type'));
    } finally {
      clearTimeout(timeout);
    }
  }
}

function isBlockedHtml(text: string): boolean {
  const sample = text.slice(0, 900).toLowerCase();
  if (!sample.includes('<html')) return false;
  return sample.includes('forbidden') || sample.includes('access denied') || sample.includes('cloudflare');
}

/**
 * True when a 200 response body is an HTML page rather than a feed.
 *
 * Publishers routinely serve their SPA shell, a soft-404, or a bot-challenge
 * page with a 200 status. Handing that to the XML parser produced misleading
 * errors ("Attribute without value", "Unencoded <") that read like a broken
 * feed rather than a wrong URL. Detecting it here yields a clear message and,
 * more usefully, lets fetchWithFallback move on to the next candidate URL.
 *
 * Prefix-matched rather than content-type sniffed: content-type is unreliable
 * (some working feeds are served as text/html), whereas a valid RSS/Atom
 * document never begins with an HTML doctype or <html> root.
 */
export function isHtmlPayload(text: string): boolean {
  // \uFEFF, not a literal BOM character. The literal form is invisible in
  // every editor and diff, so any tool that strips or normalises it would
  // silently turn this into `replace(/^/, '')` — a no-op — and BOM-prefixed
  // feeds would start being misread as non-feed payloads.
  const head = text.replace(/^\uFEFF/, '').trimStart().slice(0, 200).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}

async function parseFeed(payload: string) {
  try {
    return await parser.parseString(payload);
  } catch (error) {
    feedMetrics.feed_parse_error_total += 1;
    throw error;
  }
}

async function fetchWithFallback(source: RssSource) {
  const urls = [source.url, ...(source.fallbackUrls ?? [])];
  const ATTEMPTS_PER_URL = 2;
  const totalTries = urls.length * ATTEMPTS_PER_URL;
  let tries = 0;
  let lastError: unknown;

  for (const url of urls) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_URL; attempt++) {
      tries++;
      try {
        const payload = await fetchFeedText(url, source);
        if (isBlockedHtml(payload)) throw new Error(`Blocked payload for ${source.name}`);
        if (isHtmlPayload(payload)) {
          throw new Error(`Non-feed HTML payload for ${source.name} at ${url}`);
        }
        // Awaited: returned bare, a parse failure left this try block and skipped
        // the retry, the fallback URL and the source's health record.
        return await parseFeed(payload);
      } catch (error) {
        lastError = error;
        if (error instanceof PermanentFeedError) {
          tries += ATTEMPTS_PER_URL - attempt - 1;
          break;
        }
        // No backoff after the final try: there is nothing left to back off
        // for, and the delay was charged to every caller of a dead source.
        if (tries < totalTries) {
          await sleep(500 + Math.floor(Math.random() * 700));
        }
      }
    }
  }

  const state = getSourceState(source.name);
  state.failCount += 1;
  state.lastError = lastError instanceof Error ? lastError.message : String(lastError);
  if (state.failCount >= 3) {
    state.openUntil = Date.now() + 10 * 60_000;
  }

  throw new Error(state.lastError, { cause: lastError });
}

export async function fetchAllFeeds(): Promise<FetchResult> {
  const firstPass = await Promise.allSettled(RSS_SOURCES.map((src) => fetchSingleSource(src)));

  const allArticles: Article[] = [];
  const failedSources: RssSource[] = [];
  const stillFailed: string[] = [];

  firstPass.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      allArticles.push(...result.value);
    } else {
      console.warn(`[RSS] ${RSS_SOURCES[i].name} source failed: ${String(result.reason)}`);
      failedSources.push(RSS_SOURCES[i]);
    }
  });

  if (failedSources.length > 0) {
    await new Promise((r) => setTimeout(r, 1_000));
    const retryPass = await Promise.allSettled(failedSources.map((src) => fetchSingleSource(src)));
    retryPass.forEach((result, i) => {
      if (result.status === 'fulfilled') allArticles.push(...result.value);
      else stillFailed.push(failedSources[i].name);
    });
  }

  const insertedRows = saveArticles(allArticles);
  return {
    sourcesScanned: RSS_SOURCES.length,
    newArticles: insertedRows.length,
    insertedArticles: insertedRows,
    failedSources: stillFailed
  };
}

export function saveArticles(articles: Article[]): Article[] {
  // Coordinates are stored exactly as the gazetteer resolved them. The former
  // resolveConflict() pass randomised any coordinate within 0.3° of an existing
  // one, compounding geoExtract's jitter to ~150km of drift, and polluted its
  // own conflict set with articles that INSERT OR IGNORE then discarded.
  //
  // Anything older than the retention window would be deleted by the cleanup
  // below in the same call.
  const cutoff = retentionCutoff();
  const insertedRows = insertManyArticles(articles.filter((a) => !a.pubDate || a.pubDate >= cutoff));
  cleanupStmt.run(cutoff);
  return insertedRows;
}

const ARTICLE_COLUMNS = 'id, guid, title, description, link, pubDate, source, category, aiSummary, lat, lng, theatreScore, createdAt';

type ArticleRow = Article & { theatreScore: number | null };

/** What every client sees of an article, over HTTP and over the socket alike. */
function presentArticle(row: ArticleRow, corroboration: Map<number, number>) {
  const { theatreScore, ...article } = row;
  const corroborationCount = corroboration.get(row.id as number) ?? 1;
  const inTheatre = row.lat != null && row.lng != null && (theatreScore === null || theatreScore >= THEATRE_THRESHOLD);
  return {
    ...article,
    aiSummary: row.aiSummary && validateTurkishOutput(row.aiSummary).valid ? row.aiSummary : undefined,
    inTheatre,
    ...describePlace(row),
    // The same reading the event log uses. The client kept its own list of
    // words and marked "ceasefire" critical because it contains "fire".
    severity: inTheatre ? detectSeverity(row.title, row.description) : null,
    corroborationCount,
    ...computeReliability({ source: row.source, title: row.title, description: row.description, pubDate: row.pubDate, corroborationCount })
  };
}

export type PresentedArticle = ReturnType<typeof presentArticle>;

export function presentArticles(rows: unknown[]): PresentedArticle[] {
  const corroboration = corroborationByArticle();
  return (rows as ArticleRow[]).map((row) => presentArticle(row, corroboration));
}

/** Articles by id, in the given order; unknown ids are skipped. */
export function getArticlesByIds(ids: number[]): PresentedArticle[] {
  if (ids.length === 0) return [];
  const byId = db.prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE id = ?`);
  return presentArticles(ids.map((id) => byId.get(id)).filter((row) => row !== undefined));
}

export function getBookmarkedArticles(): PresentedArticle[] {
  return presentArticles(
    db
      .prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE id IN (SELECT articleId FROM bookmarks) ORDER BY pubDate DESC, id DESC`)
      .all()
  );
}

/** Newest theatre stories, for the map. */
export function getMapArticles(limit: number): PresentedArticle[] {
  return presentArticles(
    db.prepare(`SELECT ${ARTICLE_COLUMNS} FROM articles WHERE ${THEATRE_SQL} ORDER BY pubDate DESC, id DESC LIMIT ?`).all(limit)
  );
}

/** Escape the characters LIKE treats as wildcards, for use with ESCAPE '\'. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function getArticles(opts: GetArticlesOpts = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);

  const conditions: string[] = [];
  const params: Record<string, unknown> = {};

  if (opts.category) {
    conditions.push('category = @category');
    params.category = opts.category;
  }
  if (opts.source) {
    conditions.push('source = @source');
    params.source = opts.source;
  }
  if (opts.scope === 'theatre') {
    conditions.push(THEATRE_SQL);
  }
  if (opts.search) {
    // Escape LIKE's own wildcards. Without this, searching for "100%" matched
    // every article (the trailing % is a wildcard), and "_" matched any single
    // character — a search that silently answers a different question.
    //
    // fold_tr on both sides, so "iran" finds "İran": SQLite's LIKE only folds
    // ASCII. The source name and the Turkish summary are part of what the
    // reader sees, so they are searched too.
    conditions.push(
      "(fold_tr(title) LIKE @search ESCAPE '\\' OR fold_tr(description) LIKE @search ESCAPE '\\' OR fold_tr(aiSummary) LIKE @search ESCAPE '\\' OR fold_tr(source) LIKE @search ESCAPE '\\')"
    );
    params.search = `%${escapeLikePattern(foldTurkish(opts.search))}%`;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT ${ARTICLE_COLUMNS}
       FROM articles ${where}
       ORDER BY pubDate DESC, id DESC
       LIMIT @limit OFFSET @offset`
    )
    .all({ ...params, limit, offset });

  const totalRow = db.prepare(`SELECT COUNT(*) as total FROM articles ${where}`).get(params) as { total: number };

  return {
    data: presentArticles(rows),
    total: totalRow.total,
    limit,
    offset
  };
}

export function getSourceStats(): SourceStats[] {
  const rows = countBySourceStmt.all() as { source: string; cnt: number; lastPub: string | null }[];
  const statsMap = new Map(rows.map((r) => [r.source, { count: r.cnt, lastPub: r.lastPub }]));

  return RSS_SOURCES.map((src) => {
    const stat = statsMap.get(src.name);
    const health = getSourceState(src.name);
    const healthLabel: SourceStats['health'] = health.openUntil > Date.now() ? 'open' : health.failCount > 0 ? 'degraded' : 'healthy';
    return {
      name: src.name,
      url: src.url,
      category: src.category,
      articleCount: stat?.count ?? 0,
      lastArticle: stat?.lastPub ?? null,
      health: healthLabel,
      failCount: health.failCount,
      lastError: health.lastError
    };
  });
}

export function getFeedMetrics() {
  const total = RSS_SOURCES.length;
  const circuitClosed = RSS_SOURCES.filter(
    (src) => getSourceState(src.name).openUntil <= Date.now()
  ).length;

  const attempts = feedMetrics.feed_fetch_attempt_total;

  return {
    ...feedMetrics,
    // What the old feed_success_rate actually measured, named honestly.
    feed_circuit_closed_rate: Number(((circuitClosed / total) * 100).toFixed(2)),
    // What it claimed to measure.
    feed_success_rate:
      attempts === 0
        ? 100
        : Number(((feedMetrics.feed_fetch_success_total / attempts) * 100).toFixed(2))
  };
}
