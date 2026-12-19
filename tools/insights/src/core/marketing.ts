// Marketing import (CSV/JSON) and audience analytics.
// Integrity rules applied here:
//  - per-post numbers are lifetime-to-date readings; we pick ONE reading per post (latest, or the one closest
//    to a chosen age) and never add readings of the same post together;
//  - platform totals keep their window (rolling 7 d, 28 d, lifetime...) and are only charted against the same window;
//  - a blank cell is "not measured", never 0.
import {
  FORMATS, HOOKS, PLATFORMS, SNAPSHOT_WINDOWS, VIDEO_METRICS,
  type ChannelSnapshot, type ContentItem, type ContentOverride, type Format, type Hook, type LabelStatus, type MarketingData,
  type Platform, type Precision, type Publication, type Quality, type SnapshotWindow, type VideoMetric, type VideoObservation,
} from './types';
import { hoursBetween, parseImportDate } from './dates';
import { median } from './stats';

// ---------------------------------------------------------------- CSV
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const src = text.replace(/^\uFEFF/, '');
  const delim = detectDelimiter(src);
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}
function detectDelimiter(text: string): string {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = [',', ';', '\t'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}
export function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const OBSERVATION_COLUMNS = [
  'transmission', 'content_id', 'title', 'platform', 'published_at', 'published_at_precision', 'url', 'duration_s',
  'format', 'format_status', 'hook', 'hook_status', 'frame0_object', 'frame0_object_status',
  'observed_at', 'observed_at_precision', 'views', 'avg_watch_s', 'pct_watched', 'completion_rate',
  'likes', 'comments', 'shares', 'saves', 'follows_gained', 'profile_visits', 'website_visits', 'quality', 'notes', 'source_ref',
] as const;
export const SNAPSHOT_COLUMNS = ['platform', 'observed_at', 'observed_at_precision', 'window', 'metric', 'value', 'quality', 'notes', 'source_ref'] as const;

const METRIC_COLUMN: Record<string, VideoMetric> = {
  views: 'views', avg_watch_s: 'avgWatchS', pct_watched: 'pctWatched', completion_rate: 'completionRate', likes: 'likes',
  comments: 'comments', shares: 'shares', saves: 'saves', follows_gained: 'followsGained', profile_visits: 'profileVisits', website_visits: 'websiteVisits',
};

export function templateCsv(kind: 'observations' | 'snapshots'): string {
  if (kind === 'snapshots') {
    return [
      SNAPSHOT_COLUMNS.join(','),
      '# example: tiktok,2026-12-15 20:00,approximate,rolling_7d,views,1200,complete,"TikTok Studio overview",marketing-log 2026-12-15',
      '# windows: rolling_7d | rolling_28d | last_48h | last_24h | lifetime | default_period ; metrics: views, followers, profileVisits, likes, comments, shares, watchHours, visits, members, forYouPct, searchPct',
    ].join('\n') + '\n';
  }
  return [
    OBSERVATION_COLUMNS.join(','),
    '# example: 17,T017,"if you ever see a submarine…",instagram,2026-12-13 12:30,exact,,39.3,rules,confirmed,impossible_object,confirmed,yes,confirmed,2026-12-14 11:45,approximate,1869,19,,,20,,,3,,,,complete,"family accounts may inflate likes",marketing-log 2026-12-14',
    '# dates without a zone are Europe/Stockholm time. Leave a cell blank when the platform does not report it (blank = not measured, not 0).',
    `# platform: ${PLATFORMS.join(' | ')} ; format: ${FORMATS.join(' | ')} ; hook: ${HOOKS.join(' | ')} ; *_status: confirmed | suggested | unknown`,
  ].join('\n') + '\n';
}

// ---------------------------------------------------------------- value parsing
export function parseNumber(raw: unknown): number | null {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  let s = String(raw).trim().replace(/\s/g, '').replace(/%$/, '').replace(/s$/i, '');
  if (!s || s === '-' || s === '–' || /^n\/?a$/i.test(s)) return null;
  let mult = 1;
  if (/k$/i.test(s)) { mult = 1000; s = s.slice(0, -1); }
  else if (/m$/i.test(s)) { mult = 1_000_000; s = s.slice(0, -1); }
  s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * mult * 1000) / 1000 : null;
}
const FORMAT_ALIASES: Record<string, Format> = {
  rules: 'rules', 'if you ever': 'rules', 'rules / "if you ever..."': 'rules', pov: 'pov', fact: 'fact', 'eerie fact': 'fact', facts: 'fact',
  mystery: 'mystery', storytelling: 'mystery', 'mystery / storytelling': 'mystery', story: 'mystery', reveal: 'reveal', reveals: 'reveal', list: 'list', other: 'other',
};
const HOOK_ALIASES: Record<string, Hook> = {
  impossible_object: 'impossible_object', 'impossible object': 'impossible_object', 'impossible object visible in frame 0': 'impossible_object',
  direct_warning: 'direct_warning', 'direct warning': 'direct_warning', curiosity: 'curiosity', 'curiosity / mystery': 'curiosity', mystery: 'curiosity',
  pov_discovery: 'pov_discovery', 'pov discovery': 'pov_discovery', educational_fact: 'educational_fact', 'educational fact': 'educational_fact',
  other: 'other', unknown: 'other', 'other / unknown': 'other',
};
export function parseFormat(raw: unknown): Format | null | 'invalid' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  return FORMAT_ALIASES[s] ?? 'invalid';
}
export function parseHook(raw: unknown): Hook | null | 'invalid' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  return HOOK_ALIASES[s] ?? 'invalid';
}
function parseStatus(raw: unknown, hasValue: boolean): LabelStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'confirmed' || s === 'suggested' || s === 'unknown') return s;
  return hasValue ? 'suggested' : 'unknown'; // never silently promote to confirmed
}
function parseBool(raw: unknown): boolean | null | 'invalid' {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim().toLowerCase();
  if (['yes', 'y', 'true', '1', 'ja'].includes(s)) return true;
  if (['no', 'n', 'false', '0', 'nej'].includes(s)) return false;
  if (['unknown', '?', ''].includes(s)) return null;
  return 'invalid';
}
function parsePlatform(raw: unknown): Platform | null {
  const aliases: Record<string, Platform> = { 'youtube shorts': 'youtube', yt: 'youtube', ig: 'instagram', fb: 'facebook', cloudflare: 'website', tt: 'tiktok' };
  const s = String(raw ?? '').trim().toLowerCase();
  if (aliases[s]) return aliases[s];
  return (PLATFORMS as readonly string[]).includes(s) ? (s as Platform) : null;
}
const precision = (raw: unknown): Precision => (String(raw ?? '').trim().toLowerCase() === 'exact' ? 'exact' : 'approximate');
const quality = (raw: unknown): Quality => {
  const s = String(raw ?? '').trim().toLowerCase();
  return (['complete', 'partial', 'missing', 'uncertain'] as const).includes(s as Quality) ? (s as Quality) : 'complete';
};

