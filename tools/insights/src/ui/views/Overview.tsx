import { useMemo } from 'react';
import { useApp } from '../App';
import { audienceKpis, devKpis, gameKpis } from '../../core/kpis';
import { generateInsights } from '../../core/insights';
import { snapshotSeries } from '../../core/marketing';
import { funnel } from '../../core/game';
import { prThroughput } from '../../core/dev';
import { PLATFORM_LABEL, PR_CATEGORIES, PR_CATEGORY_LABEL, type Platform } from '../../core/types';
import { fmtDate, weekStart, fmtShortDate } from '../../core/dates';
import { Empty, InsightCard, Kpi, Panel, SectionTitle, SourceCard, trendOf } from '../components/common';
import { Bars, StackedBars, TimeLines } from '../components/charts';
import { OUTCOME_COLOR, PLATFORM_COLOR, PR_COLOR } from '../theme';
import { fmtNum, fmtPct, fmtSec } from '../format';

export function Overview() {
  const app = useApp();
  const { ds, range, prevRange, now } = app;
  const a = useMemo(() => audienceKpis(ds, range, prevRange), [ds, range, prevRange]);
  const g = useMemo(() => gameKpis(ds, range), [ds, range]);
  const d = useMemo(() => devKpis(ds, range, prevRange), [ds, range, prevRange]);
  const insights = useMemo(() => generateInsights(ds, { now, range, prevRange, ageMode: app.ageMode }), [ds, now, range, prevRange, app.ageMode]);
  const src = (k: string) => ds.sources.find((s) => s.kind === k);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p>What changed, what matters, and what to do about it. Every number names its source and sample; anything we cannot measure says so.</p>
        </div>
      </div>

      <div className="grid g-3" style={{ alignItems: 'start' }}>
        <div>
          <div className="kpi-group-title">Audience</div>
          <div className="grid g-2">
            <Kpi label="Views on posts published in period" value={a.views == null ? null : fmtNum(a.views)} n={`${a.postsMeasured} posts`}
              comparison={<span>prev. {fmtNum(a.viewsPrev)}{a.postsUnmeasured > 0 ? ` · ${a.postsUnmeasured} published post(s) not measured yet` : ''}</span>}
              trend={a.growth == null ? null : trendOf(a.views, a.viewsPrev, { pct: true })} updated={a.updated} source="Marketing import, latest reading per post" missingReason="No measured posts published in this period." />
            <Kpi label="Growth vs previous period" value={a.growth == null ? null : `${a.growth > 0 ? '+' : ''}${(a.growth * 100).toFixed(0)} %`}
              comparison={<span>{fmtNum(a.views)} vs {fmtNum(a.viewsPrev)} views</span>} updated={a.updated} source="Marketing import" n={`${a.postsMeasured} posts`}
              missingReason={a.growthNote ?? 'Needs measured posts in both periods.'} />
            <Kpi label="New followers" value={a.followers == null ? null : `${a.followers > 0 ? '+' : ''}${a.followers}`}
              comparison={<span>{a.followerDetail.map((c) => `${PLATFORM_LABEL[c.platform]} ${c.start}→${c.end}`).join(', ')}</span>}
              trend={trendOf(a.followers, a.followersPrev)} updated={a.updated} source="Follower snapshots (includes family accounts)" missingReason="Needs follower readings at the start and end of the period." />
            <Kpi label="Best-performing content" valueKind="text" value={a.best ? `${a.best.content.id} · ${a.best.content.title.slice(0, 48)}` : null}
              comparison={a.best ? <span>{fmtNum(a.best.observation?.metrics.views)} views on {PLATFORM_LABEL[a.best.publication.platform]}</span> : null}
              updated={a.best?.observation?.observedAt ?? null} source="Marketing import" missingReason="No measured posts in this period." />
          </div>
        </div>
        <div>
          <div className="kpi-group-title">Game</div>
          <div className="grid g-2">
            <Kpi label="Measured raids" value={g.n ? fmtNum(g.n) : null} comparison={g.undated ? <span>{g.undated} undated (logs before 2.41.3 carry no time)</span> : null}
              updated={src('raids')?.lastSuccessAt ?? null} source="Imported run logs" missingReason="No run logs imported." />
            <Kpi label="Extraction success rate" value={g.outcome.extraction.value == null ? null : fmtPct(g.outcome.extraction.value)} n={`n=${g.outcome.finished}`}
              comparison={g.outcome.finished ? <span>{g.outcome.counts.died} died · {g.outcome.counts.timeout} timeout · {g.outcome.counts.abandoned} abandoned{g.outcome.unfinished ? ` · ${g.outcome.unfinished} unfinished (excluded)` : ''}</span> : null}
              updated={src('raids')?.lastSuccessAt ?? null} source="Run log totals.outcome" missingReason="No finished raids." />
            <Kpi label="Median raid duration" value={g.duration.medianS == null ? null : fmtSec(g.duration.medianS)} n={`n=${g.duration.n}`}
              comparison={g.duration.n ? <span>middle half {fmtSec(g.duration.p25S)} – {fmtSec(g.duration.p75S)}</span> : null}
              updated={src('raids')?.lastSuccessAt ?? null} source="Run log totals.durationMs" missingReason="No raid durations." />
            <Kpi label="One More Raid Rate" value={g.omr.measurable ? fmtPct(g.omr.rate) : null} n={g.omr.measurable ? `n=${g.omr.eligible}` : null}
              comparison={g.omr.measurable ? <span>Next Raid Start Rate {fmtPct(g.omr.nextStart.rate)} (n={g.omr.nextStart.eligible})</span> : null}
              updated={src('raids')?.lastSuccessAt ?? null} source="Run log session data (2.41.3+)"
              missingReason={g.omr.withSession ? 'Session data present, but no eligible raid yet.' : 'NOT YET MEASURED: needs run logs from game 2.41.3 or later.'} />
          </div>
        </div>
        <div>
          <div className="kpi-group-title">Development</div>
          <div className="grid g-2">
            <Kpi label="PRs merged" value={d.pr ? fmtNum(d.pr.merged) : null} comparison={d.pr ? <span>prev. {d.pr.mergedPrev} · {d.pr.open} open</span> : null}
              trend={d.pr ? trendOf(d.pr.merged, d.pr.mergedPrev) : null} updated={src('github')?.lastSuccessAt ?? null} source="GitHub API" missingReason="GitHub not fetched yet." />
            <Kpi label="Open high-priority issues" value={d.issues ? fmtNum(d.issues.highPriorityOpen.length) : null}
              comparison={d.issues ? <span>{d.issues.openPlaytest} open playtest · {d.issues.openBugs} open bugs</span> : null}
              updated={src('linear')?.lastSuccessAt ?? null} source={src('linear')?.status === 'connected' ? 'Linear API' : 'Linear import'} missingReason="Linear unavailable (no API key, no import)." />
            <Kpi label="Completed issues" value={d.issues ? fmtNum(d.issues.completedInRange) : null} comparison={d.issues ? <span>prev. {d.issues.completedPrev}</span> : null}
              trend={d.issues ? trendOf(d.issues.completedInRange, d.issues.completedPrev) : null} updated={src('linear')?.lastSuccessAt ?? null} source="Linear completedAt" missingReason="Linear unavailable." />
            <Kpi label="Latest measured performance" value={d.latestPerf?.avgFps != null ? `${Math.round(d.latestPerf.avgFps)} fps avg` : null}
              comparison={d.latestPerf ? <span>{d.latestPerf.version ?? 'version ?'} · {d.latestPerf.deviceLabel ?? d.latestPerf.deviceClass}{d.latestPerf.spikesOver50 != null ? ` · ${d.latestPerf.spikesOver50} spikes > 50 ms` : ''}{d.latestPerf.p95FrameMs != null ? ` · p95 ${d.latestPerf.p95FrameMs.toFixed(1)} ms` : ''}</span> : null}
              updated={d.latestPerf ? d.latestPerf.capturedAt ?? d.latestPerf.importedAt : null} source={d.latestPerf ? (d.latestPerf.kind === 'profiler' ? 'Raid profiler capture' : 'In-game perf log') : 'Performance reports'} missingReason="No performance report imported." />
          </div>
        </div>
      </div>

      <div className="grid g-3" style={{ marginTop: 14 }}>
        <div className="span-2">
          <SectionTitle>Insights</SectionTitle>
          <div className="grid g-2">
            {insights.slice(0, 8).map((i) => <InsightCard key={i.id} insight={i} onOpen={app.openInsight} />)}
          </div>
          {insights.length > 8 && <div className="small faint" style={{ marginTop: 6 }}>{insights.length - 8} more in the section views.</div>}
        </div>
        <div>
          <SectionTitle right={<button className="btn small ghost" onClick={() => app.go('data')}>Manage</button>}>Data sources</SectionTitle>
          <div className="grid">{ds.sources.map((s) => <SourceCard key={s.kind} s={s} now={now} />)}</div>
        </div>
      </div>

      <SectionTitle>Growth trends</SectionTitle>
      <GrowthTrends />

      <SectionTitle>Game health</SectionTitle>
      <GameHealth raids={g.raids} />

      <SectionTitle>Development activity</SectionTitle>
      <DevActivity />
    </>
  );
}

