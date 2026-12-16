// Raid recording and replay (docs/determinism.md, PR 2). Pure data: no DOM, no three.
//
// The single-player simulation is a pure function of the launch (URL + the localStorage values it read), the
// seed, and per frame: the game clock, the frame mode (run / hitstop / paused / held), the move stick and the
// aim. Discrete actions (fire, dash, heal, tool, BIT distract) arrive between frames; they are recorded with
// their clock and the aim/facing they used, and replayed at the same point. Recording those values exactly is
// what makes a replay reproduce the raid: no fixed timestep is needed (see the doc for why).
//
// Wire format (v1): {v, version, seed, search, startWall, storage, frames, actions, hashes, partial, outcome}
//   frames: one string per frame, fields separated by ':' and omitted when unchanged since the previous frame:
//           "<dClock>[:<mode>[:<sx>:<sy>[:<ax>:<az>]]]" -- dClock in ms; mode r(un) h(itstop) p(aused)
//           t/u (held by a card, running/frozen); stick x1000; aim x10000.
//   actions: [frame, kind, clock, args, aimX, aimZ, walkX, walkZ, facing, mouseKnown, pause(0 none|1 paused|2 hitstop)]
//   hashes:  [frame, hash] every HASH_EVERY frames while the simulation runs.
export const REPLAY_VERSION=1;
export const HASH_EVERY=60;
export const STORE_KEY='pr.replays';
export const KEEP=5;
const MODES=new Set(['r','h','p','t','u']);
// Quantization applied to the live values too, so the recording holds exactly what the simulation consumed.
export const qStick=v=>Math.round(v*1000)/1000;
export const qAim=v=>Math.round(v*10000)/10000;

export function createRecorder({version,seed,search,startWall,storage={}}){
  const rec={v:REPLAY_VERSION,version,seed,search,startWall,storage,frames:[],actions:[],hashes:[],partial:[],outcome:null};
  // Two reused frame records (no per-frame allocation besides the frame's own string).
  let prev={clock:startWall,mode:'r',sx:0,sy:0,ax:0,az:-10000},spare={clock:0,mode:'r',sx:0,sy:0,ax:0,az:0},open=null;
  return {
    rec,
    get frameIndex(){return rec.frames.length;},
    // Called once per frame, before the simulation reads the clock.
    beginFrame(clock,mode){if(open)this.endFrame();open=spare;open.clock=clock;open.mode=mode;open.sx=prev.sx;open.sy=prev.sy;open.ax=prev.ax;open.az=prev.az;},
    stick(sx,sy){if(open){open.sx=Math.round(sx*1000);open.sy=Math.round(sy*1000);}},
    aim(x,z){if(open){open.ax=Math.round(x*10000);open.az=Math.round(z*10000);}},
    endFrame(){
      if(!open)return;const f=open;open=null;
      const aimChanged=f.ax!==prev.ax||f.az!==prev.az,stickChanged=aimChanged||f.sx!==prev.sx||f.sy!==prev.sy;
      let text=String(f.clock-prev.clock);
      if(f.mode!==prev.mode||stickChanged)text+=':'+f.mode;
      if(stickChanged)text+=':'+f.sx+':'+f.sy;
      if(aimChanged)text+=':'+f.ax+':'+f.az;
      rec.frames.push(text);spare=prev;prev=f;
    },
    action(kind,args,ctx){rec.actions.push([rec.frames.length+(open?1:0),kind,ctx.clock,args??null,ctx.aimX,ctx.aimZ,ctx.walkX,ctx.walkZ,ctx.facing,ctx.mouseKnown?1:0,ctx.pause??0]);},
    hash(h){rec.hashes.push([rec.frames.length+(open?1:0),h]);},
    unsupported(kind){if(!rec.partial.includes(kind))rec.partial.push(kind);},
    finish(outcome){this.endFrame();rec.outcome=outcome;return rec;},
  };
}