// ---------------------------------------------------------------- import
export interface MarketingParse {
  data: MarketingData;
  errors: string[];
  warnings: string[];
}
const emptyData = (): MarketingData => ({ content: [], publications: [], observations: [], snapshots: [], caveats: [] });

export function contentIdFor(transmission: number | null, explicit: string | null, title: string | null): string | null {
  if (explicit) return explicit.trim();
  if (transmission != null) return `T${String(transmission).padStart(3, '0')}`;
  if (title) return `C-${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
  return null;
}

export function parseMarketingInput(text: string, filename: string | null): MarketingParse {
  const t = text.trim();
  if (!t) return { data: emptyData(), errors: ['Nothing to import: the file is empty.'], warnings: [] };
  if (t.startsWith('{') || t.startsWith('[')) return parseMarketingJson(t, filename);
  return parseMarketingCsv(t, filename);
}

export function parseMarketingCsv(text: string, filename: string | null): MarketingParse {
  const rows = parseCsv(text).filter((r) => !r[0]?.trim().startsWith('#'));
  const out: MarketingParse = { data: emptyData(), errors: [], warnings: [] };
  if (rows.length < 2) { out.errors.push('The CSV needs a header row and at least one data row.'); return out; }
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (r: string[], name: string) => { const i = header.indexOf(name); return i >= 0 ? (r[i] ?? '').trim() : ''; };
  const isSnapshots = header.includes('window') && header.includes('metric') && header.includes('value');
  const src = filename ? `CSV ${filename}` : 'CSV import';
  if (isSnapshots) {
    rows.slice(1).forEach((r, i) => {
      const line = i + 2;
      const res = buildSnapshot({
        platform: col(r, 'platform'), observedAt: col(r, 'observed_at'), precision: col(r, 'observed_at_precision'), window: col(r, 'window'),
        metric: col(r, 'metric'), value: col(r, 'value'), quality: col(r, 'quality'), notes: col(r, 'notes'), sourceRef: col(r, 'source_ref') || `${src}, row ${line}`,
      });
      if (typeof res === 'string') out.errors.push(`Row ${line}: ${res}`);
      else out.data.snapshots.push(res);
    });
    return out;
  }
  const missing = ['platform', 'observed_at'].filter((c) => !header.includes(c));
  if (missing.length) { out.errors.push(`Missing required column(s): ${missing.join(', ')}. Download the template to see the expected header.`); return out; }
  if (!header.includes('transmission') && !header.includes('content_id') && !header.includes('title')) {
    out.errors.push('Each row needs transmission, content_id or title to know which video it describes.');
    return out;
  }
  const unknownCols = header.filter((h) => h && !(OBSERVATION_COLUMNS as readonly string[]).includes(h));
  if (unknownCols.length) out.warnings.push(`Ignored unknown column(s): ${unknownCols.join(', ')}`);
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const obj: Record<string, string> = {};
    header.forEach((h, j) => { obj[h] = (r[j] ?? '').trim(); });
    const res = addObservationRow(out.data, obj, `${src}, row ${line}`);
    if (res.error) out.errors.push(`Row ${line}: ${res.error}`);
    out.warnings.push(...res.warnings.map((w) => `Row ${line}: ${w}`));
  });
  return out;
}

function addObservationRow(data: MarketingData, o: Record<string, string>, fallbackSrc: string): { error?: string; warnings: string[] } {
  const warnings: string[] = [];
  const platform = parsePlatform(o.platform);
  if (!platform) return { error: `unknown platform "${o.platform}"`, warnings };
  const transmission = parseNumber(o.transmission);
  const id = contentIdFor(transmission, o.content_id || null, o.title || null);
  if (!id) return { error: 'no transmission, content_id or title', warnings };
  const sourceRef = o.source_ref || fallbackSrc;
  // content metadata (first row wins for each field; later rows can fill blanks)
  let c = data.content.find((x) => x.id === id);
  if (!c) {
    c = { id, transmission, title: o.title || id, durationS: null, format: null, formatStatus: 'unknown', hook: null, hookStatus: 'unknown', frame0Object: null, frame0ObjectStatus: 'unknown', sourceRef };
    data.content.push(c);
  }
  if (c.durationS == null) c.durationS = parseNumber(o.duration_s);
  const fmt = parseFormat(o.format);
  if (fmt === 'invalid') warnings.push(`unknown format "${o.format}" left blank`);
  else if (fmt && !c.format) { c.format = fmt; c.formatStatus = parseStatus(o.format_status, true); }
  const hook = parseHook(o.hook);
  if (hook === 'invalid') warnings.push(`unknown hook "${o.hook}" left blank`);
  else if (hook && !c.hook) { c.hook = hook; c.hookStatus = parseStatus(o.hook_status, true); }
  const f0 = parseBool(o.frame0_object);
  if (f0 === 'invalid') warnings.push(`frame0_object "${o.frame0_object}" is not yes/no, left blank`);
  else if (f0 != null && c.frame0Object == null) { c.frame0Object = f0; c.frame0ObjectStatus = parseStatus(o.frame0_object_status, true); }
  if (o.notes && !c.notes) c.notes = o.notes;
  // publication
  const pubKey = `${id}|${platform}`;
  const publishedAt = parseImportDate(o.published_at);
  if (o.published_at && !publishedAt) warnings.push(`published_at "${o.published_at}" not understood`);
  let pub = data.publications.find((p) => p.key === pubKey);
  if (!pub) {
    pub = { key: pubKey, contentId: id, platform, publishedAt, publishedAtPrecision: precision(o.published_at_precision || 'exact'), url: o.url || null, sourceRef };
    data.publications.push(pub);
  } else {
    if (!pub.publishedAt && publishedAt) pub.publishedAt = publishedAt;
    if (!pub.url && o.url) pub.url = o.url;
  }
  // observation (optional: a row can describe a publication only)
  const metrics: Partial<Record<VideoMetric, number>> = {};
  for (const [colName, m] of Object.entries(METRIC_COLUMN)) {
    const v = parseNumber(o[colName]);
    if (o[colName] && v == null) warnings.push(`${colName} "${o[colName]}" is not a number, left blank`);
    if (v != null) metrics[m] = v;
  }
  if (!o.observed_at) {
    if (Object.keys(metrics).length) return { error: 'metrics without observed_at: when was this measured?', warnings };
    return { warnings };
  }
  const observedAt = parseImportDate(o.observed_at);
  if (!observedAt) return { error: `observed_at "${o.observed_at}" not understood (use YYYY-MM-DD HH:MM, Stockholm time)`, warnings };
  if (!Object.keys(metrics).length) warnings.push('observation has no metric values');
  data.observations.push({
    key: `${id}|${platform}|${observedAt}`, contentId: id, platform, observedAt, observedAtPrecision: precision(o.observed_at_precision),
    metrics, quality: quality(o.quality), notes: o.notes || undefined, sourceRef,
  });
  return { warnings };
}

function buildSnapshot(o: { platform: string; observedAt: string; precision: string; window: string; metric: string; value: string | number; quality: string; notes: string; sourceRef: string }): ChannelSnapshot | string {
  const platform = parsePlatform(o.platform);
  if (!platform) return `unknown platform "${o.platform}"`;
  const observedAt = parseImportDate(o.observedAt);
  if (!observedAt) return `observed_at "${o.observedAt}" not understood`;
  if (!(SNAPSHOT_WINDOWS as readonly string[]).includes(o.window)) return `window "${o.window}" must be one of ${SNAPSHOT_WINDOWS.join(', ')}`;
  if (!o.metric) return 'metric is empty';
  const value = parseNumber(o.value);
  if (value == null) return `value "${o.value}" is not a number (leave the row out when not measured)`;
  return {
    key: `${platform}|${o.metric}|${o.window}|${observedAt}`, platform, observedAt, observedAtPrecision: precision(o.precision),
    window: o.window as SnapshotWindow, metric: o.metric, value, quality: quality(o.quality), notes: o.notes || undefined, sourceRef: o.sourceRef,
  };
}

/** JSON import: { caveats?, content: [{..., publications: [...]}], observations: [...], snapshots: [...] }. */
export function parseMarketingJson(text: string, filename: string | null): MarketingParse {
  const out: MarketingParse = { data: emptyData(), errors: [], warnings: [] };
  let d: any;
  try { d = JSON.parse(text); } catch (e) { out.errors.push(`Not valid JSON: ${(e as Error).message}`); return out; }
  if (Array.isArray(d)) d = { observations: d };
  if (!d || typeof d !== 'object') { out.errors.push('Expected a JSON object with content/observations/snapshots arrays.'); return out; }
  const src = filename ? `JSON ${filename}` : 'JSON import';
  (Array.isArray(d.caveats) ? d.caveats : []).forEach((c: any, i: number) => {
    const textC = typeof c === 'string' ? c : c?.text;
    if (textC) out.data.caveats.push({ key: `caveat:${i}:${String(textC).slice(0, 40)}`, text: String(textC), sourceRef: c?.sourceRef ?? src });
  });
  (Array.isArray(d.content) ? d.content : []).forEach((c: any, i: number) => {
    const transmission = parseNumber(c.transmission);
    const id = contentIdFor(transmission, c.id ?? null, c.title ?? null);
    if (!id) { out.errors.push(`content[${i}]: needs id, transmission or title`); return; }
    const fmt = parseFormat(c.format);
    const hook = parseHook(c.hook);
    const f0 = parseBool(c.frame0Object);
    if (fmt === 'invalid') out.warnings.push(`content ${id}: unknown format "${c.format}" left blank`);
    if (hook === 'invalid') out.warnings.push(`content ${id}: unknown hook "${c.hook}" left blank`);
    const item: ContentItem = {
      id, transmission, title: c.title ?? id, durationS: parseNumber(c.durationS),
      format: fmt === 'invalid' ? null : fmt, formatStatus: parseStatus(c.formatStatus, !!fmt && fmt !== 'invalid'),
      hook: hook === 'invalid' ? null : hook, hookStatus: parseStatus(c.hookStatus, !!hook && hook !== 'invalid'),
      frame0Object: f0 === 'invalid' ? null : f0, frame0ObjectStatus: parseStatus(c.frame0ObjectStatus, f0 != null && f0 !== 'invalid'),
      notes: c.notes, sourceRef: c.sourceRef ?? src,
    };
    out.data.content.push(item);
    (Array.isArray(c.publications) ? c.publications : []).forEach((p: any) => {
      const platform = parsePlatform(p.platform);
      if (!platform) { out.errors.push(`content ${id}: unknown platform "${p.platform}"`); return; }
      const publishedAt = parseImportDate(p.publishedAt);
      out.data.publications.push({ key: `${id}|${platform}`, contentId: id, platform, publishedAt, publishedAtPrecision: precision(p.precision ?? 'exact'), url: p.url ?? null, sourceRef: p.sourceRef ?? item.sourceRef });
    });
  });
  (Array.isArray(d.observations) ? d.observations : []).forEach((o: any, i: number) => {
    const platform = parsePlatform(o.platform);
    const id = contentIdFor(parseNumber(o.transmission), o.contentId ?? null, o.title ?? null);
    const observedAt = parseImportDate(o.observedAt);
    if (!platform || !id || !observedAt) { out.errors.push(`observations[${i}]: needs platform, contentId/transmission and a valid observedAt`); return; }
    const metrics: Partial<Record<VideoMetric, number>> = {};
    for (const m of VIDEO_METRICS) { const v = parseNumber(o.metrics?.[m]); if (v != null) metrics[m] = v; }
    if (!out.data.content.some((c) => c.id === id)) out.warnings.push(`observations[${i}]: ${id} has no content entry; created a bare one`);
    if (!out.data.content.some((c) => c.id === id)) out.data.content.push({ id, transmission: parseNumber(o.transmission), title: o.title ?? id, durationS: null, format: null, formatStatus: 'unknown', hook: null, hookStatus: 'unknown', frame0Object: null, frame0ObjectStatus: 'unknown', sourceRef: src });
    out.data.observations.push({ key: `${id}|${platform}|${observedAt}`, contentId: id, platform, observedAt, observedAtPrecision: precision(o.precision), metrics, quality: quality(o.quality), notes: o.notes, sourceRef: o.sourceRef ?? src });
  });
  (Array.isArray(d.snapshots) ? d.snapshots : []).forEach((s: any, i: number) => {
    const res = buildSnapshot({ platform: s.platform, observedAt: s.observedAt, precision: s.precision, window: s.window, metric: s.metric, value: s.value, quality: s.quality, notes: s.notes ?? '', sourceRef: s.sourceRef ?? `${src}, snapshot ${i + 1}` });
    if (typeof res === 'string') out.errors.push(`snapshots[${i}]: ${res}`);
    else out.data.snapshots.push(res);
  });
  if (!out.data.content.length && !out.data.observations.length && !out.data.snapshots.length && !out.errors.length) out.errors.push('No content, observations or snapshots found in the JSON.');
  return out;
}

// ---------------------------------------------------------------- analytics
export function applyOverrides(content: ContentItem[], overrides: ContentOverride[]): ContentItem[] {
  const by = new Map(overrides.map((o) => [o.contentId, o]));
  return content.map((c) => {
    const o = by.get(c.id);
    if (!o) return c;
    const n = { ...c };
    if (o.format !== undefined) { n.format = o.format; n.formatStatus = o.formatStatus ?? (o.format ? 'confirmed' : 'unknown'); }
    if (o.hook !== undefined) { n.hook = o.hook; n.hookStatus = o.hookStatus ?? (o.hook ? 'confirmed' : 'unknown'); }
    if (o.frame0Object !== undefined) { n.frame0Object = o.frame0Object; n.frame0ObjectStatus = o.frame0ObjectStatus ?? (o.frame0Object == null ? 'unknown' : 'confirmed'); }
    return n;
  });
}

export type AgeMode = 'latest' | '24h' | '48h' | '7d';
export const AGE_WINDOWS: Record<Exclude<AgeMode, 'latest'>, { target: number; min: number; max: number; label: string }> = {
  '24h': { target: 24, min: 12, max: 36, label: 'about 24 h after publishing (12–36 h)' },
  '48h': { target: 48, min: 30, max: 72, label: 'about 48 h after publishing (30–72 h)' },
  '7d': { target: 168, min: 120, max: 240, label: 'about 7 days after publishing (5–10 d)' },
};

export interface MarketingFilter {
  platforms: Platform[];
  formats: Format[];
  hooks: Hook[];
  frame0: 'all' | 'yes' | 'no' | 'unknown';
  duration: 'all' | 'short' | 'medium' | 'long';
  transmissionMin: number | null;
  transmissionMax: number | null;
  search: string;
  confirmedOnly: boolean;
}
export const EMPTY_MARKETING_FILTER: MarketingFilter = {
  platforms: [], formats: [], hooks: [], frame0: 'all', duration: 'all', transmissionMin: null, transmissionMax: null, search: '', confirmedOnly: false,
};

export interface PostRow {
  content: ContentItem;
  publication: Publication;
  observation: VideoObservation | null; // chosen reading
  ageH: number | null; // age of the chosen reading
  observationCount: number;
  engagement: number | null;
}

export function durationBucket(s: number | null): MarketingFilter['duration'] | null {
  if (s == null) return null;
  return s <= 15 ? 'short' : s <= 30 ? 'medium' : 'long';
}

export function matchesContent(c: ContentItem, f: MarketingFilter): boolean {
  const okStatus = (st: LabelStatus) => !f.confirmedOnly || st === 'confirmed';
  if (f.formats.length && (!c.format || !f.formats.includes(c.format) || !okStatus(c.formatStatus))) return false;
  if (f.hooks.length && (!c.hook || !f.hooks.includes(c.hook) || !okStatus(c.hookStatus))) return false;
  if (f.frame0 === 'yes' && (c.frame0Object !== true || !okStatus(c.frame0ObjectStatus))) return false;
  if (f.frame0 === 'no' && (c.frame0Object !== false || !okStatus(c.frame0ObjectStatus))) return false;
  if (f.frame0 === 'unknown' && c.frame0Object != null) return false;
  if (f.duration !== 'all' && durationBucket(c.durationS) !== f.duration) return false;
  if (f.transmissionMin != null && (c.transmission == null || c.transmission < f.transmissionMin)) return false;
  if (f.transmissionMax != null && (c.transmission == null || c.transmission > f.transmissionMax)) return false;
  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    if (!`${c.id} ${c.title} ${c.notes ?? ''}`.toLowerCase().includes(q)) return false;
  }
  return true;
}

export function pickObservation(obs: VideoObservation[], publishedAt: string | null, mode: AgeMode): { obs: VideoObservation | null; ageH: number | null } {
  if (!obs.length) return { obs: null, ageH: null };
  const sorted = [...obs].sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  if (mode === 'latest') {
    const o = sorted[sorted.length - 1];
    return { obs: o, ageH: publishedAt ? hoursBetween(publishedAt, o.observedAt) : null };
  }
  if (!publishedAt) return { obs: null, ageH: null }; // cannot age-match without a publish time
  const w = AGE_WINDOWS[mode];
  let best: VideoObservation | null = null;
  let bestD = Infinity;
  for (const o of sorted) {
    const age = hoursBetween(publishedAt, o.observedAt);
    if (age < w.min || age > w.max) continue;
    const d = Math.abs(age - w.target);
    if (d < bestD) { best = o; bestD = d; }
  }
  return { obs: best, ageH: best ? hoursBetween(publishedAt, best.observedAt) : null };
}

export function postRows(m: MarketingData, f: MarketingFilter, mode: AgeMode, range?: { from: number; to: number } | null): PostRow[] {
  const obsBy = new Map<string, VideoObservation[]>();
  for (const o of m.observations) {
    const k = `${o.contentId}|${o.platform}`;
    obsBy.set(k, [...(obsBy.get(k) ?? []), o]);
  }
  const contentBy = new Map(m.content.map((c) => [c.id, c]));
  const rows: PostRow[] = [];
  for (const p of m.publications) {
    const c = contentBy.get(p.contentId);
    if (!c) continue;
    if (f.platforms.length && !f.platforms.includes(p.platform)) continue;
    if (!matchesContent(c, f)) continue;
    if (range) {
      if (!p.publishedAt) continue;
      const ms = Date.parse(p.publishedAt);
      if (ms < range.from || ms >= range.to) continue;
    }
    const list = obsBy.get(p.key) ?? [];
    const pick = pickObservation(list, p.publishedAt, mode);
    const met = pick.obs?.metrics;
    const engParts = met ? [met.likes, met.comments, met.shares, met.saves].filter((x): x is number => x != null) : [];
    rows.push({ content: c, publication: p, observation: pick.obs, ageH: pick.ageH, observationCount: list.length, engagement: engParts.length ? engParts.reduce((a, b) => a + b, 0) : null });
  }
  return rows;
}

export type GroupKey = 'format' | 'hook' | 'frame0';
export interface GroupStat {
  key: string;
  label: string;
  n: number; // posts with any reading in this group
  metrics: Record<'views' | 'pctWatched' | 'avgWatchS' | 'completionRate', { median: number | null; n: number }>;
  ageRangeH: [number, number] | null;
  suggestedCount: number; // how many posts carry a not-confirmed label
}
export function groupOf(c: ContentItem, by: GroupKey): { key: string; label: string; status: LabelStatus } | null {
  if (by === 'format') return c.format ? { key: c.format, label: c.format, status: c.formatStatus } : null;
  if (by === 'hook') return c.hook ? { key: c.hook, label: c.hook, status: c.hookStatus } : null;
  if (c.frame0Object == null) return null;
  return { key: c.frame0Object ? 'yes' : 'no', label: c.frame0Object ? 'Concrete object in frame 0' : 'No concrete object in frame 0', status: c.frame0ObjectStatus };
}
export function compareGroups(rows: PostRow[], by: GroupKey): GroupStat[] {
  const groups = new Map<string, { label: string; rows: PostRow[]; suggested: number }>();
  for (const r of rows) {
    if (!r.observation) continue;
    const g = groupOf(r.content, by);
    if (!g) continue;
    const e = groups.get(g.key) ?? { label: g.label, rows: [], suggested: 0 };
    e.rows.push(r);
    if (g.status !== 'confirmed') e.suggested++;
    groups.set(g.key, e);
  }
  return [...groups.entries()].map(([key, e]) => {
    const metric = (m: VideoMetric) => {
      const vals = e.rows.map((r) => r.observation!.metrics[m] ?? null);
      return { median: median(vals), n: vals.filter((v) => v != null).length };
    };
    const ages = e.rows.map((r) => r.ageH).filter((a): a is number => a != null);
    return {
      key, label: e.label, n: e.rows.length,
      metrics: { views: metric('views'), pctWatched: metric('pctWatched'), avgWatchS: metric('avgWatchS'), completionRate: metric('completionRate') },
      ageRangeH: ages.length ? ([Math.min(...ages), Math.max(...ages)] as [number, number]) : null,
      suggestedCount: e.suggested,
    };
  }).sort((a, b) => b.n - a.n);
}

/** Platform comparison: median latest views per post. */
export function platformSummary(m: MarketingData, f: MarketingFilter, range?: { from: number; to: number } | null) {
  const rows = postRows(m, { ...f, platforms: [] }, 'latest', range);
  const by = new Map<Platform, PostRow[]>();
  for (const r of rows) if (r.observation?.metrics.views != null) by.set(r.publication.platform, [...(by.get(r.publication.platform) ?? []), r]);
  return [...by.entries()].map(([platform, list]) => ({
    platform, n: list.length,
    medianViews: median(list.map((r) => r.observation!.metrics.views ?? null)),
    maxViews: Math.max(...list.map((r) => r.observation!.metrics.views ?? 0)),
    best: list.reduce((a, b) => ((b.observation!.metrics.views ?? 0) > (a.observation!.metrics.views ?? 0) ? b : a)),
  })).sort((a, b) => (b.medianViews ?? 0) - (a.medianViews ?? 0));
}

/** Series for one platform metric in ONE window, for charting. Never mixes windows. */
export function snapshotSeries(m: MarketingData, platform: Platform, metric: string, window: SnapshotWindow) {
  return m.snapshots
    .filter((s) => s.platform === platform && s.metric === metric && s.window === window)
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
}

/** Follower (or member) change over a range from lifetime snapshots: last reading at/before range end minus last
 *  reading at/before range start. Null when either reading is missing. */
export function lifetimeChange(m: MarketingData, platform: Platform, metric: string, range: { from: number; to: number }) {
  const s = snapshotSeries(m, platform, metric, 'lifetime');
  const before = (t: number) => [...s].reverse().find((x) => Date.parse(x.observedAt) <= t) ?? null;
  const end = before(range.to);
  const start = before(range.from);
  if (!end) return null;
  return { platform, start: start?.value ?? null, end: end.value, delta: start ? end.value - start.value : null, startAt: start?.observedAt ?? null, endAt: end.observedAt };
}

export function lastObservedAt(m: MarketingData, platform?: Platform): string | null {
  const all = [
    ...m.observations.filter((o) => !platform || o.platform === platform).map((o) => o.observedAt),
    ...m.snapshots.filter((s) => !platform || s.platform === platform).map((s) => s.observedAt),
  ];
  return all.length ? all.reduce((a, b) => (a > b ? a : b)) : null;
}
