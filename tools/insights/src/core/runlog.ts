// Import + normalization of the game's local run log (`pr_runlog_v1`, docs/run-log.md, nodspel/run-log.js).
// Accepts what COPY RUN LOG produces (a JSON array, oldest raid first), a single record, or an object with a
// `raids` array. The original record is kept verbatim for auditing; this module only derives fields.
import type { DeviceClass, RaidEvent, RaidOutcome, RaidRecord, RaidSession } from './types';
import { canonicalJson, hashString } from './stats';

const OUTCOMES: RaidOutcome[] = ['extracted', 'died', 'timeout', 'abandoned'];
export const RUNLOG_MAX_EVENTS = 200;

export interface ParsedRaid { record: RaidRecord; raw: unknown }
export interface RunLogParse { raids: ParsedRaid[]; errors: string[]; warnings: string[] }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length ? v : v == null ? null : String(v));

export function parseRunLogText(text: string, batchId: string): RunLogParse {
  const errors: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { raids: [], errors: [`Not valid JSON: ${(e as Error).message}. Paste exactly what COPY RUN LOG put on the clipboard.`], warnings: [] };
  }
  let list: unknown[];
  if (Array.isArray(data)) list = data;
  else if (isObj(data) && Array.isArray(data.raids)) list = data.raids;
  else if (isObj(data) && ('totals' in data || 'events' in data)) list = [data];
  else return { raids: [], errors: ['Expected a JSON array of raid records (the pr_runlog_v1 format).'], warnings: [] };
  if (!list.length) return { raids: [], errors: ['The run log is empty: no raids recorded on that device yet.'], warnings: [] };
  return normalizeRunLog(list, batchId, errors);
}

export function normalizeRunLog(list: unknown[], batchId: string, errors: string[] = []): RunLogParse {
  const raids: ParsedRaid[] = [];
  const warnings: string[] = [];
  list.forEach((raw, index) => {
    const res = normalizeRaid(raw, { id: batchId, index, size: list.length });
    if ('error' in res) errors.push(`Record ${index + 1}: ${res.error}`);
    else {
      raids.push({ record: res.record, raw });
      if (res.record.warnings.length) warnings.push(`Record ${index + 1} (${res.record.raidId ?? 'no id'}): ${res.record.warnings.join('; ')}`);
    }
  });
  return { raids, errors, warnings };
}

export function classifyUa(ua: unknown): DeviceClass {
  const s = String(ua ?? '');
  if (s === 'ios' || s === 'android' || s === 'desktop') return s;
  if (/iPad|iPhone|iPod/.test(s)) return 'ios';
  if (/Android/i.test(s)) return 'android';
  if (/Windows|Macintosh|Linux|X11|CrOS/.test(s)) return 'desktop';
  return 'unknown';
}

/** Duplicate key: the per-raid instance id when the record has one (2.41.3+), otherwise a hash of the record
 *  without its session block. raidId alone is not unique: FTUE retries reuse the same seed. */
export function raidKey(raw: Record<string, unknown>): string {
  const session = isObj(raw.session) ? raw.session : null;
  if (session && typeof session.rid === 'string' && session.rid) return `rid:${session.rid}`;
  const { session: _omit, ...rest } = raw;
  return `h:${hashString(canonicalJson(rest))}`;
}

function normalizeSession(v: unknown, warnings: string[]): RaidSession | null {
  if (v == null) return null;
  if (!isObj(v)) { warnings.push('session block is not an object, ignored'); return null; }
  const rid = str(v.rid);
  const sid = str(v.sid);
  const startedAt = num(v.startedAt);
  if (!rid || !sid || startedAt == null) { warnings.push('session block missing rid/sid/startedAt, ignored'); return null; }
  return {
    rid, sid, prevSid: str(v.prevSid), start: v.start === 'auto_retry' ? 'auto_retry' : 'voluntary', startedAt,
    endedAt: num(v.endedAt), resultSeenAt: num(v.resultSeenAt), returnedAt: num(v.returnedAt),
  };
}

