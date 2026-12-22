// Local-only raid telemetry for Robert's external playtests (PR 0, docs/run-log.md). Pure, DOM-free,
// no outbound network of any kind -- nothing leaves the device (see scripts/bug-lint.mjs run-log-no-network).
// game.mjs wires this at the real gameplay call sites; this module only knows the compact JSON shape
// and how to keep it small in localStorage. Storage is passed in, never read from a bare global, so
// this stays testable with a fake storage object (same convention as item-hints.js hasSeenMaterial).
export const RUN_LOG_KEY='pr_runlog_v1';
const MAX_EVENTS=200;
const MAX_RAIDS=20;
const IDLE_GAP_MS=8000;
const STALL_MS=10000;

// ua is the raw navigator.userAgent string -- classified down to one of three buckets so the stored
// log never carries a full UA string (device/browser fingerprinting surface), only the shape Robert needs.
export function classifyUserAgent(ua=''){
  const s=String(ua||'');
  if(/iPad|iPhone|iPod/.test(s))return 'ios';
  if(/Android/i.test(s))return 'android';
  return 'desktop';
}
export function buildDeviceInfo({width=0,height=0,dpr=1,coarsePointer=false,userAgent=''}={}){
  return {w:Math.round(width)||0,h:Math.round(height)||0,dpr:Math.round((dpr||1)*100)/100,touch:!!coarsePointer,ua:classifyUserAgent(userAgent)};
}

// Local play-session id for the One More Raid Rate (docs/run-log.md, "Sessions"). Anonymous, random,
// stored only in this device's localStorage next to the run log; nothing is sent anywhere. A session
// ends after SESSION_GAP_MS without raid activity (start, end, result seen, return to base). newId is
// passed in (game.mjs uses crypto.randomUUID) so this module never touches the seeded game RNG.
export const SESSION_KEY='pr_session_v1';
export const SESSION_GAP_MS=30*60*1000;
function readSession(storage){
  try{const s=JSON.parse(storage?.getItem(SESSION_KEY)||'null');return s&&typeof s.sid==='string'?s:null;}catch{return null;}
}
// Returns {sid,prevSid} for activity at wall time `now` (ms), rotating the id after a long gap.
export function touchSession(now,storage=globalThis.localStorage,newId=()=>String(now)){
  const cur=readSession(storage),t=Math.round(now)||0;
  let next;
  if(cur&&t-(Number(cur.lastAt)||0)<=SESSION_GAP_MS&&t>=(Number(cur.lastAt)||0)-SESSION_GAP_MS)next={sid:cur.sid,prevSid:cur.prevSid??null,lastAt:Math.max(t,Number(cur.lastAt)||0)};
  else next={sid:String(newId()),prevSid:cur?.sid??null,lastAt:t};
  try{storage?.setItem(SESSION_KEY,JSON.stringify(next));}catch{}
  return {sid:next.sid,prevSid:next.prevSid};
}

// One raid's record. mode: 'depth'|'node'|'deadair'|'infiltrate'. area: e.g. 'bunker'. device:
// buildDeviceInfo() output. session (optional, v2.53.0+): {rid,sid,prevSid,start,startedAt} where rid is
// a random id unique to this raid (raidId is the seed, which FTUE retries reuse), start is 'voluntary'
// or 'auto_retry' and startedAt is wall-clock ms. Records without it stay valid (older builds).
export function createRunLog({v,raidId,seed,mode,ftue=false,area='bunker',device={},session=null}={}){
  const log={v,raidId,seed,mode,ftue:!!ftue,area,device,events:[],idleGaps:0,totals:null,_lastActivityMs:0,_maxIdleMs:0,_onEvent:null,_firsts:{}};
  if(session&&session.rid&&session.sid){
    log.session={rid:String(session.rid),sid:String(session.sid),prevSid:session.prevSid??null,start:session.start==='auto_retry'?'auto_retry':'voluntary',
      startedAt:Math.round(session.startedAt)||0,endedAt:null,resultSeenAt:null,returnedAt:null};
  }
  return log;
}

// _onEvent: optional in-memory listener (game.mjs hands events to the playtest logger, docs/playtest-log.md).
// It also sees events past the cap, and is never stored. This module itself stays network-free.
function pushCapped(log,entry){
  log?._onEvent?.(entry);
  if(!log||log.events.length>=MAX_EVENTS)return log;
  log.events.push(entry);
  return log;
}
// t: ms since raid start, game clock (paused time excluded) -- never wall clock. Every recordX below
// is a thin wrapper so call sites in game.mjs never need to spell out an event's field names.
export function recordEvent(log,type,fields,ms){
  if(!log)return log;
  return pushCapped(log,{t:Math.max(0,Math.round(ms)||0),type,...fields});
}
// first_move/first_shot/first_hit/first_kill: recorded once, the first time each is reached.
export function recordFirst(log,type,ms){
  if(!log||log._firsts[type])return log;
  log._firsts[type]=true;
  return recordEvent(log,type,{},ms);
}
export function recordAreaEntered(log,zone,ms){return recordEvent(log,'area_entered',{zone},ms);}
// clearMs: time spent in the zone before it cleared (not wall time since raid start -- that's `ms`/`t`).
export function recordAreaCleared(log,zone,clearMs,ms){return recordEvent(log,'area_cleared',{zone,ms:Math.max(0,Math.round(clearMs)||0)},ms);}
export function recordDoorPassed(log,zone,how,ms){return recordEvent(log,'door_passed',{zone,how},ms);}
export function recordChoice(log,zone,kind,ms){return recordEvent(log,'choice',{zone,kind},ms);}
// Depth timeline: hack_start/hack_done carry {zone}; door_passed.how is clear, hack or key.
export function recordExtract(log,zone,cleared,ms){return recordEvent(log,'extract',{zone,cleared:!!cleared},ms);}
export function recordDeath(log,cause,zone,ms){return recordEvent(log,'death',{cause,zone},ms);}
export function recordTimeout(log,ms){return recordEvent(log,'timeout',{},ms);}
export function recordLootCollected(log,item,rarity,value,ms){return recordEvent(log,'loot_collected',{item,rarity,value:Math.round(value)||0},ms);}
export function recordPauseOpen(log,ms){return recordEvent(log,'pause_open',{},ms);}

