import { useMemo, useState } from 'react';
import { useApp } from '../App';
import { completionTrend, filterIssues, isDuplicate, issueSummary, prSummary, prThroughput } from '../../core/dev';
import { perfComparisons } from '../../core/perf';
import { devInsights } from '../../core/insights';
import { PR_CATEGORIES, PR_CATEGORY_LABEL, type Issue, type PerfReport, type PrCategory, type PullRequest } from '../../core/types';
import { fmtDate, fmtShortDate, weekStart, inRange } from '../../core/dates';
import { Chips, DataTable, Empty, InsightCard, Kpi, Panel, SectionTitle, Seg, trendOf, val, type Column } from '../components/common';
import { Bars, StackedBars } from '../components/charts';
import { PR_COLOR, SERIES } from '../theme';
import { fmtNum } from '../format';

const PRIORITY = ['None', 'Urgent', 'High', 'Medium', 'Low'];

export function Development() {
  const app = useApp();
  const { ds, range, prevRange, iFilter, setIFilter } = app;
  const [unit, setUnit] = useState<'week' | 'month'>('week');
  const [cats, setCats] = useState<PrCategory[]>([]);
  const prs = useMemo(() => (cats.length ? ds.prs.filter((p) => cats.includes(p.category)) : ds.prs), [ds.prs, cats]);
  const s = useMemo(() => (ds.prs.length ? prSummary(prs, range, prevRange) : null), [prs, range, prevRange, ds.prs.length]);
  const through = useMemo(() => prThroughput(prs, unit, unit === 'week' ? range : null), [prs, unit, range]);
  const issues = useMemo(() => filterIssues(ds.issues, iFilter), [ds.issues, iFilter]);
  const is = useMemo(() => (ds.issues.length ? issueSummary(issues, range, prevRange) : null), [issues, range, prevRange, ds.issues.length]);
  const insights = useMemo(() => devInsights(ds, { now: app.now, range, prevRange }), [ds, app.now, range, prevRange]);
  const gh = ds.sources.find((x) => x.kind === 'github');
  const lin = ds.sources.find((x) => x.kind === 'linear');
  const mergedInRange = prs.filter((p) => inRange(p.mergedAt, range));

  return (
    <>
      <div className="page-head"><div><h1>Development & Quality</h1><p>What we improved, which important problems remain, and whether technical performance is getting better. PR volume is activity, not quality.</p></div></div>

      <div className="grid g-4">
        <Kpi label="PRs merged in period" value={s ? fmtNum(s.merged) : null} comparison={s ? <span>prev. {s.mergedPrev}</span> : null} trend={s ? trendOf(s.merged, s.mergedPrev) : null} updated={gh?.lastSuccessAt ?? null} source="GitHub API" missingReason="Refresh GitHub in Data & imports." />
        <Kpi label="Open pull requests" value={s ? fmtNum(s.open) : null} comparison={s ? <span>{s.openDrafts} draft</span> : null} updated={gh?.lastSuccessAt ?? null} source="GitHub API" />
        <Kpi label="Median time to merge" value={s?.medianHoursToMerge == null ? null : s.medianHoursToMerge < 48 ? `${s.medianHoursToMerge.toFixed(1)} h` : `${(s.medianHoursToMerge / 24).toFixed(1)} d`} n={s ? `n=${s.ttmN}` : null} comparison={<span>created → merged, PRs merged in period</span>} updated={gh?.lastSuccessAt ?? null} source="GitHub API" missingReason="No PRs merged in this period." />
        <Kpi label="Latest version" value={ds.repoVersion?.version ?? s?.latestVersionPr?.version ?? null} comparison={s?.latestVersionPr ? <a href={s.latestVersionPr.url} target="_blank" rel="noreferrer">#{s.latestVersionPr.number}</a> : null} updated={ds.repoVersion?.fetchedAt ?? gh?.lastSuccessAt ?? null} source={ds.repoVersion ? 'package.json on main' : 'highest version in merged PR titles'} />
      </div>

      {insights.length > 0 && <><SectionTitle>Insights</SectionTitle><div className="grid g-3">{insights.map((i) => <InsightCard key={i.id} insight={i} onOpen={app.openInsight} />)}</div></>}

      <SectionTitle right={<span className="small faint">{s ? `${s.titleCategorized} of ${s.merged} merged PRs in period categorized from the title (best guess)` : ''}</span>}>GitHub</SectionTitle>
      <div className="filterbar">
        <div className="filter"><span className="filter-label">PR category</span><Chips values={cats} onChange={setCats} options={PR_CATEGORIES.map((c) => ({ value: c, label: PR_CATEGORY_LABEL[c], color: PR_COLOR[c], count: ds.prs.filter((p) => p.category === c).length }))} /></div>
      </div>
      {!ds.prs.length ? <Empty title="GitHub not fetched yet">{gh?.message}</Empty> : (
        <div className="grid g-3">
          <Panel className="span-2" title={`Pull requests merged per ${unit}`} sub={unit === 'week' ? 'ISO weeks (Mon–Sun, Stockholm) within the selected period' : 'Calendar months (Stockholm), all time'}
            right={<Seg value={unit} onChange={setUnit} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />}>
            {through.length ? <StackedBars data={through as any} xKey="period" xFmt={(p) => (unit === 'week' ? `w${p.split('-W')[1]} (${fmtShortDate(weekStart(p))})` : p)}
              series={PR_CATEGORIES.filter((c) => through.some((w: any) => w[c])).map((c) => ({ key: c, label: PR_CATEGORY_LABEL[c], color: PR_COLOR[c] }))} /> : <Empty title="No merged PRs in scope" />}
          </Panel>
          <Panel title="Merged in period, by category" sub="Click a bar to filter">
            <Bars horizontal data={PR_CATEGORIES.map((c) => ({ key: c, label: PR_CATEGORY_LABEL[c], value: mergedInRange.filter((p) => p.category === c).length, color: PR_COLOR[c] })).filter((d) => d.value)}
              onSelect={(k) => setCats(cats.length === 1 && cats[0] === k ? [] : [k as PrCategory])} selected={cats} unit=" PRs" />
          </Panel>
        </div>
      )}
      {ds.prs.length > 0 && <div style={{ marginTop: 14 }}><PrTable prs={prs.filter((p) => p.state === 'open' || inRange(p.mergedAt, range))} /></div>}

      <SectionTitle right={lin?.status === 'imported' ? <span className="badge dashed">imported snapshot, not live</span> : null}>Linear</SectionTitle>
      {!ds.issues.length ? <Empty title="Linear unavailable">{lin?.message}</Empty> : (
        <>
          <div className="filterbar">
            <div className="filter"><span className="filter-label">Priority</span><Chips values={iFilter.priority} onChange={(v) => setIFilter({ ...iFilter, priority: v })} options={[1, 2, 3, 4, 0].map((p) => ({ value: p, label: PRIORITY[p] }))} /></div>
            <div className="filter"><span className="filter-label">Status</span>
              <select value={iFilter.status[0] ?? ''} onChange={(e) => setIFilter({ ...iFilter, status: e.target.value ? [e.target.value] : [] })}><option value="">All</option>{[...new Set(ds.issues.map((i) => i.status))].sort().map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="filter"><span className="filter-label">Label</span>
              <select value={iFilter.label[0] ?? ''} onChange={(e) => setIFilter({ ...iFilter, label: e.target.value ? [e.target.value] : [] })}><option value="">All</option>{[...new Set(ds.issues.flatMap((i) => i.labels))].sort().map((x) => <option key={x}>{x}</option>)}</select></div>
          </div>
          {is && (
            <div className="grid g-3">
              <Panel title="Issues by state" sub={`${issues.length} issues. Completed, canceled and duplicate are kept separate.`}>
                <Bars horizontal data={[
                  ['triage', 'Triage', is.byType.triage], ['backlog', 'Backlog', is.byType.backlog], ['todo', 'Todo', is.byType.todo], ['inProgress', 'In progress', is.byType.inProgress],
                  ['inReview', 'In review', is.byType.inReview], ['completed', 'Completed', is.byType.completed], ['canceled', 'Canceled', is.byType.canceled], ['duplicate', 'Duplicate', is.byType.duplicate], ['unknown', 'Unclassified', is.byType.unknown],
                ].filter(([, , n]) => (n as number) > 0).map(([k, l, n], i) => ({ key: k as string, label: l as string, value: n as number, color: SERIES[i % 8] }))} unit=" issues" />
              </Panel>
              <Panel title="Issues completed per week" sub="From completedAt timestamps (real history, not reconstructed from current status)">
                {(() => { const t = completionTrend(issues, range); return t.length ? <Bars data={t.map((w) => ({ key: w.period, label: `w${w.period.split('-W')[1]}`, value: w.completed }))} unit=" completed" /> : <Empty title="No completions in this period" />; })()}
              </Panel>
              <Panel title="Open by type" sub="Labels containing playtest / bug / UX">
                <div className="stat-row"><span>Open high-priority (Urgent, High)</span><b>{is.highPriorityOpen.length}</b></div>
                <div className="stat-row"><span>Open playtest issues</span><b>{is.openPlaytest}</b></div>
                <div className="stat-row"><span>Open bugs</span><b>{is.openBugs}</b></div>
                <div className="stat-row"><span>Open UX improvements</span><b>{is.openUx}</b></div>
                <div className="stat-row"><span>Completed in period</span><b>{is.completedInRange} <span className="faint">(prev. {is.completedPrev})</span></b></div>
              </Panel>
            </div>
          )}
          <div style={{ marginTop: 14 }}><IssueTable issues={issues} /></div>
        </>
      )}

      <SectionTitle>Performance</SectionTitle>
      <Performance />
    </>
  );
}

function PrTable({ prs }: { prs: PullRequest[] }) {
  const cols: Column<PullRequest>[] = [
    { key: 'n', label: 'PR', num: true, sort: (p) => p.number, render: (p) => <a href={p.url} target="_blank" rel="noreferrer">#{p.number}</a> },
    { key: 't', label: 'Title', sort: (p) => p.title, render: (p) => <span title={p.title}>{p.title.length > 80 ? `${p.title.slice(0, 80)}…` : p.title}</span> },
    { key: 'c', label: 'Category', sort: (p) => p.category, render: (p) => <span><i className="dot" style={{ background: PR_COLOR[p.category] }} />{PR_CATEGORY_LABEL[p.category]}{p.categorySource !== 'label' && <span className="badge dashed" style={{ marginLeft: 4 }} title="Guessed from the title">guess</span>}</span> },
    { key: 's', label: 'State', sort: (p) => (p.mergedAt ? 'merged' : p.state), render: (p) => (p.mergedAt ? 'merged' : p.state === 'open' ? (p.draft ? 'draft' : 'open') : 'closed') },
    { key: 'v', label: 'Version', sort: (p) => p.version ?? '', render: (p) => p.version ?? <span className="missing">—</span> },
    { key: 'm', label: 'Merged', sort: (p) => p.mergedAt ?? '', render: (p) => (p.mergedAt ? fmtDate(p.mergedAt) : <span className="missing">—</span>) },
    { key: 'ttm', label: 'Time to merge', num: true, sort: (p) => (p.mergedAt ? Date.parse(p.mergedAt) - Date.parse(p.createdAt) : null), render: (p) => (p.mergedAt ? `${((Date.parse(p.mergedAt) - Date.parse(p.createdAt)) / 3_600_000).toFixed(1)} h` : <span className="missing">—</span>) },
  ];
  return <DataTable rows={prs} columns={cols} rowKey={(p) => p.key} initialSort={{ key: 'm', dir: -1 }} maxRows={25} />;
}

function IssueTable({ issues }: { issues: Issue[] }) {
  const cols: Column<Issue>[] = [
    { key: 'id', label: 'Issue', sort: (i) => i.identifier, render: (i) => (i.url ? <a href={i.url} target="_blank" rel="noreferrer" className="mono">{i.identifier}</a> : <span className="mono">{i.identifier}</span>) },
    { key: 't', label: 'Title', sort: (i) => i.title, render: (i) => <span title={i.title}>{i.title.length > 70 ? `${i.title.slice(0, 70)}…` : i.title}</span> },
    { key: 's', label: 'Status', sort: (i) => i.status, render: (i) => <span>{i.status}{isDuplicate(i) && <span className="badge dashed" style={{ marginLeft: 4 }}>duplicate</span>}</span> },
    { key: 'p', label: 'Priority', sort: (i) => (i.priority ? i.priority : 9), render: (i) => (i.priority == null ? <span className="missing">—</span> : <span className={`badge ${i.priority === 1 ? 'coral' : i.priority === 2 ? 'amber' : ''}`}>{PRIORITY[i.priority]}</span>) },
    { key: 'l', label: 'Labels', render: (i) => <span className="small faint">{i.labels.join(', ')}</span> },
    { key: 'c', label: 'Created', sort: (i) => i.createdAt ?? '', render: (i) => fmtDate(i.createdAt) },
    { key: 'd', label: 'Completed', sort: (i) => i.completedAt ?? '', render: (i) => (i.completedAt ? fmtDate(i.completedAt) : <span className="missing">—</span>) },
  ];
  return <DataTable rows={issues} columns={cols} rowKey={(i) => i.key} initialSort={{ key: 'p', dir: 1 }} maxRows={30} />;
}

function Performance() {
  const { ds, go } = useApp();
  const reports = ds.perf;
  if (!reports.length) {
    return <Empty title="No performance reports imported">In the raid, open Paused / Settings, switch the Performance log on, play, then Copy report and paste it in <button className="linkbtn" onClick={() => go('data')}>Data & imports</button>. For median and p95 frame times, use tools/raid-performance.html on a phone and import its JSON.</Empty>;
  }
  const comps = perfComparisons(reports);
  const cols: Column<PerfReport>[] = [
    { key: 'k', label: 'Source', sort: (r) => r.kind, render: (r) => <span className={`badge ${r.kind === 'profiler' ? 'cyan' : ''}`}>{r.kind === 'profiler' ? 'profiler' : 'perf log'}</span> },
    { key: 'v', label: 'Version', sort: (r) => r.version ?? '', render: (r) => r.version ?? <span className="missing">—</span> },
    { key: 'd', label: 'Device', sort: (r) => `${r.deviceClass}${r.deviceLabel}`, render: (r) => `${r.deviceClass}${r.deviceLabel ? ` · ${r.deviceLabel}` : ''}` },
    { key: 'a', label: 'Area / quality', sort: (r) => `${r.area}${r.quality}`, render: (r) => `${r.area ?? '—'} / ${r.quality ?? '—'}` },
    { key: 'f', label: 'Frames', num: true, sort: (r) => r.frames, render: (r) => val(r.frames, (v) => fmtNum(v)) },
    { key: 'fps', label: 'Avg FPS', num: true, sort: (r) => r.avgFps, render: (r) => val(r.avgFps, (v) => v.toFixed(0)) },
    { key: 'med', label: 'Median frame', num: true, title: 'Profiler captures only', sort: (r) => r.medianFrameMs, render: (r) => val(r.medianFrameMs, (v) => `${v.toFixed(1)} ms`) },
    { key: 'p95', label: 'P95 frame', num: true, title: 'Profiler captures only (from raw samples)', sort: (r) => r.p95FrameMs, render: (r) => val(r.p95FrameMs, (v) => `${v.toFixed(1)} ms`) },
    { key: 'sp', label: 'Spikes >50 ms', num: true, title: 'Perf-log reports only', sort: (r) => r.spikesOver50, render: (r) => val(r.spikesOver50, (v) => String(v)) },
    { key: 'w', label: 'Worst frame', num: true, sort: (r) => r.worstFrameMs, render: (r) => val(r.worstFrameMs, (v) => `${v} ms`) },
    { key: 'at', label: 'Captured', sort: (r) => r.capturedAt ?? r.importedAt, render: (r) => (r.capturedAt ? fmtDate(r.capturedAt) : <span className="faint">imported {fmtDate(r.importedAt)}</span>) },
  ];
  const byVersion = [...new Set(reports.map((r) => r.version ?? 'unknown'))].sort();
  return (
    <>
      <div className="grid g-2">
        <Panel title="Average FPS by version and device" sub="Each bar = mean of the reports' average FPS. Median/p95 are never derived from averages.">
          <Bars data={byVersion.flatMap((v) => [...new Set(reports.filter((r) => (r.version ?? 'unknown') === v).map((r) => r.deviceClass))].map((dev, i) => {
            const list = reports.filter((r) => (r.version ?? 'unknown') === v && r.deviceClass === dev && r.avgFps != null);
            return { key: `${v}-${dev}`, label: `${v} · ${dev}`, value: list.length ? list.reduce((s2, r) => s2 + (r.avgFps ?? 0), 0) / list.length : null, n: list.length, color: SERIES[i % 8] };
          }))} unit=" fps" fmt={(v) => v.toFixed(0)} />
        </Panel>
        <Panel title="Version comparisons" sub="Only like-for-like: same source type, device, area and quality">
          {comps.length ? comps.map((c) => (
            <div key={c.group} style={{ marginBottom: 10 }}>
              <div className="small"><b>{c.group}</b> <span className="faint">({c.kind})</span></div>
              {c.versions.map((v) => <div className="stat-row" key={v.version}><span>{v.version} <span className="faint">n={v.n}</span></span><b>{v.avgFps != null ? `${v.avgFps.toFixed(0)} fps` : '—'}{v.spikesPerKFrames != null ? ` · ${v.spikesPerKFrames.toFixed(1)} spikes/1k frames` : ''}{v.p95 != null ? ` · worst p95 ${v.p95.toFixed(1)} ms` : ''}</b></div>)}
            </div>
          )) : <Empty title="No comparable measurements yet">Reports exist, but no device/area/quality has captures from two versions. Comparing different devices would mislead.</Empty>}
        </Panel>
      </div>
      <div style={{ marginTop: 14 }}><DataTable rows={reports} columns={cols} rowKey={(r) => r.key} initialSort={{ key: 'at', dir: -1 }} expand={(r) => (
        <div className="small">{r.spikes.length ? r.spikes.map((sp, i) => <div key={i}>{sp.atS.toFixed(1)} s: {sp.ms} ms · level {sp.level ?? '—'} room {sp.room ?? '—'} {sp.what && `· ${sp.what}`}</div>) : 'No spike details in this report.'}<div className="faint">Source: {r.sourceRef}</div></div>
      )} /></div>
    </>
  );
}
