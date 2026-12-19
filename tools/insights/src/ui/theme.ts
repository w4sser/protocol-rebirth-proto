// Categorical series colours: the CVD-validated dark-surface palette (checked against surface #111d26:
// adjacent CVD dE >= 10.1, normal-vision dE >= 21.1, contrast >= 3:1). Entities keep a FIXED slot so a filter
// never repaints the survivors. Status colours (amber/coral) are reserved for insight states, not series.
import type { Format, Platform, PrCategory, RaidOutcome } from '../core/types';

export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
export const PRIMARY = '#00a888';
export const PLATFORM_COLOR: Record<Platform, string> = {
  tiktok: SERIES[0], instagram: SERIES[1], youtube: SERIES[2], facebook: SERIES[3], website: SERIES[4], discord: SERIES[6],
};
export const FORMAT_COLOR: Record<Format, string> = {
  rules: SERIES[0], pov: SERIES[1], fact: SERIES[2], mystery: SERIES[3], reveal: SERIES[4], list: SERIES[5], other: SERIES[6],
};
export const OUTCOME_COLOR: Record<RaidOutcome | 'unfinished', string> = {
  extracted: SERIES[2], died: SERIES[7], timeout: SERIES[3], abandoned: SERIES[6], unfinished: '#56697a',
};
export const PR_COLOR: Record<PrCategory, string> = {
  gameplay: SERIES[0], ux: SERIES[1], art: SERIES[2], performance: SERIES[3], bugfix: SERIES[4], infrastructure: SERIES[5], documentation: SERIES[6], other: '#56697a',
};
export const AXIS = { stroke: '#2f4657', tick: { fill: '#6f8594', fontSize: 11 } };
export const GRID = '#1d2e3b';
