import { describe, expect, it } from 'vitest';
import { parseRunLogText, raidKey, mergeRaid } from '../src/core/runlog';
import { rawRaid } from './helpers';

describe('run log import', () => {
  it('accepts an array, {raids}, or one record', () => {
    const a = rawRaid(), b = rawRaid();
    expect(parseRunLogText(JSON.stringify([a, b]), 'b1').raids).toHaveLength(2);
    expect(parseRunLogText(JSON.stringify({ raids: [a] }), 'b1').raids).toHaveLength(1);
    expect(parseRunLogText(JSON.stringify(a), 'b1').raids).toHaveLength(1);
  });
  it('rejects invalid input with a clear message', () => {
    expect(parseRunLogText('{not json', 'b').errors[0]).toMatch(/Not valid JSON/);
    expect(parseRunLogText('[]', 'b').errors[0]).toMatch(/empty/);
    expect(parseRunLogText('{"foo":1}', 'b').errors[0]).toMatch(/Expected/);
    const p = parseRunLogText(JSON.stringify([rawRaid(), 42, 'x']), 'b');
    expect(p.raids).toHaveLength(1);
    expect(p.errors.length).toBe(2);
  });
  it('normalizes fields and keeps missing outcome as unfinished, not death', () => {
    const p = parseRunLogText(JSON.stringify([rawRaid({ outcome: null })]), 'b');
    expect(p.raids[0].record.outcome).toBeNull();
    expect(p.raids[0].record.deviceClass).toBe('ios');
  });
  it('flags unknown outcomes without counting them', () => {
    const p = parseRunLogText(JSON.stringify([rawRaid({ outcome: 'exploded' })]), 'b');
    expect(p.raids[0].record.outcome).toBeNull();
    expect(p.warnings.join(' ')).toMatch(/exploded/);
  });
  it('marks a 200-event timeline as truncated', () => {
    const events = Array.from({ length: 200 }, (_, i) => ({ t: i, type: 'loot_collected' }));
    expect(parseRunLogText(JSON.stringify([rawRaid({ events })]), 'b').raids[0].record.eventsTruncated).toBe(true);
  });
  it('dedup key: identical records collide, FTUE retries with the same seed do not when the body differs', () => {
    const a = rawRaid({ seed: 5, dur: 1000 }), b = rawRaid({ seed: 5, dur: 2000 });
    expect(raidKey(a as any)).toBe(raidKey(JSON.parse(JSON.stringify(a))));
    expect(raidKey(a as any)).not.toBe(raidKey(b as any));
  });
  it('uses the session rid when present, and merges late session fields', () => {
    const s = { rid: 'r1', sid: 's1', prevSid: null, start: 'voluntary', startedAt: 1_000 };
    const first = parseRunLogText(JSON.stringify([rawRaid({ session: s })]), 'b').raids[0].record;
    const later = parseRunLogText(JSON.stringify([rawRaid({ session: { ...s, resultSeenAt: 5_000 } })]), 'c').raids[0].record;
    expect(first.key).toBe('rid:r1');
    expect(later.key).toBe('rid:r1');
    const merged = mergeRaid(first, later);
    expect(merged.session?.resultSeenAt).toBe(5_000);
    expect(merged.batch).toEqual(first.batch);
  });
});
