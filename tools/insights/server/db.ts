// Local persistent store: one SQLite file (node:sqlite, built into Node >= 22.13, no native build step).
// The file lives in tools/insights/data/ which is git-ignored: imported analytics never enter the public repo.
import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncT } from 'node:sqlite';
// Loaded through require so bundler-based test runners do not try to resolve the node: builtin.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: typeof DatabaseSyncT };
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ImportLogEntry, ImportResult, SourceKind } from '../src/core/types';
import { canonicalJson } from '../src/core/stats';

export type RecordKind = 'content' | 'publication' | 'observation' | 'snapshot' | 'caveat' | 'override' | 'raid' | 'perf' | 'pr' | 'issue' | 'meta';

export interface UpsertItem { key: string; data: unknown; raw?: unknown; observedAt?: string | null }

export class Store {
  db: DatabaseSyncT;
  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS records (
        kind TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, raw TEXT, observed_at TEXT,
        imported_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (kind, key)
      );
      CREATE TABLE IF NOT EXISTS imports (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL, filename TEXT,
        added INTEGER NOT NULL, updated INTEGER NOT NULL, duplicates INTEGER NOT NULL, errors TEXT NOT NULL, warnings TEXT NOT NULL, ok INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sources (
        kind TEXT PRIMARY KEY, status TEXT NOT NULL, last_success_at TEXT, last_attempt_at TEXT, message TEXT, meta TEXT
      );
    `);
  }

  /** Insert or update by (kind, key). Identical data = duplicate (no write). `merge` can combine stored + incoming. */
  upsert<T>(kind: RecordKind, items: UpsertItem[], merge?: (stored: T, incoming: T) => T): { added: number; updated: number; duplicates: number } {
    const now = new Date().toISOString();
    const get = this.db.prepare('SELECT data FROM records WHERE kind = ? AND key = ?');
    const ins = this.db.prepare('INSERT INTO records (kind, key, data, raw, observed_at, imported_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const upd = this.db.prepare('UPDATE records SET data = ?, raw = COALESCE(?, raw), observed_at = ?, updated_at = ? WHERE kind = ? AND key = ?');
    let added = 0, updated = 0, duplicates = 0;
    this.db.exec('BEGIN');
    try {
      for (const it of items) {
        const row = get.get(kind, it.key) as { data: string } | undefined;
        const raw = it.raw === undefined ? null : JSON.stringify(it.raw);
        if (!row) {
          ins.run(kind, it.key, JSON.stringify(it.data), raw, it.observedAt ?? null, now, now);
          added++;
          continue;
        }
        const stored = JSON.parse(row.data) as T;
        const next = merge ? merge(stored, it.data as T) : (it.data as T);
        if (canonicalJson(stripVolatile(stored)) === canonicalJson(stripVolatile(next))) { duplicates++; continue; }
        upd.run(JSON.stringify(next), raw, it.observedAt ?? null, now, kind, it.key);
        updated++;
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return { added, updated, duplicates };
  }

  all<T>(kind: RecordKind): T[] {
    return (this.db.prepare('SELECT data FROM records WHERE kind = ? ORDER BY key').all(kind) as { data: string }[]).map((r) => JSON.parse(r.data) as T);
  }
  count(kind: RecordKind): number {
    return Number((this.db.prepare('SELECT COUNT(*) AS n FROM records WHERE kind = ?').get(kind) as { n: number }).n);
  }
  raw(kind: RecordKind, key: string): unknown {
    const r = this.db.prepare('SELECT raw FROM records WHERE kind = ? AND key = ?').get(kind, key) as { raw: string | null } | undefined;
    return r?.raw ? JSON.parse(r.raw) : null;
  }
  deleteKind(kinds: RecordKind[]): number {
    let n = 0;
    for (const k of kinds) n += Number(this.db.prepare('DELETE FROM records WHERE kind = ?').run(k).changes);
    return n;
  }
  /** Replace all records of a kind (used for API syncs where the remote list is the full truth). */
  replaceAll(kind: RecordKind, items: UpsertItem[]): { added: number; updated: number; duplicates: number; removed: number } {
    const keep = new Set(items.map((i) => i.key));
    const res = this.upsert(kind, items);
    let removed = 0;
    for (const row of this.db.prepare('SELECT key FROM records WHERE kind = ?').all(kind) as { key: string }[]) {
      if (!keep.has(row.key)) { this.db.prepare('DELETE FROM records WHERE kind = ? AND key = ?').run(kind, row.key); removed++; }
    }
    return { ...res, removed };
  }

  logImport(kind: string, filename: string | null, r: ImportResult): void {
    this.db.prepare('INSERT INTO imports (at, kind, filename, added, updated, duplicates, errors, warnings, ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(new Date().toISOString(), kind, filename, r.added, r.updated, r.duplicates, JSON.stringify(r.errors.slice(0, 200)), JSON.stringify(r.warnings.slice(0, 200)), r.ok ? 1 : 0);
  }
  imports(limit = 50): ImportLogEntry[] {
    return (this.db.prepare('SELECT * FROM imports ORDER BY id DESC LIMIT ?').all(limit) as any[]).map((r) => ({
      id: r.id, at: r.at, kind: r.kind, filename: r.filename, added: r.added, updated: r.updated, duplicates: r.duplicates,
      errors: JSON.parse(r.errors), warnings: JSON.parse(r.warnings), ok: !!r.ok,
    }));
  }
  lastImportAt(kind: string): string | null {
    const r = this.db.prepare('SELECT at FROM imports WHERE kind = ? AND ok = 1 AND (added + updated) > 0 ORDER BY id DESC LIMIT 1').get(kind) as { at: string } | undefined;
    return r?.at ?? null;
  }

  setSource(kind: SourceKind, patch: { status: string; success?: boolean; message?: string | null; meta?: unknown }): void {
    const now = new Date().toISOString();
    const prev = this.db.prepare('SELECT * FROM sources WHERE kind = ?').get(kind) as any;
    this.db.prepare('INSERT OR REPLACE INTO sources (kind, status, last_success_at, last_attempt_at, message, meta) VALUES (?, ?, ?, ?, ?, ?)')
      .run(kind, patch.status, patch.success ? now : prev?.last_success_at ?? null, now, patch.message ?? null, patch.meta === undefined ? prev?.meta ?? null : JSON.stringify(patch.meta));
  }
  source(kind: SourceKind): { status: string; lastSuccessAt: string | null; lastAttemptAt: string | null; message: string | null; meta: any } | null {
    const r = this.db.prepare('SELECT * FROM sources WHERE kind = ?').get(kind) as any;
    return r ? { status: r.status, lastSuccessAt: r.last_success_at, lastAttemptAt: r.last_attempt_at, message: r.message, meta: r.meta ? JSON.parse(r.meta) : null } : null;
  }
}

function stripVolatile(v: unknown): unknown {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const { importedAt: _i, ...rest } = v as Record<string, unknown>;
    return rest;
  }
  return v;
}
