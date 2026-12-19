import { describe, expect, it } from 'vitest';
import { parseImportDate, stockholmToUtc, weekKey, presetRange, previousRange, inRange } from '../src/core/dates';
import { parsePerfInput, perfComparisons } from '../src/core/perf';
import { parseLinearInput, categorizePr, versionFromTitle, issueSummary, isDuplicate } from '../src/core/dev';

describe('dates', () => {
  it('converts Stockholm wall time across DST', () => {
    expect(stockholmToUtc('2026-01-15', '12:00')).toBe('2026-01-15T11:00:00.000Z');
    expect(stockholmToUtc('2026-07-15', '12:00')).toBe('2026-07-15T10:00:00.000Z');
    expect(stockholmToUtc('2026-03-29', '04:00')).toBe('2026-03-29T02:00:00.000Z');
  });
  it('keeps explicit zones and rejects junk', () => {
    expect(parseImportDate('2026-12-01T10:00:00Z')).toBe('2026-12-01T10:00:00.000Z');
    expect(parseImportDate('2026-12-01')).toBe('2026-11-30T23:00:00.000Z');
    expect(parseImportDate('yesterday')).toBeNull();
    expect(parseImportDate('')).toBeNull();
  });
  it('ISO weeks and ranges', () => {
    expect(weekKey('2026-12-28T12:00:00Z')).toBe('2026-W53');
    const now = Date.parse('2026-12-19T12:00:00Z');
    const r = presetRange('7d', now);
    const p = previousRange(r);
    expect(r.to - r.from).toBe(p.to - p.from);
    expect(p.to).toBe(r.from);
    expect(inRange('2026-12-18T00:00:00Z', r)).toBe(true);
    expect(inRange(null, r)).toBe(false);
  });
});

const LOG = `Protocol Rebirth performance log
version: 2.41.2
area: bunker
quality: high
pixelRatio: 2
viewport: 844x390
device: Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)
frames: 3000, avg 17.2 ms (58 fps), worst 140 ms, spikes over 50 ms: 2
- 3.2 s: 80 ms | level 1 room 2 | +2 shader
- 9.0 s: 140 ms | level 1 room 3`;

describe('performance import', () => {
  it('parses the perf log and never invents median or p95', () => {
    const p = parsePerfInput(LOG, { importedAt: '2026-12-19T00:00:00Z' });
    expect(p.errors).toEqual([]);
    const r = p.reports[0].report;
    expect(r).toMatchObject({ kind: 'perf-log', version: '2.41.2', frames: 3000, worstFrameMs: 140, spikesOver50: 2, medianFrameMs: null, p95FrameMs: null, deviceClass: 'ios' });
    expect(r.spikes).toHaveLength(2);
    expect(r.avgFps).toBeCloseTo(58.1, 1);
    expect(JSON.stringify(r)).not.toMatch(/Mozilla/);
  });
  it('parses profiler JSON with its own median and p95', () => {
    const json = JSON.stringify({ area: 'bunker', quality: 'high', userAgent: 'Android', viewport: { width: 932, height: 430, pixelRatio: 3 }, durationMs: 30000, warmupMs: 2000, frames: 1700, fps: 57, frameMs: { median: 16.8, p95: 24.1 } });
    const r = parsePerfInput(json, { importedAt: '2026-12-19T00:00:00Z', deviceLabel: 'Pixel 7' }).reports[0].report;
    expect(r).toMatchObject({ kind: 'profiler', medianFrameMs: 16.8, p95FrameMs: 24.1, worstFrameMs: null, version: null, deviceLabel: 'Pixel 7' });
  });
  it('rejects text that is not a perf report', () => {
    expect(parsePerfInput('hello', { importedAt: 'x' }).errors[0]).toMatch(/Protocol Rebirth performance log/);
    expect(parsePerfInput('', { importedAt: 'x' }).errors.length).toBe(1);
  });
  it('compares versions only like-for-like', () => {
    const a = parsePerfInput(LOG, { importedAt: 'x' }).reports[0].report;
    const b = parsePerfInput(LOG.replace('2.41.2', '2.41.3'), { importedAt: 'x' }).reports[0].report;
    const c = parsePerfInput(LOG.replace('2.41.2', '2.41.3').replace('quality: high', 'quality: low'), { importedAt: 'x' }).reports[0].report;
    const cmp = perfComparisons([a, b, c]);
    expect(cmp).toHaveLength(1);
    expect(cmp[0].versions.map((v: any) => v.version)).toEqual(['2.41.2', '2.41.3']);
  });
});

describe('development data', () => {
  it('categorizes PRs by label first, title as a marked guess', () => {
    expect(categorizePr('Fix crash', ['performance'])).toEqual({ category: 'performance', source: 'label' });
    expect(categorizePr('Fix crash on load', []).source).toBe('title');
    expect(versionFromTitle('DEAD AIR turret (2.41.2) (#382)')).toBe('2.41.2');
    expect(versionFromTitle('Docs only')).toBeNull();
  });
  it('reads a Linear CSV export and keeps canceled and duplicates apart', () => {
    const csv = 'ID,Title,Status,Priority,Labels,Created,Completed,Canceled\n' +
      'PRB-1,Turret too weak,Done,High,playtest,2026-12-01,2026-12-10,\n' +
      'PRB-2,Dup,Duplicate,Low,,2026-12-02,,2026-12-03\n' +
      'PRB-3,Popup,Todo,Urgent,"bug, ux",2026-12-04,,';
    const p = parseLinearInput(csv, 'linear.csv');
    expect(p.errors).toEqual([]);
    expect(p.issues.map((i) => i.stateType)).toEqual(['completed', 'canceled', 'unstarted']);
    expect(isDuplicate(p.issues[1])).toBe(true);
    expect(p.issues[2].labels).toEqual(['bug', 'ux']);
    const range = { from: Date.parse('2026-12-05T00:00:00Z'), to: Date.parse('2026-12-19T00:00:00Z') };
    const s = issueSummary(p.issues, range, { from: range.from - 14 * 86400000, to: range.from });
    expect(s.byType.duplicate).toBe(1);
    expect(s.byType.completed).toBe(1);
    expect(s.highPriorityOpen.map((i) => i.identifier)).toEqual(['PRB-3']);
  });
  it('rejects a CSV that is not a Linear export', () => {
    expect(parseLinearInput('a,b\n1,2', null).errors[0]).toMatch(/Linear CSV/);
  });
});

describe('Linear JSON snapshot', () => {
  it('maps the duplicate state type to canceled and keeps it identifiable', () => {
    const p = parseLinearInput(JSON.stringify({ issues: [{ id: 'PRB-17', title: 'x', priority: { value: 2, name: 'High' }, status: 'Duplicate', statusType: 'duplicate', labels: [] }, { id: 'PRB-1', title: 'y', priority: 3, status: 'In Review', statusType: 'started', labels: ['UX'] }] }), null);
    expect(p.issues[0].stateType).toBe('canceled');
    expect(isDuplicate(p.issues[0])).toBe(true);
    expect(p.issues[0].priority).toBe(2);
    expect(p.issues[1].stateType).toBe('started');
  });
});