export function normalizeRaid(raw: unknown, batch: RaidRecord['batch']): { record: RaidRecord } | { error: string } {
  if (!isObj(raw)) return { error: 'not an object' };
  const warnings: string[] = [];
  const eventsRaw = raw.events;
  if (eventsRaw != null && !Array.isArray(eventsRaw)) return { error: '`events` must be an array' };
  const events: RaidEvent[] = (Array.isArray(eventsRaw) ? eventsRaw : []).filter((e): e is RaidEvent => isObj(e) && typeof e.type === 'string' && typeof e.t === 'number');
  if (Array.isArray(eventsRaw) && events.length !== eventsRaw.length) warnings.push(`${eventsRaw.length - events.length} malformed event(s) skipped`);
  const totals = isObj(raw.totals) ? raw.totals : null;
  if (!totals && !events.length) return { error: 'no `totals` and no `events`: does not look like a run-log record' };
  if (!totals) warnings.push('no totals: the raid was not finished when the log was copied');

  let outcome: RaidOutcome | null = null;
  if (totals) {
    if (OUTCOMES.includes(totals.outcome as RaidOutcome)) outcome = totals.outcome as RaidOutcome;
    else warnings.push(`unknown outcome "${String(totals.outcome)}", kept as missing (not counted as a death)`);
  }
  const first = (type: string) => {
    const e = events.find((x) => x.type === type);
    return e ? e.t : null;
  };
  const death = events.find((e) => e.type === 'death');
  const areas = events.filter((e) => e.type === 'area_entered' || e.type === 'deadair_room_enter').map((e) => String(e.zone ?? e.room));
  const device = isObj(raw.device) ? (raw.device as RaidRecord['device']) : null;
  const session = normalizeSession(raw.session, warnings);
  const truncated = events.length >= RUNLOG_MAX_EVENTS;
  if (truncated) warnings.push('timeline hit the 200-event cap; later events may be missing');

  const record: RaidRecord = {
    key: raidKey(raw),
    v: str(raw.v),
    raidId: str(raw.raidId ?? raw.seed),
    mode: str(raw.mode),
    ftue: raw.ftue === true,
    area: str(raw.area),
    deviceClass: classifyUa(device?.ua),
    device,
    outcome,
    durationMs: num(totals?.durationMs),
    zonesReached: num(totals?.zonesReached),
    enemiesKilled: num(totals?.enemiesKilled),
    shotsFired: num(totals?.shotsFired),
    shotsHit: num(totals?.shotsHit),
    damageTaken: num(totals?.damageTaken),
    lootCollected: num(totals?.lootValue),
    idleGaps: num(totals?.idleGaps ?? raw.idleGaps),
    firsts: {
      move: first('first_move'), shot: first('first_shot'), hit: first('first_hit'), kill: first('first_kill'),
      loot: first('loot_collected'), extract: first('extract'),
    },
    deathCause: death ? str(death.cause) : null,
    deathZone: death && death.zone != null ? String(death.zone) : null,
    areasEntered: areas,
    choices: events.filter((e) => e.type === 'choice').map((e) => ({ zone: String(e.zone), kind: String(e.kind) })),
    eventsTruncated: truncated,
    session,
    batch,
    startedAt: session ? new Date(session.startedAt).toISOString() : null,
    warnings,
    sourceRef: batch ? `run-log import ${batch.id}, record ${batch.index + 1}/${batch.size}` : 'run-log import',
  };
  return { record };
}

/** Merge a re-imported copy into a stored record: keep the first batch position, take session fields that
 *  arrived later (resultSeenAt/returnedAt are written after the record is first saved). */
export function mergeRaid(stored: RaidRecord, incoming: RaidRecord): RaidRecord {
  const session = stored.session && incoming.session
    ? {
        ...stored.session,
        endedAt: stored.session.endedAt ?? incoming.session.endedAt,
        resultSeenAt: stored.session.resultSeenAt ?? incoming.session.resultSeenAt,
        returnedAt: stored.session.returnedAt ?? incoming.session.returnedAt,
      }
    : stored.session ?? incoming.session;
  return { ...incoming, session, batch: stored.batch ?? incoming.batch, startedAt: stored.startedAt ?? incoming.startedAt };
}
