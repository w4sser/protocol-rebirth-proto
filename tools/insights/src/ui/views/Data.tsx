import { useState, type ReactNode } from 'react';
import type { ImportResult, SourceKind } from '../../core/types';
import { fmtDateTime } from '../../core/dates';
import { api } from '../api';
import { useApp } from '../App';
import { DataTable, Panel, SectionTitle, SourceCard } from '../components/common';

type ImportKind = 'runlog' | 'perf' | 'marketing' | 'linear';

function ResultBox({ r, err }: { r: ImportResult | null; err: string | null }) {
  if (err) return <div className="notice warn" role="alert">Import failed: {err}</div>;
  if (!r) return null;
  return (
    <div className={`notice ${r.ok ? 'ok' : 'warn'}`} role="status">
      <div>{r.ok ? 'Imported' : 'Nothing imported'}: {r.added} new, {r.updated} updated, {r.duplicates} duplicate{r.duplicates === 1 ? '' : 's'} skipped.</div>
      {r.errors.length > 0 && <ul className="small">{r.errors.slice(0, 12).map((e, i) => <li key={i}>Error: {e}</li>)}{r.errors.length > 12 && <li>… {r.errors.length - 12} more</li>}</ul>}
      {r.warnings.length > 0 && <ul className="small muted">{r.warnings.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}{r.warnings.length > 12 && <li>… {r.warnings.length - 12} more</li>}</ul>}
    </div>
  );
}

function Importer(props: { kind: ImportKind; title: string; sub: ReactNode; accept: string; placeholder: string; extra?: (set: (k: string, v: string) => void, v: Record<string, string>) => ReactNode; help?: ReactNode }) {
  const { reload } = useApp();
  const [text, setText] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 14 * 1024 * 1024) { setErr('File is larger than 14 MB.'); return; }
    setText(await f.text()); setFilename(f.name); setRes(null); setErr(null);
  };
  const run = async () => {
    if (!text.trim()) { setErr('Choose a file or paste text first.'); return; }
    setBusy(true); setErr(null); setRes(null);
    try {
      const r = await api.importText(props.kind, { text, filename, ...extra });
      setRes(r);
      if (r.added || r.updated) { setText(''); setFilename(null); }
      await reload();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Panel title={props.title} sub={props.sub}>
      <div className="stack">
        <div className="row">
          <label className="btn small">Choose file<input type="file" accept={props.accept} hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <span className="small muted">{filename ? `${filename} · ${(text.length / 1024).toFixed(1)} KB` : 'or paste below'}</span>
        </div>
        <textarea aria-label={`${props.title} text`} placeholder={props.placeholder} value={text} onChange={(e) => { setText(e.target.value); setFilename(null); }} />
        {props.extra?.((k, v) => setExtra((x) => ({ ...x, [k]: v })), extra)}
        <div className="row">
          <button className="btn primary" onClick={run} disabled={busy}>{busy ? 'Importing' : 'Validate and import'}</button>
          {text && <button className="btn ghost small" onClick={() => { setText(''); setFilename(null); setRes(null); setErr(null); }}>Clear text</button>}
        </div>
        <ResultBox r={res} err={err} />
        {props.help && <div className="small muted">{props.help}</div>}
      </div>
    </Panel>
  );
}

function ClearButton({ kind, label }: { kind: string; label: string }) {
  const { reload } = useApp();
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="row">
      {!armed ? <button className="btn small ghost" onClick={() => setArmed(true)}>Clear {label}</button> : (
        <>
          <button className="btn small danger" onClick={async () => { try { const r = await api.clear(kind); setMsg(`Removed ${r.removed}`); } catch (e) { setMsg((e as Error).message); } setArmed(false); await reload(); }}>Confirm: delete local {label}</button>
          <button className="btn small ghost" onClick={() => setArmed(false)}>Cancel</button>
        </>
      )}
      {msg && <span className="small muted">{msg}</span>}
    </span>
  );
}

