// Synthetic fixtures for tests and visual development ONLY. They are written to a separate database
// (data/demo.db, `npm run dev -- --demo`) and the UI shows a DEMO DATA banner whenever they are loaded.
// Nothing here is a real measurement.
import type { Store } from './db';
import { importLinear, importMarketing, importPerf, importRunLog } from './service';
import { normalizeGithubPr } from '../src/core/dev';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Synthetic run-log records in the pr_runlog_v1 shape, with session blocks (2.41.3+ format). */
export function syntheticRunLog(opts: { seed?: number; raids?: number; withSession?: boolean; startMs?: number } = {}): unknown[] {
  const r = rng(opts.seed ?? 7);
  const out: unknown[] = [];
  let wall = opts.startMs ?? Date.UTC(2026, 11, 10, 18, 0);
  let sid = 'demo-s1';
  let prevSid: string | null = null;
  for (let i = 0; i < (opts.raids ?? 40); i++) {
    const ftue = i < 4;
    const mode = ftue ? 'node' : r() < 0.5 ? 'deadair' : 'depth';
    const v = i < 20 ? '2.41.3' : '2.41.4';
    const roll = r();
    const outcome = roll < 0.45 ? 'extracted' : roll < 0.85 ? 'died' : roll < 0.95 ? 'timeout' : 'abandoned';
    const dur = Math.round(60_000 + r() * 300_000);
    const events: any[] = [];
    const neverMove = ftue && r() < 0.15;
    if (!neverMove) {
      events.push({ t: Math.round(800 + r() * 4000), type: 'first_move' });
      if (r() > 0.1) {
        events.push({ t: Math.round(5000 + r() * 15000), type: 'first_shot' });
        if (r() > 0.15) {
          events.push({ t: Math.round(12000 + r() * 20000), type: 'first_hit' });
          if (r() > 0.2) events.push({ t: Math.round(20000 + r() * 30000), type: 'first_kill' });
        }
      }
      if (r() > 0.3) events.push({ t: Math.round(30000 + r() * 40000), type: 'loot_collected', item: 'scrap', rarity: 'common', value: 20 });
    }
    events.push({ t: 0, type: 'area_entered', zone: 1 });
    if (r() > 0.5) { events.push({ t: 50000, type: 'choice', zone: 1, kind: 'deeper' }); events.push({ t: 50001, type: 'area_entered', zone: 2 }); }
    else events.push({ t: 50000, type: 'choice', zone: 1, kind: 'extract' });
    if (outcome === 'died') events.push({ t: dur, type: 'death', cause: r() < 0.6 ? 'Sentry projectile' : 'Rusher melee', zone: r() < 0.5 ? 1 : 2 });
    if (outcome === 'extracted') events.push({ t: dur, type: 'extract', zone: 1, cleared: true });
    events.sort((a, b) => a.t - b.t);
    const shots = neverMove ? 0 : Math.round(r() * 60);
    const rec: any = {
      v, raidId: `demo-${i}`, seed: `demo-${i}`, mode, ftue, area: 'bunker',
      device: { w: 932, h: 430, dpr: 3, touch: true, ua: r() < 0.7 ? 'ios' : 'android' },
      events, idleGaps: Math.floor(r() * 5),
      totals: {
        outcome, durationMs: dur, zonesReached: 1 + Math.round(r()), enemiesKilled: Math.round(r() * 12), shotsFired: shots,
        shotsHit: Math.round(shots * (0.2 + r() * 0.4)), damageTaken: Math.round(r() * 120), lootValue: Math.round(r() * 300), idleGaps: Math.floor(r() * 5),
      },
    };
    rec.totals.idleGaps = rec.idleGaps;
    if (opts.withSession !== false) {
      const resultSeen = !(ftue && outcome !== 'extracted');
      rec.session = { rid: `demo-rid-${i}`, sid, prevSid, start: i > 0 && ftue ? 'auto_retry' : 'voluntary', startedAt: wall, endedAt: wall + dur, resultSeenAt: resultSeen ? wall + dur + 2000 : null, returnedAt: null };
      const gapMin = r() < 0.55 ? 1 + r() * 4 : r() < 0.7 ? 12 + r() * 15 : 40 + r() * 600;
      wall = wall + dur + gapMin * 60_000;
      if (gapMin > 30) { prevSid = sid; sid = `demo-s${i + 2}`; }
    }
    out.push(rec);
  }
  return out;
}

