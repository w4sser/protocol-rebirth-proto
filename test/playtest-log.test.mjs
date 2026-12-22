// Client playtest logger (ui/playtest-log.js) and scorecard script. docs/playtest-log.md
import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';
import {createRunLog,recordFirst,recordLootCollected,noteActivity,longestIdleMs,finishRunLog,saveRunLog,loadRunLogs} from '../nodspel/run-log.js';
import {loadSessions,scorecard,format} from '../scripts/summarize-playtests.mjs';
import {createPlaytestStats,noteFrame,noteShot,perfSummary,combatSummary} from '../nodspel/playtest-stats.js';
import {parseSession} from '../tools/playtest-worker/index.js';
const lib=createRequire(import.meta.url)('../ui/playtest-log.js');
const CONFIG={ingestUrl:'https://worker.example/ingest',ingestKey:'k1'};

function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>void m.set(k,String(v)),removeItem:k=>void m.delete(k),size:()=>m.size};}
function world(){return {clock:1_800_000_000_000,session:storage(),local:storage(),fetches:[],beacons:[],status:200,offline:false};}
function page(w,{search='',host='w4sser.github.io',name='base',config=CONFIG,webdriver=false}={}){
  const target=()=>{const l={};return {l,addEventListener:(t,f)=>(l[t]??=[]).push(f),removeEventListener:(t,f)=>{l[t]=(l[t]??[]).filter(x=>x!==f);},fire:(t,e={})=>[...(l[t]??[])].forEach(f=>f(e))};};
  const win=target(),doc=Object.assign(target(),{visibilityState:'visible'}),timers=[];
  Object.assign(win,{document:doc,location:{search,hostname:host},sessionStorage:w.session,localStorage:w.local,innerWidth:844,innerHeight:390,devicePixelRatio:3,crypto:globalThis.crypto,Blob:class{constructor(p,o){this.text=p.join('');this.type=o.type;}},
    setTimeout:f=>timers.push(f),
    navigator:{maxTouchPoints:5,webdriver,get onLine(){return !w.offline;},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile Safari/604.1',sendBeacon:(url,b)=>{w.beacons.push({url,type:b.type,body:JSON.parse(b.text)});return true;}},
    fetch:async(url,init)=>{w.fetches.push({url,init,body:JSON.parse(init.body)});if(w.status===0)throw new Error('offline');return {ok:w.status<300,status:w.status};}});
  return {win,doc,timers,log:lib.create(win,config,{page:name,version:'9.9.9',now:()=>w.clock})};
}
const settle=()=>new Promise(r=>setImmediate(r));
const stats=o=>()=>({durationMs:0,kills:0,damageTaken:0,maxStallMs:0,...o});

test('off without a URL, in automation and on local pages; nothing is stored',()=>{
  for(const o of [{config:{ingestUrl:''}},{config:null},{config:{ingestUrl:'http://plain.example'}},{webdriver:true},{host:'localhost'},{host:'localhost',search:'?playtestIngest=https://evil.example/x'}]){
    const w=world();
    assert.equal(page(w,o).log,null);assert.equal(w.session.size()+w.local.size(),0);
  }
  assert.ok(page(world(),{host:'localhost',search:'?playtestIngest=http://127.0.0.1:8787/ingest'}).log);
  const w=world(),p=page(w,{search:'?playtestIngest=http://127.0.0.1:1/x'});p.win.fire('pagehide');
  assert.equal(w.beacons[0].url,'https://worker.example/ingest?k=k1','the live site ignores the override');
});

test('testersOnly logs a tester link through every page, and nobody else',()=>{
  const config={...CONFIG,testersOnly:true},w=world();
  for(const search of ['','?tester=','?seed=x'])assert.equal(page(w,{config,search}).log,null);
  assert.equal(w.session.size()+w.local.size(),0,'nothing is stored for other visitors');
  assert.ok(page(w,{config,search:'?tester=magnus'}).log);
  assert.equal(page(w,{config,name:'raid',search:'?seed=x'}).log.snapshot().meta.testerTag,'magnus');
  w.clock+=31*60*1000;assert.equal(page(w,{config}).log,null,'the session has expired');
});

test('one session follows the player from base to raid and back; raid metrics add up',async()=>{
  const w=world(),base=page(w,{search:'?tester=Magnus'});
  w.clock+=4000;base.win.fire('pointerdown');w.clock+=1000;base.win.fire('pointerdown');base.win.fire('pagehide');
  w.clock+=1000;
  const raid=page(w,{name:'raid',search:'?seed=abc'});w.clock+=6000;
  raid.log.raidStart({seed:'abc',mode:'depth',start:'voluntary'},stats({durationMs:61234.4,kills:3,damageTaken:41.6,maxStallMs:12000}));
  raid.log.raidEvent({type:'first_move'});raid.log.raidEvent({type:'first_shot'});raid.log.raidEvent({type:'first_hit'});
  raid.log.raidEvent({type:'loot_collected',item:'scrap',rarity:'common'});raid.log.raidEvent({type:'door_passed',zone:1});
  raid.log.raidEvent({type:'stall_detected',ms:12000});
  raid.log.raidEnd('death','Sentry projectile');await settle();
  const s=w.fetches[0].body,m=s.bossFightMetrics;
  assert.equal(w.fetches[0].init.keepalive,true);assert.equal(w.fetches[0].init.headers['Content-Type'],'text/plain');
  assert.equal(s.meta.sessionId,w.beacons[0].body.meta.sessionId);assert.ok(s.rev>w.beacons[0].body.rev);
  assert.deepEqual({...s.meta,sessionId:0},{buildVersion:'9.9.9',sessionId:0,testerTag:'Magnus',seed:'abc',viewport:{w:844,h:390,dpr:3},isTouch:true,userAgentShort:'Safari/iOS',startedAt:new Date(1_800_000_000_000).toISOString()});
  assert.equal(m.msToFirstInput,4000);assert.equal(m.msToRaid1Start,12000);
  assert.deepEqual(m.understoodGoalSignals,{moved:true,engagedCombat:true,looted:true,progressedObjective:true,extracted:false});
  assert.deepEqual(m.raidOutcomes,[{raidIndex:1,mode:'depth',start:'voluntary',durationMs:61234,outcome:'death',causeOfDeath:'Sentry projectile',kills:3,lootCount:1,damageTaken:42,maxStallMs:12000,perf:null,combat:null}]);
  assert.deepEqual(s.timeline.map(e=>e.type),['page_load','page_load','raid_start','first_move','first_combat','loot_pickup','objective_progress','stall_detected','death']);
  assert.equal(m.startedRaid2,false);
  const back=page(w);back.win.fire('pagehide');
  const again=page(w,{name:'raid'});again.log.raidStart({seed:'d',mode:'depth',start:'voluntary'},stats());again.log.raidEnd('extract');await settle();
  const last=w.fetches.at(-1).body;
  assert.equal(last.meta.sessionId,s.meta.sessionId);assert.equal(last.bossFightMetrics.startedRaid2,true);assert.equal(last.bossFightMetrics.raidsStarted,2);
  assert.ok(last.timeline.some(e=>e.type==='raid_2_start'));assert.equal(last.bossFightMetrics.msToRaid1Start,12000,'only raid 1 sets it');
});

test('auto-retry and a reload are not a chosen raid 2; an unfinished raid is an abort',()=>{
  const w=world(),p=page(w,{name:'raid'});
  p.log.raidStart({mode:'depth',start:'voluntary'},stats());p.log.raidEnd('death','x');
  p.log.raidStart({mode:'depth',start:'auto_retry'},stats({kills:2}));
  assert.equal(p.log.snapshot().bossFightMetrics.startedRaid2,false);
  p.doc.visibilityState='hidden';p.doc.fire('visibilitychange');
  assert.equal(w.beacons[0].type,'text/plain');
  assert.equal(w.beacons[0].body.bossFightMetrics.raidOutcomes[1].outcome,'abort');assert.equal(w.beacons[0].body.bossFightMetrics.raidOutcomes[1].kills,2);
  p.log.raidEnd('extract');
  assert.deepEqual(p.log.snapshot().bossFightMetrics.raidOutcomes.map(r=>r.outcome),['death','extract'],'the player came back and finished');
  const w2=world(),q=page(w2,{name:'raid'});q.log.raidStart({start:'voluntary'},stats());q.win.fire('pagehide');
  const r=page(w2,{name:'raid'});r.log.raidStart({start:'voluntary'},stats());
  assert.equal(r.log.snapshot().bossFightMetrics.startedRaid2,false);assert.equal(r.log.snapshot().bossFightMetrics.raidsStarted,2);
});

test('timeline is capped at 200 and keeps the milestones',()=>{
  const {log}=page(world());log.raidStart({start:'voluntary'},stats());
  for(let i=0;i<500;i++)log.raidEvent({type:'loot_collected',item:'scrap'});
  assert.equal(log.snapshot().timeline.length,lib.MAX_EVENTS);
  log.raidEnd('death','late');
  const s=log.snapshot();assert.equal(s.timeline.length,200);assert.equal(s.timeline.at(-1).type,'death');assert.equal(s.bossFightMetrics.raidOutcomes[0].lootCount,500);
  for(let i=0;i<50;i++)log.error(new Error('boom https://x.y/z?tester=anna#q '+'a'.repeat(900)));
  const errors=log.snapshot().timeline.filter(e=>e.type==='js_error');
  assert.equal(errors.length,20);
  const one=page(world()).log,same=new Error('once');one.error(same);one.error(same);assert.equal(one.snapshot().timeline.filter(e=>e.type==='js_error').length,1);
  assert.ok(errors[0].data.message.length<=200&&!errors[0].data.message.includes('anna'));
});

test('failed sends are queued (newest per session, max 5) and retried once on the next load',async()=>{
  const w=world();w.status=0;
  for(let i=0;i<7;i++){w.clock+=3600_000;const p=page(w);p.log.raidStart({start:'voluntary'},stats());p.log.raidEnd('death');await settle();p.log.raidEnd('death');}
  const queue=()=>JSON.parse(w.local.getItem(lib.QUEUE_KEY));
  assert.equal(queue().length,5);
  w.status=200;w.fetches.length=0;w.clock+=3600_000;const p=page(w);p.timers.forEach(f=>f());await settle();
  assert.equal(w.fetches.length,5);assert.equal(queue().length,0);
  w.offline=true;p.log.ui('x');p.win.fire('pagehide');assert.equal(queue().length,1);assert.equal(w.beacons.length,0);
  const before=w.fetches.length;w.offline=false;w.status=503;page(w).timers.forEach(f=>f());await settle();
  assert.equal(w.fetches.length,before+1);assert.equal(queue().length,1,'kept for the next load');
});

test('hidden followed by pagehide sends once; a broken browser API never throws',()=>{
  const w=world(),p=page(w);p.doc.visibilityState='hidden';p.doc.fire('visibilitychange');p.win.fire('pagehide');assert.equal(w.beacons.length,1);
  const q=page(world());q.win.navigator.sendBeacon=()=>{throw new Error('no');};q.win.fetch=()=>{throw new Error('no');};
  q.log.raidStart(undefined);q.log.raidEvent(null);q.log.raidStart({},()=>{throw new Error('stats');});q.log.raidEnd('death');q.log.ui('x');q.win.fire('pagehide');
});

test('run log listener: stalls and late events are heard, the stored record is unchanged',()=>{
  const heard=[],log=createRunLog({v:'1'}),plain=createRunLog({v:'1'});log._onEvent=e=>heard.push(e);
  for(const l of [log,plain]){recordFirst(l,'first_move',500);noteActivity(l,1000);noteActivity(l,13000);for(let i=0;i<250;i++)recordLootCollected(l,'scrap','common',1,14000);}
  assert.equal(heard.filter(e=>e.type==='stall_detected')[0].ms,12000);assert.equal(heard.length,252);
  assert.equal(longestIdleMs(log,14000),12000);assert.equal(longestIdleMs(log,40000),27000);
  const a=storage(),b=storage();saveRunLog(finishRunLog(log,{outcome:'died',durationMs:15000}),a);saveRunLog(finishRunLog(plain,{outcome:'died',durationMs:15000}),b);
  assert.deepEqual(loadRunLogs(a),loadRunLogs(b));assert.ok(!Object.keys(loadRunLogs(a)[0]).some(k=>k.startsWith('_')));
});

test('scorecard lists players by IP and tag, and accepts sessions without an address',()=>{
  const s=(id,client,testerTag=null,startedAt='2026-12-22T10:00:00Z')=>({meta:{sessionId:id,testerTag,startedAt,userAgentShort:'Safari/iOS'},bossFightMetrics:{raidOutcomes:[{}]},timeline:[],...(client?{client}:{})});
  const home={ip:'203.0.113.7',city:'Malmö',region:null,country:'SE'};
  const c=scorecard([s('a',home),s('b',home,null,'2026-12-23T10:00:00Z'),s('c',home,'magnus'),s('d')]),out=format(c);
  assert.deepEqual(c.players.map(p=>[p.ip,p.tag,p.sessions]),[['203.0.113.7',null,2],['203.0.113.7','magnus',1],[null,null,1]]);
  assert.ok(out.includes('203.0.113.7 | Malmö, SE | Safari/iOS | 2 session(s) | 2 raid(s) | last 2026-12-23T10:00:00Z'));
  assert.ok(out.includes('no IP | place unknown'));
});

test('perf and combat: frames, shots and health add up, survive the Worker and reach the scorecard',()=>{
  const st=createPlaytestStats(),foes=[{x:3,z:4,health:1},{x:1,z:0,health:0},{x:1,z:0,health:1,active:false}];
  assert.equal(perfSummary(st),null);
  for(let i=0;i<99;i++)noteFrame(st,16,80);noteFrame(st,120,18);noteFrame(st,5000,90);noteFrame(st,0,90);
  noteShot(st,'tap',true,{x:0,z:0},foes);noteShot(st,'aimed',false,{x:0,z:0},[]);
  const perf=perfSummary(st,{quality:'high'}),combat=combatSummary(st,{aimMode:'classic',weapon:'carbine',hits:3,dashes:2,healed:40.4,health:52,maxHealth:100});
  assert.deepEqual(perf,{fpsAvg:58.7,p95FrameMs:17,p99FrameMs:17,worstFrameMs:120,hitches:1,frames:100,quality:'high',autoDowngraded:false});
  assert.deepEqual(combat,{aimMode:'classic',weapon:'carbine',shots:2,hits:3,tapShots:1,aimedShots:1,autoShots:0,movingShots:1,avgEnemyDistM:5,dashes:2,bitDistracts:0,toolsUsed:0,medkits:0,healed:40,minHealth:18,endHealth:52,maxHealth:100});
  const {log}=page(world());log.raidStart({start:'voluntary'},stats({perf,combat}));
  const saved=parseSession(JSON.stringify(log.snapshot())).session;
  assert.deepEqual(saved.bossFightMetrics.raidOutcomes[0].perf,perf);assert.deepEqual(saved.bossFightMetrics.raidOutcomes[0].combat,combat);
  const out=format(scorecard([saved]));assert.ok(out.includes('58.7 FPS')&&out.includes('tap 50% (1/2)')&&out.includes('Median lowest health: 18'));
});

test('scorecard: newest snapshot per session, medians and shares',()=>{
  const repo=fs.mkdtempSync(path.join(os.tmpdir(),'playtests-'));
  try{
    const put=(file,id,rev,m,timeline=[])=>{const f=path.join(repo,'sessions/2026-12-22',file);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify({rev,meta:{sessionId:id},bossFightMetrics:{understoodGoalSignals:{},raidOutcomes:[],...m},timeline}));};
    put('aaaaaaaa.json','aaaaaaaa',1,{msToRaid1Start:99000});
    put('aaaaaaaa-17.json','aaaaaaaa',2,{msToRaid1Start:20000,startedRaid2:true,understoodGoalSignals:{moved:true},raidOutcomes:[{raidIndex:1,outcome:'death',causeOfDeath:'Turret\u001b[31m',maxStallMs:15000}]},[{type:'js_error',data:{message:'boom'}}]);
    put('bbbbbbbb.json','bbbbbbbb',1,{msToRaid1Start:40000});put('cccccccc.json','cccccccc',1,{msToRaid1Start:null});
    fs.writeFileSync(path.join(repo,'sessions/bad.json'),'{');
    const {sessions,skipped}=loadSessions(repo),c=scorecard(sessions),out=format(c);
    assert.equal(skipped.length,1);assert.equal(c.total,3);assert.equal(c.reachedRaid,2);assert.equal(c.medianMsToRaid1Start,30000);assert.equal(c.under30s,1);assert.equal(c.startedRaid2,1);
    assert.ok(out.includes('50% (1/2)')&&out.includes('1x boom')&&!out.includes('\u001b'));
    assert.ok(format(scorecard([])).includes('no data'));
  }finally{fs.rmSync(repo,{recursive:true,force:true});}
});
