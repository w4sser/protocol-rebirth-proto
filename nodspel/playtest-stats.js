// Performance and combat numbers for the automatic playtest log (docs/playtest-log.md). Pure and DOM-free.
// noteFrame runs every frame: it only adds to numbers and a fixed histogram, and allocates nothing.
const BUCKETS=201;            // 1 ms per bucket; the last one holds everything slower
const AWAY_MS=1000;           // a longer gap is a hidden tab or a phone call, not a slow frame
const HITCH_MS=50;            // under 20 FPS for one frame: visible as a stutter

export function createPlaytestStats(){
  return {frames:0,frameMs:0,worstMs:0,hitches:0,hist:new Uint32Array(BUCKETS),
    tap:0,aimed:0,auto:0,moving:0,shotDistM:0,shotsWithTarget:0,bitDistracts:0,tools:0,minHealth:Infinity};
}
export function noteFrame(s,ms,health){
  if(health<s.minHealth)s.minHealth=health;
  if(!(ms>0)||ms>AWAY_MS)return;
  s.frames++;s.frameMs+=ms;s.hist[Math.min(BUCKETS-1,Math.floor(ms))]++;
  if(ms>s.worstMs)s.worstMs=ms;if(ms>HITCH_MS)s.hitches++;
}
// kind: 'tap' (the game picks the target), 'aimed' (the player drags) or 'auto' (Auto and Echo modes).
// The distance is to the nearest living enemy, whether or not the shot was meant for it.
export function noteShot(s,kind,moving,position,enemies){
  s[kind]++;if(moving)s.moving++;
  let best=Infinity;for(const e of enemies)if(e.health>0&&e.active!==false)best=Math.min(best,Math.hypot(e.x-position.x,e.z-position.z));
  if(best<Infinity){s.shotDistM+=best;s.shotsWithTarget++;}
}
// Frame time that `share` of all frames stay within.
function percentileMs(s,share){
  const limit=s.frames*share;let n=0;
  for(let i=0;i<BUCKETS;i++){n+=s.hist[i];if(n>=limit)return i+1;}
  return BUCKETS;
}
const one=v=>Math.round(v*10)/10;
export function perfSummary(s,{quality=null,autoDowngraded=false}={}){
  if(!s.frames)return null;
  return {fpsAvg:one(s.frames*1000/s.frameMs),p95FrameMs:percentileMs(s,.95),p99FrameMs:percentileMs(s,.99),worstFrameMs:Math.round(s.worstMs),
    hitches:s.hitches,frames:s.frames,quality,autoDowngraded:!!autoDowngraded};
}
export function combatSummary(s,{aimMode=null,weapon=null,hits=0,dashes=0,medkits=0,healed=0,health=0,maxHealth=0}={}){
  return {aimMode,weapon,shots:s.tap+s.aimed+s.auto,hits,tapShots:s.tap,aimedShots:s.aimed,autoShots:s.auto,movingShots:s.moving,
    avgEnemyDistM:s.shotsWithTarget?one(s.shotDistM/s.shotsWithTarget):null,dashes,bitDistracts:s.bitDistracts,toolsUsed:s.tools,
    medkits,healed:Math.round(healed),minHealth:Math.max(0,Math.round(Math.min(s.minHealth,health))),endHealth:Math.max(0,Math.round(health)),maxHealth:Math.round(maxHealth)};
}
