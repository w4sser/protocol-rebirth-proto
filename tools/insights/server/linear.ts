// Linear integration via the GraphQL API with a personal API key (server side only).
import type { Issue } from '../src/core/types';
import { normalizeLinearApiIssue } from '../src/core/dev';
import { fetchWithTimeout } from './net';
import type { Store } from './db';

const QUERY = `query Issues($team: String!, $after: String) {
  issues(first: 100, after: $after, includeArchived: false, filter: { team: { name: { eq: $team } } }) {
    nodes { identifier title url priority createdAt completedAt canceledAt state { name type } labels { nodes { name } } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export async function syncLinear(store: Store, cfg: { apiKey: string | null; team: string }): Promise<{ ok: boolean; message: string; count: number }> {
  if (!cfg.apiKey) {
    const message = 'No LINEAR_API_KEY on the server. Set it in tools/insights/.env, or import a Linear CSV export.';
    if (!store.count('issue')) store.setSource('linear', { status: 'unavailable', message });
    return { ok: false, message, count: store.count('issue') };
  }
  const issues: Issue[] = [];
  try {
    let after: string | null = null;
    for (let page = 0; page < 30; page++) {
      const res = await fetchWithTimeout('https://api.linear.app/graphql', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: cfg.apiKey },
        body: JSON.stringify({ query: QUERY, variables: { team: cfg.team, after } }),
      });
      if (res.status === 401 || res.status === 403) throw new Error('Linear rejected the API key.');
      if (res.status === 429) throw new Error('Linear rate limit reached; try again in a minute.');
      const body = (await res.json()) as any;
      if (body.errors?.length) throw new Error(`Linear: ${body.errors[0].message}`);
      const conn = body.data?.issues;
      issues.push(...(conn?.nodes ?? []).map(normalizeLinearApiIssue));
      if (!conn?.pageInfo?.hasNextPage) break;
      after = conn.pageInfo.endCursor;
    }
    if (!issues.length) throw new Error(`No issues found for team "${cfg.team}". Check LINEAR_TEAM.`);
    const r = store.replaceAll('issue', issues.map((i) => ({ key: i.key, data: i })));
    const message = `${issues.length} issues from team ${cfg.team} (${r.added} new, ${r.updated} changed).`;
    store.setSource('linear', { status: 'connected', success: true, message });
    store.logImport('linear', cfg.team, { ok: true, added: r.added, updated: r.updated, duplicates: r.duplicates, errors: [], warnings: [] });
    return { ok: true, message, count: issues.length };
  } catch (e) {
    const msg = (e as Error).name === 'AbortError' ? 'Linear did not answer within 20 s.' : (e as Error).message;
    store.setSource('linear', { status: store.count('issue') ? 'error' : 'unavailable', message: `Last refresh failed: ${msg}` });
    store.logImport('linear', cfg.team, { ok: false, added: 0, updated: 0, duplicates: 0, errors: [msg], warnings: [] });
    return { ok: false, message: msg, count: store.count('issue') };
  }
}