// Idle-gap tracking for FTUE metrics: call only on an actual move/shoot input, never every frame.
// Counts a gap whenever more than IDLE_GAP_MS passes between two activity ticks (closed gaps only;
// finishRunLog below also closes a trailing gap running into the raid's end).
export function noteActivity(log,ms){
  if(!log)return;
  const m=Math.max(0,Math.round(ms)||0);
  const gap=log._lastActivityMs!=null?m-log._lastActivityMs:0;
  if(gap>IDLE_GAP_MS)log.idleGaps++;
  if(gap>log._maxIdleMs)log._maxIdleMs=gap;
  if(gap>STALL_MS)log._onEvent?.({t:m,type:'stall_detected',ms:gap}); // listener only: the stored log keeps its idleGaps count
  log._lastActivityMs=m;
}
// Longest stretch without move/shoot input so far, including the one still running at `ms`.
export function longestIdleMs(log,ms){return log?Math.max(log._maxIdleMs,Math.round(ms)-(log._lastActivityMs??0),0):0;}

// outcome: 'extracted'|'died'|'timeout'|'abandoned'. Call exactly once, when the raid is actually over.
// endedAt: wall-clock ms when the raid ended (stored in the session block only, when there is one).
export function finishRunLog(log,{outcome,durationMs=0,zonesReached=0,enemiesKilled=0,shotsFired=0,shotsHit=0,damageTaken=0,lootValue=0,endedAt=null}={}){
  if(!log)return log;
  if(log.session&&endedAt!=null)log.session.endedAt=Math.round(endedAt)||0;
  const dur=Math.max(0,Math.round(durationMs)||0);
  if(log._lastActivityMs!=null&&dur-log._lastActivityMs>IDLE_GAP_MS)log.idleGaps++;
  log.totals={outcome,durationMs:dur,zonesReached,enemiesKilled,shotsFired,shotsHit,damageTaken:Math.round(damageTaken)||0,lootValue:Math.round(lootValue)||0,idleGaps:log.idleGaps};
  return log;
}

function stripInternal(log){
  const {_lastActivityMs,_maxIdleMs,_onEvent,_firsts,...rest}=log;
  return rest;
}

export function loadRunLogs(storage=globalThis.localStorage){
  try{
    const list=JSON.parse(storage?.getItem(RUN_LOG_KEY)||'[]');
    return Array.isArray(list)?list:[];
  }catch{return [];}
}
// Appends the finished log and keeps only the last MAX_RAIDS entries. Safe under quota errors and
// private-mode storage (returns the best-effort in-memory list either way; never throws).
export function saveRunLog(log,storage=globalThis.localStorage){
  const list=[...loadRunLogs(storage),stripInternal(log)].slice(-MAX_RAIDS);
  try{storage?.setItem(RUN_LOG_KEY,JSON.stringify(list));}catch{}
  return list;
}
// Fills session timestamps on an already-saved raid, found by its session rid: resultSeenAt when the
// result screen is shown, returnedAt when the player goes back to base. A field already set is never
// overwritten. Also counts as session activity. Returns true when a record was updated.
export function markRunLogSession(rid,patch={},storage=globalThis.localStorage){
  if(!rid)return false;
  const list=loadRunLogs(storage);
  const rec=list.findLast?.(r=>r?.session?.rid===rid)??[...list].reverse().find(r=>r?.session?.rid===rid);
  if(!rec)return false;
  let changed=false;
  for(const k of ['resultSeenAt','returnedAt'])if(patch[k]!=null&&rec.session[k]==null){rec.session[k]=Math.round(patch[k])||0;changed=true;}
  if(!changed)return false;
  try{storage?.setItem(RUN_LOG_KEY,JSON.stringify(list));}catch{}
  const at=Math.max(...['resultSeenAt','returnedAt'].map(k=>Number(patch[k])||0));
  const cur=readSession(storage);
  if(cur&&cur.sid===rec.session.sid&&at>(Number(cur.lastAt)||0)){try{storage?.setItem(SESSION_KEY,JSON.stringify({...cur,lastAt:at}));}catch{}}
  return true;
}
export function clearRunLogs(storage=globalThis.localStorage){
  try{storage?.removeItem(RUN_LOG_KEY);}catch{}
}
