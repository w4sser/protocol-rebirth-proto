export const fmtNum = (v: number | null | undefined, digits = 0): string =>
  v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
export const fmtPct = (v: number | null | undefined, digits = 0): string => (v == null ? '—' : `${(v * 100).toFixed(digits)} %`);
export const fmtPctPts = (v: number | null | undefined, digits = 1): string => (v == null ? '—' : `${v.toFixed(digits)} %`);
export const fmtSec = (v: number | null | undefined): string => {
  if (v == null) return '—';
  if (v < 9.95) return `${v.toFixed(1)} s`;
  const r = Math.round(v);
  if (r < 60) return `${r} s`;
  const m = Math.floor(r / 60);
  return `${m} min ${r - m * 60} s`;
};
export const fmtHours = (h: number | null | undefined): string => (h == null ? '—' : h < 48 ? `${Math.round(h)} h` : `${(h / 24).toFixed(1)} d`);
