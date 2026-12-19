// Import + dataset assembly, independent of HTTP so it can be tested directly.
import type {
  ChannelSnapshot, ContentItem, ContentOverride, Dataset, ImportResult, Issue, PerfReport, Publication, PullRequest, RaidRecord,
  SourceKind, SourceStatus, VideoObservation,
} from '../src/core/types';
import { FORMATS, HOOKS } from '../src/core/types';
import { mergeRaid, parseRunLogText } from '../src/core/runlog';
import { parsePerfInput } from '../src/core/perf';
import { applyOverrides, parseMarketingInput } from '../src/core/marketing';
import { parseLinearInput } from '../src/core/dev';
import { parseImportDate } from '../src/core/dates';
import { hashString } from '../src/core/stats';
import type { Store } from './db';

const result = (errors: string[], warnings: string[], c = { added: 0, updated: 0, duplicates: 0 }): ImportResult => ({ ok: errors.length === 0 || c.added + c.updated + c.duplicates > 0, ...c, errors, warnings });
const addCounts = (a: { added: number; updated: number; duplicates: number }, b: { added: number; updated: number; duplicates: number }) => ({ added: a.added + b.added, updated: a.updated + b.updated, duplicates: a.duplicates + b.duplicates });

export function importRunLog(store: Store, text: string, filename: string | null): ImportResult {
  const batchId = `${new Date().toISOString().slice(0, 16).replace('T', ' ')}#${hashString(text).slice(0, 6)}`;
  const p = parseRunLogText(text, batchId);
  const counts = p.raids.length
    ? store.upsert<RaidRecord>('raid', p.raids.map((r) => ({ key: r.record.key, data: r.record, raw: r.raw, observedAt: r.record.startedAt })), mergeRaid)
    : { added: 0, updated: 0, duplicates: 0 };
  const res = result(p.errors, p.warnings, counts);
  if (!p.raids.length) res.ok = false;
  store.logImport('raids', filename, res);
  return res;
}

export function importPerf(store: Store, text: string, opts: { filename: string | null; capturedAt?: string | null; deviceLabel?: string | null }): ImportResult {
  const capturedAt = opts.capturedAt ? parseImportDate(opts.capturedAt) : null;
  const p = parsePerfInput(text, { capturedAt, deviceLabel: opts.deviceLabel ?? null, importedAt: new Date().toISOString(), filename: opts.filename });
  const counts = p.reports.length ? store.upsert<PerfReport>('perf', p.reports.map((r) => ({ key: r.report.key, data: r.report, raw: r.raw, observedAt: r.report.capturedAt }))) : { added: 0, updated: 0, duplicates: 0 };
  const res = result(p.errors, p.warnings, counts);
  if (!p.reports.length) res.ok = false;
  store.logImport('perf', opts.filename, res);
  return res;
}

export function importMarketing(store: Store, text: string, filename: string | null): ImportResult {
  const p = parseMarketingInput(text, filename);
  let c = { added: 0, updated: 0, duplicates: 0 };
  const d = p.data;
  // Content metadata merges: an import never wipes a label that a later row/override set.
  c = addCounts(c, store.upsert<ContentItem>('content', d.content.map((x) => ({ key: x.id, data: x })), (stored, inc) => ({
    ...stored, ...Object.fromEntries(Object.entries(inc).filter(([, v]) => v != null && v !== 'unknown')),
  } as ContentItem)));
  c = addCounts(c, store.upsert<Publication>('publication', d.publications.map((x) => ({ key: x.key, data: x })), (stored, inc) => ({
    ...stored, publishedAt: inc.publishedAt ?? stored.publishedAt, url: inc.url ?? stored.url,
  })));
  c = addCounts(c, store.upsert<VideoObservation>('observation', d.observations.map((x) => ({ key: x.key, data: x, observedAt: x.observedAt }))));
  c = addCounts(c, store.upsert<ChannelSnapshot>('snapshot', d.snapshots.map((x) => ({ key: x.key, data: x, observedAt: x.observedAt }))));
  c = addCounts(c, store.upsert('caveat', d.caveats.map((x) => ({ key: x.key, data: x }))));
  const res = result(p.errors, p.warnings, c);
  if (!d.content.length && !d.observations.length && !d.snapshots.length) res.ok = false;
  store.logImport('marketing', filename, res);
  return res;
}

export function importLinear(store: Store, text: string, filename: string | null): ImportResult {
  const p = parseLinearInput(text, filename);
  const counts = p.issues.length ? store.upsert<Issue>('issue', p.issues.map((i) => ({ key: i.key, data: i }))) : { added: 0, updated: 0, duplicates: 0 };
  const res = result(p.errors, p.warnings, counts);
  if (!p.issues.length) res.ok = false;
  store.logImport('linear', filename, res);
  if (res.ok) store.setSource('linear', { status: 'imported', success: true, message: `Imported from ${filename ?? 'pasted data'} (snapshot, not live)` });
  return res;
}