function GrowthTrends() {
  const { ds } = useApp();
  const m = ds.marketing;
  const tt = snapshotSeries(m, 'tiktok', 'views', 'rolling_7d');
  const yt = snapshotSeries(m, 'youtube', 'views', 'rolling_28d');
  const fol = (['tiktok', 'youtube', 'instagram', 'facebook'] as Platform[]).map((p) => ({ p, s: snapshotSeries(m, p, p === 'youtube' ? 'subscribers' : 'followers', 'lifetime') })).filter((x) => x.s.length);
  const folData = new Map<number, Record<string, number | null>>();
  for (const { p, s } of fol) for (const x of s) { const t = Date.parse(x.observedAt); folData.set(t, { ...(folData.get(t) ?? { t }), [p]: x.value }); }
  const discord = snapshotSeries(m, 'discord', 'members', 'lifetime');
  if (!tt.length && !yt.length && !fol.length) return <Empty title="No channel snapshots imported">Import the marketing data to see audience trends.</Empty>;
  return (
    <div className="grid g-3">
      <Panel title="TikTok views" sub="Rolling 7-day total as reported by TikTok Studio (windows overlap; not weekly totals)" foot={<span>{tt.length} readings · Source: marketing log</span>}>
        {tt.length ? <TimeLines data={tt.map((x) => ({ t: Date.parse(x.observedAt), v: x.value }))} series={[{ key: 'v', label: 'Views, rolling 7 d', color: PLATFORM_COLOR.tiktok }]} /> : <Empty title="Not measured" />}
      </Panel>
      <Panel title="YouTube channel views" sub="Rolling 28-day total (YouTube Studio)" foot={<span>{yt.length} readings · separate window from TikTok, not comparable</span>}>
        {yt.length ? <TimeLines data={yt.map((x) => ({ t: Date.parse(x.observedAt), v: x.value }))} series={[{ key: 'v', label: 'Views, rolling 28 d', color: PLATFORM_COLOR.youtube }]} /> : <Empty title="Not measured" />}
      </Panel>
      <Panel title="Followers and subscribers" sub="Point-in-time totals per platform (family accounts included)" foot={<span>Discord members: {discord.length ? `${discord[0].value} → ${discord[discord.length - 1].value}` : 'not measured'}</span>}>
        {fol.length ? <TimeLines data={[...folData.values()].sort((a, b) => (a.t as number) - (b.t as number))} series={fol.map(({ p }) => ({ key: p, label: PLATFORM_LABEL[p], color: PLATFORM_COLOR[p] }))} /> : <Empty title="Not measured" />}
      </Panel>
    </div>
  );
}

