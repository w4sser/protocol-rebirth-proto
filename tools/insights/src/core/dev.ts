// Development & quality: GitHub pull requests and Linear issues.
// PR volume is activity, not quality; every number here links back to the PRs/issues it counts.
import type { Issue, IssueStateType, PrCategory, PullRequest } from './types';
import { parseCsv } from './marketing';
import { monthKey, weekKey } from './dates';
import { compareSemver, median } from './stats';

const LABEL_MAP: [RegExp, PrCategory][] = [
  [/^(bug|bugfix|fix|regression)$/i, 'bugfix'],
  [/perf|performance/i, 'performance'],
  [/^(ux|ui|design|onboarding|ftue)$/i, 'ux'],
  [/^(art|assets?|audio|vfx)$/i, 'art'],
  [/^(docs?|documentation)$/i, 'documentation'],
  [/^(infra|infrastructure|ci|build|tooling|deps|dependencies)$/i, 'infrastructure'],
  [/^(gameplay|feature|balance|combat|level)$/i, 'gameplay'],
];
// Fallback from the title. Ordered: first match wins. Marked as "title" (uncertain) in the UI.
const TITLE_MAP: [RegExp, PrCategory][] = [
  [/^docs?\b|\bdocs?:|readme|\bdocumentation\b|AGENTS\.md|GAME\.md/i, 'documentation'],
  [/\bperf\b|performance|frame ?time|fps\b|spike|hitch|stutter|draw calls?|culling|shader warm|lod\b/i, 'performance'],
  [/\bfix(es|ed)?\b|\bbug\b|regression|crash|broken|soft-?lock|stuck|does not|doesn't/i, 'bugfix'],
  [/\b(ci|workflow|server|render\.yaml|deploy|infra|tooling|lint|test harness|qa gate)\b/i, 'infrastructure'],
  [/\bart\b|texture|model|sprite|icon|lighting|visual|vfx|audio|sfx|voice|music|shot\b|render/i, 'art'],
  [/\bux\b|\bui\b|hud|menu|popup|button|onboarding|ftue|tutorial|label|notice|layout|readab/i, 'ux'],
  [/raid|enemy|enemies|turret|boss|weapon|loot|extract|combat|level|zone|dead air|depth|infiltrat|encounter|balance|difficulty|bit\b/i, 'gameplay'],
];

export function categorizePr(title: string, labels: string[]): { category: PrCategory; source: PullRequest['categorySource'] } {
  for (const l of labels) for (const [re, cat] of LABEL_MAP) if (re.test(l)) return { category: cat, source: 'label' };
  for (const [re, cat] of TITLE_MAP) if (re.test(title)) return { category: cat, source: 'title' };
  return { category: 'other', source: 'none' };
}

export function versionFromTitle(title: string): string | null {
  const m = title.match(/\((\d+\.\d+\.\d+)\)/) ?? title.match(/\bv?(\d+\.\d+\.\d+)\b/);
  return m ? m[1] : null;
}

/** Normalize one item from GET /repos/{o}/{r}/pulls. */
export function normalizeGithubPr(p: any): PullRequest {
  const labels: string[] = Array.isArray(p.labels) ? p.labels.map((l: any) => String(l?.name ?? l)).filter(Boolean) : [];
  const title = String(p.title ?? '');
  const cat = categorizePr(title, labels);
  return {
    key: String(p.number), number: Number(p.number), title, state: p.state === 'open' ? 'open' : 'closed', draft: !!p.draft,
    createdAt: p.created_at, mergedAt: p.merged_at ?? null, closedAt: p.closed_at ?? null, labels,
    url: p.html_url ?? `https://github.com/pull/${p.number}`, category: cat.category, categorySource: cat.source, version: versionFromTitle(title),
  };
}

export function prThroughput(prs: PullRequest[], unit: 'week' | 'month', range?: { from: number; to: number } | null) {
  const merged = prs.filter((p) => p.mergedAt && (!range || (Date.parse(p.mergedAt) >= range.from && Date.parse(p.mergedAt) < range.to)));
  const key = unit === 'week' ? weekKey : monthKey;
  const buckets = new Map<string, Record<string, number> & { total: number }>();
  for (const p of merged) {
    const k = key(p.mergedAt!);
    const b = buckets.get(k) ?? ({ total: 0 } as Record<string, number> & { total: number });
    b.total++;
    b[p.category] = (b[p.category] ?? 0) + 1;
    buckets.set(k, b);
  }
  return [...buckets.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([period, b]) => ({ period, ...b }));
}

export function prSummary(prs: PullRequest[], range: { from: number; to: number }, prev: { from: number; to: number }) {
  const inR = (iso: string | null, r: { from: number; to: number }) => !!iso && Date.parse(iso) >= r.from && Date.parse(iso) < r.to;
  const merged = prs.filter((p) => inR(p.mergedAt, range));
  const mergedPrev = prs.filter((p) => inR(p.mergedAt, prev));
  const ttm = merged.map((p) => (Date.parse(p.mergedAt!) - Date.parse(p.createdAt)) / 3_600_000);
  const latest = prs.filter((p) => p.mergedAt && p.version).sort((a, b) => compareSemver(b.version!, a.version!))[0] ?? null;
  return {
    merged: merged.length, mergedPrev: mergedPrev.length, open: prs.filter((p) => p.state === 'open').length,
    openDrafts: prs.filter((p) => p.state === 'open' && p.draft).length,
    medianHoursToMerge: median(ttm), ttmN: ttm.length,
    latestVersionPr: latest,
    titleCategorized: merged.filter((p) => p.categorySource !== 'label').length,
  };
}

// ---------------------------------------------------------------- Linear
const PRIORITY_NAMES: Record<string, number> = { 'no priority': 0, none: 0, urgent: 1, high: 2, medium: 3, normal: 3, low: 4 };

export function normalizeLinearApiIssue(n: any): Issue {
  // Linear reports duplicates with their own state type; they are a kind of canceled issue here.
  const rawType = String(n.state?.type ?? 'unknown');
  const type = (rawType === 'duplicate' ? 'canceled' : rawType) as IssueStateType;
  return {
    key: n.identifier, identifier: n.identifier, title: n.title ?? '', status: n.state?.name ?? 'Unknown',
    stateType: (['triage', 'backlog', 'unstarted', 'started', 'completed', 'canceled'] as const).includes(type as any) ? type : 'unknown',
    priority: typeof n.priority === 'number' ? n.priority : null,
    labels: (n.labels?.nodes ?? n.labels ?? []).map((l: any) => String(l?.name ?? l)),
    createdAt: n.createdAt ?? null, completedAt: n.completedAt ?? null, canceledAt: n.canceledAt ?? null, url: n.url ?? null,
    sourceRef: 'Linear API',
  };
}

/** Infer the state type when an export has only the status name (Linear CSV export). */
export function inferStateType(status: string, completedAt: string | null, canceledAt: string | null, startedAt?: string | null): IssueStateType {
  const s = status.toLowerCase();
  if (canceledAt || /cancel|duplicate|won't|wont/.test(s)) return 'canceled';
  if (completedAt || /^done$|complete|shipped|released|merged/.test(s)) return 'completed';
  if (/triage/.test(s)) return 'triage';
  if (/backlog|icebox/.test(s)) return 'backlog';
  if (startedAt || /progress|review|doing|testing|qa/.test(s)) return 'started';
  if (/todo|to do|planned|ready/.test(s)) return 'unstarted';
  return 'unknown';
}

/** Import Linear issues from the Linear CSV export or from a JSON array (API-shaped or already normalized). */
export function parseLinearInput(text: string, filename: string | null): { issues: Issue[]; errors: string[]; warnings: string[] } {
  const t = text.trim();
  const errors: string[] = [];
  const warnings: string[] = [];
  const src = filename ? `Linear export ${filename}` : 'Linear import';
  if (!t) return { issues: [], errors: ['Nothing to import.'], warnings };
  if (t.startsWith('[') || t.startsWith('{')) {
    let d: any;
    try { d = JSON.parse(t); } catch (e) { return { issues: [], errors: [`Not valid JSON: ${(e as Error).message}`], warnings }; }
    const list: any[] = Array.isArray(d) ? d : Array.isArray(d.issues) ? d.issues : Array.isArray(d.nodes) ? d.nodes : [];
    if (!list.length) return { issues: [], errors: ['No issues found (expected an array, or { issues: [...] }).'], warnings };
    const issues: Issue[] = [];
    list.forEach((n, i) => {
      if (!n?.identifier && !n?.id) { errors.push(`Item ${i + 1}: no identifier`); return; }
      const identifier = n.identifier ?? n.id;
      const status = n.state?.name ?? n.status ?? 'Unknown';
      const type = n.state?.type ?? n.statusType ?? n.stateType ?? inferStateType(status, n.completedAt ?? null, n.canceledAt ?? null, n.startedAt ?? null);
      const pr = typeof n.priority === 'number' ? n.priority : typeof n.priority === 'object' && n.priority ? n.priority.value : PRIORITY_NAMES[String(n.priority ?? '').toLowerCase()];
      issues.push({
        ...normalizeLinearApiIssue({ ...n, identifier, state: { name: status, type }, priority: pr ?? null, labels: n.labels?.nodes ?? n.labels ?? [] }),
        sourceRef: n.sourceRef ?? src,
      });
    });
    return { issues, errors, warnings };
  }
  const rows = parseCsv(t);
  if (rows.length < 2) return { issues: [], errors: ['The CSV needs a header and at least one issue.'], warnings };
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const idx = (name: string) => h.indexOf(name);
  if (idx('id') < 0 || idx('title') < 0 || idx('status') < 0) return { issues: [], errors: ['This does not look like a Linear CSV export (needs ID, Title and Status columns).'], warnings };
  const get = (r: string[], name: string) => (idx(name) >= 0 ? (r[idx(name)] ?? '').trim() : '');
  const date = (s: string) => (s && Number.isFinite(Date.parse(s)) ? new Date(Date.parse(s)).toISOString() : null);
  const issues = rows.slice(1).map((r) => {
    const status = get(r, 'status');
    const completedAt = date(get(r, 'completed'));
    const canceledAt = date(get(r, 'canceled'));
    const prName = get(r, 'priority').toLowerCase();
    return {
      key: get(r, 'id'), identifier: get(r, 'id'), title: get(r, 'title'), status,
      stateType: inferStateType(status, completedAt, canceledAt, date(get(r, 'started'))),
      priority: prName in PRIORITY_NAMES ? PRIORITY_NAMES[prName] : null,
      labels: get(r, 'labels').split(',').map((s) => s.trim()).filter(Boolean),
      createdAt: date(get(r, 'created')), completedAt, canceledAt, url: null, sourceRef: src,
    } satisfies Issue;
  }).filter((i) => i.identifier);
  if (issues.some((i) => i.stateType === 'unknown')) warnings.push(`${issues.filter((i) => i.stateType === 'unknown').length} issue(s) have a status the importer could not classify; shown as "unknown".`);
  return { issues, errors, warnings };
}

export interface IssueFilter { priority: number[]; status: string[]; label: string[] }
export const EMPTY_ISSUE_FILTER: IssueFilter = { priority: [], status: [], label: [] };
export function filterIssues(issues: Issue[], f: IssueFilter): Issue[] {
  return issues.filter((i) => (!f.priority.length || (i.priority != null && f.priority.includes(i.priority)))
    && (!f.status.length || f.status.includes(i.status))
    && (!f.label.length || i.labels.some((l) => f.label.includes(l))));
}

export const isDuplicate = (i: Issue) => i.stateType === 'canceled' && /duplicate/i.test(i.status);
export const isOpen = (i: Issue) => !['completed', 'canceled'].includes(i.stateType);
export const isHighPriority = (i: Issue) => i.priority === 1 || i.priority === 2;

export function issueSummary(issues: Issue[], range: { from: number; to: number }, prev: { from: number; to: number }) {
  const inR = (iso: string | null, r: { from: number; to: number }) => !!iso && Date.parse(iso) >= r.from && Date.parse(iso) < r.to;
  const has = (re: RegExp) => (i: Issue) => i.labels.some((l) => re.test(l));
  const open = issues.filter(isOpen);
  return {
    total: issues.length,
    byType: {
      triage: issues.filter((i) => i.stateType === 'triage').length,
      backlog: issues.filter((i) => i.stateType === 'backlog').length,
      todo: issues.filter((i) => i.stateType === 'unstarted').length,
      inProgress: issues.filter((i) => i.stateType === 'started' && !/review/i.test(i.status)).length,
      inReview: issues.filter((i) => i.stateType === 'started' && /review/i.test(i.status)).length,
      completed: issues.filter((i) => i.stateType === 'completed').length,
      canceled: issues.filter((i) => i.stateType === 'canceled' && !isDuplicate(i)).length,
      duplicate: issues.filter(isDuplicate).length,
      unknown: issues.filter((i) => i.stateType === 'unknown').length,
    },
    highPriorityOpen: open.filter(isHighPriority).sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')),
    completedInRange: issues.filter((i) => i.stateType === 'completed' && inR(i.completedAt, range)).length,
    completedPrev: issues.filter((i) => i.stateType === 'completed' && inR(i.completedAt, prev)).length,
    openPlaytest: open.filter(has(/playtest/i)).length,
    openBugs: open.filter(has(/bug/i)).length,
    openUx: open.filter(has(/\bux\b|usability|ui/i)).length,
  };
}

/** Weekly completions from completedAt timestamps (a real history, not reconstructed from current status). */
export function completionTrend(issues: Issue[], range?: { from: number; to: number } | null) {
  const m = new Map<string, number>();
  for (const i of issues) {
    if (i.stateType !== 'completed' || !i.completedAt) continue;
    if (range && (Date.parse(i.completedAt) < range.from || Date.parse(i.completedAt) >= range.to)) continue;
    const k = weekKey(i.completedAt);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([period, completed]) => ({ period, completed }));
}
