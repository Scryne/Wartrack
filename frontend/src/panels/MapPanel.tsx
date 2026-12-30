import { useCallback, useState } from 'react';
import L from 'leaflet';
import { Flame, MapPinPlus, Minus, PenLine, Plus, Radar, Radiation } from 'lucide-react';
import { MapContainer, ScaleControl, TileLayer, useMap } from 'react-leaflet';
import DrawToolbar from '../components/DrawToolbar';
import MapLegend from '../components/MapLegend';
import PinForm from '../components/PinForm';
import { WORKSPACES } from '../data/workspaces';
import { BASEMAPS, BASEMAP_ATTRIBUTION, BASEMAP_MAX_NATIVE_ZOOM } from '../lib/basemap';
import { useDrawStore } from '../stores/useDrawStore';
import { useEventStore } from '../stores/useEventStore';
import { useLayerStore, type MapLayer } from '../stores/useLayerStore';
import { useMapStore } from '../stores/useMapStore';
import { useThemeStore } from '../stores/useThemeStore';
import BriefPanel from './BriefPanel';
import { DrawController } from './mapPanel/DrawController';
import { CursorReadout, EventLayer, Graticule, NewsLayer, PinLayer, PinPlacer, ReferenceLayers, Viewport } from './mapPanel/layers';

const LAYERS: Array<{ key: MapLayer; label: string; Icon: typeof Flame }> = [
  { key: 'nuclear', label: 'Nükleer tesisler', Icon: Radiation },
  { key: 'sam', label: 'Hava savunma menzilleri', Icon: Radar },
  { key: 'heatmap', label: 'Haber yoğunluğu', Icon: Flame }
];

function ZoomButtons() {
  const map = useMap();
  // Inside the map's own element: its clicks must not reach the map as clicks.
  const isolate = useCallback((node: HTMLDivElement | null) => {
    if (node) L.DomEvent.disableClickPropagation(node);
  }, []);
  return (
    <div className="map-zoom" ref={isolate}>
      <button type="button" className="icon-btn" aria-label="Yakınlaştır" title="Yakınlaştır" onClick={() => map.zoomIn()}>
        <Plus size={16} strokeWidth={2} />
      </button>
      <button type="button" className="icon-btn" aria-label="Uzaklaştır" title="Uzaklaştır" onClick={() => map.zoomOut()}>
        <Minus size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

function MapPanel() {
  const theme = useThemeStore((s) => s.theme);
  const { activeWorkspace, setActiveWorkspace, placing, pinFormOpen, setPlacing, newsPins, legendFilters, failed, target } = useMapStore();
  const drawing = useDrawStore((s) => s.active);
  const toggleDraw = useDrawStore((s) => s.toggle);
  const layers = useLayerStore();
  const range = useEventStore((s) => s.range);
  const [coords, setCoords] = useState<[number, number]>(WORKSPACES[0].center);
  const basemap = BASEMAPS[theme];
  const shown = legendFilters.length > 0 ? newsPins.filter((pin) => legendFilters.includes(pin.category)).length : newsPins.length;

  const startPlacing = () => {
    if (drawing) toggleDraw();
    setPlacing(!placing);
  };
  const startDrawing = () => {
    setPlacing(false);
    toggleDraw();
  };

  return (
    <section className="map" aria-label="Harita">
      <MapContainer center={WORKSPACES[0].center} zoom={WORKSPACES[0].zoom} minZoom={3} zoomControl={false} attributionControl={false} className="map-canvas">
        <TileLayer key={basemap.tileUrl} url={basemap.tileUrl} maxNativeZoom={BASEMAP_MAX_NATIVE_ZOOM} />
        {basemap.labelsUrl ? <TileLayer key={basemap.labelsUrl} url={basemap.labelsUrl} maxNativeZoom={BASEMAP_MAX_NATIVE_ZOOM} className="tile-labels" /> : null}
        <ScaleControl position="bottomright" imperial={false} maxWidth={110} />
        <Graticule />
        <ReferenceLayers />
        <NewsLayer />
        <EventLayer />
        <PinLayer />
        <DrawController />
        <PinPlacer blocked={drawing} />
        <Viewport />
        <CursorReadout onMove={setCoords} />
        <ZoomButtons />
      </MapContainer>

      <div className="map-regions segment" role="group" aria-label="Harita bölgesi">
        {WORKSPACES.map((ws) => (
          <button key={ws.id} type="button" aria-pressed={ws.id === activeWorkspace && target.kind === 'bounds' && target.bounds === ws.bounds} onClick={() => setActiveWorkspace(ws.id)}>
            {ws.name}
          </button>
        ))}
      </div>

      <div className="map-tools" role="toolbar" aria-label="Harita araçları" aria-orientation="vertical">
        <button type="button" className="icon-btn" aria-pressed={placing} aria-label="İşaret koy" title="İşaret koy" onClick={startPlacing}>
          <MapPinPlus size={17} strokeWidth={1.75} />
        </button>
        <button type="button" className="icon-btn" aria-pressed={drawing} aria-label="Haritaya çiz" title="Haritaya çiz" onClick={startDrawing}>
          <PenLine size={17} strokeWidth={1.75} />
        </button>
        <span className="map-tools-sep" />
        {LAYERS.map(({ key, label, Icon }) => (
          <button key={key} type="button" className="icon-btn" aria-pressed={layers[key]} aria-label={`${label} katmanı`} title={label} onClick={() => layers.toggle(key)}>
            <Icon size={17} strokeWidth={1.75} />
          </button>
        ))}
      </div>

      {placing && !pinFormOpen ? (
        <p className="map-hint" role="status">
          İşaretin yeri için haritaya basın.{' '}
          <button type="button" className="link" onClick={() => setPlacing(false)}>
            Vazgeç
          </button>
        </p>
      ) : null}
      <DrawToolbar />
      <MapLegend />

      <p className="map-readout">
        {failed ? <span className="map-failed">Noktalar yenilenemedi, son bilinenler gösteriliyor</span> : range ? null : <span>{legendFilters.length > 0 ? `${newsPins.length} haberden ${shown} tanesi haritada` : `${shown} haber haritada`}</span>}
        <span className="num map-coords">
          {coords[0].toFixed(2)}° K, {coords[1].toFixed(2)}° D
        </span>
        <span className="map-attribution">{BASEMAP_ATTRIBUTION}</span>
      </p>

      <PinForm />
      <BriefPanel />
    </section>
  );
}

export default MapPanel;
