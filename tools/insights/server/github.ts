// GitHub integration: pull request metadata via the REST API (server side only).
import type { PullRequest } from '../src/core/types';
import { normalizeGithubPr } from '../src/core/dev';
import { fetchWithTimeout } from './net';
import type { Store } from './db';

export interface GithubConfig { repo: string; token: string | null }

export async function syncGithub(store: Store, cfg: GithubConfig): Promise<{ ok: boolean; message: string; count: number }> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'protocol-rebirth-insights' };
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
  const prs: PullRequest[] = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const res = await fetchWithTimeout(`https://api.github.com/repos/${cfg.repo}/pulls?state=all&per_page=100&page=${page}&sort=created&direction=desc`, { headers });
      if (res.status === 403 || res.status === 429) {
        const reset = Number(res.headers.get('x-ratelimit-reset'));
        const when = reset ? new Date(reset * 1000).toISOString() : 'later';
        throw new Error(`GitHub rate limit reached (${res.headers.get('x-ratelimit-remaining') ?? '?'} left). Try again after ${when}${cfg.token ? '' : ', or set GITHUB_TOKEN'}.`);
      }
      if (res.status === 404) throw new Error(`Repository ${cfg.repo} not found (or the token cannot read it).`);
      if (!res.ok) throw new Error(`GitHub answered ${res.status} ${res.statusText}.`);
      const list = (await res.json()) as any[];
      prs.push(...list.map(normalizeGithubPr));
      if (list.length < 100) break;
    }
    let versionNote = '';
    try {
      const v = await fetchWithTimeout(`https://api.github.com/repos/${cfg.repo}/contents/package.json`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' } });
      if (v.ok) {
        const pkg = JSON.parse(await v.text());
        if (pkg.version) {
          store.upsert('meta', [{ key: 'repoVersion', data: { key: 'repoVersion', version: String(pkg.version), source: `package.json on the default branch of ${cfg.repo}`, fetchedAt: new Date().toISOString() } }]);
          versionNote = `, version ${pkg.version}`;
        }
      }
    } catch { /* version is optional */ }
    const r = store.replaceAll('pr', prs.map((p) => ({ key: p.key, data: p, observedAt: p.mergedAt ?? p.createdAt })));
    const message = `${prs.length} pull requests (${r.added} new, ${r.updated} changed)${versionNote}.`;
    store.setSource('github', { status: 'connected', success: true, message, meta: { repo: cfg.repo, authenticated: !!cfg.token } });
    store.logImport('github', cfg.repo, { ok: true, added: r.added, updated: r.updated, duplicates: r.duplicates, errors: [], warnings: [] });
    return { ok: true, message, count: prs.length };
  } catch (e) {
    const msg = (e as Error).name === 'AbortError' ? 'GitHub did not answer within 20 s.' : (e as Error).message;
    store.setSource('github', { status: store.count('pr') ? 'error' : 'unavailable', message: `Last refresh failed: ${msg}${store.count('pr') ? ' Showing the previously fetched data.' : ''}` });
    store.logImport('github', cfg.repo, { ok: false, added: 0, updated: 0, duplicates: 0, errors: [msg], warnings: [] });
    return { ok: false, message: msg, count: store.count('pr') };
  }
}
