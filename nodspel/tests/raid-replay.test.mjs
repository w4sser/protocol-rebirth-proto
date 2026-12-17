// Raid recording format (docs/determinism.md, PR 2): frames/actions/hashes round-trip exactly, quantization,
// storage of the last 5 recordings with quota fallback, and the state hash.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecorder,createReplayer,stateHash,saveRecording,loadRecording,listRecordings,qStick,qAim,KEEP,STORE_KEY} from '../raid-replay.js';
import {createRound} from '../round.js';

function memStore(limit=Infinity){const m=new Map();return {m,getItem:k=>m.has(k)?m.get(k):null,setItem(k,v){const size=[...m.entries()].reduce((a,[kk,vv])=>a+(kk===k?0:vv.length),0)+String(v).length;if(size>limit)throw new Error('QuotaExceededError');m.set(k,String(v));},removeItem:k=>m.delete(k)};}

test('frames, actions and hashes round-trip exactly',()=>{
  const r=createRecorder({version:'t',seed:'s',search:'?seed=s',startWall:1000});
  const frames=[[1000,'p',0,0,0,-1],[1016,'p',0,0,0,-1],[1033,'r',.5,-.25,.7071,.7071],[1049,'r',.5,-.25,.7071,.7071],[1066,'h',.5,-.25,.7071,.7071],[1100,'r',0,0,-1,0],[1100,'t',0,0,-1,0],[1120,'u',1,0,-1,0]];
  r.action('fire',true,{clock:999,aimX:0,aimZ:-1,walkX:0,walkZ:1,facing:3,mouseKnown:false,pause:1});
  for(const [i,[c,m,sx,sy,ax,az]] of frames.entries()){
    r.beginFrame(c,m);r.stick(sx,sy);r.aim(ax,az);
    if(i===2)r.action('dash',{x:1,y:0},{clock:c+5,aimX:ax,aimZ:az,walkX:1,walkZ:0,facing:0,mouseKnown:true,pause:0});
    if(i===3)r.hash('abc');
  }
  const rec=JSON.parse(JSON.stringify(r.finish('extract')));
  assert.equal(rec.frames.length,frames.length);
  const p=createReplayer(rec);
  assert.deepEqual(p.actionsBefore().map(a=>a[1]),['fire']);
  for(const [i,[c,m,sx,sy,ax,az]] of frames.entries()){
    const f=p.next();
    assert.deepEqual(f,{clock:c,mode:m,sx:qStick(sx),sy:qStick(sy),ax:qAim(ax),az:qAim(az)},`frame ${i}`);
    if(i===3)assert.equal(p.expectedHash(),'abc');else assert.equal(p.expectedHash(),undefined);
    const next=p.actionsBefore();
    if(i===2)assert.deepEqual(next.map(a=>[a[1],a[3],a[10]]),[['dash',{x:1,y:0},0]]);else assert.equal(next.length,0);
  }
  assert.equal(p.next(),null);assert.ok(p.done);
  assert.ok(rec.frames[1].length<=2,'an unchanged frame is just its clock delta');
});
test('unknown replay versions are refused',()=>{assert.throws(()=>createReplayer({v:99,frames:[],actions:[],hashes:[]}));});
test('keeps the last 5 recordings and drops the oldest on a full store',()=>{
  const st=memStore();
  for(let i=0;i<7;i++){const r=createRecorder({version:'t',seed:`s${i}`,search:'',startWall:i});r.beginFrame(i,'r');saveRecording(st,r.finish('death'));}
  const list=listRecordings(st);
  assert.equal(list.length,KEEP);assert.equal(list[0].seed,'s6');
  assert.equal([...st.m.keys()].filter(k=>k.startsWith(`${STORE_KEY}.`)).length,KEEP);
  assert.equal(loadRecording(st,'last').seed,'s6');
  const tight=memStore(1200),big=n=>{const r=createRecorder({version:'t',seed:`b${n}`,search:'',startWall:n});for(let i=0;i<60;i++){r.beginFrame(i*16,'r');r.stick(i/60,0);}return r.finish('extract');};
  assert.ok(saveRecording(tight,big(1)));assert.ok(saveRecording(tight,big(2)),'older recording dropped to make room');
  assert.deepEqual(listRecordings(tight).map(m=>m.seed),['b2']);
  assert.equal(saveRecording(memStore(10),big(3)),null,'gives up quietly when even one does not fit');
});
test('state hash changes with player, enemies, loot and bag',()=>{
  const round=createRound('hash',0),pos={x:1,z:2},h=stateHash(round,pos);
  assert.equal(stateHash(round,{x:1,z:2}),h);
  assert.notEqual(stateHash(round,{x:1.01,z:2}),h);
  const e=round.level.enemies[0];e.health--;assert.notEqual(stateHash(round,pos),h);e.health++;
  round.level.lootBoxes[0].collected=true;assert.notEqual(stateHash(round,pos),h);
});
