import { describe, expect, it } from 'vitest';
import { parseRunLogText } from '../src/core/runlog';
import { outcomeSummary, funnel, filterRaids, EMPTY_GAME_FILTER, oneMoreRaid, stopPoint, deathAnalysis, durationSummary } from '../src/core/game';
import { rawRaid } from './helpers';

const parse = (list: unknown[]) => parseRunLogText(JSON.stringify(list), 'b').raids.map((r) => r.record);

describe('game analytics', () => {
  it('extraction rate uses finished raids only', () => {
    const raids = parse([rawRaid(), rawRaid({ outcome: 'died' }), rawRaid({ outcome: 'timeout' }), rawRaid({ outcome: null })]);
    const o = outcomeSummary(raids);
    expect(o.unfinished).toBe(1);
    expect(o.counts.died).toBe(1);
    expect(o.extraction.value).toBeCloseTo(1 / 3);
    expect(o.extraction.den).toBe(3);
  });
  it('duration median is over finished raids', () => {
    const raids = parse([rawRaid({ dur: 60_000 }), rawRaid({ dur: 180_000 }), rawRaid({ dur: 120_000, outcome: 'died' })]);
    expect(durationSummary(raids).medianS).toBe(120);
  });
  it('funnel counts each step and its median time', () => {
    const raids = parse([
      rawRaid({ events: [{ t: 1000, type: 'first_move' }, { t: 3000, type: 'first_shot' }, { t: 4000, type: 'first_hit' }] }),
      rawRaid({ outcome: 'died', events: [{ t: 2000, type: 'first_move' }] }),
      rawRaid({ outcome: 'died', events: [] }),
    ]);
    const f = funnel(raids);
    const by = Object.fromEntries(f.map((s) => [s.id, s]));
    expect(by.start.reached).toBe(3);
    expect(by.move.reached).toBe(2);
    expect(by.move.medianTimeS).toBe(1.5);
    expect(by.shot.reached).toBe(1);
    expect(by.shot.fromPrev).toBe(0.5);
    expect(by.extract.reached).toBe(1);
  });
  it('separates "never fired" from "fought and lost"', () => {
    const [never, fought] = parse([
      rawRaid({ outcome: 'died', events: [{ t: 1, type: 'first_move' }] }),
      rawRaid({ outcome: 'died', events: [{ t: 1, type: 'first_move' }, { t: 2, type: 'first_shot' }, { t: 3, type: 'first_hit' }, { t: 4, type: 'first_kill' }] }),
    ]);
    expect(stopPoint(never)).toBe('moved_no_shot');
    expect(stopPoint(fought)).toBe('fought_then_failed');
  });
  it('filters by device, mode, FTUE and outcome', () => {
    const raids = parse([rawRaid({ ua: 'android', mode: 'node' }), rawRaid({ ftue: true }), rawRaid({ outcome: 'died' })]);
    expect(filterRaids(raids, { ...EMPTY_GAME_FILTER, device: ['android'] })).toHaveLength(1);
    expect(filterRaids(raids, { ...EMPTY_GAME_FILTER, mode: ['node'] })).toHaveLength(1);
    expect(filterRaids(raids, { ...EMPTY_GAME_FILTER, ftue: 'ftue' })).toHaveLength(1);
    expect(filterRaids(raids, { ...EMPTY_GAME_FILTER, ftue: 'normal' })).toHaveLength(2);
    expect(filterRaids(raids, { ...EMPTY_GAME_FILTER, outcome: ['died'] })).toHaveLength(1);
  });
  it('death analysis groups by cause', () => {
    const raids = parse([
      rawRaid({ outcome: 'died', events: [{ t: 5, type: 'death', cause: 'Rusher melee', zone: 1 }] }),
      rawRaid({ outcome: 'died', events: [{ t: 5, type: 'death', cause: 'Rusher melee', zone: 2 }] }),
    ]);
    const d = deathAnalysis(raids);
    expect(d.byCause[0]).toMatchObject({ key: 'Rusher melee', n: 2 });
  });
});

describe('One More Raid Rate', () => {
  const min = 60_000;
  const sess = (rid: string, startedAt: number, extra: Record<string, unknown> = {}) => ({ rid, sid: 's1', prevSid: null, start: 'voluntary', startedAt, endedAt: startedAt + 2 * min, resultSeenAt: startedAt + 2 * min, ...extra });
  it('is not measurable without session data', () => {
    const r = oneMoreRaid(parse([rawRaid(), rawRaid()]));
    expect(r.measurable).toBe(false);
    expect(r.rate).toBeNull();
    expect(r.withoutSession).toBe(2);
  });
  it('counts voluntary starts within 10 minutes; the last raid is censored', () => {
    const raids = parse([
      rawRaid({ session: sess('a', 0) }),
      rawRaid({ session: sess('b', 5 * min) }), // starts 3 min after a ended
      rawRaid({ session: sess('c', 30 * min) }), // starts 23 min after b ended
    ]);
    const r = oneMoreRaid(raids);
    expect(r.eligible).toBe(2);
    expect(r.oneMore).toBe(1);
    expect(r.rate).toBe(0.5);
    expect(r.excluded.censored).toBe(1);
  });
  it('an automatic FTUE retry is not a voluntary one-more raid, but counts as a next start', () => {
    const raids = parse([
      rawRaid({ outcome: 'died', session: sess('a', 0) }),
      rawRaid({ session: sess('b', 3 * min, { start: 'auto_retry' }) }),
    ]);
    const r = oneMoreRaid(raids);
    expect(r.oneMore).toBe(0);
    expect(r.nextStart.started).toBe(1);
  });
  it('raids whose result screen was never seen are excluded from the denominator', () => {
    const raids = parse([
      rawRaid({ session: sess('a', 0, { resultSeenAt: null }) }),
      rawRaid({ session: sess('b', 3 * min) }),
    ]);
    const r = oneMoreRaid(raids);
    expect(r.eligible).toBe(0);
    expect(r.excluded.noResultScreen).toBe(1);
    expect(r.measurable).toBe(false);
  });
});
