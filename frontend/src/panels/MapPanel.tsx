import { useCallback, useState } from 'react';
import { MapPinPlus, Minus, PenLine, Plus, Radar, Radiation, SunDim, Tv } from 'lucide-react';
import { MapContainer, ScaleControl, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import DrawToolbar from '../components/DrawToolbar';
import MapLegend from '../components/MapLegend';
import { WORKSPACES } from '../data/workspaces';
import { BASEMAPS, BASEMAP_ATTRIBUTION, BASEMAP_MAX_NATIVE_ZOOM, CUSTOM_BASEMAP, RELIEF_ATTRIBUTION, STREET_ZOOM } from '../lib/basemap';
import { useDrawStore } from '../stores/useDrawStore';
import { useLayerStore, type MapLayer } from '../stores/useLayerStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { useThemeStore } from '../stores/useThemeStore';
import { DrawController } from './mapPanel/DrawController';
import { RELIEF_BOUNDS } from './mapPanel/geography';
import { CursorReadout, Graticule, PinLayer, PinPlacer, ReferenceLayers, Viewport } from './mapPanel/layers';
import { PlaceLayer } from './mapPanel/PlaceLayer';
import { Relief, useLines } from './mapPanel/Relief';

export const LAYERS: Array<{ key: MapLayer; label: string; Icon: typeof SunDim }> = [
  { key: 'nuclear', label: 'Nükleer tesisler', Icon: Radiation },
  { key: 'sam', label: 'Hava savunma menzilleri', Icon: Radar },
  { key: 'heatmap', label: 'Haber yoğunluğu', Icon: SunDim }
];

function Bridge({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap();
  const [close, setClose] = useState(false);
  useMapEvents({
    zoomend: () => {
      const now = map.getZoom() >= STREET_ZOOM;
      setClose(now);
      map.getContainer().classList.toggle('is-close', now || CUSTOM_BASEMAP);
    }
  });
  const ref = useCallback(
    (node: HTMLSpanElement | null) => {
      if (node) onReady(map);
    },
    [map, onReady]
  );
  return <span ref={ref} hidden data-close={close} />;
}

function MapPanel() {
  const theme = useThemeStore((s) => s.theme);
  const { placing, pinFormOpen, setPlacing, failed, place, litCountry } = useMapStore();
  const drawing = useDrawStore((s) => s.active);
  const toggleDraw = useDrawStore((s) => s.toggle);
  const layers = useLayerStore();
  const { mediaOpen, setMediaOpen } = useOverlayStore();
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [zoom, setZoom] = useState(5);
  const lines = useLines();
  const basemap = BASEMAPS[theme];
  const minZoom = CUSTOM_BASEMAP ? 3 : STREET_ZOOM;
  const openCountry = useMapStore((s) => (s.place?.endsWith(',u') ? s.place : null));
  const countryName = useMapStore((s) => {
    if (!openCountry) return null;
    const pin = s.newsPins.find((p) => p.placePrecision === 'country' && openCountry === `${p.lat.toFixed(3)},${p.lng.toFixed(3)},u`);
    return pin?.placeName ?? null;
  });

  const startPlacing = () => {
    if (drawing) toggleDraw();
    setPlacing(!placing);
  };
  const startDrawing = () => {
    setPlacing(false);
    toggleDraw();
  };

  return (
    <section className="map" aria-label="Harita" data-open={place !== null}>
      <MapContainer
        center={WORKSPACES[0].center}
        zoom={WORKSPACES[0].zoom}
        zoomSnap={0}
        zoomDelta={0.75}
        wheelPxPerZoomLevel={110}
        wheelDebounceTime={30}
        minZoom={3}
        maxZoom={16}
        maxBounds={RELIEF_BOUNDS}
        maxBoundsViscosity={1}
        zoomControl={false}
        attributionControl={false}
        className="map-canvas"
      >
        {CUSTOM_BASEMAP ? null : <Relief theme={theme} lines={lines} lit={[litCountry, countryName]} />}
        <TileLayer key={basemap.tileUrl} url={basemap.tileUrl} minZoom={minZoom} maxNativeZoom={BASEMAP_MAX_NATIVE_ZOOM} zIndex={3} className="tile-base" />
        {basemap.labelsUrl ? <TileLayer key={basemap.labelsUrl} url={basemap.labelsUrl} minZoom={minZoom} maxNativeZoom={BASEMAP_MAX_NATIVE_ZOOM} zIndex={4} /> : null}
        <ScaleControl position="bottomleft" imperial={false} maxWidth={90} />
        <Graticule />
        <ReferenceLayers />
        <PlaceLayer lines={lines} />
        <PinLayer />
        <DrawController />
        <PinPlacer blocked={drawing} />
        <Viewport />
        <CursorReadout onMove={setCoords} onZoom={setZoom} />
        <Bridge onReady={setMap} />
      </MapContainer>

      <div className="map-tools pill" data-obstacle role="toolbar" aria-label="Harita araçları" aria-orientation="vertical">
        <button type="button" className="icon-btn only-desk" aria-label="Yakınlaştır" title="Yakınlaştır" onClick={() => map?.zoomIn()}>
          <Plus size={18} strokeWidth={1.9} />
        </button>
        <button type="button" className="icon-btn only-desk" aria-label="Uzaklaştır" title="Uzaklaştır" onClick={() => map?.zoomOut()}>
          <Minus size={18} strokeWidth={1.9} />
        </button>
        <hr className="only-desk" />
        <button type="button" className="icon-btn" aria-pressed={placing} aria-label="İşaret koy" title="İşaret koy" onClick={startPlacing}>
          <MapPinPlus size={18} strokeWidth={1.9} />
        </button>
        <button type="button" className="icon-btn" aria-pressed={drawing} aria-label="Haritaya çiz" title="Haritaya çiz" onClick={startDrawing}>
          <PenLine size={18} strokeWidth={1.9} />
        </button>
        <hr />
        {LAYERS.map(({ key, label, Icon }) => (
          <button key={key} type="button" className="icon-btn only-desk" aria-pressed={layers[key]} aria-label={`${label} katmanı`} title={label} onClick={() => layers.toggle(key)}>
            <Icon size={18} strokeWidth={1.9} />
          </button>
        ))}
        <MapLegend />
        <hr className="only-desk" />
        <button type="button" className="icon-btn only-desk" aria-pressed={mediaOpen} aria-label="Canlı yayın penceresi" title="Canlı yayın" onClick={() => setMediaOpen(!mediaOpen)}>
          <Tv size={18} strokeWidth={1.9} />
        </button>
      </div>

      {placing && !pinFormOpen ? (
        <p className="map-hint" data-obstacle role="status">
          İşaretin yeri için haritaya basın.{' '}
          <button type="button" className="link" onClick={() => setPlacing(false)}>
            Vazgeç
          </button>
        </p>
      ) : null}
      <DrawToolbar />

      <p className="map-readout">
        {failed ? <span className="map-failed">Yerler yenilenemedi, son bilinenler gösteriliyor</span> : null}
        {coords ? (
          <span className="map-coords">
            {coords[0].toFixed(2)}° K, {coords[1].toFixed(2)}° D
          </span>
        ) : null}
        <span className="map-attribution">{zoom >= STREET_ZOOM || CUSTOM_BASEMAP ? BASEMAP_ATTRIBUTION : RELIEF_ATTRIBUTION}</span>
      </p>
    </section>
  );
}

export default MapPanel;