// Decodes frames lazily; actions are grouped by the frame they precede.
export function createReplayer(rec){
  if(rec?.v!==REPLAY_VERSION)throw new Error(`replay format v${rec?.v} is not supported (v${REPLAY_VERSION})`);
  let i=0,cur={clock:rec.startWall,mode:'r',sx:0,sy:0,ax:0,az:-10000};
  const byFrame=new Map();for(const a of rec.actions){const list=byFrame.get(a[0])??[];list.push(a);byFrame.set(a[0],list);}
  const expected=new Map(rec.hashes.map(([f,h])=>[f,h]));
  return {
    rec,
    get frameIndex(){return i;},
    get done(){return i>=rec.frames.length;},
    // Actions recorded between the previous frame and the next one (apply before next()).
    actionsBefore(){return byFrame.get(i)??[];},
    next(){
      if(i>=rec.frames.length)return null;
      const p=rec.frames[i++].split(':');
      const f={...cur,clock:cur.clock+Number(p[0])};
      if(p.length>1){if(!MODES.has(p[1]))throw new Error(`bad frame ${i-1}`);f.mode=p[1];}
      if(p.length>2){f.sx=Number(p[2]);f.sy=Number(p[3]);}
      if(p.length>4){f.ax=Number(p[4]);f.az=Number(p[5]);}
      cur=f;
      return {clock:f.clock,mode:f.mode,sx:f.sx/1000,sy:f.sy/1000,ax:f.ax/10000,az:f.az/10000};
    },
    // Hash expected for the frame just returned by next() (keyed by frames consumed, as recorded).
    expectedHash(){return expected.get(i);},
  };
}

// Cheap state hash (FNV-1a over a few fixed-precision numbers): player, enemies, loot, bag, outcome.
export function stateHash(round,position){
  let h=2166136261;
  const n=v=>{const s=Number.isFinite(v)?v.toFixed(3):String(v);for(let k=0;k<s.length;k++)h=Math.imul(h^s.charCodeAt(k),16777619)>>>0;h=Math.imul(h^124,16777619)>>>0;};
  n(position.x);n(position.z);n(round.health);n(round.shield??0);n(round.over?1:0);n(round.rngState??0);
  for(const e of round.level.enemies){n(e.x);n(e.z);n(e.health);n(e.aggro?1:0);}
  for(const b of round.level.lootBoxes)n(b.collected?1:0);
  for(const [k,v] of Object.entries(round.bag))if(v)n(k.length*1000+v);
  return h.toString(16).padStart(8,'0');
}

// Last KEEP recordings in localStorage (newest first). Recordings are JSON; a quota error drops the oldest.
export function saveRecording(storage,rec,key=`r${rec.startWall}`){
  let list=[];try{list=JSON.parse(storage.getItem(STORE_KEY)||'[]');}catch{list=[];}
  const meta={key,seed:rec.seed,at:rec.startWall,frames:rec.frames.length,outcome:rec.outcome,partial:rec.partial,version:rec.version};
  list=[meta,...list.filter(m=>m.key!==key)];
  const dropped=list.slice(KEEP);list=list.slice(0,KEEP);
  for(const m of dropped)try{storage.removeItem(`${STORE_KEY}.${m.key}`);}catch{}
  const body=JSON.stringify(rec);
  for(;;){
    try{storage.setItem(`${STORE_KEY}.${key}`,body);storage.setItem(STORE_KEY,JSON.stringify(list));return key;}
    catch{
      const old=list.length>1?list.pop():null;if(!old){try{storage.removeItem(`${STORE_KEY}.${key}`);}catch{}return null;}
      try{storage.removeItem(`${STORE_KEY}.${old.key}`);}catch{}
    }
  }
}
export function listRecordings(storage){try{return JSON.parse(storage.getItem(STORE_KEY)||'[]');}catch{return [];}}
export function loadRecording(storage,key){
  const k=key==='last'?listRecordings(storage)[0]?.key:key;if(!k)return null;
  try{return JSON.parse(storage.getItem(`${STORE_KEY}.${k}`));}catch{return null;}
}
