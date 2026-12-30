import L from 'leaflet';
import { newsCategory, pinCategory, pinSymbol } from '../../data/categories';
import { toSafeHref } from '../../lib/safeUrl';
import { CRITICAL_SEVERITY, SEVERITY_LABEL, toLevel } from '../../lib/threat';
import { formatFull, formatMoment, formatRelativeTime } from '../../lib/time';
import type { Corroboration } from '../../stores/useEventStore';
import type { Event, NewsPin, Pin } from '../../types';

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Validate scheme AND escape for HTML-attribute interpolation.
 *
 * Scheme validation alone is not enough: the value is interpolated into a
 * single-quoted href, so an RSS `link` containing an apostrophe could close
 * the attribute and inject another (e.g. `https://x.test/a'onmouseover='...`).
 * Feed content is third-party, so this is attacker-reachable.
 *
 * The scheme half is delegated to toSafeHref so this and FeedCard's React
 * `href` cannot drift apart; only the escaping is specific to the string
 * interpolation Leaflet popups require.
 */
export function toSafeUrl(url: string): string {
  return escapeHtml(toSafeHref(url) ?? '#');
}

export function makeShapeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Points that the gazetteer resolves to the same place share one marker. */
export function pointKey(point: { lat: number; lng: number }): string {
  return `${point.lat.toFixed(3)},${point.lng.toFixed(3)}`;
}

