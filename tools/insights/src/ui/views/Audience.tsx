import { useMemo, useState } from 'react';
import { useApp } from '../App';
import {
  AGE_WINDOWS, compareGroups, platformSummary, postRows, type AgeMode, type GroupKey, type PostRow,
} from '../../core/marketing';
import { audienceInsights } from '../../core/insights';
import {
  FORMATS, FORMAT_LABEL, FORMAT_SHORT, HOOKS, HOOK_LABEL, METRIC_LABEL, PLATFORM_LABEL, VIDEO_METRICS, VIDEO_PLATFORMS,
  type ContentItem, type Format, type Hook, type LabelStatus, type VideoMetric,
} from '../../core/types';
import { fmtDate, fmtDateTime, hoursBetween } from '../../core/dates';
import { median } from '../../core/stats';
import { Chips, DataTable, Empty, InsightCard, Panel, SectionTitle, Seg, val, type Column } from '../components/common';
import { Bars } from '../components/charts';
import { FORMAT_COLOR, PLATFORM_COLOR, SERIES } from '../theme';
import { fmtHours, fmtNum, fmtPctPts } from '../format';
import { api } from '../api';

type CmpMetric = 'pctWatched' | 'avgWatchS' | 'views' | 'completionRate';
const CMP_METRICS: { value: CmpMetric; label: string; unit: string }[] = [
  { value: 'pctWatched', label: 'Median % watched', unit: ' %' }, { value: 'avgWatchS', label: 'Median watch time', unit: ' s' },
  { value: 'views', label: 'Median views', unit: '' }, { value: 'completionRate', label: 'Median completion', unit: ' %' },
];

