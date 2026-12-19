// PROTOCOL REBIRTH — INSIGHTS local server.
// Binds to 127.0.0.1 by default, rejects requests whose Host header is not local (DNS-rebinding guard), keeps all
// tokens server-side and stores data in a git-ignored SQLite file. In production mode it also serves the built UI.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './db';
import { buildDataset, importLinear, importMarketing, importPerf, importRunLog, saveOverride } from './service';
import { syncGithub } from './github';
import { syncLinear } from './linear';
import { templateCsv } from '../src/core/marketing';
import { seedDemo } from './demo';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
loadEnvFile(join(root, '.env'));

const DEMO = process.argv.includes('--demo') || process.env.INSIGHTS_DEMO === '1';
const HOST = process.env.INSIGHTS_HOST || '127.0.0.1';
const PORT = Number(process.env.INSIGHTS_API_PORT || 5175);
const AUTH = process.env.INSIGHTS_AUTH_TOKEN || '';
const PROD = process.env.NODE_ENV === 'production';
const DB_FILE = process.env.INSIGHTS_DB || join(root, 'data', DEMO ? 'demo.db' : 'insights.db');
const GITHUB = { repo: process.env.GITHUB_REPO || 'w4sser/protocol-rebirth-proto', token: process.env.GITHUB_TOKEN || null };
const LINEAR = { apiKey: process.env.LINEAR_API_KEY || null, team: process.env.LINEAR_TEAM || 'Protocol Rebirth' };
const MAX_BODY = 15 * 1024 * 1024;

if (!['127.0.0.1', 'localhost', '::1'].includes(HOST) && !AUTH) {
  console.error(`Refusing to bind to ${HOST} without INSIGHTS_AUTH_TOKEN: the dashboard holds private analytics.`);
  process.exit(1);
}

const store = new Store(DB_FILE);
if (DEMO && !store.count('raid')) seedDemo(store);
const env = () => ({ githubConfigured: !!GITHUB.token, linearConfigured: !!LINEAR.apiKey, demo: DEMO });

const server = createServer(async (req, res) => {
  try {
    if (!hostAllowed(req)) return send(res, 403, { error: 'Host not allowed' });
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (!authorized(req)) return send(res, 401, { error: 'Unauthorized' });
      return await api(req, res, url);
    }
    if (PROD) return serveStatic(res, url.pathname);
    send(res, 404, { error: 'Not found. In development open the Vite UI (npm run dev).' });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: (e as Error).message });
  }
});

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const p = url.pathname;
  const m = req.method ?? 'GET';
  if (m === 'GET' && p === '/api/dataset') return send(res, 200, buildDataset(store, env()));
  if (m === 'GET' && p.startsWith('/api/templates/')) {
    const kind = p.endsWith('snapshots.csv') ? 'snapshots' : p.endsWith('observations.csv') ? 'observations' : null;
    if (!kind) return send(res, 404, { error: 'Unknown template' });
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="insights-marketing-${kind}-template.csv"`, ...securityHeaders() });
    return res.end(templateCsv(kind));
  }
  if (m === 'GET' && p.startsWith('/api/raw/')) {
    const [, , , kind, key] = p.split('/');
    if (!['raid', 'perf'].includes(kind)) return send(res, 404, { error: 'Unknown kind' });
    return send(res, 200, { raw: store.raw(kind as 'raid' | 'perf', decodeURIComponent(key ?? '')) });
  }
  if (m === 'POST') {
    if (DEMO && p.startsWith('/api/refresh/')) return send(res, 200, { ok: false, message: 'Refresh is off in demo mode so real data never mixes with the synthetic fixtures.', count: 0 });
    if (p === '/api/refresh/github') return send(res, 200, await syncGithub(store, GITHUB));
    if (p === '/api/refresh/linear') return send(res, 200, await syncLinear(store, LINEAR));
    const body = await readJson(req);
    const text = typeof body.text === 'string' ? body.text : '';
    const filename = typeof body.filename === 'string' ? body.filename.slice(0, 200) : null;
    if (p === '/api/import/runlog') return send(res, 200, importRunLog(store, text, filename));
    if (p === '/api/import/perf') return send(res, 200, importPerf(store, text, { filename, capturedAt: body.capturedAt ?? null, deviceLabel: body.deviceLabel ?? null }));
    if (p === '/api/import/marketing') return send(res, 200, importMarketing(store, text, filename));
    if (p === '/api/import/linear') return send(res, 200, importLinear(store, text, filename));
    if (p === '/api/clear') {
      const map: Record<string, Parameters<Store['deleteKind']>[0]> = {
        raids: ['raid'], perf: ['perf'], marketing: ['content', 'publication', 'observation', 'snapshot', 'caveat'], linear: ['issue'], github: ['pr', 'meta'],
      };
      const kinds = map[String(body.kind)];
      if (!kinds) return send(res, 400, { error: 'Unknown kind' });
      const removed = store.deleteKind(kinds);
      store.logImport(String(body.kind), 'clear', { ok: true, added: 0, updated: 0, duplicates: 0, errors: [], warnings: [`Cleared ${removed} record(s)`] });
      return send(res, 200, { ok: true, removed });
    }
  }
  if (m === 'PATCH' && p.startsWith('/api/content/')) {
    const id = decodeURIComponent(p.slice('/api/content/'.length));
    const r = saveOverride(store, id, await readJson(req));
    return send(res, r.ok ? 200 : 400, r);
  }
  send(res, 404, { error: 'Unknown endpoint' });
}

function hostAllowed(req: IncomingMessage): boolean {
  if (AUTH) return true; // hosted mode relies on the token instead
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return ['localhost', '127.0.0.1', '::1'].includes(host);
}
function authorized(req: IncomingMessage): boolean {
  if (!AUTH) return true;
  const h = req.headers.authorization ?? '';
  return h === `Bearer ${AUTH}`;
}
function securityHeaders(): Record<string, string> {
  return { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
}
function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...securityHeaders() });
  res.end(JSON.stringify(body));
}
function readJson(req: IncomingMessage): Promise<Record<string, any>> {
  return new Promise((resolveP, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('Request too large (max 15 MB).')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolveP({});
      try { resolveP(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Body is not valid JSON')); }
    });
    req.on('error', reject);
  });
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
function serveStatic(res: ServerResponse, pathname: string) {
  const dist = join(root, 'dist');
  let file = resolve(dist, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(dist + sep) && file !== dist) return send(res, 403, { error: 'Forbidden' });
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  if (!existsSync(file)) return send(res, 500, { error: 'UI not built. Run npm run build.' });
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', ...securityHeaders() });
  res.end(readFileSync(file));
}
function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const mm = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (mm && !line.trim().startsWith('#') && process.env[mm[1]] === undefined && mm[2] !== '') process.env[mm[1]] = mm[2].replace(/^["']|["']$/g, '');
  }
}

server.listen(PORT, HOST, () => {
  console.log(`Insights API on http://${HOST}:${PORT}${DEMO ? '  [DEMO DATA: synthetic fixtures, separate database]' : ''}`);
  console.log(`Database: ${DB_FILE}`);
  console.log(`GitHub: ${GITHUB.repo} (${GITHUB.token ? 'token set' : 'no token, public API'}) · Linear: ${LINEAR.apiKey ? `team ${LINEAR.team}` : 'no API key'}`);
  if (PROD) console.log(`UI: http://${HOST === '::1' ? '[::1]' : HOST}:${PORT}/`);
});
