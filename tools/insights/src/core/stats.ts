// Small, explicit statistics helpers. Every function ignores null/undefined/NaN instead of treating them as 0
// (missing is not zero) and returns null when there is nothing to compute from.

export type Num = number | null | undefined;

export function clean(values: Num[]): number[] {
  return values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
}

export function median(values: Num[]): number | null {
  const a = clean(values).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

/** Linear-interpolated percentile (p in 0..100) over raw samples. Never call this on averages. */
export function percentile(values: Num[], p: number): number | null {
  const a = clean(values).sort((x, y) => x - y);
  if (!a.length) return null;
  if (a.length === 1) return a[0];
  const rank = (Math.min(100, Math.max(0, p)) / 100) * (a.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  return a[lo] + (a[hi] - a[lo]) * (rank - lo);
}

export function mean(values: Num[]): number | null {
  const a = clean(values);
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
}

export function sum(values: Num[]): number | null {
  const a = clean(values);
  return a.length ? a.reduce((s, v) => s + v, 0) : null;
}

export interface Rate { num: number; den: number; value: number | null }
export function rate(num: number, den: number): Rate {
  return { num, den, value: den > 0 ? num / den : null };
}

/** Relative change from `prev` to `cur`; null when either side is missing or prev is 0. */
export function change(cur: Num, prev: Num): number | null {
  if (typeof cur !== 'number' || typeof prev !== 'number' || !Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
  return (cur - prev) / Math.abs(prev);
}

export interface Bin { from: number; to: number; count: number; label: string }
/** Fixed-width histogram. `width` is chosen from the data range when not given. */
export function histogram(values: Num[], opts: { bins?: number; width?: number; fmt?: (v: number) => string } = {}): Bin[] {
  const a = clean(values);
  if (!a.length) return [];
  const min = Math.min(...a);
  const max = Math.max(...a);
  const bins = opts.bins ?? Math.min(12, Math.max(4, Math.ceil(Math.sqrt(a.length))));
  const raw = opts.width ?? ((max - min) / bins || 1);
  const width = niceStep(raw);
  const start = Math.floor(min / width) * width;
  const count = Math.floor((max - start) / width) + 1;
  const fmt = opts.fmt ?? ((v: number) => String(Math.round(v * 100) / 100));
  const out: Bin[] = Array.from({ length: count }, (_, i) => ({ from: start + i * width, to: start + (i + 1) * width, count: 0, label: '' }));
  for (const v of a) {
    const i = Math.min(out.length - 1, Math.floor((v - start) / width));
    out[i].count++;
  }
  for (const b of out) b.label = `${fmt(b.from)}–${fmt(b.to)}`;
  return out;
}

function niceStep(raw: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

export function groupBy<T, K extends string>(items: T[], key: (t: T) => K | null | undefined): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const it of items) {
    const k = key(it);
    if (k == null) continue;
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}

/** Evidence strength label from sample sizes. Deliberately conservative for small creative tests. */
export function confidenceFromN(minGroupN: number): 'insufficient' | 'low' | 'medium' | 'high' {
  if (minGroupN < 3) return 'insufficient';
  if (minGroupN < 8) return 'low';
  if (minGroupN < 20) return 'medium';
  return 'high';
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Stable 53-bit string hash (cyrb53) used for duplicate detection of records without ids. */
export function hashString(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** JSON.stringify with sorted keys so equal objects hash equally. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
