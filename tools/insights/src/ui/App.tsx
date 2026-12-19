import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Dataset } from '../core/types';
import { presetRange, previousRange, fmtDate, type Range, type RangePreset } from '../core/dates';
import { EMPTY_MARKETING_FILTER, type AgeMode, type GroupKey, type MarketingFilter } from '../core/marketing';
import { EMPTY_GAME_FILTER, type GameFilter } from '../core/game';
import { EMPTY_ISSUE_FILTER, type IssueFilter } from '../core/dev';
import type { Insight } from '../core/insights';
import { api } from './api';
import { Seg } from './components/common';
import { Overview } from './views/Overview';
import { Audience } from './views/Audience';
import { Game } from './views/Game';
import { Development } from './views/Development';
import { DataView } from './views/Data';

export type View = 'overview' | 'audience' | 'game' | 'development' | 'data';
const VIEWS: { id: View; label: string }[] = [
  { id: 'overview', label: 'Overview' }, { id: 'audience', label: 'Audience Growth' }, { id: 'game', label: 'Game Analytics' },
  { id: 'development', label: 'Development & Quality' }, { id: 'data', label: 'Data & imports' },
];

export interface AppState {
  ds: Dataset;
  reload: () => Promise<void>;
  now: number;
  preset: RangePreset;
  range: Range;
  prevRange: Range;
  mFilter: MarketingFilter;
  setMFilter: (f: MarketingFilter) => void;
  ageMode: AgeMode;
  setAgeMode: (a: AgeMode) => void;
  group: GroupKey;
  setGroup: (g: GroupKey) => void;
  gFilter: GameFilter;
  setGFilter: (f: GameFilter) => void;
  iFilter: IssueFilter;
  setIFilter: (f: IssueFilter) => void;
  go: (v: View) => void;
  openInsight: (i: Insight) => void;
  resetFilters: () => void;
}
const Ctx = createContext<AppState | null>(null);
export const useApp = () => useContext(Ctx)!;

const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(`insights.${k}`); return v ? { ...d, ...JSON.parse(v) } : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(`insights.${k}`, JSON.stringify(v)); } catch { /* ignore */ } },
};
const viewFromHash = (): View => {
  const h = location.hash.replace(/^#\/?/, '') as View;
  return VIEWS.some((v) => v.id === h) ? h : 'overview';
};

export function App() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>(viewFromHash());
  const [preset, setPreset] = useState<RangePreset>(store.get('ui', { preset: '14d' as RangePreset }).preset);
  const [mFilter, setMFilter] = useState<MarketingFilter>(store.get('mFilter', EMPTY_MARKETING_FILTER));
  const [ageMode, setAgeMode] = useState<AgeMode>(store.get('ui2', { ageMode: '24h' as AgeMode }).ageMode);
  const [group, setGroup] = useState<GroupKey>('format');
  const [gFilter, setGFilter] = useState<GameFilter>(store.get('gFilter', EMPTY_GAME_FILTER));
  const [iFilter, setIFilter] = useState<IssueFilter>(EMPTY_ISSUE_FILTER);

  const reload = useCallback(async () => {
    try { setDs(await api.dataset()); setError(null); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { const f = () => setView(viewFromHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  useEffect(() => store.set('ui', { preset }), [preset]);
  useEffect(() => store.set('ui2', { ageMode }), [ageMode]);
  useEffect(() => store.set('mFilter', mFilter), [mFilter]);
  useEffect(() => store.set('gFilter', gFilter), [gFilter]);

  const now = useMemo(() => Date.now(), [ds]);
  const earliest = useMemo(() => {
    if (!ds) return null;
    const ts = [...ds.marketing.publications.map((p) => p.publishedAt), ...ds.prs.map((p) => p.createdAt)].filter(Boolean).map((s) => Date.parse(s as string));
    return ts.length ? Math.min(...ts) : null;
  }, [ds]);
  const range = useMemo(() => presetRange(preset, now, earliest), [preset, now, earliest]);
  const prevRange = useMemo(() => previousRange(range), [range]);
  const go = (v: View) => { location.hash = `#/${v}`; window.scrollTo(0, 0); };
  const resetFilters = () => { setMFilter(EMPTY_MARKETING_FILTER); setGFilter(EMPTY_GAME_FILTER); setIFilter(EMPTY_ISSUE_FILTER); setAgeMode('24h'); setGroup('format'); setPreset('14d'); };
  const openInsight = (i: Insight) => {
    if (!i.link) return;
    if (i.link.view === 'audience' && i.link.filter) {
      const { group: g, ...rest } = i.link.filter;
      setMFilter({ ...EMPTY_MARKETING_FILTER, ...rest });
      if (g) setGroup(g);
    }
    go(i.link.view);
  };

  if (error && !ds) {
    return (
      <main><div className="notice warn">Cannot reach the local insights server: {error}. Start it with <span className="mono">npm run dev</span> in tools/insights.</div></main>
    );
  }
  if (!ds) return <main><div className="faint">Loading local data…</div></main>;

  const state: AppState = { ds, reload, now, preset, range, prevRange, mFilter, setMFilter, ageMode, setAgeMode, group, setGroup, gFilter, setGFilter, iFilter, setIFilter, go, openInsight, resetFilters };
  return (
    <Ctx.Provider value={state}>
      {ds.demo && <div className="demo-banner" role="alert">DEMO DATA · SYNTHETIC FIXTURES · NOT REAL MEASUREMENTS</div>}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><div className="brand-mark" aria-hidden="true"><span /></div>PROTOCOL REBIRTH <small>INSIGHTS</small></div>
          <nav className="nav" aria-label="Views">
            {VIEWS.map((v) => <a key={v.id} href={`#/${v.id}`} className={view === v.id ? 'active' : ''} aria-current={view === v.id ? 'page' : undefined}>{v.label}</a>)}
          </nav>
        </div>
      </header>
      <main>
        {view !== 'data' && (
          <div className="filterbar" aria-label="Global filters">
            <div className="filter">
              <span className="filter-label">Period</span>
              <Seg value={preset} onChange={setPreset} label="Date range" options={[{ value: '7d', label: '7 d' }, { value: '14d', label: '14 d' }, { value: '30d', label: '30 d' }, { value: '90d', label: '90 d' }, { value: 'all', label: 'All' }]} />
            </div>
            <span className="small muted num">{fmtDate(range.from)} – {fmtDate(range.to - 1)} <span className="faint">vs {fmtDate(prevRange.from)} – {fmtDate(prevRange.to - 1)}</span></span>
            <span className="spacer" />
            <span className="small faint">Times shown in Europe/Stockholm</span>
            <button className="btn small ghost" onClick={resetFilters}>Reset filters</button>
          </div>
        )}
        {view === 'overview' && <Overview />}
        {view === 'audience' && <Audience />}
        {view === 'game' && <Game />}
        {view === 'development' && <Development />}
        {view === 'data' && <DataView />}
      </main>
    </Ctx.Provider>
  );
}
