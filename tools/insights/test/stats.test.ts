import { describe, expect, it } from 'vitest';
import { median, percentile, rate, change, histogram, confidenceFromN, compareSemver } from '../src/core/stats';

describe('stats', () => {
  it('median ignores nulls and handles even counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([null, undefined, 5] as any)).toBe(5);
    expect(median([])).toBeNull();
  });
  it('percentile interpolates linearly', () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentile(xs, 50)).toBe(5.5);
    expect(percentile(xs, 0)).toBe(1);
    expect(percentile(xs, 100)).toBe(10);
    expect(percentile(xs, 95)).toBeCloseTo(9.55, 5);
    expect(percentile([], 95)).toBeNull();
  });
  it('rate never divides by zero and keeps n', () => {
    expect(rate(0, 0).value).toBeNull();
    expect(rate(3, 4)).toMatchObject({ num: 3, den: 4, value: 0.75 });
  });
  it('change is null without a base', () => {
    expect(change(10, null)).toBeNull();
    expect(change(10, 0)).toBeNull();
    expect(change(15, 10)).toBeCloseTo(0.5);
  });
  it('histogram counts every value once', () => {
    const vals = [1, 2, 2, 3, 9.9, 10];
    const h = histogram(vals, { bins: 5 });
    expect(h.reduce((a, b) => a + b.count, 0)).toBe(vals.length);
  });
  it('confidence grows with n', () => {
    expect(confidenceFromN(2)).toBe('insufficient');
    expect(confidenceFromN(5)).toBe('low');
    expect(confidenceFromN(10)).toBe('medium');
    expect(confidenceFromN(40)).toBe('high');
  });
  it('compareSemver orders patch numbers numerically', () => {
    expect(['2.41.10', '2.41.2', '2.9.0'].sort(compareSemver)).toEqual(['2.9.0', '2.41.2', '2.41.10']);
  });
});
