import L from 'leaflet';
import { pinCategory, pinSymbol } from '../../data/categories';
import { pointKey } from '../../lib/places';
import { toSafeHref } from '../../lib/safeUrl';
import type { Pin } from '../../types';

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

/** The operator's own mark: a flag with the symbol of its type, or how many stand there. */
export function pinIcon(group: Pin[]): L.DivIcon {
  return L.divIcon({ html: `<i class="mk-pole"></i><span class="mk-flag">${group.length > 1 ? group.length : pinSymbol(group[0].category)}</span>`, className: 'mk', iconSize: [28, 34], iconAnchor: [14, 33], popupAnchor: [0, -28] });
}

export function siteIcon(country: string): L.DivIcon {
  return icon(`<span class="mk-site" data-country="${escapeHtml(country)}"></span>`);
}

/** A note may cite where it was seen; the address becomes a link, checked and escaped. */
export function noteMarkup(text: string): string {
  return text
    .split(/(https?:\/\/\S+)/)
    .map((part, i) => (i % 2 ? `<a href='${toSafeUrl(part)}' target='_blank' rel='noopener noreferrer'>${escapeHtml(part)}</a>` : escapeHtml(part)))
    .join('');
}

/** The buttons are wired up by the caller through data-pin; the pin itself never becomes markup. */
export function pinPopup(group: Pin[]): string {
  const rows = group.map(
    (pin) => `<li><p class='pop-meta'><span class='pop-source'>${escapeHtml(pinCategory(pin.category).label)}</span>elle konan işaret</p>
    <p class='pop-title'>${escapeHtml(pin.title)}</p>
    ${pin.description ? `<p class='pop-text'>${noteMarkup(pin.description)}</p>` : ''}
    <p class='pop-actions'><button type='button' data-act='edit' data-pin='${Number(pin.id)}' class='btn btn-sm'>Düzenle</button><button type='button' data-act='delete' data-pin='${Number(pin.id)}' class='btn btn-sm btn-danger'>Sil</button></p></li>`
  );
  return `${group.length > 1 ? `<p class='pop-count'>Bu noktada ${group.length} işaret</p>` : ''}<ul class='pop-list'>${rows.join('')}</ul>`;
}