export function seedDemo(store: Store): void {
  importRunLog(store, JSON.stringify(syntheticRunLog()), 'DEMO synthetic run log');
  const perf = (v: string, spikes: number, avg: number) => [
    'Protocol Rebirth performance log', `version: ${v}`, 'area: bunker', 'quality: high', 'pixelRatio: 2', 'viewport: 932x430',
    'device: Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', `frames: 3000, avg ${avg} ms (${Math.round(1000 / avg)} fps), worst 140 ms, spikes over 50 ms: ${spikes}`,
    '- 3.2 s: 80 ms | level 1 room radio | +2 shader', '    load done enemies/rusher.glb (120 ms before)',
  ].join('\n');
  importPerf(store, perf('2.41.3', 9, 18.2), { filename: 'DEMO perf 2.41.3' });
  importPerf(store, perf('2.41.4', 4, 17.1), { filename: 'DEMO perf 2.41.4' });
  const content = Array.from({ length: 14 }, (_, i) => {
    const fmt = ['rules', 'pov', 'fact', 'mystery', 'list'][i % 5];
    return { id: `DEMO-${i + 1}`, title: `DEMO video ${i + 1}`, durationS: 10 + (i % 4) * 12, format: fmt, formatStatus: 'confirmed', hook: i % 3 === 0 ? 'impossible_object' : 'curiosity', hookStatus: 'suggested', frame0Object: i % 3 === 0, frame0ObjectStatus: 'confirmed', publications: [{ platform: 'tiktok', publishedAt: `2026-12-${String(4 + i).padStart(2, '0')} 12:30` }, { platform: 'instagram', publishedAt: `2026-12-${String(4 + i).padStart(2, '0')} 12:30` }] };
  });
  const r = rng(3);
  const observations = content.flatMap((c, i) => ['tiktok', 'instagram'].map((platform) => ({
    contentId: c.id, platform, observedAt: `2026-12-${String(5 + i).padStart(2, '0')} 12:00`, precision: 'exact',
    metrics: { views: Math.round(60 + r() * (platform === 'instagram' && i % 3 === 0 ? 1500 : 60)), avgWatchS: Math.round((2 + r() * 10) * 10) / 10, pctWatched: Math.round(12 + r() * 30 + (i % 3 === 0 ? 8 : 0)), completionRate: Math.round(2 + r() * 9) },
  })));
  const snapshots = Array.from({ length: 10 }, (_, i) => ({ platform: 'tiktok', observedAt: `2026-12-${String(7 + i).padStart(2, '0')} 10:43`, window: 'rolling_7d', metric: 'views', value: 800 + Math.round(r() * 900) }))
    .concat(Array.from({ length: 10 }, (_, i) => ({ platform: 'tiktok', observedAt: `2026-12-${String(7 + i).padStart(2, '0')} 10:43`, window: 'lifetime', metric: 'followers', value: 4 + Math.floor(i / 4) })));
  importMarketing(store, JSON.stringify({ caveats: ['DEMO DATA: synthetic numbers for visual development.'], content, observations, snapshots }), 'DEMO marketing');
  importLinear(store, JSON.stringify([
    { identifier: 'DEMO-1', title: 'DEMO: turret too weak', state: { name: 'In Progress', type: 'started' }, priority: 2, labels: ['playtest'], createdAt: '2026-12-01T10:00:00Z' },
    { identifier: 'DEMO-2', title: 'DEMO: popup overlaps HUD', state: { name: 'Done', type: 'completed' }, priority: 3, labels: ['bug'], createdAt: '2026-12-02T10:00:00Z', completedAt: '2026-12-09T10:00:00Z' },
    { identifier: 'DEMO-3', title: 'DEMO: FTUE players miss the shoot stick', state: { name: 'Todo', type: 'unstarted' }, priority: 1, labels: ['playtest', 'ux'], createdAt: '2026-12-05T10:00:00Z' },
  ]), 'DEMO linear');
  store.replaceAll('pr', Array.from({ length: 24 }, (_, i) => normalizeGithubPr({
    number: 1000 + i, title: `DEMO: ${['fix raid soft-lock', 'turret reads as boss', 'perf: shader warm-up', 'docs: run log', 'HUD readability'][i % 5]} (2.41.${i % 6})`,
    state: i < 2 ? 'open' : 'closed', created_at: new Date(Date.UTC(2026, 11, 1 + Math.floor(i / 2), 9)).toISOString(),
    merged_at: i < 2 ? null : new Date(Date.UTC(2026, 11, 1 + Math.floor(i / 2), 15)).toISOString(), labels: [], html_url: `https://example.invalid/demo/${i}`,
  })).map((p) => ({ key: p.key, data: p })));
  store.setSource('github', { status: 'connected', success: true, message: 'DEMO: synthetic pull requests' });
}
