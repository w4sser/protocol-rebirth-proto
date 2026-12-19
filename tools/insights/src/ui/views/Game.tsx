import { useMemo } from 'react';
import { useApp } from '../App';
import {
  breakdown, combatSummary, deathAnalysis, distinctValues, durationSummary, filterRaids, funnel, idleSummary, learningCurve, lootSummary,
  oneMoreRaid, outcomeSummary, stopPoints, OMR_WINDOW_MS, SESSION_GAP_MS,
} from '../../core/game';
import { gameInsights } from '../../core/insights';
import { histogram } from '../../core/stats';
import type { RaidRecord } from '../../core/types';
import { fmtDateTime } from '../../core/dates';
import { Chips, DataTable, Empty, InsightCard, Kpi, Panel, SectionTitle, Seg, val, type Column } from '../components/common';
import { Bars, Histogram } from '../components/charts';
import { OUTCOME_COLOR, SERIES } from '../theme';
import { fmtNum, fmtPct, fmtSec } from '../format';
import { api } from '../api';
import { useState } from 'react';

export function Game() {
  const app = useApp();
  const { ds, gFilter: f, setGFilter, range } = app;
  const all = ds.raids;
  const raids = useMemo(() => filterRaids(all, f, range), [all, f, range]);
  const opts = useMemo(() => distinctValues(all), [all]);
  const insights = useMemo(() => gameInsights(ds, { now: app.now, range, prevRange: app.prevRange, gameFilter: f }), [ds, app.now, range, app.prevRange, f]);
  const src = ds.sources.find((s) => s.kind === 'raids');
  const set = (p: Partial<typeof f>) => setGFilter({ ...f, ...p });

  if (!all.length) {
    return (
      <>
        <Head />
        <div className="grid g-2">
          <Empty title="No raid telemetry imported">
            On a test device, finish a raid, open <b>Raid details</b> on the result screen and tap <b>COPY RUN LOG</b>. Paste it in <button className="linkbtn" onClick={() => app.go('data')}>Data & imports</button>. Each device keeps its last 20 raids.
          </Empty>
          <OmrDefinition omr={oneMoreRaid([])} />
        </div>
        <SectionTitle>What this page will answer</SectionTitle>
        <div className="grid g-3">
          {insights.map((i) => <InsightCard key={i.id} insight={i} onOpen={app.openInsight} />)}
        </div>
      </>
    );
  }
  const o = outcomeSummary(raids);
  const dur = durationSummary(raids);
  const omr = oneMoreRaid(raids);
  const ftueRaids = raids.filter((r) => r.ftue);
  const funnelRaids = f.ftue === 'normal' ? raids : ftueRaids.length ? ftueRaids : raids;
  const steps = funnel(funnelRaids);
  const stops = stopPoints(funnelRaids);
  const deaths = deathAnalysis(raids);
  const combat = combatSummary(raids);
  const loot = lootSummary(raids);
  const idle = idleSummary(raids);
  const curve = learningCurve(raids);
  const byMode = breakdown(raids, (r) => r.mode ?? 'unknown');
  const byVersion = breakdown(raids, (r) => r.v ?? 'unknown');
  const byDevice = breakdown(raids, (r) => r.deviceClass);
  const byArea = breakdown(raids, (r) => r.area ?? 'unknown');

  return (
    <>
      <Head />
      <div className="filterbar" aria-label="Game filters">
        <div className="filter"><span className="filter-label">Raids</span>
          <Seg value={f.ftue} onChange={(v) => set({ ftue: v })} label="FTUE" options={[{ value: 'all', label: 'All' }, { value: 'ftue', label: 'FTUE' }, { value: 'normal', label: 'Normal' }]} /></div>
        <div className="filter"><span className="filter-label">Device</span><Chips values={f.device} onChange={(v) => set({ device: v })} options={opts.device.map((x) => ({ value: x, label: x }))} /></div>
        <div className="filter"><span className="filter-label">Mode</span><Chips values={f.mode} onChange={(v) => set({ mode: v })} options={opts.mode.map((x) => ({ value: x, label: x }))} /></div>
        <div className="filter"><span className="filter-label">Area</span><Chips values={f.area} onChange={(v) => set({ area: v })} options={opts.area.map((x) => ({ value: x, label: x }))} /></div>
        <div className="filter"><span className="filter-label">Outcome</span><Chips values={f.outcome} onChange={(v) => set({ outcome: v })} options={opts.outcome.map((x) => ({ value: x, label: x, color: OUTCOME_COLOR[x as keyof typeof OUTCOME_COLOR] }))} /></div>
        <div className="filter"><span className="filter-label">Version</span><Chips values={f.version} onChange={(v) => set({ version: v })} options={opts.version.map((x) => ({ value: x, label: x }))} /></div>
        <label className="filter small"><input type="checkbox" checked={f.includeUndated} onChange={(e) => set({ includeUndated: e.target.checked })} /> Include undated raids (logs before 2.41.3)</label>
      </div>

      <div className="grid g-4">
        <Kpi label="Raids in scope" value={fmtNum(raids.length)} comparison={<span>{raids.filter((r) => r.ftue).length} FTUE · {raids.filter((r) => !r.startedAt).length} undated</span>} updated={src?.lastSuccessAt ?? null} source="Imported run logs" />
        <Kpi label="Extraction success rate" value={o.extraction.value == null ? null : fmtPct(o.extraction.value)} n={`n=${o.finished}`} comparison={<span>{o.counts.extracted} of {o.finished} finished raids{o.unfinished ? ` · ${o.unfinished} unfinished excluded` : ''}</span>} updated={src?.lastSuccessAt ?? null} source="totals.outcome" missingReason="No finished raids in scope." />
        <Kpi label="Median raid duration" value={dur.medianS == null ? null : fmtSec(dur.medianS)} n={`n=${dur.n}`} comparison={<span>middle half {fmtSec(dur.p25S)} – {fmtSec(dur.p75S)}</span>} updated={src?.lastSuccessAt ?? null} source="totals.durationMs (game clock)" />
        <Kpi label="One More Raid Rate" value={omr.measurable ? fmtPct(omr.rate) : null} n={omr.measurable ? `n=${omr.eligible}` : null} comparison={omr.measurable ? <span>{omr.oneMore} of {omr.eligible} eligible raids</span> : null} updated={src?.lastSuccessAt ?? null} source="session block (2.41.3+)" missingReason={omr.withSession ? 'No eligible raids yet (see definition).' : 'NOT YET MEASURED'} />
      </div>

      {insights.length > 0 && <><SectionTitle>Insights</SectionTitle><div className="grid g-3">{insights.slice(0, 6).map((i) => <InsightCard key={i.id} insight={i} />)}</div></>}

      <SectionTitle>Outcomes and duration</SectionTitle>
      <div className="grid g-3">
        <Panel title="Outcome distribution" sub="Unfinished records are shown separately and never counted as deaths">
          <Bars data={(['extracted', 'died', 'timeout', 'abandoned'] as const).map((k): { key: string; label: string; value: number; color: string } => ({ key: k, label: k, value: o.counts[k], color: OUTCOME_COLOR[k] })).concat(o.unfinished ? [{ key: 'unfinished', label: 'unfinished', value: o.unfinished, color: OUTCOME_COLOR.unfinished }] : [])}
            unit=" raids" onSelect={(k) => { if (k === 'unfinished') return; set({ outcome: f.outcome.length === 1 && f.outcome[0] === k ? [] : [k as typeof f.outcome[number]] }); }} selected={f.outcome} />
        </Panel>
        <Panel title="Raid duration" sub={`Distribution, minutes (n=${dur.n}). Median ${fmtSec(dur.medianS)}.`}>
          {dur.n ? <Histogram bins={histogram(dur.valuesS.map((s) => s / 60), { fmt: (v) => v.toFixed(1) })} xLabel="minutes" /> : <Empty title="Not measured" />}
        </Panel>
        <Panel title="Breakdown" sub="Extraction rate and median duration per slice">
          <BreakdownTable groups={[['Mode', byMode], ['Area', byArea], ['Version', byVersion], ['Device', byDevice]]} />
        </Panel>
      </div>

      <SectionTitle>First-time experience</SectionTitle>
      <div className="grid g-2">
        <Panel title={`FTUE funnel${funnelRaids === raids && f.ftue !== 'ftue' && !ftueRaids.length ? ' (no FTUE raids in scope: all raids shown)' : ''}`} sub={`${funnelRaids.length} raids. Conversion from start and from the previous step; median time to reach each step (game clock).`}
          foot={<span>Steps after the 200-event timeline cap are treated as unknown, not as "not reached".</span>}>
          <div className="funnel">
            {steps.map((s) => (
              <div className="funnel-row" key={s.id}>
                <span>{s.label}</span>
                <div className="funnel-bar" title={`${s.reached} of ${s.known} raids`}><div className="funnel-fill" style={{ width: `${(s.fromStart ?? 0) * 100}%` }} /><span className="funnel-val">{fmtPct(s.fromStart)}</span></div>
                <span className="small faint funnel-side num">{s.id === 'start' ? `${s.reached} raids` : `${fmtPct(s.fromPrev)} of prev.`}{s.medianTimeS != null ? ` · ${fmtSec(s.medianTimeS)}` : ''}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Where raids stopped progressing" sub="Separates control/clarity problems (never moved or fired) from difficulty (fought, then failed)">
          <Bars horizontal data={stops.filter((s) => s.n > 0 || s.id !== 'unfinished').map((s, i) => ({ key: s.id, label: s.label, value: s.n, color: s.id === 'extracted' ? OUTCOME_COLOR.extracted : SERIES[[0, 1, 3, 4, 7, 2, 6][i] ?? 6] }))} unit=" raids" />
        </Panel>
      </div>

      <SectionTitle>Deaths</SectionTitle>
      <div className="grid g-3">
        <Panel title="Deaths by cause" sub={`Last hit's source and attack (n=${deaths.n})`}>{deaths.byCause.length ? <Bars horizontal data={deaths.byCause.slice(0, 10).map((d) => ({ key: d.key, label: d.key, value: d.n, color: OUTCOME_COLOR.died }))} unit=" deaths" /> : <Empty title="No deaths in scope" />}</Panel>
        <Panel title="Most dangerous zones" sub="Deaths per raid that entered the zone (zones logged with area_entered)">
          {deaths.danger.length ? (
            <div className="table-wrap"><table><thead><tr><th>Zone</th><th className="num">Deaths</th><th className="num">Entered</th><th className="num">Death rate</th></tr></thead>
              <tbody>{deaths.danger.map((z) => <tr key={z.key}><td>{z.key}</td><td className="num">{z.deaths}</td><td className="num">{z.entered}</td><td className="num">{fmtPct(z.rate)}</td></tr>)}</tbody></table></div>
          ) : deaths.byZone.length ? <Bars horizontal data={deaths.byZone.map((d) => ({ key: d.key, label: d.key, value: d.n, color: OUTCOME_COLOR.died }))} unit=" deaths" /> : <Empty title="No deaths in scope" />}
        </Panel>
        <Panel title="Time until death" sub="Raid duration of raids that ended in death, minutes">{deaths.timeToDeathS.length ? <Histogram bins={histogram(deaths.timeToDeathS.map((s) => s / 60), { fmt: (v) => v.toFixed(1) })} color={OUTCOME_COLOR.died} xLabel="minutes" /> : <Empty title="No deaths in scope" />}</Panel>
      </div>

      <SectionTitle>Combat, loot and risk</SectionTitle>
      <div className="grid g-3">
        <Panel title="Combat performance" sub="Medians per raid unless noted">
          <Stat label="Accuracy, pooled (all hits / all shots)" value={fmtPct(combat.pooledAccuracy.value)} n={`${combat.pooledAccuracy.den} shots`} />
          <Stat label="Accuracy, median per raid" value={fmtPct(combat.medianAccuracy)} n={`${combat.accuracyN} raids`} />
          <Stat label="Enemies killed" value={fmtNum(combat.medianKills, 1)} n={`${raids.length} raids`} />
          <Stat label="Damage received" value={fmtNum(combat.medianDamage)} n={`${raids.length} raids`} />
          <Stat label="Time to first hit" value={fmtSec(combat.medianFirstHitS)} n={`${combat.firstHitN} raids`} />
          <Stat label="Time to first kill" value={fmtSec(combat.medianFirstKillS)} n={`${combat.firstKillN} raids`} />
          <div className="small faint" style={{ marginTop: 6 }}>Hits include thrown tools that land (same feedback path in the game).</div>
        </Panel>
        <Panel title="Loot and risk" sub="Collected is not extracted">
          <Stat label="Loot value collected (median per raid)" value={fmtNum(loot.medianCollected)} n={`${loot.collectedN} raids`} />
          <Stat label="Loot value extracted" value="Not measured" n="run log has no banked value" />
          <Stat label="Collected value in raids that extracted" value={fmtNum(loot.medianCollectedInExtracted)} n={`${loot.extractedRaidsN} raids`} />
          <Stat label="Collected value carried at death (lower bound of loss)" value={fmtNum(loot.medianCarriedAtDeath)} n={`${loot.diedN} raids`} />
          <Stat label="Choice: continue deeper" value={fmtPct(loot.choices.deeperRate.value)} n={`${loot.choices.deeper} deeper / ${loot.choices.extract} extract`} />
          <div className="small faint" style={{ marginTop: 6 }}>Death also loses carried gear, which the run log does not value.</div>
        </Panel>
        <Panel title="Idle gaps (possible confusion)" sub="Gaps of 8 s+ without moving or shooting. A signal worth checking, not proof of confusion.">
          <Stat label="Average per raid" value={fmtNum(idle.mean, 1)} n={`${idle.n} raids`} />
          <Stat label="Median per raid" value={fmtNum(idle.median, 1)} n={`${idle.n} raids`} />
          <Stat label="Median in FTUE raids" value={fmtNum(idle.ftueMedian, 1)} n={`${idle.ftueN} raids`} />
          <Stat label="Median in normal raids" value={fmtNum(idle.normalMedian, 1)} n={`${idle.n - idle.ftueN} raids`} />
          <div style={{ marginTop: 8 }}>
            <Bars data={idle.buckets.map((b) => ({ key: b.key, label: b.key, value: b.failure.value == null ? null : b.failure.value * 100, n: b.n, color: SERIES[7] }))} unit=" % not extracted" height={150} fmt={(v) => v.toFixed(0)} />
          </div>
        </Panel>
      </div>

      <SectionTitle>Are players getting better? Do they want to play again?</SectionTitle>
      <div className="grid g-2">
        <Panel title="Extraction rate by raid number on a device" sub={curve.devices ? `${curve.devices} device(s) with 2+ raids. Order from session data, or from the export order (oldest first).` : 'Needs at least one device with two or more raids.'}>
          {curve.points.length ? <Bars data={curve.points.map((p) => ({ key: p.raid, label: `Raid ${p.raid}`, value: p.extraction.value == null ? null : p.extraction.value * 100, n: p.n }))} unit=" % extracted" fmt={(v) => v.toFixed(0)} /> : <Empty title="Not measurable yet" />}
        </Panel>
        <OmrDefinition omr={omr} />
      </div>

      <SectionTitle right={<span className="small faint">click a raid to see its timeline and the original record</span>}>Raids</SectionTitle>
      <RaidTable raids={raids} />
    </>
  );
}

function Head() {
  return <div className="page-head"><div><h1>Game Analytics</h1><p>Are players completing raids, where do they struggle, are they getting better, and do they want to play again? Source: the game's local run log (pr_runlog_v1).</p></div></div>;
}

function Stat({ label, value, n }: { label: string; value: string; n: string }) {
  return <div className="stat-row"><span>{label} <span className="faint">({n})</span></span><b>{value === '—' ? <span className="missing">not measured</span> : value}</b></div>;
}

function BreakdownTable({ groups }: { groups: [string, ReturnType<typeof breakdown>][] }) {
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Slice</th><th className="num">Raids</th><th className="num">Extracted</th><th className="num">Median</th></tr></thead>
      <tbody>{groups.flatMap(([name, list]) => list.map((b, i) => (
        <tr key={`${name}-${b.key}`}><td>{i === 0 ? <span className="faint">{name}: </span> : null}{b.key}</td><td className="num">{b.n}</td><td className="num">{fmtPct(b.extraction.value)}</td><td className="num">{fmtSec(b.medianDurationS)}</td></tr>
      )))}</tbody>
    </table></div>
  );
}

function OmrDefinition({ omr }: { omr: ReturnType<typeof oneMoreRaid> }) {
  return (
    <Panel title="One More Raid Rate" sub="Primary product KPI: do players voluntarily start another raid?">
      {omr.measurable ? (
        <div className="grid g-2" style={{ marginBottom: 10 }}>
          <div><div className="kpi-value num">{fmtPct(omr.rate)}</div><div className="small muted">{omr.oneMore} of {omr.eligible} eligible raids</div></div>
          <div><div className="kpi-value num" style={{ fontSize: 20 }}>{fmtPct(omr.nextStart.rate)}</div><div className="small muted">Next Raid Start Rate, {omr.nextStart.started} of {omr.nextStart.eligible} finished raids</div></div>
        </div>
      ) : <div className="kpi-value notmeasured" style={{ marginBottom: 8 }}>One More Raid Rate: not yet measured</div>}
      <div className="def">
        <b>Definition.</b> Share of eligible finished raids after which the same device voluntarily starts another raid within {OMR_WINDOW_MS / 60000} minutes of the raid's end.
        <br /><b>Denominator:</b> finished raids with session data that reached the result screen and whose follow-up is observable.
        <br /><b>Exclusions:</b> logs without session data (before game 2.41.3) · unfinished records · raids that never showed a result screen (e.g. automatic FTUE retries) · the latest raid on each device (censored: the log was copied before we could see a next raid).
        <br /><b>Voluntary:</b> the next raid was started by the player (New raid / Deploy), not by the automatic FTUE retry.
        <br /><b>Sessions:</b> an anonymous id generated on the device, renewed after {SESSION_GAP_MS / 60000} minutes without raid activity. Nothing leaves the device.
        <br /><b>Next Raid Start Rate</b> (secondary): any next raid, voluntary or automatic, within {OMR_WINDOW_MS / 60000} minutes, over all finished raids with session data.
      </div>
      <div className="small faint" style={{ marginTop: 8 }}>
        In scope: {omr.withSession} with session data, {omr.withoutSession} without · excluded: {omr.excluded.noResultScreen} no result screen, {omr.excluded.unfinished} unfinished, {omr.excluded.censored} censored · {omr.sessions} sessions{omr.medianRaidsPerSession != null ? `, median ${omr.medianRaidsPerSession} raids per session` : ''}
      </div>
    </Panel>
  );
}

function RaidTable({ raids }: { raids: RaidRecord[] }) {
  const cols: Column<RaidRecord>[] = [
    { key: 'when', label: 'Started', sort: (r) => r.startedAt ?? `~${r.batch?.id ?? ''}${String(r.batch?.index ?? 0).padStart(3, '0')}`, render: (r) => (r.startedAt ? fmtDateTime(r.startedAt) : <span className="faint" title="Logs before 2.41.3 have no timestamps">undated · #{(r.batch?.index ?? 0) + 1} in export</span>) },
    { key: 'v', label: 'Version', sort: (r) => r.v ?? '', render: (r) => r.v ?? <span className="missing">—</span> },
    { key: 'mode', label: 'Mode', sort: (r) => r.mode ?? '', render: (r) => <span>{r.mode ?? '—'}{r.ftue && <span className="badge cyan" style={{ marginLeft: 4 }}>FTUE</span>}</span> },
    { key: 'dev', label: 'Device', sort: (r) => r.deviceClass, render: (r) => r.deviceClass },
    { key: 'out', label: 'Outcome', sort: (r) => r.outcome ?? 'zz', render: (r) => (r.outcome ? <span><i className="dot" style={{ background: OUTCOME_COLOR[r.outcome] }} />{r.outcome}</span> : <span className="missing">unfinished</span>) },
    { key: 'dur', label: 'Duration', num: true, sort: (r) => r.durationMs, render: (r) => val(r.durationMs, (v) => fmtSec(v / 1000)) },
    { key: 'kills', label: 'Kills', num: true, sort: (r) => r.enemiesKilled, render: (r) => val(r.enemiesKilled, (v) => String(v)) },
    { key: 'acc', label: 'Accuracy', num: true, sort: (r) => (r.shotsFired ? (r.shotsHit ?? 0) / r.shotsFired : null), render: (r) => (r.shotsFired ? fmtPct((r.shotsHit ?? 0) / r.shotsFired) : <span className="missing">—</span>) },
    { key: 'dmg', label: 'Damage', num: true, sort: (r) => r.damageTaken, render: (r) => val(r.damageTaken, (v) => String(v)) },
    { key: 'loot', label: 'Loot coll.', num: true, sort: (r) => r.lootCollected, render: (r) => val(r.lootCollected, (v) => String(v)) },
    { key: 'idle', label: 'Idle gaps', num: true, sort: (r) => r.idleGaps, render: (r) => val(r.idleGaps, (v) => String(v)) },
    { key: 'cause', label: 'Death cause', sort: (r) => r.deathCause ?? '', render: (r) => r.deathCause ?? <span className="missing">—</span> },
  ];
  return <DataTable rows={raids} columns={cols} rowKey={(r) => r.key} initialSort={{ key: 'when', dir: -1 }} expand={(r) => <RaidDetail raid={r} />} maxRows={40} />;
}

function RaidDetail({ raid }: { raid: RaidRecord }) {
  const [raw, setRaw] = useState<string | null>(null);
  return (
    <div className="grid g-2">
      <div className="small">
        <div><b>Firsts</b> (game clock): move {fmtSec(raid.firsts.move == null ? null : raid.firsts.move / 1000)} · shot {fmtSec(raid.firsts.shot == null ? null : raid.firsts.shot / 1000)} · hit {fmtSec(raid.firsts.hit == null ? null : raid.firsts.hit / 1000)} · kill {fmtSec(raid.firsts.kill == null ? null : raid.firsts.kill / 1000)} · loot {fmtSec(raid.firsts.loot == null ? null : raid.firsts.loot / 1000)}</div>
        <div><b>Areas entered:</b> {raid.areasEntered.join(' → ') || '—'} · <b>Choices:</b> {raid.choices.map((c) => `${c.zone}:${c.kind}`).join(', ') || '—'}</div>
        <div><b>Session:</b> {raid.session ? `${raid.session.start}, result screen ${raid.session.resultSeenAt ? 'seen' : 'not seen'}, returned to base ${raid.session.returnedAt ? 'yes' : 'no'}` : 'none (log from before 2.41.3)'}</div>
        {raid.warnings.length > 0 && <div style={{ color: 'var(--amber)' }}>Warnings: {raid.warnings.join('; ')}</div>}
        <div className="faint">Source: {raid.sourceRef} · key {raid.key}</div>
      </div>
      <div>
        <button className="btn small" onClick={async () => setRaw(JSON.stringify((await api.raw('raid', raid.key)).raw, null, 1))}>Show original record</button>
        {raw && <textarea readOnly value={raw} style={{ marginTop: 6, minHeight: 160 }} />}
      </div>
    </div>
  );
}
