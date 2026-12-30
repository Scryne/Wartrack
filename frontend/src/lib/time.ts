/**
 * Timestamp handling for values coming from the API.
 *
 * The backend serialises every timestamp as ISO-8601 UTC. Always parse through
 * here rather than calling `new Date(value)` directly, so a regression in the
 * wire format surfaces as NaN instead of a silent shift.
 *
 * Every clock time on screen is Istanbul time, like the clock in the header:
 * a mix of the viewer's zone and the operator's made the same event read as
 * two different hours.
 */
const ZONE = 'Europe/Istanbul';
const DAY = 86_400_000;

/** Epoch milliseconds, or NaN when absent/unparseable. */
export function parseTimestamp(value: string | null | undefined): number {
  if (!value) return Number.NaN;
  return Date.parse(value);
}

const clock = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONE });
const dayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: ZONE });
const full = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONE });
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE });

export function formatClock(ms: number): string {
  return Number.isFinite(ms) ? clock.format(ms) : '--:--';
}

export function formatDayMonth(ms: number): string {
  return Number.isFinite(ms) ? dayMonth.format(ms) : '—';
}

export function formatFull(value: string | null | undefined): string | undefined {
  const parsed = parseTimestamp(value);
  return Number.isFinite(parsed) ? `${full.format(parsed)} (İstanbul)` : undefined;
}

/** "14:05" today, "dün 14:05", otherwise "27 Kas 14:05". */
export function formatMoment(value: string | null | undefined, now: number = Date.now()): string {
  const parsed = parseTimestamp(value);
  if (!Number.isFinite(parsed)) return '—';
  const key = dayKey.format(parsed);
  if (key === dayKey.format(now)) return clock.format(parsed);
  if (key === dayKey.format(now - DAY)) return `dün ${clock.format(parsed)}`;
  return `${dayMonth.format(parsed)} ${clock.format(parsed)}`;
}

/**
 * Compact Turkish relative time for list rows ("şimdi", "12 dk", "3 sa", "2 g").
 * Future timestamps (misdated feed items) read as "şimdi" rather than negative.
 */
export function formatRelativeTime(value: string | null | undefined, now: number = Date.now()): string {
  const parsed = parseTimestamp(value);
  if (!Number.isFinite(parsed)) return '—';
  const minutes = Math.floor((now - parsed) / 60_000);
  if (minutes < 1) return 'şimdi';
  if (minutes < 60) return `${minutes} dk`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} sa`;
  return `${Math.floor(minutes / 1440)} g`;
}

/** "az önce", "12 dk önce": for sentences. */
export function formatAgo(value: string | number | null | undefined, now: number = Date.now()): string {
  const iso = typeof value === 'number' ? new Date(value).toISOString() : value;
  const text = formatRelativeTime(iso, now);
  if (text === '—') return text;
  return text === 'şimdi' ? 'az önce' : `${text.replace(/ g$/, ' gün').replace(/ sa$/, ' saat')} önce`;
}

/** Istanbul midnights inside [from, to]. Türkiye has had a fixed UTC+3 since 2016. */
export function istanbulMidnights(from: number, to: number): number[] {
  const OFFSET = 3 * 3_600_000;
  const out: number[] = [];
  for (let t = Math.ceil((from + OFFSET) / DAY) * DAY - OFFSET; t <= to; t += DAY) out.push(t);
  return out;
}
