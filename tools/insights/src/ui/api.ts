import type { Dataset, ImportResult } from '../core/types';

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({ error: `Server answered ${res.status}` }));
  if (!res.ok && body && typeof body === 'object' && 'error' in body) throw new Error(String((body as any).error));
  return body as T;
}
export const api = {
  dataset: () => fetch('/api/dataset').then((r) => json<Dataset>(r)),
  importText: (kind: 'runlog' | 'perf' | 'marketing' | 'linear', payload: Record<string, unknown>) =>
    fetch(`/api/import/${kind}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then((r) => json<ImportResult>(r)),
  refresh: (kind: 'github' | 'linear') => fetch(`/api/refresh/${kind}`, { method: 'POST' }).then((r) => json<{ ok: boolean; message: string; count: number }>(r)),
  clear: (kind: string) => fetch('/api/clear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) }).then((r) => json<{ ok: boolean; removed: number }>(r)),
  patchContent: (id: string, patch: Record<string, unknown>) =>
    fetch(`/api/content/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }).then((r) => json<{ ok: boolean; error?: string }>(r)),
  raw: (kind: 'raid' | 'perf', key: string) => fetch(`/api/raw/${kind}/${encodeURIComponent(key)}`).then((r) => json<{ raw: unknown }>(r)),
};
