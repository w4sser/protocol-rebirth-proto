import { useMemo, useState, type ReactNode } from 'react';
import type { Insight } from '../../core/insights';
import type { SourceStatus } from '../../core/types';
import { fmtDateTime, relativeAge } from '../../core/dates';

export function Panel(props: { title: ReactNode; sub?: ReactNode; right?: ReactNode; foot?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`panel ${props.className ?? ''}`} id={props.id}>
      <div className="panel-head">
        <div>
          <h3>{props.title}</h3>
          {props.sub && <div className="sub">{props.sub}</div>}
        </div>
        {props.right}
      </div>
      {props.children}
      {props.foot && <div className="panel-foot">{props.foot}</div>}
    </section>
  );
}

export function Empty(props: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{props.title}</strong>
      {props.children}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>{children}</h2>
      <div className="line" />
      {right}
    </div>
  );
}

export interface KpiProps {
  label: string;
  value: ReactNode | null; // null => Not measured
  valueKind?: 'number' | 'text';
  comparison?: ReactNode;
  trend?: { dir: 'up' | 'down' | 'flat'; text: string; good?: boolean } | null;
  updated: string | null;
  source: string;
  n?: string | null;
  missingReason?: string;
}
export function Kpi(p: KpiProps) {
  const measured = p.value != null;
  return (
    <div className="kpi">
      <div className="kpi-label"><span>{p.label}</span>{p.n && <span className="faint num">{p.n}</span>}</div>
      {measured ? <div className={`kpi-value num ${p.valueKind === 'text' ? 'text' : ''}`}>{p.value}</div> : <div className="kpi-value notmeasured">Not measured</div>}
      <div className="kpi-cmp">
        {p.trend && <TrendTag {...p.trend} />}
        {measured ? p.comparison : <span className="faint">{p.missingReason}</span>}
      </div>
      <div className="kpi-meta">
        <span>Source: {p.source}</span>
        <span>Updated: {p.updated ? fmtDateTime(p.updated) : 'never'}</span>
      </div>
    </div>
  );
}

export function TrendTag({ dir, text, good }: { dir: 'up' | 'down' | 'flat'; text: string; good?: boolean }) {
  const cls = dir === 'flat' ? 'flat' : (good ?? dir === 'up') ? 'up' : 'down';
  return (
    <span className={`trend ${cls}`}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        {dir === 'up' && <path d="M5 1 L9 7 L1 7 Z" fill="currentColor" />}
        {dir === 'down' && <path d="M5 9 L9 3 L1 3 Z" fill="currentColor" />}
        {dir === 'flat' && <rect x="1" y="4" width="8" height="2" fill="currentColor" />}
      </svg>
      {text}
    </span>
  );
}

export function trendOf(cur: number | null, prev: number | null, opts: { goodWhenUp?: boolean; pct?: boolean } = {}) {
  if (cur == null || prev == null) return null;
  const d = cur - prev;
  const dir: 'up' | 'down' | 'flat' = Math.abs(d) < 1e-9 ? 'flat' : d > 0 ? 'up' : 'down';
  const text = opts.pct && prev !== 0 ? `${d > 0 ? '+' : ''}${((d / Math.abs(prev)) * 100).toFixed(0)} %` : `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10}`;
  return { dir, text, good: dir === 'flat' ? undefined : (d > 0) === (opts.goodWhenUp ?? true) };
}

