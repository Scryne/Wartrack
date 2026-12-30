import type { TextRange } from '../lib/fold';

/** `text` with the given stretches marked. Ranges must not overlap. */
function Highlight({ text, ranges, kind }: { text: string; ranges: TextRange[]; kind: 'watch' | 'search' }) {
  if (ranges.length === 0) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const { start, end } of ranges) {
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark key={start} data-kind={kind}>
        {text.slice(start, end)}
      </mark>
    );
    at = end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

export default Highlight;
