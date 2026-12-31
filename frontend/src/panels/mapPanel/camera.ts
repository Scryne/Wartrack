import type L from 'leaflet';

export interface Padding {
  paddingTopLeft: [number, number];
  paddingBottomRight: [number, number];
}

/** What the panels leave free. Measured, because their width follows the window. */
export function viewPadding(map: L.Map, point = false): Padding {
  const { x: width, y: height } = map.getSize();
  // More headroom would ask for a zoom below the relief's edge, and the map would slide back up under the bar.
  if (width < 860) return { paddingTopLeft: [26, Math.min(104, Math.round(height * 0.3))], paddingBottomRight: [56, 36] };
  const frame = map.getContainer().getBoundingClientRect();
  const box = (selector: string) => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return r && r.width > 0 ? r : null;
  };
  const right = Math.max(60, frame.right - (box('.sheet')?.left ?? frame.right) + 64);
  const bottom = Math.max(40, frame.bottom - (box('.strip')?.top ?? frame.bottom) + 18);
  const lens = !point && width >= 1180 && height >= 760;
  return { paddingTopLeft: [lens ? 330 : 40, point ? 160 : 84], paddingBottomRight: [right, bottom] };
}
