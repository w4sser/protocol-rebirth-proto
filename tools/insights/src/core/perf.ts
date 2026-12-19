// Import of the game's performance output:
//  - perf-log text ("Copy report" in the raid's Paused / Settings menu, nodspel/perf-log.js): average frame time,
//    worst frame and the count of frames over 50 ms. It records NO median or percentile, so those stay null.
//  - profiler JSON (tools/raid-performance.html "Download JSON", nodspel/raid-profiler.js): median and p95 frame
//    time measured from raw samples. It records no worst frame / spike count.
import type { PerfReport } from './types';
import { canonicalJson, hashString } from './stats';
import { classifyUa } from './runlog';

export interface PerfParse { reports: { report: PerfReport; raw: unknown }[]; errors: string[]; warnings: string[] }

function normVersion(v: string | undefined | null): string | null {
  if (!v) return null;
  const m = String(v).match(/(\d+\.\d+\.\d+)/);
  return m ? m[1] : null;
}

export function parsePerfInput(text: string, opts: { capturedAt?: string | null; deviceLabel?: string | null; importedAt: string; filename?: string | null }): PerfParse {
  const trimmed = text.trim();
  if (!trimmed) return { reports: [], errors: ['Nothing to import: the text is empty.'], warnings: [] };
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return parseProfilerJson(trimmed, opts);
  // Several perf-log reports pasted together are split on their header line.
  const chunks = trimmed.split(/(?=^Protocol Rebirth performance log\s*$)/m).map((c) => c.trim()).filter(Boolean);
  const out: PerfParse = { reports: [], errors: [], warnings: [] };
  chunks.forEach((chunk, i) => {
    const r = parsePerfLogText(chunk, opts);
    if ('error' in r) out.errors.push(chunks.length > 1 ? `Report ${i + 1}: ${r.error}` : r.error);
    else {
      out.reports.push({ report: r.report, raw: chunk });
      out.warnings.push(...r.warnings.map((w) => (chunks.length > 1 ? `Report ${i + 1}: ${w}` : w)));
    }
  });
  return out;
}

export function parsePerfLogText(text: string, opts: { capturedAt?: string | null; deviceLabel?: string | null; importedAt: string; filename?: string | null }): { report: PerfReport; warnings: string[] } | { error: string } {
  const lines = text.split(/\r?\n/);
  if (!/^Protocol Rebirth performance log/.test(lines[0] ?? '')) return { error: 'Does not start with "Protocol Rebirth performance log". Paste the text from Copy report in the raid settings.' };
  const meta: Record<string, string> = {};
  let summary: RegExpMatchArray | null = null;
  const spikes: PerfReport['spikes'] = [];
  for (const line of lines.slice(1)) {
    const s = line.match(/^frames:\s*(\d+),\s*avg\s*([\d.]+)\s*ms\s*\((\d+)\s*fps\),\s*worst\s*(\d+)\s*ms,\s*spikes over (\d+) ms:\s*(\d+)/);
    if (s) { summary = s; continue; }
    const sp = line.match(/^- ([\d.]+) s: (\d+) ms \| level (\S+) room (\S+)(?: \| (.*))?$/);
    if (sp) {
      spikes.push({ atS: Number(sp[1]), ms: Number(sp[2]), level: sp[3] === '-' ? null : sp[3], room: sp[4] === '-' ? null : sp[4], what: sp[5] ?? '' });
      continue;
    }
    const kv = line.match(/^([A-Za-z][\w ]*):\s*(.*)$/);
    if (kv && !summary) meta[kv[1].trim().toLowerCase()] = kv[2].trim();
  }
  if (!summary) return { error: 'No "frames: …, avg … ms" summary line found. Was the performance log switched on while playing?' };
  const warnings: string[] = [];
  const frames = Number(summary[1]);
  const avgMs = Number(summary[2]);
  if (frames === 0) warnings.push('report has 0 frames: no gameplay was recorded');
  const version = normVersion(meta.version);
  if (!version) warnings.push('no game version in the report: version comparisons will skip it');
  const ua = meta.device ?? '';
  const report: PerfReport = {
    key: `perflog:${hashString(text.trim())}`,
    kind: 'perf-log',
    version,
    area: meta.area || null,
    quality: meta.quality || null,
    deviceClass: classifyUa(ua),
    deviceLabel: opts.deviceLabel || deviceHint(ua),
    viewport: meta.viewport || null,
    capturedAt: opts.capturedAt ?? null,
    importedAt: opts.importedAt,
    frames,
    avgFps: avgMs > 0 ? 1000 / avgMs : null,
    avgFrameMs: avgMs > 0 ? avgMs : null,
    medianFrameMs: null,
    p95FrameMs: null,
    worstFrameMs: Number(summary[4]),
    spikesOver50: Number(summary[6]),
    spikes,
    sourceRef: `perf-log report${opts.filename ? ` (${opts.filename})` : ''}`,
  };
  return { report, warnings };
}