export function DataView() {
  const { ds, now, reload } = useApp();
  const [busy, setBusy] = useState<SourceKind | null>(null);
  const [refreshMsg, setRefreshMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = async (k: 'github' | 'linear') => {
    setBusy(k); setRefreshMsg(null);
    try { const r = await api.refresh(k); setRefreshMsg({ ok: r.ok, text: r.message }); } catch (e) { setRefreshMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null); await reload();
  };
  return (
    <div className="stack-lg">
      <SectionTitle>Data &amp; imports</SectionTitle>
      <div className="notice">Everything here stays on this machine: imports are stored in a local SQLite file under <span className="mono">tools/insights/data/</span>, which git ignores. API keys are read from <span className="mono">tools/insights/.env</span> by the local server and never reach the browser.</div>

      <Panel title="Sources" sub="Status of each data source. GitHub and Linear refresh on the server; the rest are file imports.">
        <div className="sources">
          {ds.sources.map((s) => <SourceCard key={s.kind} s={s} now={now} busy={busy === s.kind} onRefresh={s.kind === 'github' || s.kind === 'linear' ? () => refresh(s.kind as 'github' | 'linear') : undefined} />)}
        </div>
        {refreshMsg && <div className={`notice ${refreshMsg.ok ? 'ok' : 'warn'}`} style={{ marginTop: 10 }}>{refreshMsg.text}</div>}
        <div className="small muted" style={{ marginTop: 10 }}>GitHub works without a token for public repos (60 requests per hour); set GITHUB_TOKEN for more. Linear needs LINEAR_API_KEY (Linear, Settings, Security &amp; access, Personal API keys). Without it, import a Linear CSV export below; it is shown as a snapshot, not live.</div>
      </Panel>

      <div className="grid g-2">
        <Importer kind="runlog" title="Raid logs (pr_runlog_v1)" accept=".json,.txt,application/json"
          sub="From the result screen: Copy run log, or localStorage key pr_runlog_v1. One raid, an array, or {raids: [...]}."
          placeholder='[{"v":1,"raidId":12345,"mode":"depth", ...}]'
          help="Records are validated and deduplicated. Re-importing the same log is safe: identical raids are skipped, and session fields that arrive later are merged. The original record is kept and can be opened from the raid table." />
        <Importer kind="perf" title="Performance" accept=".txt,.json,.log,text/plain,application/json"
          sub="Perf-log text from the game (Copy performance log) or profiler JSON from tools/raid-performance.html."
          placeholder={'Protocol Rebirth performance log\nversion: 2.41.2\n...'}
          extra={(set, v) => (
            <div className="row">
              <label className="filter"><span className="filter-label">Captured at (optional)</span><input type="datetime-local" value={v.capturedAt ?? ''} onChange={(e) => set('capturedAt', e.target.value)} /></label>
              <label className="filter"><span className="filter-label">Device label (optional)</span><input type="text" placeholder="e.g. iPhone 13" value={v.deviceLabel ?? ''} onChange={(e) => set('deviceLabel', e.target.value)} /></label>
            </div>
          )}
          help="Perf logs carry average and worst frame only, so median and p95 stay empty for them. Profiler JSON has no version field: comparisons by version only use reports that have one." />
        <Importer kind="marketing" title="Marketing (CSV or JSON)" accept=".csv,.tsv,.json,text/csv,application/json"
          sub={<>Per-video observations or channel snapshots. Templates: <a href="/api/templates/observations.csv" download>observations.csv</a> · <a href="/api/templates/snapshots.csv" download>snapshots.csv</a></>}
          placeholder={'content_id,platform,published_at,observed_at,views,...'}
          help={<>One row per video, platform and reading time. Blank cells mean not measured and are never read as zero. Dates without a zone are read as Stockholm time. Labels you give in the file are imported as suggested until you confirm them in the video explorer; edits made there survive re-imports.</>} />
        <Importer kind="linear" title="Linear snapshot (CSV or JSON)" accept=".csv,.json,text/csv,application/json"
          sub="Linear, View, Export as CSV. Use when no API key is set."
          placeholder="ID,Title,Status,Priority,Labels,Created,Completed,..."
          help="An import replaces nothing else and is labelled as a snapshot with its import time. History before the snapshot is not invented." />
      </div>

      <Panel title="Import history" sub="Most recent first." right={<span className="row"><ClearButton kind="raids" label="raids" /><ClearButton kind="perf" label="perf reports" /><ClearButton kind="marketing" label="marketing data" /><ClearButton kind="linear" label="Linear issues" /></span>}>
        <DataTable rows={ds.imports} rowKey={(r) => String(r.id)} maxRows={20} empty="No imports yet." initialSort={{ key: 'at', dir: -1 }}
          columns={[
            { key: 'at', label: 'When', sort: (r) => r.at, render: (r) => fmtDateTime(r.at) },
            { key: 'kind', label: 'Kind', sort: (r) => r.kind, render: (r) => r.kind },
            { key: 'file', label: 'File', render: (r) => r.filename ?? <span className="faint">pasted</span> },
            { key: 'added', label: 'New', num: true, sort: (r) => r.added, render: (r) => r.added },
            { key: 'updated', label: 'Updated', num: true, sort: (r) => r.updated, render: (r) => r.updated },
            { key: 'dup', label: 'Duplicates', num: true, sort: (r) => r.duplicates, render: (r) => r.duplicates },
            { key: 'res', label: 'Result', render: (r) => r.ok ? <span className="badge cyan">ok</span> : <span className="badge coral" title={r.errors.join('\n')}>{r.errors.length} error{r.errors.length === 1 ? '' : 's'}</span> },
            { key: 'notes', label: 'Notes', render: (r) => <span className="small muted">{[...r.errors, ...r.warnings].slice(0, 2).join(' · ')}</span> },
          ]} />
      </Panel>
    </div>
  );
}
