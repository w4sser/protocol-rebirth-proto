let n = 0;
/** A pr_runlog_v1-shaped raid as the game stores it. */
export function rawRaid(o: { outcome?: string | null; dur?: number; events?: { t: number; type: string; [k: string]: unknown }[]; seed?: number; mode?: string; ftue?: boolean; v?: string; ua?: string; session?: Record<string, unknown> } = {}) {
  n++;
  const dur = o.dur ?? 120_000;
  return {
    v: o.v ?? '2.41.3', raidId: o.seed ?? 1000 + n, seed: o.seed ?? 1000 + n, mode: o.mode ?? 'depth', ftue: !!o.ftue, area: 'bunker',
    device: { w: 844, h: 390, dpr: 3, touch: true, ua: o.ua ?? 'ios' },
    events: o.events ?? [{ t: 1000, type: 'first_move' }, { t: 4000, type: 'first_shot' }],
    idleGaps: 0,
    totals: o.outcome === null ? null : { outcome: o.outcome ?? 'extracted', durationMs: dur, zonesReached: 1, enemiesKilled: 2, shotsFired: 10, shotsHit: 5, damageTaken: 20, lootValue: 50, idleGaps: 0 },
    ...(o.session ? { session: o.session } : {}),
  };
}
