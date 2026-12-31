/**
 * Street tiles, one set per theme. The regional view is the project's own relief
 * image (public/harita); tiles are fetched only close up, where it runs out.
 *
 * Esri's gray canvases need no key and stay quieter than any marker drawn on
 * them. (CARTO's equivalent answers keyless requests with an "API KEY
 * REQUIRED" tile since 2026-09.) Labels come from a separate reference layer
 * above the base.
 *
 * Any XYZ provider can be swapped in through VITE_MAP_TILE_URL (and optionally
 * VITE_MAP_LABELS_URL, VITE_MAP_ATTRIBUTION); it then serves both themes
 * unless VITE_MAP_TILE_URL_LIGHT is set too. Providers require their
 * attribution to stay visible, so set it together with the URL.
 */
const env = import.meta.env;

const esri = (name: string) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${name}/MapServer/tile/{z}/{y}/{x}`;

const custom = (env.VITE_MAP_TILE_URL as string | undefined) || null;

export interface Basemap {
  tileUrl: string;
  labelsUrl: string | null;
}

export const BASEMAPS: Record<'light' | 'dark', Basemap> = {
  dark: {
    tileUrl: custom ?? esri('World_Dark_Gray_Base'),
    labelsUrl: custom ? (env.VITE_MAP_LABELS_URL as string | undefined) || null : esri('World_Dark_Gray_Reference')
  },
  light: {
    tileUrl: (env.VITE_MAP_TILE_URL_LIGHT as string | undefined) || custom || esri('World_Light_Gray_Base'),
    labelsUrl: custom ? (env.VITE_MAP_LABELS_URL as string | undefined) || null : esri('World_Light_Gray_Reference')
  }
};

/** A provider the operator chose replaces the relief at every zoom. */
export const CUSTOM_BASEMAP = custom !== null;
/** From here on the relief has no more detail to give; streets take over. */
export const STREET_ZOOM = 9;
export const RELIEF_ATTRIBUTION = 'Arazi: Mapzen Terrain Tiles; sınırlar: Natural Earth';

export const BASEMAP_ATTRIBUTION: string = (env.VITE_MAP_ATTRIBUTION as string | undefined) || 'Esri, HERE, Garmin, © OpenStreetMap';
export const BASEMAP_MAX_NATIVE_ZOOM = 16;
