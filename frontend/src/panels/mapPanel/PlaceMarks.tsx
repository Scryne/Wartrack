import { memo } from 'react';
import { Bookmark, Eye } from 'lucide-react';
import type { Tally } from '../../lib/places';
import type { Label, Stand } from './placement';

const PARTS: Array<keyof Tally> = ['news', 'event', 'critical', 'grave'];

/** Lies flat, like a scale bar: how many, and how grave, without a point. */
export function TallyBar({ tally, width }: { tally: Tally; width?: number }) {
  return (
    <span className="tally" style={{ width }} aria-hidden="true">
      {PARTS.map((part) => (tally[part] > 0 ? <i key={part} data-part={part} style={{ flexGrow: tally[part] }} /> : null))}
    </span>
  );
}

export function describe(stand: Stand, count: number): string {
  const grave = stand.reports.filter((r) => r.level >= 4).length;
  return `${stand.title}, ${count} haber${grave > 0 ? `, ${grave} kritik` : ''}`;
}

interface Props {
  labels: Label[];
  selected: string | null;
  watched: Set<string>;
  saved: Set<string>;
  onOpen: (stand: Stand) => void;
  onHover: (stand: Stand | null) => void;
}

/** Names on the map. Those with news are buttons; the rest is lettering. */
export const PlaceMarks = memo(function PlaceMarks({ labels, selected, watched, saved, onOpen, onHover }: Props) {
  return (
    <>
      {labels.map((label) => {
        const at = { transform: `translate(${Math.round(label.x)}px, ${Math.round(label.y)}px)` };
        const { stand } = label;
        if (!stand) {
          return (
            <span key={label.key} className={`lt lt-${label.kind}`} style={at} aria-hidden="true">
              {label.text}
            </span>
          );
        }
        const count = label.count ?? 0;
        const has = (set: Set<string>) => stand.reports.some((r) => set.has(r.key));
        return (
          <button
            key={label.key}
            type="button"
            className={label.kind === 'country' ? 'mk-country' : 'mk-place'}
            style={at}
            aria-pressed={stand.key === selected}
            aria-label={describe(stand, count)}
            data-empty={count === 0}
            onClick={() => onOpen(stand)}
            onPointerEnter={() => onHover(stand)}
            onPointerLeave={() => onHover(null)}
            onFocus={() => onHover(stand)}
            onBlur={() => onHover(null)}
          >
            <span className="mk-name">
              {label.text}
              <b>{count}</b>
              {has(watched) ? <Eye size={13} strokeWidth={2.25} aria-hidden="true" /> : null}
              {has(saved) ? <Bookmark size={12} strokeWidth={2.25} fill="currentColor" aria-hidden="true" /> : null}
            </span>
            {label.tally ? <TallyBar tally={label.tally} width={label.bar} /> : null}
          </button>
        );
      })}
    </>
  );
});
