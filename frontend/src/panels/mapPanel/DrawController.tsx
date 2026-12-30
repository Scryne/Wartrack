import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import { showToast } from '../../lib/toast';
import { useDrawStore, type DrawShape, type ShapeTool } from '../../stores/useDrawStore';
import { makeShapeId } from './mapUtils';

type Point = [number, number];

/** Further than this between press and release is a drag, not a click. */
const DRAG_PX = 8;

export function shapeLayer(shape: Pick<DrawShape, 'tool' | 'color' | 'points' | 'radius'>, interactive: boolean): L.Path | null {
  const style: L.PathOptions = { className: `lf-draw lf-draw-${shape.color}`, weight: 2.5, interactive };
  const [first, second] = shape.points;
  if (!first) return null;
  if (shape.tool === 'pen' || shape.tool === 'line') return L.polyline(shape.points, { ...style, fill: false });
  if (shape.tool === 'circle') return shape.radius ? L.circle(first, { ...style, radius: shape.radius }) : null;
  return second ? L.rectangle(L.latLngBounds(first, second), style) : null;
}

/** Rectangles used to be stored as four corners; any two opposite ones will do. */
function boxCorners(points: Point[]): Point[] {
  return points.length === 4 ? [points[0], points[2]] : points;
}

function erase(id: string): void {
  const shape = useDrawStore.getState().shapes.find((s) => s.id === id);
  if (!shape) return;
  useDrawStore.getState().removeShape(id);
  showToast('Çizim silindi.', 'info', { label: 'Geri al', run: () => useDrawStore.getState().restore([shape]) });
}

/**
 * Drawing works on pointer events rather than Leaflet's mouse events, which
 * touch never produces. Every shape can be made in one press-drag-release;
 * line, circle and rectangle also take two separate clicks.
 */
export function DrawController() {
  const map = useMap();
  const { active, tool, color, shapes } = useDrawStore();
  const drawn = useRef(L.layerGroup());
  const preview = useRef(L.layerGroup());

  useEffect(() => {
    const layers = [drawn.current, preview.current];
    layers.forEach((layer) => layer.addTo(map));
    return () => layers.forEach((layer) => layer.remove());
  }, [map]);

  useEffect(() => {
    drawn.current.clearLayers();
    const erasing = active && tool === 'erase';
    shapes.forEach((shape) => {
      const layer = shapeLayer(shape.tool === 'rectangle' ? { ...shape, points: boxCorners(shape.points) } : shape, true);
      if (!layer) return;
      layer.on('contextmenu', () => erase(shape.id));
      if (erasing) layer.on('click', () => erase(shape.id));
      layer.addTo(drawn.current);
    });
  }, [shapes, active, tool]);

  useEffect(() => {
    const container = map.getContainer();
    container.classList.toggle('is-erasing', active && tool === 'erase');
    if (!active || tool === 'erase') return;

    const shapeTool: ShapeTool = tool;
    container.classList.add('is-drawing');
    const interactions = [map.dragging, map.doubleClickZoom, map.touchZoom, map.boxZoom];
    interactions.forEach((handler) => handler.disable());

    let points: Point[] = [];
    let pressedAt: { x: number; y: number } | null = null;
    /** This press set the first point, so releasing in place waits for a second. */
    let anchoring = false;

    const locate = (event: PointerEvent): Point => {
      const { lat, lng } = map.mouseEventToLatLng(event);
      return [lat, lng];
    };
    const build = (end: Point): Omit<DrawShape, 'id'> =>
      shapeTool === 'pen'
        ? { tool: shapeTool, color, points: [...points, end] }
        : shapeTool === 'circle'
          ? { tool: shapeTool, color, points: [points[0]], radius: map.distance(points[0], end) }
          : { tool: shapeTool, color, points: [points[0], end] };
    const reset = () => {
      points = [];
      pressedAt = null;
      preview.current.clearLayers();
    };
    const commit = (end: Point) => {
      const shape = build(end);
      reset();
      if (shapeLayer(shape, false)) useDrawStore.getState().addShape({ ...shape, id: makeShapeId() });
    };

    const onDown = (event: PointerEvent) => {
      // The toolbar and the popups sit inside the container too.
      if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('.leaflet-popup, .leaflet-control')) return;
      pressedAt = { x: event.clientX, y: event.clientY };
      anchoring = points.length === 0;
      if (anchoring) points = [locate(event)];
      container.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (points.length === 0) return;
      const at = locate(event);
      if (shapeTool === 'pen' && pressedAt) points.push(at);
      preview.current.clearLayers();
      shapeLayer(build(at), false)?.addTo(preview.current);
    };
    const onUp = (event: PointerEvent) => {
      if (!pressedAt || points.length === 0) return;
      const dragged = Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > DRAG_PX;
      pressedAt = null;
      if (shapeTool === 'pen') {
        if (points.length > 2) commit(locate(event));
        else reset();
      } else if (dragged || !anchoring) commit(locate(event));
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') reset();
    };

    container.addEventListener('pointerdown', onDown);
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerup', onUp);
    container.addEventListener('pointercancel', reset);
    window.addEventListener('keydown', onKey);
    return () => {
      container.removeEventListener('pointerdown', onDown);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointercancel', reset);
      window.removeEventListener('keydown', onKey);
      container.classList.remove('is-drawing');
      interactions.forEach((handler) => handler.enable());
      reset();
    };
  }, [map, active, tool, color]);

  return null;
}
