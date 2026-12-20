import { describe, expect, it } from 'vitest';
import { parseMarketingInput } from '../src/core/marketing';
import { audienceKpis } from '../src/core/kpis';
import type { Dataset } from '../src/core/types';

const snap = (platform: string, observedAt: string, metric: string, value: number) => ({ platform, observedAt, precision: 'exact', window: 'lifetime', metric, value });

describe('new followers KPI', () => {
  it('counts every video platform, Facebook included', () => {
    const p = parseMarketingInput(JSON.stringify({
      snapshots: [
        snap('tiktok', '2026-12-01 12:00', 'followers', 4), snap('tiktok', '2026-12-07 12:00', 'followers', 5),
        snap('youtube', '2026-12-01 12:00', 'subscribers', 2), snap('youtube', '2026-12-07 12:00', 'subscribers', 5),
        snap('instagram', '2026-12-01 12:00', 'followers', 0), snap('instagram', '2026-12-07 12:00', 'followers', 5),
        snap('facebook', '2026-12-01 12:00', 'followers', 2), snap('facebook', '2026-12-07 12:00', 'followers', 4),
      ],
    }), 'snapshots.json');
    expect(p.errors).toEqual([]);
    const ds = { marketing: p.data } as unknown as Dataset;
    const range = { from: Date.parse('2026-12-02T00:00:00Z'), to: Date.parse('2026-12-08T00:00:00Z') };
    const prev = { from: Date.parse('2026-11-26T00:00:00Z'), to: range.from };
    const k = audienceKpis(ds, range, prev);
    expect(k.followerDetail.map((c) => c.platform).sort()).toEqual(['facebook', 'instagram', 'tiktok', 'youtube']);
    expect(k.followers).toBe(1 + 3 + 5 + 2);
  });
});
