import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useMap, useMapEvents } from 'react-leaflet';
import { NUCLEAR_SITES } from '../../data/nuclearSites';
import { SAM_SYSTEMS } from '../../data/samSystems';
import { confirmAction } from '../../lib/confirm';
import { reportFailure } from '../../lib/failure';
import { CRITICAL_SEVERITY } from '../../lib/threat';
import { parseTimestamp } from '../../lib/time';
import { showToast } from '../../lib/toast';
import { useBookmarkStore } from '../../stores/useBookmarkStore';
import { useEventStore } from '../../stores/useEventStore';
import { useLayerStore } from '../../stores/useLayerStore';
import { useMapStore } from '../../stores/useMapStore';
import { useWatchlistStore } from '../../stores/useWatchlistStore';
import type { Event, Pin } from '../../types';
import { cluster, escapeHtml, eventIcon, eventPopup, groupByPoint, newsIcon, newsPopup, pinIcon, pinPopup, pointKey, siteIcon, type Cluster } from './mapUtils';

/** Sized to the map it opens on, and panned clear of the controls around it. */
function popupOptions(map: L.Map): L.PopupOptions {
  const { x: width, y: height } = map.getSize();
  return {
    minWidth: Math.min(250, width - 110),
    maxWidth: Math.min(330, width - 110),
    maxHeight: Math.max(120, Math.min(330, height - 170)),
    autoPanPaddingTopLeft: [12, 60],
    autoPanPaddingBottomRight: [62, 12],
    className: 'pop'
  };
}

const FADED = 0.22;

/** A layer group that lives as long as the map does. */
function useLayerGroup(): L.LayerGroup {
  const map = useMap();
  const group = useMemo(() => L.layerGroup(), []);
  useEffect(() => {
    group.addTo(map);
    return () => {
      group.remove();
    };
  }, [map, group]);
  return group;
}

/** Which places each marker stands for; a merged one stands for several. */
const placesOf = new WeakMap<L.Layer, Map<string, L.LatLng>>();

function holds(layer: L.Layer, key: string): boolean {
  return placesOf.get(layer)?.has(key) ?? false;
}

function useZoom(): number {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return zoom;
}

/** One place opens its popup; several split apart by zooming to them. */
function clusterMarker<T>(map: L.Map, c: Cluster<T>, options: L.MarkerOptions, popup: () => string | HTMLElement): L.Marker {
  const marker = L.marker([c.lat, c.lng], options);
  placesOf.set(marker, c.points);
  if (c.points.size === 1) marker.bindPopup(popup, popupOptions(map));
  else {
    const bounds = L.latLngBounds([...c.points.values()]);
    marker.on('click', () => map.flyToBounds(bounds, { duration: 0.6, padding: [80, 80], maxZoom: 12 }));
  }
  return marker;
}

/** Brings a place into view, zooms until it stands alone, opens its popup. */
function reveal(map: L.Map, group: L.LayerGroup | L.Map, at: L.LatLng, minZoom: number): void {
  const key = pointKey(at);
  const find = () => {
    let found: L.Marker | undefined;
    group.eachLayer((layer) => {
      if (layer instanceof L.Marker && holds(layer, key)) found = layer;
    });
    return found;
  };
  const step = (zoom: number) => {
    const marker = find();
    const merged = marker && (placesOf.get(marker)?.size ?? 1) > 1;
    const wanted = Math.min(12, merged ? Math.max(zoom, map.getZoom() + 2) : zoom);
    const inView = map.getBounds().pad(-0.12).contains(at);
    if ((inView && map.getZoom() >= wanted) || map.getZoom() >= 12) {
      marker?.openPopup();
      return;
    }
    // Markers are redrawn by React after zoomend; look again once they are.
    map.once('moveend', () => setTimeout(() => step(map.getZoom()), 60));
    map.flyTo(at, wanted, { duration: 0.6 });
  };
  step(minZoom);
}

/**
 * Redrawing a layer throws its markers away, and with them the popup being
 * read. Remember which point was open and open it again in place.
 */
function redraw(group: L.LayerGroup, build: () => L.Marker[]): L.Marker[] {
  let openKey: string | null = null;
  group.eachLayer((layer) => {
    if (layer instanceof L.Marker && layer.isPopupOpen()) openKey = pointKey(layer.getLatLng());
  });
  group.clearLayers();
  const markers = build();
  markers.forEach((marker) => marker.addTo(group));
  const wanted = openKey;
  const reopened = wanted ? markers.find((m) => pointKey(m.getLatLng()) === wanted) : undefined;
  if (reopened) {
    const popup = reopened.getPopup();
    if (popup) {
      popup.options.autoPan = false;
      reopened.openPopup();
      popup.options.autoPan = true;
    }
  }
  return markers;
}