export function saveOverride(store: Store, contentId: string, patch: Record<string, unknown>): { ok: boolean; error?: string } {
  const content = store.all<ContentItem>('content').find((c) => c.id === contentId);
  if (!content) return { ok: false, error: `Unknown content ${contentId}` };
  const o: ContentOverride = { ...(store.all<ContentOverride>('override').find((x) => x.contentId === contentId) ?? { contentId, updatedAt: '' }) };
  const status = (v: unknown) => (v === 'confirmed' || v === 'suggested' || v === 'unknown' ? v : undefined);
  if ('format' in patch) {
    if (patch.format !== null && !(FORMATS as readonly string[]).includes(String(patch.format))) return { ok: false, error: 'invalid format' };
    o.format = patch.format as ContentOverride['format'];
    o.formatStatus = status(patch.formatStatus) ?? (patch.format ? 'confirmed' : 'unknown');
  }
  if ('hook' in patch) {
    if (patch.hook !== null && !(HOOKS as readonly string[]).includes(String(patch.hook))) return { ok: false, error: 'invalid hook' };
    o.hook = patch.hook as ContentOverride['hook'];
    o.hookStatus = status(patch.hookStatus) ?? (patch.hook ? 'confirmed' : 'unknown');
  }
  if ('frame0Object' in patch) {
    if (patch.frame0Object !== null && typeof patch.frame0Object !== 'boolean') return { ok: false, error: 'frame0Object must be true, false or null' };
    o.frame0Object = patch.frame0Object as boolean | null;
    o.frame0ObjectStatus = status(patch.frame0ObjectStatus) ?? (patch.frame0Object == null ? 'unknown' : 'confirmed');
  }
  o.updatedAt = new Date().toISOString();
  store.upsert('override', [{ key: contentId, data: o }]);
  return { ok: true };
}

export function sourceStatuses(store: Store, env: { githubConfigured: boolean; linearConfigured: boolean }): SourceStatus[] {
  const mk = (kind: SourceKind, fallback: SourceStatus['status'], count: number, message: string | null): SourceStatus => {
    const s = store.source(kind);
    const lastImport = store.lastImportAt(kind);
    if (kind === 'github' || kind === 'linear') {
      return { kind, status: (s?.status as SourceStatus['status']) ?? fallback, lastSuccessAt: s?.lastSuccessAt ?? null, lastAttemptAt: s?.lastAttemptAt ?? null, message: s?.message ?? message, count, meta: s?.meta ?? undefined };
    }
    return { kind, status: count ? 'imported' : 'not_imported', lastSuccessAt: lastImport, lastAttemptAt: lastImport, message: count ? null : message, count };
  };
  return [
    mk('github', env.githubConfigured ? 'not_imported' : 'not_imported', store.count('pr'), env.githubConfigured ? 'Token set. Press Refresh to fetch pull requests.' : 'No GITHUB_TOKEN: public API (60 requests/hour). Press Refresh to fetch.'),
    mk('linear', env.linearConfigured ? 'not_imported' : 'unavailable', store.count('issue'), env.linearConfigured ? 'Token set. Press Refresh to fetch issues.' : 'No LINEAR_API_KEY on the server. Set it, or import a Linear CSV export.'),
    mk('marketing', 'not_imported', store.count('observation') + store.count('snapshot'), 'Import the marketing CSV/JSON.'),
    mk('raids', 'not_imported', store.count('raid'), 'Paste a device run log (COPY RUN LOG).'),
    mk('perf', 'not_imported', store.count('perf'), 'Paste a perf-log report or a profiler JSON.'),
  ];
}

export function buildDataset(store: Store, env: { githubConfigured: boolean; linearConfigured: boolean; demo: boolean }): Dataset {
  const overrides = store.all<ContentOverride>('override');
  const meta = store.all<{ key: string; version: string; source: string; fetchedAt: string }>('meta');
  return {
    generatedAt: new Date().toISOString(),
    demo: env.demo,
    marketing: {
      content: applyOverrides(store.all<ContentItem>('content'), overrides),
      publications: store.all<Publication>('publication'),
      observations: store.all<VideoObservation>('observation'),
      snapshots: store.all<ChannelSnapshot>('snapshot'),
      caveats: store.all('caveat'),
    },
    raids: store.all<RaidRecord>('raid'),
    perf: store.all<PerfReport>('perf'),
    prs: store.all<PullRequest>('pr'),
    issues: store.all<Issue>('issue'),
    repoVersion: meta.find((m) => m.key === 'repoVersion') ?? null,
    sources: sourceStatuses(store, env),
    imports: store.imports(),
  };
}
