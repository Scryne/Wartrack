import { useReports } from '../hooks/useReports';
import { placeTitle, tally } from '../lib/places';
import { useMapStore } from '../stores/useMapStore';
import { TallyBar } from './mapPanel/PlaceMarks';

/** On a phone most names find no room on the map; here every place is one swipe away. */
function PlaceChips() {
  const { places, inRange } = useReports();
  const openPlace = useMapStore((s) => s.openPlace);
  const rows = places
    .map((place) => ({ place, shown: place.reports.filter(inRange) }))
    .filter((r) => r.shown.length > 0)
    .sort((a, b) => b.place.level - a.place.level || b.shown.length - a.shown.length);
  // The rail keeps its height while empty, so the map above does not jump when news arrives.
  if (rows.length === 0) return <div className="chips-rail" />;
  return (
    <ul className="chips-rail" data-obstacle aria-label="Haberi olan yerler">
      {rows.map(({ place, shown }) => (
        <li key={place.key}>
          <button type="button" onClick={() => openPlace(place)}>
            <span>
              {placeTitle(place)} <b>{shown.length}</b>
            </span>
            <TallyBar tally={tally(shown)} />
          </button>
        </li>
      ))}
    </ul>
  );
}

export default PlaceChips;