export function eventsInRange(events: Event[], range: { from: number; to: number } | null): Event[] {
  if (!range) return events;
  return events.filter((event) => {
    const at = parseTimestamp(event.createdAt);
    return at >= range.from && at <= range.to;
  });
}

const isPlaced = (event: Event): event is Event & { lat: number; lng: number } => typeof event.lat === 'number' && typeof event.lng === 'number';

/** The newest stories; hidden while a stretch of time is marked. */
export function NewsLayer() {
  const group = useLayerGroup();
  const newsPins = useMapStore((s) => s.newsPins);
  const filters = useMapStore((s) => s.legendFilters);
  const hoveredKey = useMapStore((s) => s.hoveredLegendKey);
  const hoveredArticle = useMapStore((s) => s.hoveredArticleId);
  const range = useEventStore((s) => s.range);
  const savedIds = useBookmarkStore((s) => s.ids);
  const keywords = useWatchlistStore((s) => s.keywords);
  const markers = useRef<L.Marker[]>([]);
  const map = useMap();
  const zoom = useZoom();

  useEffect(() => {
    markers.current = redraw(group, () => {
      if (range) return [];
      const { matchArticle } = useWatchlistStore.getState();
      const visible = filters.length === 0 ? newsPins : newsPins.filter((pin) => filters.includes(pin.category));
      return cluster(visible, (at) => map.project(at, zoom)).map((c) => {
        const pins = c.items;
        const mark = {
          critical: pins.some((p) => (p.severity ?? 0) >= CRITICAL_SEVERITY),
          watched: pins.some((p) => matchArticle(p).length > 0),
          saved: pins.some((p) => savedIds.has(p.id))
        };
        const label = pins.length > 1 ? `${pins.length} haber` : pins[0].title;
        const options = { icon: newsIcon(pins, mark), title: label, alt: label, zIndexOffset: mark.critical ? 2000 : mark.watched ? 1500 : pins.length > 1 ? 1000 : 0 };
        return clusterMarker(map, c, options, () => newsPopup(pins));
      });
    });
    // `keywords` is read through matchArticle.
  }, [map, zoom, group, newsPins, filters, range, savedIds, keywords]);

  // Emphasis only touches existing markers; rebuilding sixty of them for every
  // row the pointer crosses would close popups and drop frames.
  useEffect(() => {
    const article = hoveredArticle === null ? undefined : newsPins.find((p) => p.id === hoveredArticle);
    const articleKey = article ? pointKey(article) : null;
    const matchingKeys = hoveredKey ? new Set(newsPins.filter((p) => p.category === hoveredKey).map(pointKey)) : null;
    markers.current.forEach((marker) => {
      const pointed = articleKey !== null && holds(marker, articleKey);
      const matching = !matchingKeys || [...matchingKeys].some((key) => holds(marker, key));
      marker.setOpacity((articleKey && !pointed) || !matching ? FADED : 1);
      marker.getElement()?.classList.toggle('is-pointed', pointed);
    });
  }, [hoveredArticle, hoveredKey, newsPins, filters, savedIds, keywords, range, zoom]);

  return null;
}

/** Events of the marked stretch, or just the selected one. */
export function EventLayer() {
  const map = useMap();
  const group = useLayerGroup();
  const events = useEventStore((s) => s.events);
  const range = useEventStore((s) => s.range);
  const selectedId = useEventStore((s) => s.selectedId);
  const corroboration = useEventStore((s) => s.corroboration);
  const zoom = useZoom();

  useEffect(() => {
    redraw(group, () => {
      const visible = range ? eventsInRange(events, range) : events.filter((e) => e.id === selectedId);
      return cluster(visible.filter(isPlaced), (at) => map.project(at, zoom)).map((c) => {
        const selected = c.items.some((e) => e.id === selectedId);
        const label = c.items.length > 1 ? `${c.items.length} olay` : c.items[0].title;
        const options = { icon: eventIcon(c.items, selected), title: label, alt: label, zIndexOffset: selected ? 4000 : 2500 };
        return clusterMarker(map, c, options, () => eventPopup(c.items, corroboration));
      });
    });
  }, [map, zoom, group, events, range, selectedId, corroboration]);

  useEffect(() => {
    if (selectedId === null) return;
    const event = useEventStore.getState().events.find((e) => e.id === selectedId);
    if (event && isPlaced(event)) reveal(map, group, L.latLng(event.lat, event.lng), 5);
  }, [map, group, selectedId]);

  return null;
}