function deviceHint(ua: string): string | null {
  if (!ua) return null;
  const m = ua.match(/iPhone|iPad|Android [\d.]+; [^;)]+|Macintosh|Windows NT [\d.]+/);
  return m ? m[0] : null; // coarse hint only; the raw UA string is not stored in the normalized record
}

function parseProfilerJson(text: string, opts: { capturedAt?: string | null; deviceLabel?: string | null; importedAt: string; filename?: string | null }): PerfParse {
  let data: unknown;
  try { data = JSON.parse(text); } catch (e) { return { reports: [], errors: [`Not valid JSON: ${(e as Error).message}`], warnings: [] }; }
  const list = Array.isArray(data) ? data : [data];
  const out: PerfParse = { reports: [], errors: [], warnings: [] };
  list.forEach((raw, i) => {
    const o = raw as Record<string, any>;
    if (!o || typeof o !== 'object' || typeof o.frames !== 'number' || !o.frameMs) {
      out.errors.push(`Item ${i + 1}: not a raid-performance capture (needs frames and frameMs.median/p95).`);
      return;
    }
    const fps = typeof o.fps === 'number' ? o.fps : null;
    const report: PerfReport = {
      key: `profiler:${hashString(canonicalJson(o))}`,
      kind: 'profiler',
      version: normVersion(o.version ?? o.gameVersion),
      area: o.area ?? null,
      quality: o.quality ?? null,
      deviceClass: classifyUa(o.userAgent),
      deviceLabel: opts.deviceLabel || (o.deviceLabel && o.deviceLabel !== 'unspecified' ? String(o.deviceLabel) : deviceHint(String(o.userAgent ?? ''))),
      viewport: o.viewport ? `${o.viewport.width}x${o.viewport.height}` : null,
      capturedAt: opts.capturedAt ?? null,
      importedAt: opts.importedAt,
      frames: o.frames,
      avgFps: fps,
      avgFrameMs: fps ? 1000 / fps : null,
      medianFrameMs: typeof o.frameMs.median === 'number' ? o.frameMs.median : null,
      p95FrameMs: typeof o.frameMs.p95 === 'number' ? o.frameMs.p95 : null,
      worstFrameMs: null,
      spikesOver50: null,
      spikes: [],
      sourceRef: `raid profiler capture${opts.filename ? ` (${opts.filename})` : ''}${o.physicalPhoneVerified ? ', physical phone confirmed' : ''}`,
    };
    if (!report.version) out.warnings.push(`Item ${i + 1}: profiler captures carry no game version; version comparisons will skip it.`);
    out.reports.push({ report, raw });
  });
  return out;
}

/** Compare two versions on one device class + area + quality, only when both sides have reports. */
export function perfComparisons(reports: PerfReport[]) {
  const groups = new Map<string, PerfReport[]>();
  for (const r of reports) {
    if (!r.version) continue;
    const k = `${r.kind}|${r.deviceClass}|${r.deviceLabel ?? '?'}|${r.area ?? '?'}|${r.quality ?? '?'}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out: { group: string; kind: PerfReport['kind']; versions: { version: string; n: number; avgFps: number | null; spikesPerKFrames: number | null; p95: number | null }[] }[] = [];
  for (const [k, list] of groups) {
    const byV = new Map<string, PerfReport[]>();
    for (const r of list) byV.set(r.version!, [...(byV.get(r.version!) ?? []), r]);
    if (byV.size < 2) continue;
    const [kind, dev, label, area, quality] = k.split('|');
    out.push({
      group: `${dev}${label !== '?' ? ` (${label})` : ''} · ${area} · ${quality}`,
      kind: kind as PerfReport['kind'],
      versions: [...byV.entries()].map(([version, l]) => {
        const frames = l.reduce((s, r) => s + (r.frames ?? 0), 0);
        const spikes = l.reduce((s, r) => s + (r.spikesOver50 ?? 0), 0);
        const fpsVals = l.map((r) => r.avgFps).filter((x): x is number => x != null);
        const p95s = l.map((r) => r.p95FrameMs).filter((x): x is number => x != null);
        return {
          version, n: l.length,
          avgFps: fpsVals.length ? fpsVals.reduce((a, b) => a + b, 0) / fpsVals.length : null,
          spikesPerKFrames: kind === 'perf-log' && frames ? (spikes / frames) * 1000 : null,
          p95: p95s.length ? Math.max(...p95s) : null,
        };
      }),
    });
  }
  return out;
}