export function Audience() {
  const app = useApp();
  const { ds, mFilter: f, setMFilter, ageMode, setAgeMode, group, setGroup, range } = app;
  const [usePeriod, setUsePeriod] = useState(false);
  const [metric, setMetric] = useState<CmpMetric>('pctWatched');
  const m = ds.marketing;
  const scopeRange = usePeriod ? range : null;
  const rows = useMemo(() => postRows(m, f, ageMode, scopeRange), [m, f, ageMode, scopeRange]);
  const latestRows = useMemo(() => postRows(m, f, 'latest', scopeRange), [m, f, scopeRange]);
  const groups = useMemo(() => compareGroups(rows, group), [rows, group]);
  const platforms = useMemo(() => platformSummary(m, f, scopeRange), [m, f, scopeRange]);
  const insights = useMemo(() => audienceInsights(ds, { now: app.now, range, prevRange: app.prevRange, marketingFilter: f, ageMode }), [ds, app.now, range, app.prevRange, f, ageMode]);

  if (!m.content.length && !m.snapshots.length) {
    return (
      <>
        <Head />
        <Empty title="No marketing data imported">Import the marketing CSV or JSON in <button className="linkbtn" onClick={() => app.go('data')}>Data & imports</button>. A template is available there.</Empty>
      </>
    );
  }
  const set = (patch: Partial<typeof f>) => setMFilter({ ...f, ...patch });
  const contentCount = (pred: (c: ContentItem) => boolean) => m.content.filter(pred).length;
  const groupLabel = (key: string) => (group === 'format' ? FORMAT_SHORT[key as Format] : group === 'hook' ? HOOK_LABEL[key as Hook] : key === 'yes' ? 'Object in frame 0' : 'No object in frame 0');
  const groupColor = (key: string, i: number) => (group === 'format' ? FORMAT_COLOR[key as Format] : group === 'frame0' ? (key === 'yes' ? SERIES[0] : SERIES[1]) : SERIES[HOOKS.indexOf(key as Hook)] ?? SERIES[i % 8]);
  const selectGroup = (key: string) => {
    if (group === 'format') set({ formats: f.formats.length === 1 && f.formats[0] === key ? [] : [key as Format] });
    else if (group === 'hook') set({ hooks: f.hooks.length === 1 && f.hooks[0] === key ? [] : [key as Hook] });
    else set({ frame0: f.frame0 === key ? 'all' : (key as 'yes' | 'no') });
  };
  const selectedKeys = group === 'format' ? f.formats : group === 'hook' ? f.hooks : f.frame0 === 'yes' || f.frame0 === 'no' ? [f.frame0] : [];
  const ages = rows.map((r) => r.ageH).filter((a): a is number => a != null);
  const ageSpread = ages.length ? [Math.min(...ages), Math.max(...ages)] : null;
  const unitOf = CMP_METRICS.find((x) => x.value === metric)!.unit;
  const insufficientAge = ageMode !== 'latest' && rows.filter((r) => r.observation).length < latestRows.filter((r) => r.observation).length;

  return (
    <>
      <Head />
      <div className="filterbar" aria-label="Audience filters">
        <div className="filter"><span className="filter-label">Platform</span>
          <Chips values={f.platforms} onChange={(v) => set({ platforms: v })} options={VIDEO_PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABEL[p], color: PLATFORM_COLOR[p] }))} /></div>
        <div className="filter"><span className="filter-label">Format</span>
          <Chips values={f.formats} onChange={(v) => set({ formats: v })} options={FORMATS.map((x) => ({ value: x, label: FORMAT_SHORT[x], color: FORMAT_COLOR[x], count: contentCount((c) => c.format === x) }))} /></div>
        <div className="filter"><span className="filter-label">Hook</span>
          <select value={f.hooks[0] ?? ''} onChange={(e) => set({ hooks: e.target.value ? [e.target.value as Hook] : [] })} aria-label="Hook category">
            <option value="">All hooks</option>{HOOKS.map((h) => <option key={h} value={h}>{HOOK_LABEL[h]}</option>)}
          </select></div>
        <div className="filter"><span className="filter-label">Frame 0</span>
          <Seg value={f.frame0} onChange={(v) => set({ frame0: v })} label="Concrete object in frame 0" options={[{ value: 'all', label: 'All' }, { value: 'yes', label: 'Object' }, { value: 'no', label: 'No object' }, { value: 'unknown', label: 'Not assessed' }]} /></div>
        <div className="filter"><span className="filter-label">Length</span>
          <Seg value={f.duration} onChange={(v) => set({ duration: v })} label="Video duration" options={[{ value: 'all', label: 'All' }, { value: 'short', label: '≤15 s' }, { value: 'medium', label: '15–30 s' }, { value: 'long', label: '>30 s' }]} /></div>
        <div className="filter"><span className="filter-label">Transmission</span>
          <input type="number" style={{ width: 64 }} placeholder="from" value={f.transmissionMin ?? ''} onChange={(e) => set({ transmissionMin: e.target.value ? Number(e.target.value) : null })} aria-label="Transmission from" />
          <input type="number" style={{ width: 64 }} placeholder="to" value={f.transmissionMax ?? ''} onChange={(e) => set({ transmissionMax: e.target.value ? Number(e.target.value) : null })} aria-label="Transmission to" /></div>
        <div className="filter"><input type="search" placeholder="Search title or id" value={f.search} onChange={(e) => set({ search: e.target.value })} aria-label="Search videos" /></div>
        <label className="filter small"><input type="checkbox" checked={f.confirmedOnly} onChange={(e) => set({ confirmedOnly: e.target.checked })} /> Confirmed labels only</label>
        <label className="filter small"><input type="checkbox" checked={usePeriod} onChange={(e) => setUsePeriod(e.target.checked)} /> Only posts published in the global period</label>
      </div>

      <div className="filterbar" aria-label="Comparison age">
        <div className="filter"><span className="filter-label">Compare posts at</span>
          <Seg value={ageMode} onChange={(v: AgeMode) => setAgeMode(v)} label="Observation age" options={[{ value: '24h', label: '~24 h' }, { value: '48h', label: '~48 h' }, { value: '7d', label: '~7 d' }, { value: 'latest', label: 'Latest reading' }]} /></div>
        <span className="small muted">{ageMode === 'latest' ? 'Latest reading per post: posts of different ages are mixed. ' : `Each post's reading ${AGE_WINDOWS[ageMode as Exclude<AgeMode, 'latest'>].label}. Posts without such a reading are left out. `}
          {ageSpread && <span className="faint">Ages in scope: {fmtHours(ageSpread[0])} – {fmtHours(ageSpread[1])}.</span>}</span>
        {insufficientAge && <span className="badge dashed">{latestRows.filter((r) => r.observation).length - rows.filter((r) => r.observation).length} post(s) excluded: no reading at this age</span>}
      </div>

      <div className="grid g-2">
        {insights.filter((i) => i.id.startsWith('aud-frame0') || i.id.startsWith('aud-format')).map((i) => <InsightCard key={i.id} insight={i} />)}
      </div>

      <SectionTitle>Channel performance</SectionTitle>
      <div className="grid g-2">
        <Panel title="Median views per post, by platform" sub="Latest reading per post. Views are counted differently on each platform (e.g. TikTok counts any start, Instagram plays)." foot={<span>{platforms.reduce((s, p) => s + p.n, 0)} posts with a views reading</span>}>
          {platforms.length ? <Bars data={platforms.map((p) => ({ key: p.platform, label: PLATFORM_LABEL[p.platform], value: p.medianViews, color: PLATFORM_COLOR[p.platform], n: p.n, note: `Best: ${p.best.content.id} (${fmtNum(p.best.observation?.metrics.views)})` }))}
            onSelect={(k) => set({ platforms: f.platforms.length === 1 && f.platforms[0] === k ? [] : [k as any] })} selected={f.platforms} unit=" views" /> : <Empty title="No views readings in scope" />}
        </Panel>
        <Panel title="What each platform measures" sub="Posts with a reading per metric (blank = the platform or the log did not report it)">
          <MetricCoverage rows={latestRows} />
        </Panel>
      </div>

      <SectionTitle>Creative comparison</SectionTitle>
      <Panel title="Which creative decisions go with better retention?"
        sub={`Grouped by ${group === 'format' ? 'content format' : group === 'hook' ? 'hook category' : 'concrete object in frame 0'}. Medians, ${ageMode === 'latest' ? 'latest reading (mixed ages)' : `reading at ~${ageMode}`}. Click a bar to filter the videos below.`}
        right={<div className="row"><Seg value={group} onChange={(g: GroupKey) => setGroup(g)} label="Group by" options={[{ value: 'format', label: 'Format' }, { value: 'hook', label: 'Hook' }, { value: 'frame0', label: 'Frame-0 object' }]} />
          <select value={metric} onChange={(e) => setMetric(e.target.value as CmpMetric)} aria-label="Metric">{CMP_METRICS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>}
        foot={<><span>Correlation, not causation: posting time, length and platform distribution also differ between groups.</span><span>Groups with n &lt; 3 are inconclusive.</span></>}>
        {groups.length ? (
          <div className="grid g-2">
            <Bars data={groups.map((g, i) => ({ key: g.key, label: groupLabel(g.key), value: g.metrics[metric].median, color: groupColor(g.key, i), n: g.metrics[metric].n, note: g.suggestedCount ? `${g.suggestedCount} of ${g.n} posts have a suggested (unconfirmed) label` : undefined }))}
              onSelect={selectGroup} selected={selectedKeys as string[]} unit={unitOf} fmt={(v) => (metric === 'views' ? fmtNum(v) : fmtNum(v, 1))} />
            <div className="table-wrap"><table>
              <thead><tr><th>Group</th><th className="num">Posts</th><th className="num">Views</th><th className="num">% watched</th><th className="num">Watch time</th><th className="num">Completion</th><th>Ages</th></tr></thead>
              <tbody>{groups.map((g) => (
                <tr key={g.key}>
                  <td>{groupLabel(g.key)} {g.n < 3 && <span className="badge dashed">inconclusive</span>} {g.suggestedCount > 0 && <span className="badge dashed" title="Some labels are suggested, not confirmed">{g.suggestedCount} suggested</span>}</td>
                  <td className="num">{g.n}</td>
                  <td className="num">{val(g.metrics.views.median, (v) => fmtNum(v))} <span className="faint">n={g.metrics.views.n}</span></td>
                  <td className="num">{val(g.metrics.pctWatched.median, (v) => fmtPctPts(v))} <span className="faint">n={g.metrics.pctWatched.n}</span></td>
                  <td className="num">{val(g.metrics.avgWatchS.median, (v) => `${fmtNum(v, 1)} s`)} <span className="faint">n={g.metrics.avgWatchS.n}</span></td>
                  <td className="num">{val(g.metrics.completionRate.median, (v) => fmtPctPts(v))} <span className="faint">n={g.metrics.completionRate.n}</span></td>
                  <td className="small faint">{g.ageRangeH ? `${fmtHours(g.ageRangeH[0])}–${fmtHours(g.ageRangeH[1])}` : '—'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </div>
        ) : <Empty title="No comparable posts">No post in scope has both a {group === 'format' ? 'format' : group === 'hook' ? 'hook' : 'frame-0'} label and a reading{ageMode !== 'latest' ? ` at ~${ageMode}` : ''}. Try "Latest reading" or widen the filters.</Empty>}
      </Panel>

      <SectionTitle>Main experiment: concrete object in frame 0</SectionTitle>
      <FrameZeroExperiment rows={rows} ageMode={ageMode} />

      <SectionTitle right={<span className="small faint">{latestRows.length} publications · click a row to inspect the evidence and edit labels</span>}>Video performance explorer</SectionTitle>
      <VideoExplorer rows={latestRows} />
    </>
  );
}

function Head() {
  return (
    <div className="page-head"><div><h1>Audience Growth</h1><p>Which content and channels drive interest. Per-post numbers are lifetime-to-date readings; one reading per post is used, never summed across readings.</p></div></div>
  );
}

function MetricCoverage({ rows }: { rows: PostRow[] }) {
  const plats = VIDEO_PLATFORMS.filter((p) => rows.some((r) => r.publication.platform === p));
  const metrics = VIDEO_METRICS.filter((mm) => rows.some((r) => r.observation?.metrics[mm] != null));
  if (!plats.length) return <Empty title="No posts in scope" />;
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Metric</th>{plats.map((p) => <th key={p} className="num">{PLATFORM_LABEL[p]}</th>)}</tr></thead>
      <tbody>{metrics.map((mm) => (
        <tr key={mm}><td>{METRIC_LABEL[mm]}</td>{plats.map((p) => {
          const list = rows.filter((r) => r.publication.platform === p);
          const n = list.filter((r) => r.observation?.metrics[mm] != null).length;
          return <td key={p} className="num">{n ? <span>{n}<span className="faint">/{list.length}</span></span> : <span className="missing">—</span>}</td>;
        })}</tr>
      ))}</tbody>
    </table></div>
  );
}

function FrameZeroExperiment({ rows, ageMode }: { rows: PostRow[]; ageMode: AgeMode }) {
  const app = useApp();
  const yes = rows.filter((r) => r.content.frame0Object === true && r.observation);
  const no = rows.filter((r) => r.content.frame0Object === false && r.observation);
  const side = (title: string, list: PostRow[], color: string) => {
    const med = (mm: VideoMetric) => median(list.map((r) => r.observation!.metrics[mm] ?? null));
    const cnt = (mm: VideoMetric) => list.filter((r) => r.observation!.metrics[mm] != null).length;
    return (
      <div className="compare-side">
        <h4><i className="dot" style={{ background: color }} />{title} <span className="faint">({list.length} posts)</span></h4>
        {(['views', 'pctWatched', 'avgWatchS', 'completionRate'] as VideoMetric[]).map((mm) => (
          <div className="stat-row" key={mm}><span>Median {METRIC_LABEL[mm].toLowerCase()} <span className="faint">n={cnt(mm)}</span></span><b>{val(med(mm), (v) => (mm === 'views' ? fmtNum(v) : mm === 'avgWatchS' ? `${fmtNum(v, 1)} s` : fmtPctPts(v)))}</b></div>
        ))}
        <div className="small faint" style={{ marginTop: 8 }}>
          {list.slice(0, 12).map((r) => `${r.content.id} (${PLATFORM_LABEL[r.publication.platform]})`).join(', ')}{list.length > 12 ? '…' : ''}
        </div>
      </div>
    );
  };
  return (
    <Panel title='Hypothesis: "A clearly visible, unusual object in frame 0 performs better than an atmospheric location or a generic mystery."'
      sub={`Same filters as above (set Platform and Format to hold them fixed). ${ageMode === 'latest' ? 'Latest reading per post.' : `Readings at ~${ageMode}.`}`}
      right={<div className="row">
        <button className="btn small" onClick={() => app.setMFilter({ ...app.mFilter, platforms: ['instagram'], formats: ['rules'] })}>Instagram · Rules</button>
        <button className="btn small" onClick={() => app.setMFilter({ ...app.mFilter, platforms: ['tiktok'], formats: ['rules'] })}>TikTok · Rules</button>
      </div>}
      foot={<><span>TRANSMISSION 017 (submarine) is the observation that generated this hypothesis: it cannot also be the proof.</span><span>Family accounts inflate likes, comments and follows; judge on watch time and views.</span></>}>
      {yes.length || no.length ? (
        <>
          <div className="compare">{side('Concrete object in frame 0', yes, SERIES[0])}{side('No concrete object in frame 0', no, SERIES[1])}</div>
          {(yes.length < 3 || no.length < 3) && <div className="notice" style={{ marginTop: 10 }}>Inconclusive: {Math.min(yes.length, no.length)} comparable post(s) on the smaller side. {rows.filter((r) => r.content.frame0Object == null && r.observation).length} post(s) in scope have not been assessed for frame 0; label them in the explorer to grow the sample.</div>}
        </>
      ) : <Empty title="No assessed posts in scope">Mark posts as object / no object in the Video explorer, or widen the filters.</Empty>}
    </Panel>
  );
}

const statusBadge = (s: LabelStatus) => (s === 'confirmed' ? null : <span className="badge dashed" title={s === 'suggested' ? 'Suggested, not confirmed' : 'Not assessed'}>{s}</span>);

function VideoExplorer({ rows }: { rows: PostRow[] }) {
  const cols: Column<PostRow>[] = [
    { key: 'tr', label: '#', sort: (r) => r.content.transmission ?? -1, render: (r) => <span className="mono">{r.content.id}</span> },
    { key: 'title', label: 'Title', sort: (r) => r.content.title, render: (r) => <span title={r.content.title}>{r.content.title.length > 46 ? `${r.content.title.slice(0, 46)}…` : r.content.title}</span> },
    { key: 'plat', label: 'Platform', sort: (r) => r.publication.platform, render: (r) => <span><i className="dot" style={{ background: PLATFORM_COLOR[r.publication.platform] }} />{PLATFORM_LABEL[r.publication.platform]}</span> },
    { key: 'pub', label: 'Published', sort: (r) => r.publication.publishedAt ?? '', render: (r) => (r.publication.publishedAt ? <span>{fmtDate(r.publication.publishedAt)}{Date.parse(r.publication.publishedAt) > Date.now() ? <span className="badge" style={{ marginLeft: 4 }}>scheduled</span> : null}{r.publication.publishedAtPrecision === 'approximate' ? <span className="faint"> ~</span> : null}</span> : <span className="missing">—</span>) },
    { key: 'dur', label: 'Length', num: true, sort: (r) => r.content.durationS, render: (r) => val(r.content.durationS, (v) => `${v} s`) },
    { key: 'fmt', label: 'Format', sort: (r) => r.content.format ?? '', render: (r) => (r.content.format ? <span>{FORMAT_SHORT[r.content.format]} {statusBadge(r.content.formatStatus)}</span> : <span className="missing">—</span>) },
    { key: 'hook', label: 'Hook', sort: (r) => r.content.hook ?? '', render: (r) => (r.content.hook ? <span>{HOOK_LABEL[r.content.hook]} {statusBadge(r.content.hookStatus)}</span> : <span className="missing">—</span>) },
    { key: 'f0', label: 'Frame 0', sort: (r) => (r.content.frame0Object == null ? null : r.content.frame0Object ? 1 : 0), render: (r) => (r.content.frame0Object == null ? <span className="missing">—</span> : <span>{r.content.frame0Object ? 'object' : 'none'} {statusBadge(r.content.frame0ObjectStatus)}</span>) },
    { key: 'views', label: 'Views', num: true, sort: (r) => r.observation?.metrics.views ?? null, render: (r) => val(r.observation?.metrics.views, (v) => fmtNum(v)) },
    { key: 'aw', label: 'Avg watch', num: true, sort: (r) => r.observation?.metrics.avgWatchS ?? null, render: (r) => val(r.observation?.metrics.avgWatchS, (v) => `${fmtNum(v, 2)} s`) },
    { key: 'pw', label: '% watched', num: true, sort: (r) => r.observation?.metrics.pctWatched ?? null, render: (r) => val(r.observation?.metrics.pctWatched, (v) => fmtPctPts(v, 0)) },
    { key: 'cr', label: 'Completion', num: true, sort: (r) => r.observation?.metrics.completionRate ?? null, render: (r) => val(r.observation?.metrics.completionRate, (v) => fmtPctPts(v)) },
    { key: 'eng', label: 'Engagement', num: true, title: 'likes + comments + shares + saves, where reported', sort: (r) => r.engagement, render: (r) => val(r.engagement, (v) => fmtNum(v)) },
    { key: 'fol', label: 'Follows', num: true, sort: (r) => r.observation?.metrics.followsGained ?? null, render: (r) => val(r.observation?.metrics.followsGained, (v) => fmtNum(v)) },
    { key: 'age', label: 'Read at', sort: (r) => r.ageH, render: (r) => (r.observation ? <span className="faint">{r.ageH != null ? fmtHours(r.ageH) : fmtDate(r.observation.observedAt)}</span> : <span className="missing">not measured</span>) },
    { key: 'url', label: 'Source', render: (r) => (r.publication.url ? <a href={r.publication.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>open</a> : <span className="missing">—</span>) },
  ];
  return <DataTable rows={rows} columns={cols} rowKey={(r) => r.publication.key} initialSort={{ key: 'pub', dir: -1 }} expand={(r) => <VideoDetail row={r} />} maxRows={40} />;
}

function VideoDetail({ row }: { row: PostRow }) {
  const app = useApp();
  const obs = app.ds.marketing.observations.filter((o) => o.contentId === row.content.id && o.platform === row.publication.platform).sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  const c = row.content;
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (patch: Record<string, unknown>) => {
    const r = await api.patchContent(c.id, patch);
    setMsg(r.ok ? 'Saved as confirmed (manual edit).' : r.error ?? 'Failed');
    await app.reload();
  };
  return (
    <div className="grid g-3" style={{ alignItems: 'start' }}>
      <div className="span-2">
        <div className="small muted" style={{ marginBottom: 6 }}>{c.title}{c.notes ? ` · ${c.notes}` : ''}</div>
        <div className="table-wrap"><table>
          <thead><tr><th>Observed</th><th>Age</th>{VIDEO_METRICS.filter((mm) => obs.some((o) => o.metrics[mm] != null)).map((mm) => <th key={mm} className="num">{METRIC_LABEL[mm]}</th>)}<th>Source</th></tr></thead>
          <tbody>{obs.map((o) => (
            <tr key={o.key}>
              <td>{fmtDateTime(o.observedAt)}{o.observedAtPrecision === 'approximate' && <span className="faint" title="Time of day approximate"> ~</span>}</td>
              <td className="faint">{row.publication.publishedAt ? fmtHours(hoursBetween(row.publication.publishedAt, o.observedAt)) : '—'}</td>
              {VIDEO_METRICS.filter((mm) => obs.some((x) => x.metrics[mm] != null)).map((mm) => <td key={mm} className="num">{val(o.metrics[mm], (v) => fmtNum(v, 2))}</td>)}
              <td className="wrap small faint">{o.sourceRef}{o.notes ? ` · ${o.notes}` : ''}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {!obs.length && <Empty title="Not measured yet">This publication has no readings.</Empty>}
      </div>
      <div className="def">
        <b>Labels</b> <span className="faint">(manual edits are saved as confirmed and survive re-imports)</span>
        <div className="grid" style={{ marginTop: 8, gap: 8 }}>
          <label className="small">Format{' '}
            <select value={c.format ?? ''} onChange={(e) => save({ format: e.target.value || null })}>
              <option value="">not set</option>{FORMATS.map((x) => <option key={x} value={x}>{FORMAT_LABEL[x]}</option>)}
            </select> {statusBadge(c.formatStatus)}</label>
          <label className="small">Hook{' '}
            <select value={c.hook ?? ''} onChange={(e) => save({ hook: e.target.value || null })}>
              <option value="">not set</option>{HOOKS.map((h) => <option key={h} value={h}>{HOOK_LABEL[h]}</option>)}
            </select> {statusBadge(c.hookStatus)}</label>
          <label className="small">Concrete object in frame 0{' '}
            <select value={c.frame0Object == null ? '' : c.frame0Object ? 'yes' : 'no'} onChange={(e) => save({ frame0Object: e.target.value === '' ? null : e.target.value === 'yes' })}>
              <option value="">not assessed</option><option value="yes">yes</option><option value="no">no</option>
            </select> {statusBadge(c.frame0ObjectStatus)}</label>
          {(c.formatStatus === 'suggested' || c.hookStatus === 'suggested' || c.frame0ObjectStatus === 'suggested') && (
            <button className="btn small" onClick={() => save({ ...(c.formatStatus === 'suggested' ? { format: c.format } : {}), ...(c.hookStatus === 'suggested' ? { hook: c.hook } : {}), ...(c.frame0ObjectStatus === 'suggested' ? { frame0Object: c.frame0Object } : {}) })}>Confirm suggested labels</button>
          )}
          {msg && <span className="small" style={{ color: 'var(--cyan)' }}>{msg}</span>}
          <span className="small faint">Source: {c.sourceRef}</span>
        </div>
      </div>
    </div>
  );
}
