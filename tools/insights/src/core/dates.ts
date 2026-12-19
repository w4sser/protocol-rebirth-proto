// UTC internally, Europe/Stockholm for display and for calendar buckets (weeks/months are Stockholm calendar periods).
export const TZ = 'Europe/Stockholm';
const DAY = 86_400_000;

function parts(ms: number): Record<string, number> {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const out: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') out[p.type] = parseInt(p.value, 10);
  return out;
}

/** Offset of Stockholm from UTC at instant `ms`, in minutes (60 in winter, 120 in summer). */
export function stockholmOffsetMinutes(ms: number): number {
  const p = parts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** Convert a Stockholm wall-clock date (YYYY-MM-DD) and optional time (HH:MM) to a UTC ISO string. */
export function stockholmToUtc(date: string, time = '00:00'): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0);
  let ms = guess - stockholmOffsetMinutes(guess) * 60000;
  ms = guess - stockholmOffsetMinutes(ms) * 60000; // settle across a DST edge
  return new Date(ms).toISOString();
}

/** Parse a date/time from an import. Strings with an explicit zone (Z or +hh:mm) are taken as is;
 *  bare "YYYY-MM-DD[ HH:MM]" values are Stockholm wall-clock time. Returns null when unparseable. */
export function parseImportDate(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return new Date(raw).toISOString();
  const s = String(raw).trim();
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(s)) {
    const ms = Date.parse(s);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/);
  if (!m) return null;
  return stockholmToUtc(m[1], m[2] ?? '00:00');
}

export function fmtDate(iso: string | number | null | undefined): string {
  if (iso == null) return '—';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}
export function fmtDateTime(iso: string | number | null | undefined): string {
  if (iso == null) return '—';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
export function fmtShortDate(iso: string | number | null | undefined): string {
  if (iso == null) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(iso));
}

/** Stockholm calendar day key YYYY-MM-DD. */
export function dayKey(iso: string | number): string {
  const p = parts(typeof iso === 'number' ? iso : Date.parse(iso));
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
export function monthKey(iso: string | number): string {
  return dayKey(iso).slice(0, 7);
}
/** ISO-8601 week key (Monday start) of the Stockholm calendar day, e.g. 2026-W51. */
export function weekKey(iso: string | number): string {
  const [y, m, d] = dayKey(iso).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / DAY + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
/** Monday (Stockholm) of an ISO week key, as YYYY-MM-DD. */
export function weekStart(key: string): string {
  const [ys, ws] = key.split('-W');
  const y = Number(ys);
  const w = Number(ws);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const dow = jan4.getUTCDay() || 7;
  const monday = new Date(jan4.getTime() + ((w - 1) * 7 - (dow - 1)) * DAY);
  return monday.toISOString().slice(0, 10);
}

export interface Range { from: number; to: number } // epoch ms, [from, to)
export type RangePreset = '7d' | '14d' | '30d' | '90d' | 'all';
export const PRESET_DAYS: Record<Exclude<RangePreset, 'all'>, number> = { '7d': 7, '14d': 14, '30d': 30, '90d': 90 };

export function presetRange(preset: RangePreset, now: number, earliest?: number | null): Range {
  if (preset === 'all') return { from: earliest ?? now - 365 * DAY, to: now + 1 };
  return { from: now - PRESET_DAYS[preset] * DAY, to: now + 1 };
}
/** The equal-length period immediately before `r`. */
export function previousRange(r: Range): Range {
  const len = r.to - r.from;
  return { from: r.from - len, to: r.from };
}
export function inRange(iso: string | null | undefined, r: Range): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return ms >= r.from && ms < r.to;
}
export function hoursBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / 3_600_000;
}
export function ageLabel(hours: number | null): string {
  if (hours == null) return 'age unknown';
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} d`;
}
export function relativeAge(iso: string | null, now: number): string {
  if (!iso) return 'never';
  const h = (now - Date.parse(iso)) / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