export function PinLayer() {
  const map = useMap();
  const group = useLayerGroup();
  const pins = useMapStore((s) => s.pins);
  const filters = useMapStore((s) => s.legendFilters);
  const hoveredKey = useMapStore((s) => s.hoveredLegendKey);
  const markers = useRef<Array<{ marker: L.Marker; categories: Set<string> }>>([]);
  const zoom = useZoom();

  useEffect(() => {
    const drawn: typeof markers.current = [];
    redraw(group, () =>
      cluster(filters.length > 0 ? pins.filter((p) => filters.includes(p.category)) : pins, (at) => map.project(at, zoom)).map((c) => {
        const label = c.items.length > 1 ? `${c.items.length} işaret` : `İşaret: ${c.items[0].title}`;
        const marker = clusterMarker(map, c, { icon: pinIcon(c.items), title: label, alt: label, zIndexOffset: 3000 }, () => {
          const body = document.createElement('div');
          body.innerHTML = pinPopup(c.items);
          body.addEventListener('click', (e) => {
            const button = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
            const pin = c.items.find((p) => p.id === Number(button?.dataset.pin));
            if (!pin) return;
            if (button?.dataset.act === 'delete') {
              void removePin(pin);
              return;
            }
            marker.closePopup();
            useMapStore.getState().editPin(pin);
          });
          return body;
        });
        drawn.push({ marker, categories: new Set(c.items.map((p) => p.category)) });
        return marker;
      })
    );
    markers.current = drawn;
  }, [map, zoom, group, pins, filters]);

  useEffect(() => {
    markers.current.forEach(({ marker, categories }) => marker.setOpacity(hoveredKey && !categories.has(hoveredKey) ? FADED : 1));
  }, [hoveredKey, pins, filters, zoom]);

  return null;
}

async function removePin(pin: Pin): Promise<void> {
  const confirmed = await confirmAction({
    title: 'İşaret silinsin mi?',
    body: `“${pin.title}” haritadan ve sunucudan silinir.`,
    confirmLabel: 'İşareti sil'
  });
  if (!confirmed) return;
  const { deletePin, createPin } = useMapStore.getState();
  try {
    await deletePin(pin.id);
    showToast('İşaret silindi.', 'success', {
      label: 'Geri al',
      run: () => {
        const { lat, lng, title, description, category } = pin;
        createPin({ lat, lng, title, description, category }).catch((error: unknown) => reportFailure('İşaret geri konamadı', error));
      }
    });
  } catch (error) {
    reportFailure('İşaret silinemedi', error);
  }
}

export function ReferenceLayers() {
  const map = useMap();
  const sites = useLayerGroup();
  const ranges = useLayerGroup();
  const heat = useLayerGroup();
  const { nuclear, sam, heatmap } = useLayerStore();
  const newsPins = useMapStore((s) => s.newsPins);

  useEffect(() => {
    sites.clearLayers();
    if (!nuclear) return;
    NUCLEAR_SITES.forEach((site) => {
      const country = site.country === 'iran' ? 'İran' : 'İsrail';
      L.marker([site.lat, site.lng], { icon: siteIcon(site.country), zIndexOffset: 800, title: `Nükleer tesis: ${site.name}`, alt: `Nükleer tesis: ${site.name}` })
        .bindPopup(
          `<p class='pop-meta'><span class='pop-source'>${country}</span>${escapeHtml(site.type)}</p><p class='pop-title'>${escapeHtml(site.name)}</p><p class='pop-text'>${escapeHtml(site.note)}</p>`,
          popupOptions(map)
        )
        .addTo(sites);
    });
  }, [map, sites, nuclear]);

  useEffect(() => {
    ranges.clearLayers();
    if (!sam) return;
    SAM_SYSTEMS.forEach((system) => {
      const className = `lf-sam lf-sam-${system.country}`;
      L.circle([system.lat, system.lng], { radius: system.radiusKm * 1000, className, weight: 1.25, interactive: false }).addTo(ranges);
      L.circleMarker([system.lat, system.lng], { radius: 5, className: `${className} lf-sam-base`, weight: 1.5 })
        .bindTooltip(`${escapeHtml(system.name)} · ${system.radiusKm} km`, { direction: 'top', className: 'map-tip' })
        .addTo(ranges);
    });
  }, [ranges, sam]);

  useEffect(() => {
    heat.clearLayers();
    if (!heatmap) return;
    groupByPoint(newsPins).forEach((pins) => {
      const critical = pins.some((p) => (p.severity ?? 0) >= CRITICAL_SEVERITY);
      const reach = 22_000 * Math.sqrt(pins.length) + 26_000;
      const base = { className: `lf-heat${critical ? ' lf-heat-critical' : ''}`, stroke: false, interactive: false };
      for (const [scale, opacity] of [[1.9, 0.1], [1.25, 0.16], [0.65, 0.26]]) {
        L.circle([pins[0].lat, pins[0].lng], { ...base, radius: reach * scale, fillOpacity: opacity }).addTo(heat);
      }
    });
  }, [heat, heatmap, newsPins]);

  return null;
}

