import { describe, expect, it } from 'vitest';
import { parseCsv, parseNumber, parseMarketingInput, pickObservation, postRows, compareGroups, EMPTY_MARKETING_FILTER, templateCsv, matchesContent } from '../src/core/marketing';

const HEAD = 'transmission,platform,published_at,observed_at,duration_s,format,format_status,frame0_object,frame0_object_status,views,pct_watched,avg_watch_s,likes';
const csv = (rows: string[]) => [HEAD, ...rows].join('\n');

describe('CSV parsing', () => {
  it('handles quotes, semicolons and tabs', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('parses numbers; blank is missing, never zero', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber(' ')).toBeNull();
    expect(parseNumber('0')).toBe(0);
    expect(parseNumber('1.2K')).toBe(1200);
    expect(parseNumber('3,5')).toBe(3.5);
    expect(parseNumber('42 %')).toBe(42);
    expect(parseNumber('7.5 s')).toBe(7.5);
    expect(parseNumber('n/a')).toBeNull();
  });
  it('the template has every column and its comment lines are skipped', () => {
    const t = templateCsv('observations');
    expect(t).toMatch(/content_id/);
    const p = parseMarketingInput(t, 'observations.csv');
    expect(p.errors).toEqual(['The CSV needs a header row and at least one data row.']);
  });
});

describe('marketing import', () => {
  it('keeps missing metrics as null and never promotes labels to confirmed', () => {
    const p = parseMarketingInput(csv(['17,TikTok,2026-12-01 18:00,2026-12-02 18:00,12,rules,,yes,,100,,5.5,']), 'x.csv');
    expect(p.errors).toEqual([]);
    const o = p.data.observations[0];
    expect(o.metrics.views).toBe(100);
    expect(o.metrics.pctWatched ?? null).toBeNull();
    expect(o.metrics.likes ?? null).toBeNull();
    expect(Object.values(o.metrics)).not.toContain(0);
    const c = p.data.content[0];
    expect(c.id).toBe('T017');
    expect(c.formatStatus).toBe('suggested');
  });
  it('reads bare dates as Stockholm time', () => {
    const p = parseMarketingInput(csv(['17,TikTok,2026-12-01 18:00,2026-12-02 18:00,12,rules,confirmed,yes,confirmed,100,40,5,1']), 'x.csv');
    expect(p.data.publications[0].publishedAt).toBe('2026-12-01T17:00:00.000Z');
  });
  it('reports invalid rows clearly', () => {
    const p = parseMarketingInput(csv(['17,Myspace,2026-12-01,2026-12-02,12,rules,,,,100,,,', '18,TikTok,not a date,2026-12-02,12,rules,,,,100,,,']), 'x.csv');
    expect(p.errors.length).toBeGreaterThanOrEqual(1);
    expect(p.errors.join(' ')).toMatch(/Myspace|platform/i);
  });
  it('rejects garbage', () => {
    expect(parseMarketingInput('hello', 'x.txt').errors.length).toBeGreaterThan(0);
    expect(parseMarketingInput('{bad json', 'x.json').errors.length).toBeGreaterThan(0);
  });
});

describe('age-matched comparison', () => {
  const p = parseMarketingInput(csv([
    // T1 rules + object: readings at 6 h, 24 h, 70 h
    '1,TikTok,2026-12-01 12:00,2026-12-01 18:00,10,rules,confirmed,yes,confirmed,50,30,4,',
    '1,TikTok,2026-12-01 12:00,2026-12-02 12:00,10,rules,confirmed,yes,confirmed,200,40,5,',
    '1,TikTok,2026-12-01 12:00,2026-12-04 10:00,10,rules,confirmed,yes,confirmed,900,38,5,',
    // T2 pov, no object: 24 h reading
    '2,TikTok,2026-12-03 12:00,2026-12-04 13:00,20,pov,confirmed,no,confirmed,100,20,3,',
    // T3 pov, only a 3-day reading: excluded at 24 h
    '3,TikTok,2026-12-05 12:00,2026-12-08 12:00,20,pov,confirmed,no,confirmed,5000,10,2,',
  ]), 'x.csv').data;
  it('picks the reading closest to 24 h inside 12–36 h', () => {
    const obs = p.observations.filter((o) => o.contentId === 'T001');
    const r = pickObservation(obs, p.publications.find((x) => x.contentId === 'T001')!.publishedAt, '24h');
    expect(r.obs?.metrics.views).toBe(200);
    expect(r.ageH).toBe(24);
    expect(pickObservation(obs, null, '24h').obs).toBeNull();
  });
  it('compares groups with n and leaves out posts without an equal-age reading', () => {
    const rows = postRows(p, EMPTY_MARKETING_FILTER, '24h');
    const measured = rows.filter((r) => r.observation);
    expect(measured).toHaveLength(2);
    const g = compareGroups(measured, 'format');
    const rules = g.find((x) => x.key === 'rules')!;
    const pov = g.find((x) => x.key === 'pov')!;
    expect(rules.metrics.views).toEqual({ median: 200, n: 1 });
    expect(pov.metrics.views).toEqual({ median: 100, n: 1 });
    const latest = compareGroups(postRows(p, EMPTY_MARKETING_FILTER, 'latest'), 'format');
    expect(latest.find((x) => x.key === 'pov')!.metrics.views.n).toBe(2);
  });
  it('filters by format, frame 0 and confirmed labels', () => {
    const c1 = p.content.find((c) => c.id === 'T001')!;
    expect(matchesContent(c1, { ...EMPTY_MARKETING_FILTER, formats: ['pov'] })).toBe(false);
    expect(matchesContent(c1, { ...EMPTY_MARKETING_FILTER, frame0: 'yes' })).toBe(true);
    expect(matchesContent({ ...c1, formatStatus: 'suggested' }, { ...EMPTY_MARKETING_FILTER, formats: ['rules'], confirmedOnly: true })).toBe(false);
    expect(matchesContent(c1, { ...EMPTY_MARKETING_FILTER, search: 'nothing-matches' })).toBe(false);
  });
});
