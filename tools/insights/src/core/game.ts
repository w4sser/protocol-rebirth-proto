// Gameplay analytics over normalized run-log records. Pure functions, no I/O.
import type { RaidOutcome, RaidRecord } from './types';
import { groupBy, median, percentile, rate, type Rate } from './stats';

export interface GameFilter {
  device: string[]; // device classes
  mode: string[];
  ftue: 'all' | 'ftue' | 'normal';
  area: string[];
  outcome: string[];
  version: string[];
  includeUndated: boolean;
}
export const EMPTY_GAME_FILTER: GameFilter = { device: [], mode: [], ftue: 'all', area: [], outcome: [], version: [], includeUndated: true };

export function filterRaids(raids: RaidRecord[], f: GameFilter, range?: { from: number; to: number } | null): RaidRecord[] {
  return raids.filter((r) => {
    if (f.device.length && !f.device.includes(r.deviceClass)) return false;
    if (f.mode.length && !f.mode.includes(r.mode ?? 'unknown')) return false;
    if (f.ftue === 'ftue' && !r.ftue) return false;
    if (f.ftue === 'normal' && r.ftue) return false;
    if (f.area.length && !f.area.includes(r.area ?? 'unknown')) return false;
    if (f.outcome.length && !f.outcome.includes(r.outcome ?? 'unfinished')) return false;
    if (f.version.length && !f.version.includes(r.v ?? 'unknown')) return false;
    if (range) {
      if (!r.startedAt) return f.includeUndated;
      const ms = Date.parse(r.startedAt);
      if (ms < range.from || ms >= range.to) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------- outcomes
export interface OutcomeSummary {
  total: number;
  finished: number; // records with a known outcome
  unfinished: number; // missing/unknown outcome: never treated as deaths
  counts: Record<RaidOutcome, number>;
  extraction: Rate; // extracted / finished
}
export function outcomeSummary(raids: RaidRecord[]): OutcomeSummary {
  const counts: Record<RaidOutcome, number> = { extracted: 0, died: 0, timeout: 0, abandoned: 0 };
  let unfinished = 0;
  for (const r of raids) {
    if (r.outcome) counts[r.outcome]++;
    else unfinished++;
  }
  const finished = raids.length - unfinished;
  return { total: raids.length, finished, unfinished, counts, extraction: rate(counts.extracted, finished) };
}

export function durationSummary(raids: RaidRecord[]) {
  const d = raids.map((r) => (r.durationMs == null ? null : r.durationMs / 1000));
  const n = d.filter((x) => x != null).length;
  return { n, medianS: median(d), p25S: percentile(d, 25), p75S: percentile(d, 75), valuesS: d.filter((x): x is number => x != null) };
}

export interface Breakdown { key: string; n: number; extraction: Rate; medianDurationS: number | null; deaths: number }
export function breakdown(raids: RaidRecord[], by: (r: RaidRecord) => string): Breakdown[] {
  return [...groupBy(raids, by).entries()]
    .map(([key, list]) => {
      const o = outcomeSummary(list);
      return { key, n: list.length, extraction: o.extraction, medianDurationS: durationSummary(list).medianS, deaths: o.counts.died };
    })
    .sort((a, b) => b.n - a.n);
}

// ---------------------------------------------------------------- FTUE funnel
export const FUNNEL_STEPS = [
  { id: 'start', label: 'Raid started' },
  { id: 'move', label: 'First movement' },
  { id: 'shot', label: 'First shot' },
  { id: 'hit', label: 'First hit' },
  { id: 'kill', label: 'First kill' },
  { id: 'loot', label: 'First loot' },
  { id: 'extract', label: 'Extracted' },
] as const;
export type FunnelStepId = (typeof FUNNEL_STEPS)[number]['id'];

export interface FunnelStep {
  id: FunnelStepId;
  label: string;
  reached: number;
  /** Raids where we can tell whether this step happened (truncated timelines are unknown for event steps). */
  known: number;
  fromStart: number | null; // reached / raids known at start
  fromPrev: number | null; // reached / reached at previous step (same known population)
  medianTimeS: number | null;
}

function stepTime(r: RaidRecord, id: FunnelStepId): number | null | 'unknown' {
  if (id === 'start') return 0;
  if (id === 'extract') {
    if (r.outcome === 'extracted') return r.firsts.extract ?? r.durationMs ?? null;
    return r.outcome ? null : 'unknown';
  }
  const t = r.firsts[id];
  if (t != null) return t;
  return r.eventsTruncated ? 'unknown' : null;
}

export function funnel(raids: RaidRecord[]): FunnelStep[] {
  const out: FunnelStep[] = [];
  let prevReached: RaidRecord[] | null = null;
  for (const s of FUNNEL_STEPS) {
    const status = raids.map((r) => ({ r, t: stepTime(r, s.id) }));
    const known = status.filter((x) => x.t !== 'unknown');
    const reachedList = known.filter((x) => x.t != null);
    const times = s.id === 'start' ? [] : reachedList.map((x) => (x.t as number) / 1000);
    let fromPrev: number | null = 1;
    if (prevReached) {
      const pool = prevReached.filter((r) => stepTime(r, s.id) !== 'unknown');
      fromPrev = pool.length ? pool.filter((r) => stepTime(r, s.id) != null).length / pool.length : null;
    }
    out.push({
      id: s.id, label: s.label, reached: reachedList.length, known: known.length,
      fromStart: raids.length ? reachedList.length / raids.length : null,
      fromPrev, medianTimeS: median(times),
    });
    prevReached = reachedList.map((x) => x.r);
  }
  return out;
}

/** Where a raid stopped progressing. Separates "never fired" (controls/clarity problem) from
 *  "fought and lost" (difficulty problem). */
export type StopPoint = 'never_moved' | 'moved_no_shot' | 'shot_no_hit' | 'hit_no_kill' | 'fought_then_failed' | 'extracted' | 'unfinished';
export const STOP_LABEL: Record<StopPoint, string> = {
  never_moved: 'Never moved', moved_no_shot: 'Moved, never fired', shot_no_hit: 'Fired, never hit',
  hit_no_kill: 'Hit, never killed', fought_then_failed: 'Got a kill, then failed', extracted: 'Extracted', unfinished: 'Unfinished record',
};
export function stopPoint(r: RaidRecord): StopPoint {
  if (!r.outcome) return 'unfinished';
  if (r.outcome === 'extracted') return 'extracted';
  if (r.firsts.move == null) return 'never_moved';
  if (r.firsts.shot == null) return 'moved_no_shot';
  if (r.firsts.hit == null) return 'shot_no_hit';
  if (r.firsts.kill == null) return 'hit_no_kill';
  return 'fought_then_failed';
}
export function stopPoints(raids: RaidRecord[]): { id: StopPoint; label: string; n: number }[] {
  const order: StopPoint[] = ['never_moved', 'moved_no_shot', 'shot_no_hit', 'hit_no_kill', 'fought_then_failed', 'extracted', 'unfinished'];
  const c = new Map<StopPoint, number>();
  for (const r of raids) c.set(stopPoint(r), (c.get(stopPoint(r)) ?? 0) + 1);
  return order.map((id) => ({ id, label: STOP_LABEL[id], n: c.get(id) ?? 0 }));
}

// ---------------------------------------------------------------- deaths, combat, loot
export function deathAnalysis(raids: RaidRecord[]) {
  const died = raids.filter((r) => r.outcome === 'died');
  const byCause = [...groupBy(died, (r) => r.deathCause ?? 'Unknown cause').entries()].map(([k, l]) => ({ key: k, n: l.length })).sort((a, b) => b.n - a.n);
  const byZone = [...groupBy(died, (r) => `${r.mode ?? '?'} · zone ${r.deathZone ?? '?'}`).entries()].map(([k, l]) => ({ key: k, n: l.length })).sort((a, b) => b.n - a.n);
  // Danger = deaths in a zone / raids that entered it (only zones logged with area_entered).
  const entries = new Map<string, number>();
  for (const r of raids) for (const z of new Set(r.areasEntered)) entries.set(`${r.mode ?? '?'} · zone ${z}`, (entries.get(`${r.mode ?? '?'} · zone ${z}`) ?? 0) + 1);
  const danger = byZone
    .filter((z) => entries.has(z.key))
    .map((z) => ({ key: z.key, deaths: z.n, entered: entries.get(z.key)!, rate: z.n / entries.get(z.key)! }))
    .sort((a, b) => b.rate - a.rate);
  return { n: died.length, byCause, byZone, danger, timeToDeathS: died.map((r) => (r.durationMs == null ? null : r.durationMs / 1000)).filter((x): x is number => x != null) };
}

export function combatSummary(raids: RaidRecord[]) {
  const withShots = raids.filter((r) => r.shotsFired != null && r.shotsHit != null);
  const fired = withShots.reduce((s, r) => s + (r.shotsFired ?? 0), 0);
  const hit = withShots.reduce((s, r) => s + (r.shotsHit ?? 0), 0);
  const perRaidAcc = withShots.filter((r) => (r.shotsFired ?? 0) > 0).map((r) => (r.shotsHit ?? 0) / (r.shotsFired as number));
  return {
    n: raids.length,
    pooledAccuracy: rate(hit, fired),
    medianAccuracy: median(perRaidAcc),
    accuracyN: perRaidAcc.length,
    medianKills: median(raids.map((r) => r.enemiesKilled)),
    medianDamage: median(raids.map((r) => r.damageTaken)),
    medianFirstHitS: median(raids.map((r) => (r.firsts.hit == null ? null : r.firsts.hit / 1000))),
    medianFirstKillS: median(raids.map((r) => (r.firsts.kill == null ? null : r.firsts.kill / 1000))),
    firstHitN: raids.filter((r) => r.firsts.hit != null).length,
    firstKillN: raids.filter((r) => r.firsts.kill != null).length,
  };
}

export function lootSummary(raids: RaidRecord[]) {
  const ext = raids.filter((r) => r.outcome === 'extracted');
  const died = raids.filter((r) => r.outcome === 'died');
  const choices = raids.flatMap((r) => r.choices);
  const deeper = choices.filter((c) => c.kind === 'deeper').length;
  const extract = choices.filter((c) => c.kind === 'extract').length;
  return {
    medianCollected: median(raids.map((r) => r.lootCollected)),
    collectedN: raids.filter((r) => r.lootCollected != null).length,
    // The run log records collected value only. What reached the stash is not logged, so "extracted loot" is unavailable.
    extractedAvailable: false,
    medianCollectedInExtracted: median(ext.map((r) => r.lootCollected)),
    extractedRaidsN: ext.length,
    medianCarriedAtDeath: median(died.map((r) => r.lootCollected)),
    diedN: died.length,
    choices: { deeper, extract, deeperRate: rate(deeper, deeper + extract) },
  };
}

export function idleSummary(raids: RaidRecord[]) {
  const withIdle = raids.filter((r) => r.idleGaps != null);
  const buckets = [
    { key: '0 gaps', test: (g: number) => g === 0 },
    { key: '1–2 gaps', test: (g: number) => g >= 1 && g <= 2 },
    { key: '3+ gaps', test: (g: number) => g >= 3 },
  ].map((b) => {
    const list = withIdle.filter((r) => b.test(r.idleGaps as number) && r.outcome);
    const failed = list.filter((r) => r.outcome !== 'extracted').length;
    return { key: b.key, n: list.length, failure: rate(failed, list.length) };
  });
  const gaps = withIdle.map((r) => r.idleGaps as number);
  return {
    n: withIdle.length,
    mean: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    median: median(gaps),
    ftueMedian: median(withIdle.filter((r) => r.ftue).map((r) => r.idleGaps)),
    ftueN: withIdle.filter((r) => r.ftue).length,
    normalMedian: median(withIdle.filter((r) => !r.ftue).map((r) => r.idleGaps)),
    buckets,
  };
}

/** Learning curve: extraction rate by raid order on one device. Uses session chains when present, otherwise the
 *  order inside one export (exports are oldest first and come from one device). */
export function learningCurve(raids: RaidRecord[]) {
  const byDevice = new Map<string, RaidRecord[]>();
  for (const r of raids) {
    const dev = r.session ? `chain:${chainRootOf(r, raids)}` : r.batch ? `batch:${r.batch.id}` : null;
    if (!dev) continue;
    const list = byDevice.get(dev) ?? [];
    list.push(r);
    byDevice.set(dev, list);
  }
  const ordinal = new Map<number, RaidRecord[]>();
  let devices = 0;
  for (const list of byDevice.values()) {
    if (list.length < 2) continue;
    devices++;
    list.sort((a, b) => (a.session && b.session ? a.session.startedAt - b.session.startedAt : (a.batch?.index ?? 0) - (b.batch?.index ?? 0)));
    list.forEach((r, i) => {
      const k = Math.min(i + 1, 6); // 6 = "6th or later"
      ordinal.set(k, [...(ordinal.get(k) ?? []), r]);
    });
  }
  return {
    devices,
    points: [...ordinal.entries()].sort((a, b) => a[0] - b[0]).map(([k, list]) => ({ raid: k === 6 ? '6+' : String(k), n: list.length, extraction: outcomeSummary(list).extraction })),
  };
}

function chainRootOf(r: RaidRecord, all: RaidRecord[]): string {
  // Follow prevSid links back as far as the data goes.
  const sidPrev = new Map<string, string | null>();
  for (const x of all) if (x.session) sidPrev.set(x.session.sid, x.session.prevSid);
  let sid = r.session!.sid;
  const seen = new Set<string>();
  while (sidPrev.get(sid) && !seen.has(sid)) {
    seen.add(sid);
    sid = sidPrev.get(sid)!;
  }
  return sid;
}

// ---------------------------------------------------------------- One More Raid
export const OMR_WINDOW_MS = 10 * 60_000;
export const SESSION_GAP_MS = 30 * 60_000;

export interface OmrResult {
  measurable: boolean;
  withSession: number; // records carrying session data
  withoutSession: number; // pre-2.41.3 records, excluded
  eligible: number; // denominator of the primary KPI
  oneMore: number; // numerator
  rate: number | null;
  excluded: { noResultScreen: number; unfinished: number; censored: number };
  nextStart: { eligible: number; started: number; rate: number | null };
  sessions: number;
  medianRaidsPerSession: number | null;
}

/**
 * One More Raid Rate (primary product KPI).
 * Denominator: finished raids (known outcome) that have session data AND reached the result screen
 *   (session.resultSeenAt set), and whose follow-up is observable.
 * Numerator: those after which the same device started another raid VOLUNTARILY (session.start === 'voluntary';
 *   automatic FTUE retries do not count) within 10 minutes of the raid's end.
 * Exclusions: records without session data (logs from before 2.41.3); unfinished records; raids that never reached
 *   the result screen; censored raids, i.e. the latest raid of a device chain, because we cannot know whether a
 *   raid followed after the log was copied.
 * Next Raid Start Rate (secondary): same, but over every finished raid with session data regardless of result
 *   screen, counting any next start (voluntary or automatic) within 10 minutes.
 */
export function oneMoreRaid(raids: RaidRecord[]): OmrResult {
  const withS = raids.filter((r) => r.session);
  const res: OmrResult = {
    measurable: false, withSession: withS.length, withoutSession: raids.length - withS.length, eligible: 0, oneMore: 0, rate: null,
    excluded: { noResultScreen: 0, unfinished: 0, censored: 0 }, nextStart: { eligible: 0, started: 0, rate: null },
    sessions: new Set(withS.map((r) => r.session!.sid)).size,
    medianRaidsPerSession: null,
  };
  if (!withS.length) return res;
  const chains = new Map<string, RaidRecord[]>();
  for (const r of withS) {
    const root = chainRootOf(r, withS);
    chains.set(root, [...(chains.get(root) ?? []), r]);
  }
  for (const list of chains.values()) {
    list.sort((a, b) => a.session!.startedAt - b.session!.startedAt);
    list.forEach((r, i) => {
      const s = r.session!;
      if (!r.outcome) { res.excluded.unfinished++; return; }
      const next = list[i + 1];
      if (!next) { res.excluded.censored++; return; }
      const end = s.endedAt ?? (r.durationMs != null ? s.startedAt + r.durationMs : null);
      if (end == null) { res.excluded.unfinished++; return; }
      const gap = next.session!.startedAt - end;
      res.nextStart.eligible++;
      if (gap <= OMR_WINDOW_MS) res.nextStart.started++;
      if (s.resultSeenAt == null) { res.excluded.noResultScreen++; return; }
      res.eligible++;
      if (gap <= OMR_WINDOW_MS && next.session!.start === 'voluntary') res.oneMore++;
    });
  }
  res.rate = res.eligible ? res.oneMore / res.eligible : null;
  res.nextStart.rate = res.nextStart.eligible ? res.nextStart.started / res.nextStart.eligible : null;
  res.measurable = res.eligible > 0;
  const perSession = [...groupBy(withS, (r) => r.session!.sid).values()].map((l) => l.length);
  res.medianRaidsPerSession = median(perSession);
  return res;
}

export function distinctValues(raids: RaidRecord[]) {
  const u = (f: (r: RaidRecord) => string) => [...new Set(raids.map(f))].sort();
  return {
    device: u((r) => r.deviceClass), mode: u((r) => r.mode ?? 'unknown'), area: u((r) => r.area ?? 'unknown'),
    outcome: u((r) => r.outcome ?? 'unfinished'), version: u((r) => r.v ?? 'unknown'),
  };
}
