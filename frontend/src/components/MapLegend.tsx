import { useState } from 'react';
import { ListFilter, X } from 'lucide-react';
import { NEWS_CATEGORIES, PIN_CATEGORIES } from '../data/categories';
import { useMapStore } from '../stores/useMapStore';

/** Each entry draws the mark it filters, so the legend reads as the map does. */
function MapLegend() {
  const [open, setOpen] = useState(false);
  const { legendFilters, toggleLegendFilter, clearLegendFilters, setHoveredLegendKey } = useMapStore();

  const entry = (key: string, label: string, swatch: React.ReactNode) => (
    <button
      key={key}
      type="button"
      className="legend-item"
      aria-pressed={legendFilters.includes(key)}
      onClick={() => toggleLegendFilter(key)}
      onPointerEnter={() => setHoveredLegendKey(key)}
      onPointerLeave={() => setHoveredLegendKey(null)}
      onFocus={() => setHoveredLegendKey(key)}
      onBlur={() => setHoveredLegendKey(null)}
    >
      {swatch}
      {label}
    </button>
  );

  return (
    <div className="legend" data-open={open}>
      {open ? (
        <div className="legend-body" id="legend-body">
          <p className="legend-head">Haber noktaları</p>
          <div className="legend-grid">
            {NEWS_CATEGORIES.map((c) => entry(c.key, c.label, <span className="mk-dot" style={{ '--c': c.color } as React.CSSProperties} aria-hidden="true" />))}
          </div>
          <p className="legend-head">Elle konan işaretler</p>
          <div className="legend-grid">
            {PIN_CATEGORIES.map(({ key, label, Icon }) => entry(key, label, <Icon size={15} strokeWidth={2} aria-hidden="true" />))}
          </div>
          <ul className="legend-notes">
            <li>
              <span className="mk-dot is-critical" aria-hidden="true" /> Kritik haber
            </li>
            <li>
              <span className="mk-dot is-watched" aria-hidden="true" /> İzlenen kelime
            </li>
            <li>
              <span className="mk-dot is-saved" aria-hidden="true" /> Kaydedilen
            </li>
          </ul>
        </div>
      ) : null}
      <div className="legend-bar">
        <button type="button" className="map-btn" aria-expanded={open} aria-controls="legend-body" onClick={() => setOpen((v) => !v)}>
          <ListFilter size={15} strokeWidth={1.75} aria-hidden="true" />
          Lejant{legendFilters.length > 0 ? ` · ${legendFilters.length} süzgeç` : ''}
        </button>
        {legendFilters.length > 0 ? (
          <button type="button" className="map-btn" aria-label="Harita süzgecini kaldır" title="Süzgeci kaldır" onClick={clearLegendFilters}>
            <X size={15} strokeWidth={2} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default MapLegend;
