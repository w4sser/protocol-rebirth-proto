#!/usr/bin/env node
// Boss Fight scorecard from collected playtest sessions (docs/playtest-log.md).
// Run: node scripts/summarize-playtests.mjs <path-to-playtests-repo>
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';

export function loadSessions(repo){
  const byId=new Map(),skipped=[];
  const scan=dir=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,e.name);
    if(e.isDirectory()){scan(file);continue;}
    if(!e.name.endsWith('.json'))continue;
    let s;try{s=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}
    if(!s?.meta?.sessionId||!s.bossFightMetrics||!Array.isArray(s.timeline)){skipped.push(file);continue;}
    // A write conflict leaves <id>-<timestamp>.json next to <id>.json: keep the newest snapshot only.
    const old=byId.get(s.meta.sessionId);if(!old||(s.rev??0)>(old.rev??0))byId.set(s.meta.sessionId,s);
  }};
  const dir=path.join(repo,'sessions');if(fs.existsSync(dir))scan(dir);
  return {sessions:[...byId.values()],skipped};
}
const median=list=>{if(!list.length)return null;const a=[...list].sort((x,y)=>x-y),m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2;};
const top=list=>{const n=new Map();for(const x of list)n.set(x,(n.get(x)??0)+1);return [...n].sort((a,b)=>b[1]-a[1]);};
export function scorecard(sessions){
  const m=sessions.map(s=>s.bossFightMetrics),starts=m.map(x=>x.msToRaid1Start).filter(Number.isFinite);
  const raids=sessions.flatMap(s=>(s.bossFightMetrics.raidOutcomes??[]).map(r=>({...r,sessionId:s.meta.sessionId})));
  const signals={};for(const k of ['moved','engagedCombat','looted','progressedObjective','extracted'])signals[k]=m.filter(x=>x.understoodGoalSignals?.[k]===true).length;
  // Who played: one row per IP and tester tag. Sessions from before the Worker saved addresses have no client block.
  const players=new Map();
  for(const s of sessions){
    const c=s.client??{},tag=s.meta.testerTag??null,key=JSON.stringify([c.ip??null,tag]);
    const p=players.get(key)??{ip:c.ip??null,tag,places:new Set(),devices:new Set(),sessions:0,raids:0,last:''};
    const place=[c.city,c.region,c.country].filter(Boolean).join(', ');if(place)p.places.add(place);
    if(s.meta.userAgentShort)p.devices.add(s.meta.userAgentShort);
    p.sessions++;p.raids+=s.bossFightMetrics.raidOutcomes?.length??0;
    const at=String(s.meta.startedAt??'');if(at>p.last)p.last=at;players.set(key,p);
  }
  // Raids from before 2.54.4 have no perf or combat block.
  const device=new Map(sessions.map(s=>[s.meta.sessionId,s.meta.userAgentShort??'unknown']));
  const perf=raids.filter(r=>r.perf&&r.perf.frames>0).map(r=>({...r.perf,device:device.get(r.sessionId),raidIndex:r.raidIndex,sessionId:r.sessionId})).sort((a,b)=>a.fpsAvg-b.fpsAvg).slice(0,10);
  const fights=raids.filter(r=>r.combat),sum=(k,list=fights)=>list.reduce((n,r)=>n+(Number(r.combat[k])||0),0);
  const combat=fights.length?{raids:fights.length,shots:sum('shots'),hits:sum('hits'),tap:sum('tapShots'),aimed:sum('aimedShots'),auto:sum('autoShots'),moving:sum('movingShots'),
    distM:median(fights.map(r=>r.combat.avgEnemyDistM).filter(Number.isFinite)),dashes:sum('dashes'),bitDistracts:sum('bitDistracts'),tools:sum('toolsUsed'),medkits:sum('medkits'),
    modes:top(fights.map(r=>r.combat.aimMode)),minHealth:median(fights.map(r=>r.combat.minHealth).filter(Number.isFinite))}:null;
  return {perf,combat,total:sessions.length,players:[...players.values()].map(p=>({...p,places:[...p.places],devices:[...p.devices]})).sort((a,b)=>b.sessions-a.sessions),reachedRaid:starts.length,medianMsToRaid1Start:median(starts),under30s:starts.filter(x=>x<30000).length,signals,
    startedRaid2:m.filter(x=>x.startedRaid2===true).length,raids:raids.length,outcomes:top(raids.map(r=>r.outcome)),
    deaths:top(raids.filter(r=>r.outcome==='death').map(r=>r.causeOfDeath??'Unknown')).slice(0,5),
    stalls:raids.filter(r=>r.maxStallMs>10000).sort((a,b)=>b.maxStallMs-a.maxStallMs).slice(0,5),
    errors:top(sessions.flatMap(s=>s.timeline.filter(e=>e?.type==='js_error').map(e=>e.data?.message??'Unknown error')))};
}
// Values come from players' browsers: strip control characters before they reach a terminal.
const safe=v=>String(v).replace(/[\u0000-\u001f\u007f-\u009f]+/g,' ').slice(0,200);
export function format(c){
  const pct=(n,of)=>of?`${Math.round(n/of*100)}% (${n}/${of})`:'no data',sec=ms=>ms==null?'no data':`${(ms/1000).toFixed(1)} s`;
  const lines=(title,list,row)=>[title,...(list.length?list.map(x=>'  '+row(x)):['  none'])];
  return ['BOSS FIGHT SCORECARD',
    `Sessions: ${c.total} (${c.reachedRaid} reached a raid, ${c.raids} raids)`,
    `Median time to raid 1: ${sec(c.medianMsToRaid1Start)}`,
    `Raid 1 in under 30 s: ${pct(c.under30s,c.reachedRaid)} of those who started, ${pct(c.under30s,c.total)} of all sessions`,
    ...lines('Understood the goal (all sessions):',Object.entries(c.signals),([k,n])=>`${k}: ${pct(n,c.total)}`),
    `Started raid 2: ${pct(c.startedRaid2,c.reachedRaid)} of those who started raid 1`,
    ...lines('Raid outcomes:',c.outcomes,([k,n])=>`${safe(k)}: ${n}`),
    ...lines('Top causes of death:',c.deaths,([k,n])=>`${safe(k)}: ${n}`),
    ...lines('Longest stalls (over 10 s):',c.stalls,r=>`${sec(r.maxStallMs)} in raid ${safe(r.raidIndex)}, session ${safe(r.sessionId)}`),
    ...lines('Players (by IP and tester tag):',c.players,p=>[p.tag&&`tester ${safe(p.tag)}`,safe(p.ip??'no IP'),safe(p.places.join(' / ')||'place unknown'),
      safe(p.devices.join(' / ')||'device unknown'),`${p.sessions} session(s)`,`${p.raids} raid(s)`,`last ${safe(p.last||'unknown')}`].filter(Boolean).join(' | ')),
    ...lines('Performance (slowest raids first):',c.perf,p=>`${safe(p.fpsAvg)} FPS, 95% of frames within ${safe(p.p95FrameMs)} ms, worst ${safe(p.worstFrameMs)} ms, ${safe(p.hitches)} hitches | ${safe(p.quality)}${p.autoDowngraded?' (auto-lowered)':''} | ${safe(p.device)} | raid ${safe(p.raidIndex)}, session ${safe(p.sessionId)}`),
    ...(c.combat?[`Combat (${c.combat.raids} raids):`,
      `  Shots: ${c.combat.shots}, hits: ${c.combat.hits} (can exceed shots: piercing, drums and tools count)`,
      `  How: tap ${pct(c.combat.tap,c.combat.shots)}, aimed ${pct(c.combat.aimed,c.combat.shots)}, auto ${pct(c.combat.auto,c.combat.shots)}, while moving ${pct(c.combat.moving,c.combat.shots)}`,
      `  Median distance to the nearest enemy: ${c.combat.distM??'no data'} m`,
      `  Dashes: ${c.combat.dashes}, BIT distracts: ${c.combat.bitDistracts}, tools: ${c.combat.tools}, medkits: ${c.combat.medkits}`,
      `  Median lowest health: ${c.combat.minHealth??'no data'}`,
      `  Shooting mode: ${c.combat.modes.map(([k,n])=>`${safe(k)} ${n}`).join(', ')}`]:['Combat:','  no data']),
    ...lines('JS errors:',c.errors,([k,n])=>`${n}x ${safe(k)}`)].join('\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const repo=process.argv[2];
  if(!repo||!fs.existsSync(repo)){console.error('Usage: node scripts/summarize-playtests.mjs <path-to-playtests-repo>');process.exit(1);}
  const {sessions,skipped}=loadSessions(repo);
  console.log(format(scorecard(sessions)));
  if(skipped.length)console.log(`Skipped ${skipped.length} unreadable file(s).`);
}
