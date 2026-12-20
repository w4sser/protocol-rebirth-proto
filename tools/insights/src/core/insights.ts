// Deterministic, rule-based insights. No AI, no hardcoded conclusions: every insight is computed from the data in
// the current filter scope and states its evidence, sample size, limits and a next step. When the data cannot
// support a conclusion, the rule says so instead of staying silent.
import type { Dataset, Format, Platform } from './types';
import { FORMAT_SHORT, PLATFORM_LABEL } from './types';
import {
  compareGroups, EMPTY_MARKETING_FILTER, lastObservedAt, lifetimeChange, platformSummary, postRows, snapshotSeries,
  type AgeMode, type MarketingFilter,
} from './marketing';
import { breakdown, deathAnalysis, filterRaids, funnel, idleSummary, oneMoreRaid, outcomeSummary, type GameFilter, EMPTY_GAME_FILTER } from './game';
import { isHighPriority, isOpen, prSummary } from './dev';
import { perfComparisons } from './perf';
import { confidenceFromN } from './stats';
import { fmtDate } from './dates';

export type InsightArea = 'audience' | 'game' | 'development';
export type InsightKind = 'opportunity' | 'warning' | 'info' | 'insufficient';
export interface Insight {
  id: string;
  area: InsightArea;
  kind: InsightKind;
  title: string;
  observation: string;
  comparison: string;
  n: string;
  confidence: 'insufficient' | 'low' | 'medium' | 'high';
  limitation: string;
  next: string;
  link?: { view: 'audience' | 'game' | 'development' | 'data'; filter?: Partial<MarketingFilter> & { group?: 'format' | 'hook' | 'frame0' } };
  score: number; // ordering only
}

export interface InsightContext {
  now: number;
  range: { from: number; to: number };
  prevRange: { from: number; to: number };
  marketingFilter?: MarketingFilter;
  ageMode?: AgeMode;
  gameFilter?: GameFilter;
}

const pct = (v: number | null, d = 0) => (v == null ? '—' : `${(v * 100).toFixed(d)} %`);
const n1 = (v: number | null, unit = '') => (v == null ? '—' : `${Math.round(v * 10) / 10}${unit}`);