export function groupByPoint<T extends { lat: number; lng: number }>(items: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = pointKey(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** Marks closer than this on screen cover each other. */
const MERGE_PX = 32;

export interface Cluster<T> {
  lat: number;
  lng: number;
  items: T[];
  /** Every distinct place inside; more than one means zooming in splits it. */
  points: Map<string, L.LatLng>;
}

/**
 * Groups by place, then folds places that would overlap at this zoom into the
 * busiest one nearby. Israel, Gaza and southern Lebanon are a thumb's width
 * apart on the regional view: nine stacked circles there read as none.
 */
export function cluster<T extends { lat: number; lng: number }>(items: T[], project: (at: L.LatLng) => L.Point): Cluster<T>[] {
  const places = [...groupByPoint(items)].sort((a, b) => b[1].length - a[1].length);
  const clusters: Array<Cluster<T> & { at: L.Point }> = [];
  for (const [key, group] of places) {
    const latlng = L.latLng(group[0].lat, group[0].lng);
    const at = project(latlng);
    const near = clusters.find((c) => c.at.distanceTo(at) < MERGE_PX);
    if (near) {
      near.items.push(...group);
      near.points.set(key, latlng);
    } else clusters.push({ lat: latlng.lat, lng: latlng.lng, items: [...group], points: new Map([[key, latlng]]), at });
  }
  return clusters;
}

/** WCAG 2.5.8: the mark stays small, the clickable area does not. */
const HIT = 28;

function icon(html: string, size = HIT): L.DivIcon {
  return L.divIcon({ html, className: 'mk', iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] });
}

export interface NewsMark {
  critical: boolean;
  watched: boolean;
  saved: boolean;
}

/** A filled dot is news; its colour is the desk, its ring is why to look. */
export function newsIcon(group: NewsPin[], mark: NewsMark): L.DivIcon {
  const state = [mark.critical && 'is-critical', mark.watched && 'is-watched', mark.saved && 'is-saved'].filter(Boolean).join(' ');
  if (group.length === 1) {
    return icon(`<span class="mk-dot ${state}" style="--c:${newsCategory(group[0].category).color}"></span>`);
  }
  // Area grows with the count, so forty stories do not look like two.
  const size = Math.round(Math.min(44, 20 + Math.sqrt(group.length) * 4));
  return icon(`<span class="mk-count ${state}" style="--s:${size}px">${group.length}</span>`, Math.max(size, HIT));
}

/** Events from a marked stretch of time: a square, sized by severity. */
export function eventIcon(group: Event[], selected: boolean): L.DivIcon {
  const level = Math.max(...group.map((e) => toLevel(e.severity)));
  return icon(`<span class="mk-event${selected ? ' is-selected' : ''}" data-level="${level}">${group.length > 1 ? group.length : ''}</span>`);
}

/** The operator's own mark: a flag with the symbol of its type, or how many stand there. */
export function pinIcon(group: Pin[]): L.DivIcon {
  return L.divIcon({ html: `<span class="mk-flag">${group.length > 1 ? group.length : pinSymbol(group[0].category)}</span>`, className: 'mk', iconSize: [28, 34], iconAnchor: [14, 33], popupAnchor: [0, -28] });
}

export function siteIcon(country: string): L.DivIcon {
  return icon(`<span class="mk-site" data-country="${escapeHtml(country)}"></span>`);
}

function meta(source: string, when: string, severity?: number | null): string {
  const level = severity ? toLevel(severity) : 1;
  const chip = level >= CRITICAL_SEVERITY ? `<span class='sev' data-level='${level}'>${SEVERITY_LABEL[level]}</span>` : '';
  return `<p class='pop-meta'><span class='pop-source'>${escapeHtml(source)}</span>${chip}<time title='${escapeHtml(formatFull(when) ?? '')}'>${formatRelativeTime(when)}</time></p>`;
}

function headline(title: string, link: string | null | undefined): string {
  const safeLink = link ? toSafeUrl(link) : '#';
  return safeLink === '#'
    ? `<p class='pop-title'>${escapeHtml(title)}</p>`
    : `<a class='pop-title' href='${safeLink}' target='_blank' rel='noopener noreferrer'>${escapeHtml(title)}</a>`;
}

const LISTED = 8;

export function newsPopup(group: NewsPin[]): string {
  if (group.length === 1) {
    const [pin] = group;
    const reliability =
      typeof pin.reliabilityScore === 'number' && !pin.insufficientData ? `Güvenilirlik %${pin.reliabilityScore}` : 'Güvenilirlik için veri yetersiz';
    return `${meta(pin.source, pin.pubDate, pin.severity)}${headline(pin.title, pin.link)}${
      pin.aiSummary ? `<p class='pop-text'>${escapeHtml(pin.aiSummary)} <span class='card-by'>Makine özeti</span></p>` : ''
    }<p class='pop-foot'>${reliability}${(pin.corroborationCount ?? 1) > 1 ? ` · ${pin.corroborationCount} bağımsız kaynak` : ''}</p>`;
  }
  const sorted = [...group].sort((a, b) => b.pubDate.localeCompare(a.pubDate));
  const rest = sorted.length - LISTED;
  return `<p class='pop-count'>Bu noktada ${group.length} haber</p><ul class='pop-list'>${sorted
    .slice(0, LISTED)
    .map((pin) => `<li>${meta(pin.source, pin.pubDate, pin.severity)}${headline(pin.title, pin.link)}</li>`)
    .join('')}</ul>${rest > 0 ? `<p class='pop-foot'>ve ${rest} haber daha, tamamı haber listesinde</p>` : ''}`;
}

export function eventPopup(group: Event[], corroboration: Map<number, Corroboration>): string {
  const sorted = [...group].sort((a, b) => Number(b.severity) - Number(a.severity) || b.createdAt.localeCompare(a.createdAt));
  const rows = sorted.slice(0, LISTED).map((event) => {
    const level = toLevel(event.severity);
    const sources = corroboration.get(event.id)?.independentSourceCount ?? 1;
    return `<li><p class='pop-meta'><span class='sev' data-level='${level}'>${SEVERITY_LABEL[level]}</span><span class='pop-source'>${escapeHtml(
      event.source ?? ''
    )}</span><time>${formatMoment(event.createdAt)}</time></p>${headline(event.title, event.link)}${
      sources > 1 ? `<p class='pop-foot'>${sources} bağımsız kaynak doğruluyor</p>` : ''
    }</li>`;
  });
  const rest = sorted.length - LISTED;
  return `${group.length > 1 ? `<p class='pop-count'>Bu noktada ${group.length} olay</p>` : ''}<ul class='pop-list'>${rows.join('')}</ul>${
    rest > 0 ? `<p class='pop-foot'>ve ${rest} olay daha, tamamı olay listesinde</p>` : ''
  }`;
}

/** The buttons are wired up by the caller through data-pin; the pin itself never becomes markup. */
export function pinPopup(group: Pin[]): string {
  const rows = group.map(
    (pin) => `<li><p class='pop-meta'><span class='pop-source'>${escapeHtml(pinCategory(pin.category).label)}</span>elle konan işaret</p>
    <p class='pop-title'>${escapeHtml(pin.title)}</p>
    ${pin.description ? `<p class='pop-text'>${escapeHtml(pin.description)}</p>` : ''}
    <p class='pop-actions'><button type='button' data-act='edit' data-pin='${Number(pin.id)}' class='btn btn-sm'>Düzenle</button><button type='button' data-act='delete' data-pin='${Number(pin.id)}' class='btn btn-sm btn-danger'>Sil</button></p></li>`
  );
  return `${group.length > 1 ? `<p class='pop-count'>Bu noktada ${group.length} işaret</p>` : ''}<ul class='pop-list'>${rows.join('')}</ul>`;
}