function GameHealth({ raids }: { raids: ReturnType<typeof gameKpis>['raids'] }) {
  const app = useApp();
  if (!raids.length) {
    return (
      <Empty title="No raid telemetry imported">
        Raid outcomes, the FTUE funnel and One More Raid Rate appear here once a playtest device's run log is imported.{' '}
        <button className="linkbtn" onClick={() => app.go('data')}>Import a run log</button>
      </Empty>
    );
  }
  const counts = { extracted: 0, died: 0, timeout: 0, abandoned: 0, unfinished: 0 } as Record<string, number>;
  for (const r of raids) counts[r.outcome ?? 'unfinished']++;
  const ftue = raids.filter((r) => r.ftue);
  const steps = funnel(ftue.length ? ftue : raids);
  return (
    <div className="grid g-2">
      <Panel title="Raid outcomes" sub={`${raids.length} raids in the current period (undated logs included)`} right={<button className="btn small ghost" onClick={() => app.go('game')}>Details</button>}>
        <Bars data={Object.entries(counts).filter(([k, v]) => v > 0 || k !== 'unfinished').map(([k, v]) => ({ key: k, label: k, value: v, color: OUTCOME_COLOR[k as keyof typeof OUTCOME_COLOR] }))} unit=" raids" />
      </Panel>
      <Panel title={ftue.length ? 'FTUE funnel' : 'Raid progression (no FTUE raids in scope)'} sub={`Share of ${ftue.length || raids.length} raids reaching each step`}>
        <div className="funnel">
          {steps.map((s) => (
            <div className="funnel-row" key={s.id}>
              <span>{s.label}</span>
              <div className="funnel-bar"><div className="funnel-fill" style={{ width: `${(s.fromStart ?? 0) * 100}%` }} /><span className="funnel-val">{fmtPct(s.fromStart)}</span></div>
              <span className="small faint funnel-side num">{s.reached}/{s.known}{s.medianTimeS != null ? ` · ${fmtSec(s.medianTimeS)}` : ''}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function DevActivity() {
  const app = useApp();
  const { ds, range } = app;
  if (!ds.prs.length && !ds.issues.length) return <Empty title="No development data">Refresh GitHub in Data & imports.</Empty>;
  const weeks = prThroughput(ds.prs, 'week', range);
  const hp = ds.issues.filter((i) => !['completed', 'canceled'].includes(i.stateType) && (i.priority === 1 || i.priority === 2)).slice(0, 8);
  return (
    <div className="grid g-2">
      <Panel title="Pull requests merged per week" sub="ISO weeks (Mon–Sun, Stockholm), by category; title-based categories are best guesses" right={<button className="btn small ghost" onClick={() => app.go('development')}>Details</button>}>
        {weeks.length ? (
          <StackedBars data={weeks as any} xKey="period" xFmt={(w) => `w${w.split('-W')[1]} (${fmtShortDate(weekStart(w))})`}
            series={PR_CATEGORIES.filter((c) => weeks.some((w: any) => w[c])).map((c) => ({ key: c, label: PR_CATEGORY_LABEL[c], color: PR_COLOR[c] }))} />
        ) : <Empty title="No PRs merged in this period" />}
      </Panel>
      <Panel title="Unresolved high-priority issues" sub="Linear priority Urgent or High, not completed or canceled">
        {!ds.issues.length ? <Empty title="Linear unavailable">Set LINEAR_API_KEY or import a Linear export.</Empty> : hp.length ? (
          <div className="table-wrap"><table><tbody>
            {hp.map((i) => (
              <tr key={i.key}><td className="mono">{i.url ? <a href={i.url} target="_blank" rel="noreferrer">{i.identifier}</a> : i.identifier}</td><td className="wrap">{i.title}</td><td><span className={`badge ${i.priority === 1 ? 'coral' : 'amber'}`}>{i.priority === 1 ? 'Urgent' : 'High'}</span></td><td className="small faint">{i.status}</td><td className="small faint">{fmtDate(i.createdAt)}</td></tr>
            ))}
          </tbody></table></div>
        ) : <Empty title="No open high-priority issues" />}
      </Panel>
    </div>
  );
}