/** Meridians and parallels every five degrees, numbered where they leave the frame. */
export function Graticule() {
  const map = useMap();
  const group = useLayerGroup();

  useEffect(() => {
    const draw = () => {
      group.clearLayers();
      const zoom = map.getZoom();
      const step = zoom >= 8 ? 1 : zoom >= 6 ? 2 : zoom >= 4 ? 5 : 15;
      const view = map.getBounds();
      const pad = view.pad(0.4);
      const label = (at: L.LatLngExpression, text: string, axis: string) =>
        L.marker(at, { icon: L.divIcon({ html: text, className: `grat grat-${axis}`, iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(group);
      const line = (points: L.LatLngExpression[]) => L.polyline(points, { className: 'lf-grat', weight: 1, interactive: false }).addTo(group);

      for (let lng = Math.ceil(pad.getWest() / step) * step; lng <= pad.getEast(); lng += step) {
        line([[pad.getSouth(), lng], [pad.getNorth(), lng]]);
        if (lng > view.getWest() && lng < view.getEast()) label([view.getSouth(), lng], `${Math.abs(lng)}°${lng >= 0 ? 'D' : 'B'}`, 'x');
      }
      for (let lat = Math.ceil(pad.getSouth() / step) * step; lat <= pad.getNorth(); lat += step) {
        line([[lat, pad.getWest()], [lat, pad.getEast()]]);
        if (lat > view.getSouth() && lat < view.getNorth()) label([lat, view.getWest()], `${Math.abs(lat)}°${lat >= 0 ? 'K' : 'G'}`, 'y');
      }
    };
    draw();
    map.on('moveend resize', draw);
    return () => {
      map.off('moveend resize', draw);
    };
  }, [map, group]);

  return null;
}

/**
 * Keeps the camera on what was last asked for: a theatre's box is fitted at
 * any panel width, and fitted again when the panel changes size (a phone opens
 * the map from a hidden tab, where it had none).
 */
export function Viewport() {
  const map = useMap();
  const target = useMapStore((s) => s.target);
  const moved = useRef(false);

  useMapEvents({
    dragstart: () => {
      moved.current = true;
    }
  });

  useEffect(() => {
    moved.current = false;
    if (target.kind === 'bounds') {
      map.flyToBounds(target.bounds, { duration: 0.65, padding: [12, 12] });
      return;
    }
    reveal(map, map, L.latLng(target.lat, target.lng), Math.max(map.getZoom(), 7));
  }, [map, target]);

  useEffect(() => {
    const container = map.getContainer();
    let width = container.clientWidth;
    const observer = new ResizeObserver(() => {
      if (container.clientWidth === 0) return;
      map.invalidateSize({ animate: false });
      const changed = Math.abs(container.clientWidth - width) > 40;
      width = container.clientWidth;
      const current = useMapStore.getState().target;
      if (changed && !moved.current && current.kind === 'bounds') map.fitBounds(current.bounds, { animate: false, padding: [12, 12] });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

/** Click-to-place while the pin tool is on. */
export function PinPlacer({ blocked }: { blocked: boolean }) {
  const map = useMap();
  const placing = useMapStore((s) => s.placing);
  const draft = useMapStore((s) => s.draft);
  const group = useLayerGroup();

  useMapEvents({
    click(e) {
      if (placing && !blocked) useMapStore.getState().openPinForm([e.latlng.lat, e.latlng.lng]);
    }
  });

  useEffect(() => {
    group.clearLayers();
    if (draft) L.marker(draft, { icon: L.divIcon({ html: '<span class="mk-draft"></span>', className: 'mk', iconSize: [28, 28] }), interactive: false, keyboard: false }).addTo(group);
  }, [group, draft]);

  useEffect(() => {
    map.getContainer().classList.toggle('is-placing', placing);
  }, [map, placing]);

  useEffect(() => {
    const onAddPin = () => {
      const { lat, lng } = map.getCenter();
      useMapStore.getState().openPinForm([lat, lng]);
    };
    window.addEventListener('wartracker:add-pin', onAddPin);
    return () => window.removeEventListener('wartracker:add-pin', onAddPin);
  }, [map]);

  return null;
}

export function CursorReadout({ onMove }: { onMove: (v: [number, number]) => void }) {
  useMapEvents({ mousemove: (e) => onMove([e.latlng.lat, e.latlng.lng]) });
  return null;
}
