import { WORKSPACES } from '../data/workspaces';
import { useMapStore } from '../stores/useMapStore';

function MapRegions() {
  const { activeWorkspace, setActiveWorkspace, target } = useMapStore();
  return (
    <div className="map-regions pill" data-obstacle role="group" aria-label="Harita bölgesi">
      {WORKSPACES.map((ws) => (
        <button key={ws.id} type="button" aria-pressed={ws.id === activeWorkspace && target.kind === 'bounds' && target.bounds === ws.bounds} onClick={() => setActiveWorkspace(ws.id)}>
          {ws.name}
        </button>
      ))}
    </div>
  );
}

export default MapRegions;
