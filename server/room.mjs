// One co-op raid room: lobby, loading gate, the authoritative raid sim and its snapshots.
// Transport-agnostic: players are given a send(text) function, so tests drive it without sockets.
import {createRaidSim,stepRaidSim,levelFingerprint,removePlayer,emptyInput,TICK_MS,PLAYER_KEYS} from '../nodspel/raid-sim.mjs';
import {createTracker,weaponTracker,createFieldTracker,encode} from '../nodspel/net-sync.mjs';

export const COOP=globalThis.DATA.raidCoop;
export const AREAS=Object.freeze(['bunker','archipelago']);
const LOAD_TIMEOUT_MS=45000;
// Own-player fields sent to that player only. Server-side helpers stay on the server.
const OWN_SKIP=new Set(['shooter','weaponState','backpackWeaponStates','backpackArmorStates','armorState','playerMoving','currentRoom']);
const OWN_FIELDS=PLAYER_KEYS.filter(k=>!OWN_SKIP.has(k));
// Sounds everyone hears; every other sim sound reaches only the player who caused it.
const WORLD_SOUNDS=new Set(['shoot','impact','hit','kill','explosion','mortar-launch']);
const cleanName=name=>String(name??'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,14)||'OP';
const num=v=>Number.isFinite(v)?v:0;
const vec=v=>Array.isArray(v)&&v.length===2?{x:Math.max(-1,Math.min(1,num(v[0]))),z:Math.max(-1,Math.min(1,num(v[1])))}:null;

let audioRoom=null;
// nodspel/audio.js forwards every sim sound here while a room is ticking.
globalThis.__raidAudioTap=(name,detail)=>{audioRoom?.onAudio(name,detail);};

export class Room{
  constructor(code,{area='bunker',version,now=Date.now(),random=Math.random}={}){
    this.code=code;this.area=AREAS.includes(area)?area:'bunker';this.version=version;this.random=random;
    this.state='lobby';this.players=[];this.sim=null;this.createdAt=now;this.emptySince=null;this.loadDeadline=0;
    this.pending=[];this.tracker=null;this.sinceSnapshot=0;this.acc=0;
  }
  get host(){return this.players.find(p=>p.connected)?.id??null;}
  lobbyMessage(){return {t:'lobby',code:this.code,area:this.area,state:this.state,host:this.host,players:this.players.map(p=>({id:p.id,name:p.name,connected:p.connected,color:COOP.playerColors[p.index]}))};}
  broadcast(message){const text=typeof message==='string'?message:encode(message);for(const p of this.players)if(p.connected)p.send(text);}

  join(name,send){
    if(this.state!=='lobby')return {error:'This raid has already started.'};
    if(this.players.length>=COOP.maxPlayers)return {error:'This squad is full.'};
    const index=this.players.length,token=Array.from({length:4},()=>Math.floor(this.random()*0xffffffff).toString(16).padStart(8,'0')).join('');
    const player={id:`p${index+1}`,index,token,name:cleanName(name),send,connected:true,loaded:false,input:emptyInput(),seq:0,ownTracker:null,weaponTracker:null};
    this.players.push(player);this.emptySince=null;
    this.broadcast(this.lobbyMessage());
    return {player};
  }
  // A page reload or a dropped connection comes back with its token and takes over the same operator.
  rejoin(token,send){
    const player=this.players.find(p=>p.token===token);if(!player)return {error:'Could not rejoin this squad.'};
    player.send=send;player.connected=true;player.resync=true;this.emptySince=null;
    if(this.state==='lobby')this.broadcast(this.lobbyMessage());
    return {player};
  }
  leave(player,now=Date.now()){
    player.connected=false;player.input=emptyInput();
    if(this.state==='lobby'){this.players=this.players.filter(p=>p!==player);this.players.forEach((p,i)=>{p.index=i;p.id=`p${i+1}`;});this.broadcast(this.lobbyMessage());}
    if(!this.players.some(p=>p.connected))this.emptySince=now;
  }
  // Explicit "leave raid": the operator abandons and loses what they carry.
  quit(player){if(this.sim)removePlayer(this.sim,player.id);}

  start(player,now=Date.now()){
    if(this.state!=='lobby'||player.id!==this.host)return false;
    const seed=`coop-${this.code}-${Math.floor(this.random()*0xffffffff).toString(16)}`;
    this.sim=createRaidSim({seed,area:this.area,players:this.players.map(p=>({id:p.id,name:p.name}))});
    this.tracker=createTracker();this.tracker.baseline(this.sim);
    for(const p of this.players){p.loaded=false;p.ownTracker=createFieldTracker();p.weaponTracker=weaponTracker();}
    this.state='loading';this.loadDeadline=now+LOAD_TIMEOUT_MS;
    this.fingerprint=levelFingerprint(this.sim.round.level);
    for(const p of this.players)if(p.connected)p.send(encode(this.startInfo(p)));
    return true;
  }
  startInfo(player){
    const sim=this.sim;
    return {t:'start',seed:sim.seed,area:this.area,you:player.id,players:this.players.map(p=>({id:p.id,name:p.name,color:COOP.playerColors[p.index]})),fingerprint:this.fingerprint,running:this.state==='running'};
  }
  loaded(player,fingerprint){
    if(!this.sim)return;
    if(fingerprint&&fingerprint!==this.startInfo(player).fingerprint){player.send(encode({t:'error',fatal:true,message:'Your game version does not match the squad. Reload and try again.'}));return;}
    player.loaded=true;
    // A client that (re)loads the page has a freshly generated level: it needs every change so far.
    if(this.state==='running')player.resync=true;
  }
  input(player,message){
    if(message.seq<=player.seq)return;player.seq=message.seq;
    const input=player.input,move=vec(message.m),aim=vec(message.a);
    if(move)input.move=move;if(aim)input.aim=aim;
    if(message.f)input.fire=true;if(message.tap)input.tap=true;if(message.d)input.dash=true;if(message.h)input.heal=true;
  }
  onAudio(name,detail){
    const actor=this.sim?.actor??null;
    this.pending.push({type:'audio',name,detail,...(actor&&!WORLD_SOUNDS.has(name)?{only:actor}:{})});
  }

  // Called by the server loop with real elapsed milliseconds.
  advance(elapsedMs,now=Date.now()){
    if(this.state==='loading'&&(this.players.every(p=>p.loaded||!p.connected)||now>=this.loadDeadline)){
      this.state='running';this.broadcast({t:'go'});this.acc=0;
    }
    if(this.state!=='running')return;
    this.acc=Math.min(this.acc+elapsedMs,TICK_MS*5);
    while(this.acc>=TICK_MS){this.acc-=TICK_MS;this.tick();}
  }
  tick(){
    const sim=this.sim;
    audioRoom=this;
    try{stepRaidSim(sim,this.players.map(p=>p.input));}finally{audioRoom=null;}
    for(const p of this.players){const i=p.input;i.fire=i.tap=i.dash=i.heal=false;if(!p.connected)i.move={x:0,z:0};}
    for(const e of sim.events)this.pending.push({...e});
    if(++this.sinceSnapshot>=COOP.snapshotEveryTicks||sim.round.over){this.sinceSnapshot=0;this.snapshot();}
    if(sim.round.over)this.state='over';
  }
  snapshot(){
    const sim=this.sim,events=this.pending;this.pending=[];
    const world=this.tracker.diff(sim);
    const shared={t:'s',tick:sim.tick,now:sim.now,w:world,
      pl:sim.players.map(p=>[p.id,p.position.x,p.position.z,p.aim.x,p.aim.z,p.moving?1:0,p.dash.remaining>0?1:0,p.own.over?p.own.reason:0,p.own.health,p.extracting?1:0]),
      ep:sim.combat.projectiles.filter(b=>!b.sleeping).map(b=>({id:b.id,x:b.x,z:b.z,dx:b.dx,dz:b.dz,releaseAt:b.releaseAt})),
      sh:sim.players.flatMap(p=>p.weapon.projectiles.map(b=>({id:`${p.id}:${b.id}`,x:b.x,z:b.z,dx:b.dx,dz:b.dz,owner:p.id}))),
      bl:sim.combat.blasts.map(b=>({id:b.id,x:b.x,z:b.z,radius:b.radius,at:b.at,detonateAt:b.detonateAt})),
      bo:sim.combat.booms??[],over:sim.round.over?sim.round.reason:0};
    let fullWorld=null;
    for(const p of this.players){
      let full=false;
      if(!p.connected||!p.loaded)continue;
      const sp=sim.players[p.index];
      if(p.resync){
        // Everything that differs from a freshly generated level, plus this player's whole state.
        p.resync=false;full=true;p.ownTracker=createFieldTracker();p.weaponTracker=weaponTracker();
        if(!fullWorld){const t=createTracker();t.baseline(createRaidSim({seed:sim.seed,area:sim.area,players:sim.players.map(q=>({id:q.id,name:q.name}))}));fullWorld=t.diff(sim);}
      }
      const own=Object.fromEntries(OWN_FIELDS.map(k=>[k,sp.own[k]]));
      const you={seq:p.seq,x:sp.position.x,z:sp.position.z,dash:sp.dash,own:p.ownTracker(own)??undefined,weapon:p.weaponTracker(sp.weapon)??undefined};
      const ev=events.filter(e=>!e.only||e.only===p.id);
      p.send(encode(full?{...shared,w:fullWorld,you,ev,full:1}:{...shared,you,ev}));
    }
  }
  // True when the room can be dropped by the server.
  expired(now=Date.now()){
    if(this.emptySince!=null&&now-this.emptySince>=COOP.emptyRoomMs)return true;
    if(this.state==='lobby'&&now-this.createdAt>=COOP.lobbyIdleMs&&!this.players.some(p=>p.connected))return true;
    return this.state==='over'&&this.emptySince!=null;
  }
}

// Room codes: 4 letters without look-alikes, easy to read out loud and type on a phone.
const LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ';
export function createRooms({version,random=Math.random}={}){
  const rooms=new Map();
  const newCode=()=>{for(;;){let c='';for(let i=0;i<4;i++)c+=LETTERS[Math.floor(random()*LETTERS.length)];if(!rooms.has(c))return c;}};
  // Handles one decoded client message. `conn` is per connection: {send, room, player}.
  function handle(conn,message,now=Date.now()){
    const reply=m=>conn.send(encode(m));
    if(!message||typeof message.t!=='string')return;
    if(message.t==='create'||message.t==='join'){
      if(conn.room)return;
      if(version&&message.v!==version)return reply({t:'error',fatal:true,message:'Your game is a different version than the co-op server. Reload the page.'});
      let room;
      if(message.t==='create'){room=new Room(newCode(),{area:message.area,version,now,random});rooms.set(room.code,room);}
      else{room=rooms.get(String(message.code??'').toUpperCase().trim());if(!room)return reply({t:'error',message:'No squad with that code.'});}
      const result=message.token?room.rejoin(message.token,conn.send):room.join(message.name,conn.send);
      if(result.error)return reply({t:'error',message:result.error});
      conn.room=room;conn.player=result.player;
      reply({t:'room',code:room.code,you:result.player.id,token:result.player.token,area:room.area});
      reply(room.lobbyMessage());
      if(room.sim)reply(room.startInfo(result.player));
      return;
    }
    const {room,player}=conn;if(!room||!player)return;
    if(message.t==='start')room.start(player,now);
    else if(message.t==='loaded'){room.loaded(player,message.fingerprint);if(room.state==='running')reply({t:'go'});}
    else if(message.t==='in')room.input(player,message);
    else if(message.t==='quit')room.quit(player);
    else if(message.t==='ping')reply({t:'pong',at:message.at});
  }
  function close(conn,now=Date.now()){if(conn.room&&conn.player&&conn.player.send===conn.send)conn.room.leave(conn.player,now);conn.room=null;conn.player=null;}
  function advance(elapsedMs,now=Date.now()){
    for(const [code,room] of rooms){room.advance(elapsedMs,now);if(room.expired(now))rooms.delete(code);}
  }
  return {rooms,handle,close,advance};
}
