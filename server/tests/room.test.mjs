// Co-op room protocol, driven without sockets (server/room.mjs) and once over a real WebSocket.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRooms} from '../room.mjs';
import {decode,encode,applyWorld,applyProjectiles,createServerClock} from '../../nodspel/net-sync.mjs';
import {createRaidSim,levelFingerprint,scaleEnemiesForSquad,TICK_MS} from '../../nodspel/raid-sim.mjs';

function client(hub){
  const inbox=[],conn={send:text=>inbox.push(decode(text)),room:null,player:null};
  return {conn,inbox,say:(m,now)=>hub.handle(conn,m,now),last:t=>inbox.filter(m=>m.t===t).at(-1),all:t=>inbox.filter(m=>m.t===t)};
}
function startedPair(){
  const hub=createRooms({version:'test'}),a=client(hub),b=client(hub);
  a.say({t:'create',name:'Robert',area:'bunker',v:'test'});
  const code=a.last('room').code;
  b.say({t:'join',code:code.toLowerCase(),name:'Graff',v:'test'});
  a.say({t:'start'});
  for(const c of [a,b])c.say({t:'loaded',fingerprint:c.last('start').fingerprint});
  return {hub,a,b,code,room:hub.rooms.get(code)};
}

test('create, join by code, lobby list and host-only start',()=>{
  const hub=createRooms({version:'test'}),a=client(hub),b=client(hub);
  a.say({t:'create',name:'Robert',area:'archipelago',v:'test'});
  const room=a.last('room');
  assert.match(room.code,/^[A-HJ-NP-Z]{4}$/);assert.equal(room.you,'p1');assert.equal(room.area,'archipelago');
  b.say({t:'join',code:room.code,name:'<b>Graff</b>!',v:'test'});
  assert.deepEqual(a.last('lobby').players.map(p=>p.name),['Robert','bGraffb']);
  b.say({t:'start'});
  assert.equal(a.last('start'),undefined,'only the host can start');
  a.say({t:'start'});
  assert.equal(a.last('start').you,'p1');assert.equal(b.last('start').you,'p2');
  assert.equal(a.last('start').seed,b.last('start').seed);
});
test('errors: unknown code, full squad, version mismatch, late join',()=>{
  const hub=createRooms({version:'test'}),host=client(hub);
  const stranger=client(hub);stranger.say({t:'join',code:'ZZZZ',name:'x',v:'test'});
  assert.match(stranger.last('error').message,/No squad/);
  const old=client(hub);old.say({t:'create',name:'x',v:'older'});assert.equal(old.last('error').fatal,true);
  host.say({t:'create',name:'h',v:'test'});const code=host.last('room').code;
  for(let i=0;i<3;i++)client(hub).say({t:'join',code,name:'m'+i,v:'test'});
  const fifth=client(hub);fifth.say({t:'join',code,name:'five',v:'test'});assert.match(fifth.last('error').message,/full/);
  host.say({t:'start'});
  const late=client(hub);late.say({t:'join',code,name:'late',v:'test'});assert.match(late.last('error').message,/already started/);
});
test('the raid waits until everyone has loaded, then ticks and sends snapshots',()=>{
  const {hub,a,b,room}=startedPair();
  assert.equal(room.state,'loading');
  hub.advance(TICK_MS*4);
  assert.equal(room.state,'running');assert.ok(a.last('go')&&b.last('go'));
  hub.advance(TICK_MS*4);hub.advance(TICK_MS*4);
  const snap=b.last('s');
  assert.ok(snap.tick>0);assert.equal(snap.pl.length,2);assert.equal(snap.you.x,snap.pl[1][1]);
  assert.equal(b.all('s')[0].you.own.health,100,'the first snapshot carries the whole own state');
});
test('input moves only the sender, and the server acknowledges the sequence number',()=>{
  const {hub,a,b,room}=startedPair();
  hub.advance(TICK_MS);
  const before=room.sim.players.map(p=>({...p.position}));
  let moved=0;
  for(const dir of [[1,0],[-1,0],[0,1],[0,-1]]){
    for(let i=1;i<=15;i++){b.say({t:'in',seq:room.players[1].seq+1,m:dir});hub.advance(TICK_MS);}
    moved=Math.max(moved,Math.hypot(room.sim.players[1].position.x-before[1].x,room.sim.players[1].position.z-before[1].z));
  }
  assert.ok(moved>.5,`p2 should have walked, moved ${moved}`);
  assert.ok(Math.hypot(room.sim.players[0].position.x-before[0].x,room.sim.players[0].position.z-before[0].z)<.3);
  hub.advance(TICK_MS*2);assert.equal(b.last('s').you.seq,room.players[1].seq);
  b.say({t:'in',seq:1,m:[9,9]});assert.notEqual(room.players[1].input.move.x,1,'stale and out-of-range input is ignored or clamped');
});
test('a client that applies every snapshot ends up with the server\'s world',()=>{
  const {hub,a,b,room}=startedPair(),start=a.last('start');
  const local=createRaidSim({seed:start.seed,area:start.area,players:start.players});
  assert.equal(levelFingerprint(local.round.level),start.fingerprint);
  const shots=[];let applied=0;
  for(let i=0;i<300;i++){
    const p=room.sim.players[0],e=room.sim.round.level.enemies.find(x=>x.health>0&&!x.sleeping);
    if(e){const d=Math.hypot(e.x-p.position.x,e.z-p.position.z)||1,dir=[(e.x-p.position.x)/d,(e.z-p.position.z)/d];a.say({t:'in',seq:i+1,m:d>4?dir:[0,0],a:dir,f:1});}
    hub.advance(TICK_MS);
    for(const snap of a.inbox.splice(0).filter(m=>m.t==='s')){applyWorld(local.round,snap.w);applyProjectiles(shots,snap.sh);applied++;}
  }
  while(room.sinceSnapshot){hub.advance(TICK_MS);for(const snap of a.inbox.splice(0).filter(m=>m.t==='s')){applyWorld(local.round,snap.w);applyProjectiles(shots,snap.sh);}}
  assert.ok(applied>100);
  const brief=list=>list.map(e=>[e.id,Math.round(e.x*100),Math.round(e.z*100),e.health,!!e.sleeping]);
  assert.deepEqual(brief(local.round.level.enemies),brief(room.sim.round.level.enemies));
  assert.deepEqual(local.round.level.lootBoxes.map(b=>!!b.collected),room.sim.round.level.lootBoxes.map(b=>!!b.collected));
  assert.equal(local.round.enemiesDefeated,room.sim.round.enemiesDefeated);
  assert.deepEqual(shots.map(s=>s.id),room.sim.players.flatMap(p=>p.weapon.projectiles.map(s=>`${p.id}:${s.id}`)));
});
test('a dropped player keeps their operator and gets the full world when they come back',()=>{
  const {hub,a,b,room}=startedPair(),token=b.last('room').token,code=room.code;
  for(let i=0;i<60;i++){a.say({t:'in',seq:i+1,m:[1,0],f:1,a:[1,0]});hub.advance(TICK_MS);}
  hub.close(b.conn);
  assert.equal(room.players[1].connected,false);assert.equal(room.sim.players.length,2);
  hub.advance(TICK_MS*4);
  const back=client(hub);back.say({t:'join',code,token,v:'test'});
  assert.equal(back.last('room').you,'p2');assert.equal(back.last('start').running,true);
  back.say({t:'loaded',fingerprint:back.last('start').fingerprint});
  hub.advance(TICK_MS*4);while(room.sinceSnapshot)hub.advance(TICK_MS);
  const snap=back.all('s').find(m=>m.full);assert.ok(snap,'the returning client gets a full snapshot');assert.equal(snap.you.own.health,room.sim.players[1].own.health);
  const local=createRaidSim({seed:back.last('start').seed,area:'bunker',players:back.last('start').players});
  for(const m of back.all('s').slice(back.all('s').indexOf(snap)))applyWorld(local.round,m.w);
  assert.deepEqual(local.round.level.enemies.map(e=>[e.id,e.health,Math.round(e.x*100)]),room.sim.round.level.enemies.map(e=>[e.id,e.health,Math.round(e.x*100)]));
});
test('quitting abandons the operator; the room closes after everyone is gone',()=>{
  const {hub,a,b,room,code}=startedPair();
  hub.advance(TICK_MS*2);
  a.say({t:'quit'});b.say({t:'quit'});hub.advance(TICK_MS*2);
  assert.equal(room.state,'over');assert.equal(b.last('s').over,'abandon');
  hub.close(a.conn,1000);hub.close(b.conn,1000);hub.advance(0,2000);
  assert.equal(hub.rooms.has(code),false);
});
test('wire encoding keeps Infinity, and the client clock never runs backwards',()=>{
  assert.deepEqual(decode(encode({a:Infinity,b:-Infinity,c:[1,null]})),{a:Infinity,b:-Infinity,c:[1,null]});
  const clock=createServerClock();clock.sync(1000,5000);assert.equal(clock.now(5100),1100);
  clock.sync(2000,6200);assert.equal(clock.now(6200),2200,'a slower packet does not move the clock');
  clock.sync(3000,6900);assert.ok(clock.now(6900)>=2200);assert.equal(clock.now(6900),3000);
  assert.equal(clock.now(6800),3000);
});
test('end to end over a real WebSocket',async()=>{
  const {WebSocketServer,WebSocket}=await import('ws');const {createServer}=await import('node:http');
  const hub=createRooms({version:'test'}),http=createServer(),wss=new WebSocketServer({server:http});
  wss.on('connection',socket=>{const conn={send:t=>socket.send(t),room:null,player:null};socket.on('message',d=>hub.handle(conn,decode(String(d))));socket.on('close',()=>hub.close(conn));});
  await new Promise(r=>http.listen(0,r));
  const ws=new WebSocket(`ws://127.0.0.1:${http.address().port}`),got=[];
  ws.on('message',d=>got.push(decode(String(d))));
  await new Promise(r=>ws.on('open',r));
  ws.send(encode({t:'create',name:'solo',v:'test'}));
  const wait=async t=>{for(let i=0;i<200;i++){const m=got.find(x=>x.t===t);if(m)return m;await new Promise(r=>setTimeout(r,5));}throw new Error('no '+t);};
  await wait('room');ws.send(encode({t:'start'}));
  const start=await wait('start');ws.send(encode({t:'loaded',fingerprint:start.fingerprint}));
  await new Promise(r=>setTimeout(r,20));hub.advance(TICK_MS*3);hub.advance(TICK_MS*3);
  assert.ok((await wait('s')).tick>0);
  ws.close();wss.close();http.close();
});
