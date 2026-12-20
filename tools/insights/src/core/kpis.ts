// KPI calculations for the Overview. Each returns the value, its comparison and the evidence behind it, or null
// fields when the data cannot support the number (the UI then shows "Not measured", never 0).
import type { Dataset, Platform } from './types';
import { EMPTY_MARKETING_FILTER, lastObservedAt, lifetimeChange, postRows } from './marketing';
import { filterRaids, oneMoreRaid, outcomeSummary, durationSummary, EMPTY_GAME_FILTER, type GameFilter } from './game';
import { issueSummary, prSummary } from './dev';
import type { Range } from './dates';

const MIN_POSTS = 5;

export function audienceKpis(ds: Dataset, range: Range, prev: Range) {
  const m = ds.marketing;
  const cur = postRows(m, EMPTY_MARKETING_FILTER, 'latest', range);
  const before = postRows(m, EMPTY_MARKETING_FILTER, 'latest', prev);
  const measured = cur.filter((r) => r.observation?.metrics.views != null);
  const measuredPrev = before.filter((r) => r.observation?.metrics.views != null);
  const views = measured.length ? measured.reduce((s, r) => s + (r.observation!.metrics.views ?? 0), 0) : null;
  const viewsPrev = measuredPrev.length ? measuredPrev.reduce((s, r) => s + (r.observation!.metrics.views ?? 0), 0) : null;
  const published = cur.filter((r) => r.publication.publishedAt && Date.parse(r.publication.publishedAt) <= Date.now());
  const followerMetrics: [Platform, string][] = [['tiktok', 'followers'], ['youtube', 'subscribers'], ['instagram', 'followers'], ['facebook', 'followers']];
  const changes = followerMetrics.map(([p, metric]) => lifetimeChange(m, p, metric, range)).filter((c): c is NonNullable<typeof c> => !!c && c.delta != null);
  const changesPrev = followerMetrics.map(([p, metric]) => lifetimeChange(m, p, metric, prev)).filter((c): c is NonNullable<typeof c> => !!c && c.delta != null);
  const comparable = views != null && !!viewsPrev && measured.length >= MIN_POSTS && measuredPrev.length >= MIN_POSTS;
  const best = measured.length ? measured.reduce((a, b) => ((b.observation!.metrics.views ?? 0) > (a.observation!.metrics.views ?? 0) ? b : a)) : null;
  return {
    views, viewsPrev, postsMeasured: measured.length, postsPublished: published.length, postsUnmeasured: published.length - measured.length,
    // A growth figure needs a real base: at least MIN_POSTS measured posts in both periods.
    growth: comparable ? (views! - viewsPrev!) / viewsPrev! : null,
    growthNote: comparable ? null : measuredPrev.length < MIN_POSTS
      ? `Not comparable: the previous period has ${measuredPrev.length} measured post(s); growth needs at least ${MIN_POSTS} in each period.`
      : `Not comparable: this period has ${measured.length} measured post(s); growth needs at least ${MIN_POSTS} in each period.`,
    followers: changes.length ? changes.reduce((s, c) => s + (c.delta ?? 0), 0) : null,
    followersPrev: changesPrev.length ? changesPrev.reduce((s, c) => s + (c.delta ?? 0), 0) : null,
    followerDetail: changes,
    best,
    updated: lastObservedAt(m),
  };
}

export function gameKpis(ds: Dataset, range: Range, f: GameFilter = EMPTY_GAME_FILTER) {
  const raids = filterRaids(ds.raids, f, range);
  const dated = raids.filter((r) => r.startedAt).length;
  const o = outcomeSummary(raids);
  const d = durationSummary(raids);
  const omr = oneMoreRaid(raids);
  return { raids, n: raids.length, undated: raids.length - dated, outcome: o, duration: d, omr };
}

export function devKpis(ds: Dataset, range: Range, prev: Range) {
  const pr = ds.prs.length ? prSummary(ds.prs, range, prev) : null;
  const is = ds.issues.length ? issueSummary(ds.issues, range, prev) : null;
  const latestPerf = [...ds.perf].sort((a, b) => (b.capturedAt ?? b.importedAt).localeCompare(a.capturedAt ?? a.importedAt))[0] ?? null;
  return { pr, issues: is, latestPerf };
}
