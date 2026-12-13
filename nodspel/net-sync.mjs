// Co-op state sync shared by the server (diff) and the client (apply). docs/multiplayer-plan.md.
// Client and server both build the same level from the seed, so the wire only carries what has
// changed since the last snapshot: per-object patches keyed by id, plus whole new objects.
// No DOM, no Three.js: runs in Node and in the browser.

// JSON cannot carry Infinity (it becomes null), and the raid rules use it (ammo reserve, lures).
const INF='__INF__',NEG_INF='__-INF__';
export const encode=value=>JSON.stringify(value,(k,v)=>v===Infinity?INF:v===-Infinity?NEG_INF:v);
export const decode=text=>JSON.parse(text,(k,v)=>v===INF?Infinity:v===NEG_INF?-Infinity:v);

// Level lists whose objects change during a raid. Everything else in the level is static.
export const LEVEL_LISTS=Object.freeze(['enemies','lootBoxes','doors','nodes','barrels','shelves','spawners','hazards','junctions']);
// Shared round fields the client HUD and renderer read.
export const ROUND_FIELDS=Object.freeze(['enemiesDefeated','levelsCleared','nodesLit','nodeInteraction','keys','stakes','killsByType','lastDoor','waveSpawned','drumExplosion']);
// Depth state minus per-tick counters and object references the client derives itself.
const DEPTH_SKIP=new Set(['lastStepAt','zoneRemainingMs','lastClearCache','extracting']);
// Weapon fields a player needs for their own HUD (projectiles travel separately).
const WEAPON_SKIP=new Set(['projectiles','rule']);

const idOf=(item,index)=>item.id??`#${index}`;

// Returns the keys of `item` whose encoded value differs from `seen` (and updates `seen`), or null.
function diffObject(item,seen,skip){
  let patch=null;
  for(const key of Object.keys(item)){
    if(skip?.has(key))continue;
    const value=item[key];if(typeof value==='function')continue;
    const text=encode(value)??'null';
    if(seen[key]!==text){seen[key]=text;(patch??={})[key]=value===undefined?null:value;}
  }
  return patch;
}

// A tracker remembers what was last sent. baseline(sim) records the freshly generated raid (which
// every client also has); diff(sim) returns only what changed since the previous call.
export function createTracker(){
  const seen={lists:{},round:{},depth:{},exit:''};
  function scan(sim,record){
    const {round}=sim,level=round.level,out={};
    for(const name of LEVEL_LISTS){
      const list=level[name];if(!list?.length)continue;
      const cache=seen.lists[name]??=new Map();let patches=null;
      for(let i=0;i<list.length;i++){
        const item=list[i],id=idOf(item,i);let memo=cache.get(id);const fresh=!memo;
        if(fresh){memo={};cache.set(id,memo);}
        const patch=diffObject(item,memo);
        if(patch&&record)(patches??={})[id]=fresh?{...patch,$new:1}:patch;
      }
      if(patches)out[name]=patches;
    }
    const roundPatch=diffObject(Object.fromEntries(ROUND_FIELDS.map(k=>[k,round[k]??null])),seen.round);
    if(roundPatch&&record)out.round=roundPatch;
    if(round.depth){const depthPatch=diffObject(round.depth,seen.depth,DEPTH_SKIP);if(depthPatch&&record)out.depth=depthPatch;}
    const exit=encode(level.exit);if(exit!==seen.exit){seen.exit=exit;if(record)out.exit=level.exit;}
    return out;
  }
  return {baseline:sim=>{scan(sim,false);},diff:sim=>scan(sim,true)};
}

export function createFieldTracker(skip){const seen={};return item=>diffObject(item,seen,skip);}
export const weaponTracker=()=>createFieldTracker(WEAPON_SKIP);

// Client side: apply a world diff to the locally generated round. onNew(listName,item) is called for
// objects the server added mid-raid (enemy reinforcements, loot drops, clear caches).
export function applyWorld(round,world,onNew){
  const level=round.level;let solidsChanged=false;
  for(const name of LEVEL_LISTS){
    const patches=world[name];if(!patches)continue;
    const list=level[name]??=[];
    for(const id of Object.keys(patches)){
      const patch=patches[id];let item=null;
      for(let i=0;i<list.length;i++)if(idOf(list[i],i)===id){item=list[i];break;}
      if(item){delete patch.$new;Object.assign(item,patch);}
      else if(patch.$new){delete patch.$new;list.push(patch);onNew?.(name,patch);}
      if(name==='doors'||name==='shelves'||name==='nodes')solidsChanged=true;
    }
  }
  if(world.round)Object.assign(round,world.round);
  if(world.depth&&round.depth)Object.assign(round.depth,world.depth);
  if(world.exit)level.exit=world.exit;
  return solidsChanged;
}

// Projectiles are short-lived, so each snapshot carries the full list. Existing objects are updated
// in place (the renderer keeps references to them); returns the ones that are new this snapshot.
// keepWithin (metres): a projectile the client is already moving keeps its own position unless it has
// drifted further than this from the server's, so shots fly smoothly between snapshots.
export function applyProjectiles(list,incoming,keepWithin=0){
  const byId=new Map();for(const p of list)byId.set(p.id,p);
  const added=[];list.length=0;
  for(const next of incoming){
    const have=byId.get(next.id);
    if(!have){list.push(next);added.push(next);continue;}
    if(keepWithin>0&&Math.hypot(have.x-next.x,have.z-next.z)<=keepWithin){const x=have.x,z=have.z;Object.assign(have,next);have.x=x;have.z=z;}
    else Object.assign(have,next);
    list.push(have);
  }
  return added;
}

// Co-op clients run on the server's clock: an estimate of server time that never runs backwards
// and follows the lowest network delay seen so far.
export function createServerClock(){
  let offset=null,last=0;
  return {
    sync(serverNow,localNow){const candidate=localNow-serverNow;if(offset===null||candidate<offset)offset=candidate;},
    offset:()=>offset??0,
    now(localNow){const t=offset===null?0:localNow-offset;if(t>last)last=t;return last;},
  };
}
