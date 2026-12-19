import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { AXIS, GRID, PRIMARY } from '../theme';
import { ChartTooltip } from './common';
import { fmtShortDate } from '../../core/dates';

export interface SeriesDef { key: string; label: string; color: string }

/** Time series, one line per series, x = epoch ms. Each series must be in the same unit and window. */
export function TimeLines(props: { data: Record<string, number | null>[]; series: SeriesDef[]; height?: number; yLabel?: string; fmt?: (v: number) => string; note?: string }) {
  return (
    <div className="chart" style={{ height: props.height ?? 220 }}>
      <ResponsiveContainer>
        <LineChart data={props.data} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={(v) => fmtShortDate(v)} {...AXIS} tickLine={false} />
          <YAxis {...AXIS} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => (props.fmt ? props.fmt(v) : String(v))}
            label={props.yLabel ? { value: props.yLabel, angle: -90, position: 'insideLeft', fill: '#6f8594', fontSize: 11, dy: 30 } : undefined} />
          <Tooltip content={<ChartTooltip title={(l: number) => fmtShortDate(l)} fmt={(v: number) => (props.fmt ? props.fmt(v) : v.toLocaleString('en'))} note={props.note} />} cursor={{ stroke: '#3a556a' }} />
          {props.series.length > 1 && <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />}
          {props.series.map((s) => (
            <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3.5, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Simple vertical bars for one measure across categories. onSelect lets a bar filter the rest of the view. */
export function Bars(props: { data: { key: string; label: string; value: number | null; color?: string; n?: number; note?: string }[]; height?: number; fmt?: (v: number) => string; unit?: string; onSelect?: (key: string) => void; selected?: string[]; horizontal?: boolean }) {
  const data = props.data.map((d) => ({ ...d, value: d.value ?? undefined }));
  const fmt = props.fmt ?? ((v: number) => v.toLocaleString('en'));
  const ints = data.every((d) => d.value == null || Number.isInteger(d.value));
  const dim = (k: string) => props.selected && props.selected.length > 0 && !props.selected.includes(k);
  return (
    <div className="chart" style={{ height: props.height ?? (props.horizontal ? Math.max(120, data.length * 30 + 30) : 220) }}>
      <ResponsiveContainer>
        <BarChart data={data} layout={props.horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 24, bottom: 4, left: 4 }} barCategoryGap={props.horizontal ? 6 : '22%'}>
          <CartesianGrid stroke={GRID} vertical={!!props.horizontal} horizontal={!props.horizontal} />
          {props.horizontal ? (
            <>
              <XAxis type="number" {...AXIS} tickLine={false} allowDecimals={!ints} tickFormatter={(v) => fmt(v)} />
              <YAxis type="category" dataKey="label" {...AXIS} tickLine={false} width={150} interval={0} />
            </>
          ) : (
            <>
              <XAxis dataKey="label" {...AXIS} tickLine={false} interval={0} />
              <YAxis {...AXIS} tickLine={false} axisLine={false} width={48} allowDecimals={!ints} tickFormatter={(v) => fmt(v)} />
            </>
          )}
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={({ active, payload }: any) => {
            if (!active || !payload?.length) return null;
            const d = payload[0].payload;
            return (
              <div className="tt">
                <div className="tt-title">{d.label}</div>
                <div className="tt-row"><span>Value</span><b>{d.value == null ? 'not measured' : `${fmt(d.value)}${props.unit ?? ''}`}</b></div>
                {d.n != null && <div className="tt-row"><span>Observations</span><b>{d.n}</b></div>}
                {d.note && <div className="tt-note">{d.note}</div>}
                {props.onSelect && <div className="tt-note">Click to filter the view</div>}
              </div>
            );
          }} />
          <Bar dataKey="value" radius={props.horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false} cursor={props.onSelect ? 'pointer' : undefined}
            onClick={(d: any) => props.onSelect?.(d.key)} maxBarSize={56}>
            {data.map((d) => <Cell key={d.key} fill={d.color ?? PRIMARY} fillOpacity={dim(d.key) ? 0.3 : 1} stroke="#111d26" strokeWidth={2} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Stacked bars by period (e.g. PRs merged per week by category). */
export function StackedBars(props: { data: Record<string, number | string>[]; xKey: string; series: SeriesDef[]; height?: number; xFmt?: (v: string) => string }) {
  return (
    <div className="chart" style={{ height: props.height ?? 230 }}>
      <ResponsiveContainer>
        <BarChart data={props.data} margin={{ top: 8, right: 16, bottom: 4, left: 4 }} barCategoryGap="18%">
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={props.xKey} {...AXIS} tickLine={false} tickFormatter={props.xFmt} />
          <YAxis {...AXIS} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip title={(l: string) => (props.xFmt ? props.xFmt(l) : l)} />} />
          <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12 }} />
          {props.series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} stroke="#111d26" strokeWidth={1.5} isAnimationActive={false} maxBarSize={48} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Histogram from precomputed bins. */
export function Histogram(props: { bins: { label: string; count: number }[]; height?: number; color?: string; xLabel?: string }) {
  return (
    <div className="chart" style={{ height: props.height ?? 200 }}>
      <ResponsiveContainer>
        <BarChart data={props.bins} margin={{ top: 8, right: 12, bottom: props.xLabel ? 18 : 4, left: 4 }} barCategoryGap={1}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="label" {...AXIS} tickLine={false} interval="preserveStartEnd" label={props.xLabel ? { value: props.xLabel, position: 'insideBottom', dy: 16, fill: '#6f8594', fontSize: 11 } : undefined} />
          <YAxis {...AXIS} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip fmt={(v: number) => `${v} raid${v === 1 ? '' : 's'}`} />} />
          <Bar dataKey="count" name="Raids" fill={props.color ?? PRIMARY} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