export function generateInsights(ds: Dataset, ctx: InsightContext): Insight[] {
  return [...audienceInsights(ds, ctx), ...gameInsights(ds, ctx), ...devInsights(ds, ctx)].sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- audience
export function audienceInsights(ds: Dataset, ctx: InsightContext): Insight[] {
  const out: Insight[] = [];
  const m = ds.marketing;
  if (!m.observations.length && !m.snapshots.length) {
    out.push({
      id: 'aud-none', area: 'audience', kind: 'insufficient', title: 'No audience data imported', score: 50,
      observation: 'There are no marketing observations or channel snapshots yet.', comparison: '—', n: '0', confidence: 'insufficient',
      limitation: 'Growth, platform and creative-format questions cannot be answered.', next: 'Import the marketing CSV/JSON in Data & imports.', link: { view: 'data' },
    });
    return out;
  }
  const base = ctx.marketingFilter ?? EMPTY_MARKETING_FILTER;
  const age = ctx.ageMode ?? '24h';
  // Pick the platform with the most comparable retention readings, unless the user filtered one.
  const candidates: Platform[] = base.platforms.length ? base.platforms : ['tiktok', 'instagram', 'youtube', 'facebook'];
  let best: { platform: Platform; rows: ReturnType<typeof postRows> } | null = null;
  for (const p of candidates) {
    const rows = postRows(m, { ...base, platforms: [p] }, age).filter((r) => r.observation?.metrics.pctWatched != null);
    if (!best || rows.length > best.rows.length) best = { platform: p, rows };
  }
  if (best) {
    const plat = PLATFORM_LABEL[best.platform];
    const ageText = age === 'latest' ? 'latest reading (ages differ)' : `reading at ${age}`;
    const groups = compareGroups(best.rows, 'format').filter((g) => g.metrics.pctWatched.n > 0).sort((a, b) => (b.metrics.pctWatched.median ?? 0) - (a.metrics.pctWatched.median ?? 0));
    if (groups.length >= 2) {
      const [top, second] = groups;
      const minN = Math.min(top.metrics.pctWatched.n, second.metrics.pctWatched.n);
      const conf = confidenceFromN(minN);
      const label = (k: string) => FORMAT_SHORT[k as Format] ?? k;
      const suggested = top.suggestedCount + second.suggestedCount;
      out.push({
        id: 'aud-format-retention', area: 'audience', kind: conf === 'insufficient' ? 'insufficient' : 'opportunity', score: conf === 'insufficient' ? 40 : 80,
        title: conf === 'insufficient'
          ? `Format comparison on ${plat} is inconclusive`
          : `${label(top.key)} videos hold the highest median % watched on ${plat}`,
        observation: `${label(top.key)}: median ${n1(top.metrics.pctWatched.median, ' %')} watched (n=${top.metrics.pctWatched.n}); ${label(second.key)}: ${n1(second.metrics.pctWatched.median, ' %')} (n=${second.metrics.pctWatched.n}). ${groups.length > 2 ? `Other formats: ${groups.slice(2).map((g) => `${label(g.key)} ${n1(g.metrics.pctWatched.median, ' %')} (n=${g.metrics.pctWatched.n})`).join(', ')}.` : ''}`,
        comparison: `Median of each post's ${ageText}, ${plat} only.`,
        n: `${best.rows.length} posts with a retention reading`,
        confidence: conf,
        limitation: `${minN < 3 ? `Only ${minN} comparable video(s) in the smaller group: this result is inconclusive. ` : ''}% watched depends on video length (short loops score higher), posting time and the small seed audience.${suggested ? ` ${suggested} of these posts have a suggested (not confirmed) format label.` : ''}`,
        next: 'Compare at an equal age with Age = 24 h, and check whether the gap holds when you filter by duration bucket.',
        link: { view: 'audience', filter: { platforms: [best.platform], group: 'format' } },
      });
    }
    // Main growth experiment: concrete object in frame 0.
    const f0 = compareGroups(best.rows, 'frame0');
    const yes = f0.find((g) => g.key === 'yes');
    const no = f0.find((g) => g.key === 'no');
    if (yes && no) {
      const minN = Math.min(yes.metrics.pctWatched.n, no.metrics.pctWatched.n);
      const conf = confidenceFromN(minN);
      const diff = (yes.metrics.pctWatched.median ?? 0) - (no.metrics.pctWatched.median ?? 0);
      out.push({
        id: 'aud-frame0', area: 'audience', kind: conf === 'insufficient' ? 'insufficient' : diff > 0 ? 'opportunity' : 'info', score: 85,
        title: conf === 'insufficient'
          ? `Frame-0 object test on ${plat}: not enough comparable posts yet`
          : diff > 0 ? `Posts with a concrete object in frame 0 hold longer on ${plat}` : `No retention advantage for frame-0 objects on ${plat} so far`,
        observation: `Object in frame 0: median ${n1(yes.metrics.pctWatched.median, ' %')} watched, ${n1(yes.metrics.avgWatchS.median, ' s')} avg watch (n=${yes.metrics.pctWatched.n}). No object: ${n1(no.metrics.pctWatched.median, ' %')}, ${n1(no.metrics.avgWatchS.median, ' s')} (n=${no.metrics.pctWatched.n}).`,
        comparison: `Same platform, ${ageText}.`,
        n: `${yes.n} vs ${no.n} posts`,
        confidence: conf,
        limitation: 'Hypothesis test, not proof of cause: object posts are also newer and mostly rules-format, so format and timing are mixed in. Family accounts can inflate small numbers.',
        next: 'Keep the format fixed (filter Format = Rules) and compare object vs no object; open each video to check the evidence.',
        link: { view: 'audience', filter: { platforms: [best.platform], group: 'frame0' } },
      });
    }
  }
  // Outliers: a post far above its platform's median.
  for (const p of platformSummary(m, base)) {
    if (p.n < 4 || !p.medianViews) continue;
    const v = p.best.observation?.metrics.views ?? 0;
    if (v >= p.medianViews * 5) {
      out.push({
        id: `aud-outlier-${p.platform}`, area: 'audience', kind: 'opportunity', score: 75,
        title: `${p.best.content.id} is a breakout on ${PLATFORM_LABEL[p.platform]}`,
        observation: `${p.best.content.title}: ${v.toLocaleString('en')} views vs a median of ${Math.round(p.medianViews)} per post on ${PLATFORM_LABEL[p.platform]}.`,
        comparison: `${(v / p.medianViews).toFixed(1)}x the platform median (latest reading per post).`,
        n: `${p.n} posts on ${PLATFORM_LABEL[p.platform]}`,
        confidence: 'low',
        limitation: 'One post is a hypothesis-generating observation. Posting time, platform distribution and early engagement from family accounts can all produce a single outlier.',
        next: 'Open the video record, list what differs (frame 0, format, hook, length) and test that one variable again.',
        link: { view: 'audience', filter: { platforms: [p.platform], search: p.best.content.id } },
      });
    }
  }
  // Views without follower growth.
  for (const platform of ['tiktok', 'youtube', 'instagram', 'facebook'] as Platform[]) {
    const fol = lifetimeChange(m, platform, platform === 'youtube' ? 'subscribers' : 'followers', ctx.range);
    const views = postRows(m, { ...EMPTY_MARKETING_FILTER, platforms: [platform] }, 'latest', ctx.range).reduce((s, r) => s + (r.observation?.metrics.views ?? 0), 0);
    if (fol && fol.delta != null && views >= 300 && fol.delta <= 0) {
      out.push({
        id: `aud-nofollow-${platform}`, area: 'audience', kind: 'warning', score: 70,
        title: `${PLATFORM_LABEL[platform]} delivers views but no follower growth`,
        observation: `Posts published in the period reached ${views.toLocaleString('en')} views (latest reading per post), while ${platform === 'youtube' ? 'subscribers' : 'followers'} went from ${fol.start} to ${fol.end}.`,
        comparison: `Follower readings ${fmtDate(fol.startAt)} → ${fmtDate(fol.endAt)}.`,
        n: 'account-level snapshots',
        confidence: 'medium',
        limitation: 'Follower counts include family accounts; small changes are not organic signal.',
        next: 'Check profile visits and the bio/link: viewers watch but do not convert. Try an explicit reason to follow in the CTA.',
        link: { view: 'audience', filter: { platforms: [platform] } },
      });
    }
  }
  // Stale data: one insight listing every platform whose newest reading is older than 2.5 days.
  const stale = (['tiktok', 'instagram', 'youtube', 'facebook'] as Platform[])
    .map((platform) => ({ platform, last: lastObservedAt(m, platform) }))
    .filter((x): x is { platform: Platform; last: string } => !!x.last)
    .map((x) => ({ ...x, days: (ctx.now - Date.parse(x.last)) / 86_400_000 }))
    .filter((x) => x.days > 2.5)
    .sort((x, y) => y.days - x.days);
  if (stale.length) {
    const list = stale.map((x) => `${PLATFORM_LABEL[x.platform]} ${fmtDate(x.last)}`).join(', ');
    out.push({
      id: 'aud-stale', area: 'audience', kind: 'warning', score: 30 + Math.min(20, stale[0].days),
      title: stale.length === 1 ? `${PLATFORM_LABEL[stale[0].platform]} numbers are ${Math.floor(stale[0].days)} days old` : `Marketing numbers are ${Math.floor(stale[stale.length - 1].days)}–${Math.floor(stale[0].days)} days old`,
      observation: `Latest reading per platform: ${list}. Posts published since then have no measurements.`,
      comparison: 'Newest reading vs today.', n: `${stale.length} platform(s)`, confidence: 'high',
      limitation: 'Recent posts are missing from every comparison until they are measured.',
      next: 'Read the platforms\' analytics and import the new rows in Data & imports.', link: { view: 'data' },
    });
  }
  // Recorded caveats (e.g. family engagement).
  for (const c of m.caveats) {
    out.push({
      id: `aud-caveat-${c.key}`, area: 'audience', kind: 'info', score: 20, title: 'Data caveat recorded with the import',
      observation: c.text, comparison: '—', n: '—', confidence: 'high', limitation: 'Applies to likes, comments and follows in this dataset.',
      next: 'Judge creative tests on watch time, % watched and views rather than engagement counts.',
    });
  }
  // Rolling 7-day views trend on TikTok (same window only).
  const tt = snapshotSeries(m, 'tiktok', 'views', 'rolling_7d');
  if (tt.length >= 2) {
    const a = tt[tt.length - 2];
    const b = tt[tt.length - 1];
    const ch = (b.value - a.value) / a.value;
    if (Math.abs(ch) >= 0.2) {
      out.push({
        id: 'aud-tt-7d', area: 'audience', kind: ch > 0 ? 'opportunity' : 'warning', score: 45,
        title: `TikTok 7-day views ${ch > 0 ? 'up' : 'down'} ${pct(Math.abs(ch))}`,
        observation: `${a.value.toLocaleString('en')} (${fmtDate(a.observedAt)}) → ${b.value.toLocaleString('en')} (${fmtDate(b.observedAt)}), rolling 7-day window as reported by TikTok.`,
        comparison: 'Two consecutive rolling-7-day readings (windows overlap, so this is not a weekly total).',
        n: `${tt.length} readings`, confidence: 'medium',
        limitation: 'Rolling windows overlap; one strong or weak post entering/leaving the window moves the number.',
        next: 'Open the Video explorer sorted by publish date to see which posts entered the window.', link: { view: 'audience', filter: { platforms: ['tiktok'] } },
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- game
export function gameInsights(ds: Dataset, ctx: InsightContext): Insight[] {
  const out: Insight[] = [];
  const raids = filterRaids(ds.raids, ctx.gameFilter ?? EMPTY_GAME_FILTER, null);
  if (!raids.length) {
    out.push({
      id: 'game-none', area: 'game', kind: 'insufficient', title: 'No raid telemetry imported', score: 60,
      observation: 'Raid success, FTUE progression, deaths and One More Raid Rate cannot be measured yet.', comparison: '—', n: '0 raids', confidence: 'insufficient',
      limitation: 'Run logs live on each test device (COPY RUN LOG on the raid result screen).', next: 'Paste a playtest device\'s run log in Data & imports.', link: { view: 'data' },
    });
    return out;
  }
  const o = outcomeSummary(raids);
  // Mortality outliers by mode / area.
  for (const [dim, fn] of [['mode', (r: any) => r.mode ?? 'unknown'], ['area', (r: any) => r.area ?? 'unknown']] as const) {
    for (const b of breakdown(raids, fn)) {
      if (b.n < 5 || o.finished < 10) continue;
      const dr = b.deaths / b.n;
      const overall = o.counts.died / Math.max(1, o.finished);
      if (dr - overall >= 0.2) {
        out.push({
          id: `game-mortality-${dim}-${b.key}`, area: 'game', kind: 'warning', score: 72,
          title: `High mortality in ${dim} "${b.key}"`,
          observation: `${pct(dr)} of ${b.n} raids in ${dim} "${b.key}" end in death, vs ${pct(overall)} overall.`,
          comparison: `Same filters, all ${o.finished} finished raids.`, n: `${b.n} raids`, confidence: confidenceFromN(b.n),
          limitation: 'Playtest samples are small and may come from few devices or players.',
          next: 'Open Death analysis for this slice: which cause and zone dominate?', link: { view: 'game' },
        });
      }
    }
  }
  // FTUE funnel: largest drop.
  const ftue = raids.filter((r) => r.ftue);
  if (ftue.length) {
    const steps = funnel(ftue);
    let worst: { label: string; from: string; drop: number; base: number } | null = null;
    for (let i = 1; i < steps.length; i++) {
      const s = steps[i];
      if (s.fromPrev == null) continue;
      const drop = 1 - s.fromPrev;
      if (!worst || drop > worst.drop) worst = { label: s.label, from: steps[i - 1].label, drop, base: steps[i - 1].reached };
    }
    if (worst && worst.drop > 0) {
      out.push({
        id: 'game-ftue-drop', area: 'game', kind: ftue.length >= 3 ? 'warning' : 'insufficient', score: 78,
        title: ftue.length >= 3 ? `FTUE: biggest drop is before "${worst.label}"` : 'FTUE funnel: too few raids to locate the drop',
        observation: `${pct(worst.drop)} of FTUE raids that reached "${worst.from}" (n=${worst.base}) never reached "${worst.label}".`,
        comparison: 'Step-to-step conversion inside FTUE raids.', n: `${ftue.length} FTUE raids`, confidence: confidenceFromN(ftue.length),
        limitation: 'Each FTUE retry is its own record, so one struggling player contributes several raids.',
        next: 'Check "Where FTUE raids ended" to tell control problems (never fired) from lost fights (got a kill, then died).', link: { view: 'game' },
      });
    }
  }
  // Idle gaps vs failure.
  const idle = idleSummary(raids);
  const lo = idle.buckets[0];
  const hi = idle.buckets[2];
  if (lo.n >= 3 && hi.n >= 3 && lo.failure.value != null && hi.failure.value != null && hi.failure.value - lo.failure.value >= 0.15) {
    out.push({
      id: 'game-idle', area: 'game', kind: 'warning', score: 60,
      title: 'Raids with many idle gaps fail more often',
      observation: `${pct(hi.failure.value)} of raids with 3+ idle gaps did not extract (n=${hi.n}), vs ${pct(lo.failure.value)} with none (n=${lo.n}).`,
      comparison: 'Idle gap = more than 8 s without moving or shooting.', n: `${lo.n + hi.n} raids`, confidence: confidenceFromN(Math.min(lo.n, hi.n)),
      limitation: 'An idle gap is a possible confusion signal, not proof: players also pause to look around or wait out enemies.',
      next: 'Look at the timelines of the idle-heavy failures: where in the level do the gaps happen?', link: { view: 'game' },
    });
  }
  // Deaths across versions.
  const byV = breakdown(raids.filter((r) => r.v), (r) => r.v!).filter((b) => b.n >= 5);
  if (byV.length >= 2) {
    const sorted = [...byV].sort((a, b) => (a.key < b.key ? -1 : 1));
    const a = sorted[sorted.length - 2];
    const b = sorted[sorted.length - 1];
    const da = a.deaths / a.n;
    const db = b.deaths / b.n;
    if (Math.abs(db - da) >= 0.15) {
      out.push({
        id: 'game-version-deaths', area: 'game', kind: db > da ? 'warning' : 'opportunity', score: 65,
        title: `Deaths ${db > da ? 'increased' : 'decreased'} in ${b.key} vs ${a.key}`,
        observation: `Death rate ${pct(da)} (n=${a.n}) in ${a.key} → ${pct(db)} (n=${b.n}) in ${b.key}.`,
        comparison: 'Same filters, two most recent versions with 5+ raids.', n: `${a.n + b.n} raids`, confidence: confidenceFromN(Math.min(a.n, b.n)),
        limitation: 'Different testers, modes or devices per version can explain the change.', next: 'Filter both versions to one mode and device and compare again.', link: { view: 'game' },
      });
    }
  }
  const deaths = deathAnalysis(raids);
  if (deaths.byCause.length && deaths.n >= 3) {
    const top = deaths.byCause[0];
    out.push({
      id: 'game-top-cause', area: 'game', kind: 'info', score: 40, title: `Most common cause of death: ${top.key}`,
      observation: `${top.n} of ${deaths.n} deaths (${pct(top.n / deaths.n)}).`, comparison: 'All deaths in the current filters.', n: `${deaths.n} deaths`,
      confidence: confidenceFromN(deaths.n), limitation: 'Cause is the last hit only.', next: 'Check whether the cause concentrates in one zone.', link: { view: 'game' },
    });
  }
  const omr = oneMoreRaid(raids);
  out.push(omr.measurable
    ? {
        id: 'game-omr', area: 'game', kind: 'info', score: 70, title: `One More Raid Rate: ${pct(omr.rate)}`,
        observation: `${omr.oneMore} of ${omr.eligible} eligible raids were followed by a voluntary new raid within 10 minutes.`,
        comparison: `Next Raid Start Rate (all finished raids): ${pct(omr.nextStart.rate)} (n=${omr.nextStart.eligible}).`, n: `${omr.eligible} eligible raids`,
        confidence: confidenceFromN(omr.eligible), limitation: `${omr.withoutSession} older records lack session data; ${omr.excluded.censored} latest-raid records are censored.`,
        next: 'Split by FTUE vs normal and by outcome: do players come back after dying?', link: { view: 'game' },
      }
    : {
        id: 'game-omr', area: 'game', kind: 'insufficient', score: 55, title: 'One More Raid Rate: not yet measured',
        observation: omr.withSession ? `${omr.withSession} raid(s) carry session data, but none is eligible yet (needs a result screen and a following raid on the same device).` : 'None of the imported raids carry session data (game version 2.41.3 or later is needed).',
        comparison: '—', n: `${raids.length} raids imported`, confidence: 'insufficient',
        limitation: 'Do not infer it from seeds or record counts.', next: 'Playtest on 2.41.3+ and import the new run logs.', link: { view: 'game' },
      });
  return out;
}

// ---------------------------------------------------------------- development
export function devInsights(ds: Dataset, ctx: InsightContext): Insight[] {
  const out: Insight[] = [];
  const linear = ds.sources.find((s) => s.kind === 'linear');
  if (!ds.issues.length) {
    out.push({
      id: 'dev-linear-none', area: 'development', kind: 'insufficient', title: 'Linear issues not available', score: 35,
      observation: linear?.message ?? 'No Linear token and no Linear import.', comparison: '—', n: '0', confidence: 'insufficient',
      limitation: 'Open high-priority and playtest problems cannot be tracked.', next: 'Set LINEAR_API_KEY or import a Linear CSV export.', link: { view: 'data' },
    });
  } else {
    const hp = ds.issues.filter((i) => isOpen(i) && isHighPriority(i));
    if (hp.length) {
      const oldest = hp.filter((i) => i.createdAt).sort((a, b) => (a.createdAt! < b.createdAt! ? -1 : 1))[0];
      const days = oldest ? Math.floor((ctx.now - Date.parse(oldest.createdAt!)) / 86_400_000) : null;
      const playtest = hp.filter((i) => i.labels.some((l) => /playtest/i.test(l))).length;
      out.push({
        id: 'dev-hp-open', area: 'development', kind: 'warning', score: 68 + Math.min(10, hp.length),
        title: `${hp.length} high-priority issue${hp.length > 1 ? 's' : ''} still open${playtest ? ` (${playtest} from playtests)` : ''}`,
        observation: `${hp.map((i) => i.identifier).slice(0, 6).join(', ')}${hp.length > 6 ? '…' : ''}.${oldest ? ` Oldest: ${oldest.identifier}, open ${days} days.` : ''}`,
        comparison: 'Linear priority Urgent or High, not completed or canceled.', n: `${ds.issues.length} issues`, confidence: 'high',
        limitation: 'Priority is only as current as the last triage.', next: 'Review the oldest high-priority issue first.', link: { view: 'development' },
      });
    }
  }
  if (ds.prs.length) {
    const s = prSummary(ds.prs, ctx.range, ctx.prevRange);
    if (s.mergedPrev >= 3) {
      const ch = (s.merged - s.mergedPrev) / s.mergedPrev;
      if (Math.abs(ch) >= 0.3) {
        out.push({
          id: 'dev-throughput', area: 'development', kind: 'info', score: 30,
          title: `Merged PRs ${ch > 0 ? 'up' : 'down'} ${pct(Math.abs(ch))} vs the previous period`,
          observation: `${s.merged} merged in the selected period vs ${s.mergedPrev} in the previous one.`, comparison: 'Equal-length periods.', n: `${s.merged + s.mergedPrev} PRs`,
          confidence: 'high', limitation: 'PR count is activity, not product quality: one PR can be a typo or a whole system.', next: 'Look at what the merged PRs changed (category chart).', link: { view: 'development' },
        });
      }
    }
  }
  const comps = perfComparisons(ds.perf);
  for (const c of comps) {
    const vs = [...c.versions].sort((a, b) => (a.version < b.version ? -1 : 1));
    const a = vs[vs.length - 2];
    const b = vs[vs.length - 1];
    if (c.kind === 'perf-log' && a.spikesPerKFrames != null && b.spikesPerKFrames != null) {
      out.push({
        id: `dev-perf-${c.group}`, area: 'development', kind: b.spikesPerKFrames < a.spikesPerKFrames ? 'opportunity' : 'warning', score: 50,
        title: `Frame spikes ${b.spikesPerKFrames < a.spikesPerKFrames ? 'down' : 'up'} in ${b.version} on ${c.group}`,
        observation: `${a.spikesPerKFrames.toFixed(1)} → ${b.spikesPerKFrames.toFixed(1)} frames over 50 ms per 1,000 frames (${a.version} n=${a.n}, ${b.version} n=${b.n}).`,
        comparison: 'Same device class, area and quality; perf-log reports only.', n: `${a.n + b.n} reports`, confidence: confidenceFromN(Math.min(a.n, b.n)),
        limitation: 'Perf-log reports are short play sessions; route and room order differ between runs.', next: 'Capture a profiler run (median/p95) on the same phone for both versions.', link: { view: 'development' },
      });
    }
  }
  if (ds.perf.length && !comps.length) {
    const versions = new Set(ds.perf.map((p) => p.version).filter(Boolean));
    out.push({
      id: 'dev-perf-nocompare', area: 'development', kind: 'insufficient', score: 25, title: 'Performance: no like-for-like version comparison yet',
      observation: `${ds.perf.length} report(s) across ${versions.size} version(s), but no device/area/quality combination has reports from two versions.`,
      comparison: '—', n: `${ds.perf.length} reports`, confidence: 'insufficient', limitation: 'Comparing different devices would mislead.',
      next: 'Repeat a capture on the same phone, area and quality after the next performance change.', link: { view: 'development' },
    });
  }
  if (!ds.perf.length) {
    out.push({
      id: 'dev-perf-none', area: 'development', kind: 'insufficient', score: 20, title: 'No performance reports imported',
      observation: 'Average FPS, frame spikes and p95 frame time are not measured here yet.', comparison: '—', n: '0', confidence: 'insufficient',
      limitation: '—', next: 'Paste a perf-log "Copy report" or import a raid-performance.json capture.', link: { view: 'data' },
    });
  }
  return out;
}