export function Seg<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" className={props.value === o.value ? 'on' : ''} aria-pressed={props.value === o.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string | number>(props: { values: T[]; options: { value: T; label: string; color?: string; count?: number }[]; onChange: (v: T[]) => void; label?: string }) {
  const toggle = (v: T) => props.onChange(props.values.includes(v) ? props.values.filter((x) => x !== v) : [...props.values, v]);
  return (
    <div className="chips" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={String(o.value)} type="button" className={`chip ${props.values.includes(o.value) ? 'on' : ''}`} aria-pressed={props.values.includes(o.value)} onClick={() => toggle(o.value)}>
          {o.color && <i className="sw" style={{ background: o.color }} />}
          {o.label}
          {o.count != null && <span className="faint num">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const KIND_LABEL: Record<Insight['kind'], string> = { opportunity: 'Opportunity', warning: 'Problem', info: 'Note', insufficient: 'Insufficient data' };
const KIND_BADGE: Record<Insight['kind'], string> = { opportunity: 'amber', warning: 'coral', info: 'cyan', insufficient: 'dashed' };
export function InsightCard({ insight, onOpen }: { insight: Insight; onOpen?: (i: Insight) => void }) {
  return (
    <article className={`insight ${insight.kind}`}>
      <h4>
        <span>{insight.title}</span>
        <span className={`badge ${KIND_BADGE[insight.kind]}`}>{KIND_LABEL[insight.kind]}</span>
      </h4>
      <p>{insight.observation}</p>
      <dl>
        <dt>Compared</dt><dd>{insight.comparison}</dd>
        <dt>Sample</dt><dd>{insight.n} · confidence {insight.confidence}</dd>
        <dt>Limits</dt><dd>{insight.limitation}</dd>
        <dt>Next</dt><dd>{insight.next}</dd>
      </dl>
      {insight.link && onOpen && <div><button className="linkbtn small" onClick={() => onOpen(insight)}>Open the evidence</button></div>}
    </article>
  );
}

const SOURCE_NAME: Record<SourceStatus['kind'], string> = { github: 'GitHub', linear: 'Linear', marketing: 'Marketing', raids: 'Raid telemetry', perf: 'Performance' };
const SOURCE_UNIT: Record<SourceStatus['kind'], string> = { github: 'pull requests', linear: 'issues', marketing: 'observations', raids: 'raids', perf: 'reports' };
export function SourceCard({ s, now, onRefresh, busy }: { s: SourceStatus; now: number; onRefresh?: () => void; busy?: boolean }) {
  const dot = s.status === 'connected' || s.status === 'imported' ? 'ok' : s.status === 'error' ? 'err' : s.status === 'unavailable' ? 'off' : 'warn';
  const label = { connected: 'Connected', imported: 'Imported', unavailable: 'Unavailable', not_imported: 'Not imported', error: 'Refresh failed' }[s.status];
  const stale = s.lastSuccessAt && now - Date.parse(s.lastSuccessAt) > 3 * 86_400_000;
  return (
    <div className="source">
      <div className="source-head">
        <span><i className={`dot ${dot}`} />{SOURCE_NAME[s.kind]}</span>
        {onRefresh && <button className="btn small" onClick={onRefresh} disabled={busy}>{busy ? 'Refreshing' : 'Refresh'}</button>}
      </div>
      <div className="small">{label}{s.count ? ` · ${s.count.toLocaleString('en')} ${SOURCE_UNIT[s.kind]}` : ''}</div>
      <div className="small faint">Last updated: {s.lastSuccessAt ? `${fmtDateTime(s.lastSuccessAt)} (${relativeAge(s.lastSuccessAt, now)})` : 'never'}</div>
      {stale && <div className="small" style={{ color: 'var(--amber)' }}>Stale: older than 3 days</div>}
      {s.message && <div className="small muted">{s.message}</div>}
    </div>
  );
}

export interface Column<T> { key: string; label: string; num?: boolean; sort?: (t: T) => number | string | null; render: (t: T) => ReactNode; title?: string }
export function DataTable<T>(props: { rows: T[]; columns: Column<T>[]; rowKey: (t: T) => string; initialSort?: { key: string; dir: 1 | -1 }; expand?: (t: T) => ReactNode; maxRows?: number; empty?: ReactNode }) {
  const [sort, setSort] = useState(props.initialSort ?? null);
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(props.maxRows ?? 200);
  const sorted = useMemo(() => {
    if (!sort) return props.rows;
    const col = props.columns.find((c) => c.key === sort.key);
    if (!col?.sort) return props.rows;
    return [...props.rows].sort((a, b) => {
      const va = col.sort!(a);
      const vb = col.sort!(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1; // missing values always last
      if (vb == null) return -1;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  }, [props.rows, props.columns, sort]);
  if (!props.rows.length) return <>{props.empty ?? <Empty title="No rows match the current filters" />}</>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {props.columns.map((c) => (
              <th key={c.key} className={`${c.num ? 'num' : ''} ${c.sort ? 'sortable' : ''}`} title={c.title}
                aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                onClick={() => c.sort && setSort((s) => (s?.key === c.key ? { key: c.key, dir: (s.dir * -1) as 1 | -1 } : { key: c.key, dir: c.num ? -1 : 1 }))}>
                {c.label}{sort?.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, limit).map((r) => {
            const k = props.rowKey(r);
            return [
              <tr key={k} className={`${props.expand ? 'clickable' : ''} ${open === k ? 'expanded' : ''}`} onClick={() => props.expand && setOpen(open === k ? null : k)}>
                {props.columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.render(r)}</td>)}
              </tr>,
              open === k && props.expand ? <tr key={`${k}-x`}><td colSpan={props.columns.length} style={{ whiteSpace: 'normal', background: 'var(--surface-2)' }}>{props.expand(r)}</td></tr> : null,
            ];
          })}
        </tbody>
      </table>
      {sorted.length > limit && <div style={{ padding: 8 }}><button className="btn small" onClick={() => setLimit(limit + 200)}>Show more ({sorted.length - limit} hidden)</button></div>}
    </div>
  );
}

export const Missing = () => <span className="missing" title="Not measured">—</span>;
export const val = (v: number | null | undefined, f: (n: number) => string) => (v == null ? <Missing /> : f(v));

export function ChartTooltip({ active, payload, label, title, fmt, note }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tt">
      <div className="tt-title">{title ? title(label, payload) : label}</div>
      {payload.filter((p: any) => p.value != null).map((p: any) => (
        <div className="tt-row" key={p.dataKey ?? p.name}>
          <span><i className="dot" style={{ background: p.color ?? p.fill, marginRight: 6 }} />{p.name}</span>
          <b>{fmt ? fmt(p.value, p) : p.value}</b>
        </div>
      ))}
      {note && <div className="tt-note">{typeof note === 'function' ? note(payload) : note}</div>}
    </div>
  );
}
