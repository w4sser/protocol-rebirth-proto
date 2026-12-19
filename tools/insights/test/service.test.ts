import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../server/db';
import { importRunLog, importMarketing, saveOverride, buildDataset } from '../server/service';
import { generateInsights } from '../src/core/insights';
import { syntheticRunLog } from '../server/demo';
import { rawRaid } from './helpers';

const env = { githubConfigured: false, linearConfigured: false, demo: false };
const fresh = () => new Store(join(mkdtempSync(join(tmpdir(), 'ins-')), 't.db'));

describe('store and importers', () => {
  it('re-importing the same run log is safe and keeps the original record', () => {
    const s = fresh();
    const text = JSON.stringify([rawRaid({ seed: 1 }), rawRaid({ seed: 2 })]);
    expect(importRunLog(s, text, 'a.json')).toMatchObject({ ok: true, added: 2, duplicates: 0 });
    expect(importRunLog(s, text, 'a.json')).toMatchObject({ added: 0, updated: 0, duplicates: 2 });
    const ds = buildDataset(s, env);
    expect(ds.raids).toHaveLength(2);
    expect(s.raw('raid', ds.raids[0].key)).toMatchObject({ seed: expect.any(Number) });
  });
  it('a failed import changes nothing and says why', () => {
    const s = fresh();
    const r = importRunLog(s, 'not json', null);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/JSON/);
    expect(buildDataset(s, env).raids).toHaveLength(0);
  });
  it('label edits survive a re-import and are confirmed', () => {
    const s = fresh();
    const csv = 'transmission,platform,published_at,observed_at,format,views\n17,TikTok,2026-12-01 18:00,2026-12-02 18:00,rules,100';
    importMarketing(s, csv, 'm.csv');
    expect(saveOverride(s, 'T017', { format: 'pov' }).ok).toBe(true);
    expect(saveOverride(s, 'T017', { format: 'nonsense' }).ok).toBe(false);
    importMarketing(s, csv, 'm.csv');
    const c = buildDataset(s, env).marketing.content.find((x) => x.id === 'T017')!;
    expect(c.format).toBe('pov');
    expect(c.formatStatus).toBe('confirmed');
  });
  it('sources without data report not imported / unavailable, never zero values', () => {
    const ds = buildDataset(fresh(), env);
    const st = Object.fromEntries(ds.sources.map((x) => [x.kind, x.status]));
    expect(st).toMatchObject({ raids: 'not_imported', perf: 'not_imported', marketing: 'not_imported', linear: 'unavailable' });
  });
});

describe('insights engine', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const ctx = { now, range: { from: now - 14 * 86400000, to: now }, prevRange: { from: now - 28 * 86400000, to: now - 14 * 86400000 } };
  it('says what is missing instead of inventing numbers', () => {
    const ins = generateInsights(buildDataset(fresh(), env), ctx);
    expect(ins.length).toBeGreaterThan(0);
    expect(ins.every((i) => i.kind === 'insufficient' || i.kind === 'info')).toBe(true);
    expect(ins.map((i) => i.title)).toContain('No raid telemetry imported');
  });
  it('raids from builds without session data give "not yet measured", not a rate', () => {
    const s = fresh();
    importRunLog(s, JSON.stringify([rawRaid(), rawRaid({ outcome: 'died' })]), null);
    const omr = generateInsights(buildDataset(s, env), ctx).find((i) => /One More Raid/i.test(i.title));
    expect(omr?.title).toMatch(/not yet measured/i);
  });
  it('every insight carries observation, sample, confidence, limits and a next step; output is deterministic', () => {
    const s = fresh();
    importRunLog(s, JSON.stringify(syntheticRunLog({ raids: 40, withSession: true, startMs: now - 5 * 86400000 })), 'demo.json');
    const ds = buildDataset(s, env);
    const a = generateInsights(ds, ctx), b = generateInsights(ds, ctx);
    expect(a).toEqual(b);
    for (const i of a) {
      expect(i.observation).toBeTruthy();
      expect(i.next).toBeTruthy();
      expect(i.limitation).toBeTruthy();
      expect(['insufficient', 'low', 'medium', 'high']).toContain(i.confidence);
    }
    expect(a.some((i) => /One More Raid Rate: \d+ %/.test(i.title))).toBe(true);
  });
});
