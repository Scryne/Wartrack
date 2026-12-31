import { useEffect, useRef, useState } from 'react';
import { Bookmark, Eye, Layers, X } from 'lucide-react';
import { NEWS_CATEGORIES, PIN_CATEGORIES } from '../data/categories';
import { SEVERITY_LABEL, type ThreatLevel } from '../lib/threat';
import { LAYERS } from '../panels/MapPanel';
import { drawCore, shapeCore, TONES } from '../panels/mapPanel/core';
import { TallyBar } from '../panels/mapPanel/PlaceMarks';
import { useLayerStore } from '../stores/useLayerStore';
import { useMapStore } from '../stores/useMapStore';
import { useThemeStore } from '../stores/useThemeStore';

const KINDS: ThreatLevel[] = [1, 3, 4, 5];

/** Drawn by the same code as the map, so the key cannot drift from it. */
export function SlabSample({ level }: { level: ThreatLevel }) {
  const theme = useThemeStore((s) => s.theme);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = ref.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    node.width = 34 * ratio;
    node.height = 28 * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawCore(ctx, 17, 22, shapeCore([{ key: 'x', level, alpha: 1 }], 1, 40), { tones: TONES[theme], shadow: '', base: 'transparent', ink: 'transparent', approximate: false, hot: null });
  }, [level, theme]);
  return <canvas ref={ref} className="slab-sample" aria-hidden="true" />;
}

function MapLegend() {
  const [open, setOpen] = useState(false);
  const { legendFilters, toggleLegendFilter, clearLegendFilters, setHoveredLegendKey } = useMapStore();
  const layers = useLayerStore();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      ref.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const entry = (key: string, label: string, icon?: React.ReactNode) => (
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
      {icon}
      {label}
    </button>
  );

  return (
    <div className="legend" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        aria-expanded={open}
        aria-controls="legend-body"
        aria-label={`Lejant ve süzgeç${legendFilters.length > 0 ? `, ${legendFilters.length} süzgeç açık` : ''}`}
        title="Lejant ve süzgeç"
        data-active={legendFilters.length > 0}
        onClick={() => setOpen((v) => !v)}
      >
        <Layers size={18} strokeWidth={1.9} />
      </button>
      {open ? (
        <div className="legend-body" id="legend-body" role="group" aria-label="Lejant ve süzgeç">
          <h2>Haritayı okumak</h2>
          <ul className="legend-key">
            {KINDS.map((level) => (
              <li key={level}>
                <SlabSample level={level} />
                {SEVERITY_LABEL[level]}
              </li>
            ))}
          </ul>
          <p className="hint">Her dilim bir haber, en yeni en üstte.</p>
          <ul className="legend-notes">
            <li>
              <TallyBar tally={{ news: 6, event: 3, critical: 2, grave: 1 }} width={44} />
              Yalnız ülkesi bilinen haberler
            </li>
            <li>
              <Eye size={15} strokeWidth={2.25} aria-hidden="true" /> İzlenen kelime geçiyor
            </li>
            <li>
              <Bookmark size={14} strokeWidth={2.25} fill="currentColor" aria-hidden="true" /> Kaydedilen haber var
            </li>
          </ul>

          <div className="legend-layers">
            <h3>Katmanlar</h3>
            {LAYERS.map(({ key, label, Icon }) => (
              <label key={key} className="check">
                <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>{label}</span>
                <input type="checkbox" role="switch" className="switch" checked={layers[key]} onChange={() => layers.toggle(key)} />
              </label>
            ))}
          </div>

          <h3>Yalnız şu haberler</h3>
          <div className="legend-grid">{NEWS_CATEGORIES.map((c) => entry(c.key, c.label))}</div>
          <h3>Yalnız şu işaretler</h3>
          <div className="legend-grid">{PIN_CATEGORIES.map(({ key, label, Icon }) => entry(key, label, <Icon size={15} strokeWidth={2} aria-hidden="true" />))}</div>
          {legendFilters.length > 0 ? (
            <button type="button" className="btn btn-sm" onClick={clearLegendFilters}>
              <X size={14} strokeWidth={2.25} aria-hidden="true" />
              Süzgeci kaldır
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default MapLegend;
