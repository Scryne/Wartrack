import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useReports } from '../hooks/useReports';
import { AREAS } from '../lib/areas';
import { fold } from '../lib/fold';
import { placeTitle, tally, type Place } from '../lib/places';
import { formatRelativeTime } from '../lib/time';
import { useMapStore } from '../stores/useMapStore';
import { TallyBar } from './mapPanel/PlaceMarks';

/** Every place with news, including those the map has no room to name. */
function PlacesPanel() {
  const { now, places, inRange, range, reports } = useReports();
  const openPlace = useMapStore((s) => s.openPlace);
  const setLitCountry = useMapStore((s) => s.setLitCountry);
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const wanted = fold(query.trim());
    return places
      .map((place) => ({ place, shown: place.reports.filter(inRange) }))
      .filter(({ place, shown }) => shown.length > 0 && (!wanted || fold(placeTitle(place)).includes(wanted)))
      .sort((a, b) => b.shown.length - a.shown.length);
  }, [places, inRange, query]);
  const most = Math.max(1, ...rows.map((r) => r.shown.length));
  const placeless = reports.filter((r) => r.lat === null && inRange(r)).length;

  const row = ({ place, shown }: { place: Place; shown: Place['reports'] }) => {
    const grave = shown.filter((r) => r.level >= 4).length;
    return (
      <li key={place.key}>
        <button
          type="button"
          className="place-row"
          onClick={() => openPlace(place)}
          onPointerEnter={() => setLitCountry(place.precision === 'country' ? place.name : null)}
          onPointerLeave={() => setLitCountry(null)}
        >
          <span className="place-name">{placeTitle(place)}</span>
          <span className="place-n">{shown.length}</span>
          <TallyBar tally={tally(shown)} width={Math.max(10, Math.round((shown.length / most) * 190))} />
          <span className="place-last">
            {grave > 0 ? <b>{grave} kritik</b> : null}
            {formatRelativeTime(new Date(shown[shown.length - 1].at).toISOString(), now)}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="desk-pane">
      <div className="pane-tools">
        <label className="search">
          <Search size={16} strokeWidth={2} aria-hidden="true" />
          <span className="sr-only">Yerlerde ara</span>
          <input type="search" name="place-search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Şehir ya da ülke ara" />
        </label>
      </div>
      <p className="pane-count" role="status">
        {rows.length} yer{range ? ', seçili aralıkta' : ''}
        {placeless > 0 ? `; ${placeless} haberin yeri belirlenemedi` : ''}
      </p>
      <div className="pane-list" tabIndex={-1}>
        {rows.length === 0 ? (
          <div className="empty">
            <p className="empty-title">{query ? `“${query}” adında yer yok` : 'Haritada haber yok'}</p>
            <p className="empty-body">{query ? 'Yalnız haberi olan yerler listelenir.' : 'Zaman şeridini uzatın ya da harita süzgecini kaldırın.'}</p>
            {query ? (
              <button type="button" className="btn btn-sm" onClick={() => setQuery('')}>
                Aramayı temizle
              </button>
            ) : null}
          </div>
        ) : null}
        {AREAS.map((area) => {
          const list = rows.filter((r) => r.place.area === area.id);
          return list.length === 0 ? null : (
            <section key={area.id} aria-label={area.name}>
              <h3 className="group-head">{area.name}</h3>
              <ul>{list.map(row)}</ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default PlacesPanel;
