// Exploration-first start (Graff playtest, 9 Dec 2026): the player first walks and loots, then fights,
// then finds the way out. In a Depth Raid the room the player starts in holds no enemies, encounters
// or spawners. Since the larger bunker (Dec 2026) wing 1 has a second room, which keeps its one fight:
// run, then shoot, then loot. Mutates the generated level in place before the world is built, so level
// generation (seeds, layouts) stays identical.
export function startRoomOf(level,area=1){
  const s=level.start;
  return (level.rooms??[]).find(r=>(r.depthArea??area)===area&&s&&Math.abs(s.x-r.x)<=r.w/2&&Math.abs(s.z-r.z)<=r.d/2)
    ??(level.rooms??[]).find(r=>(r.depthArea??area)===area)??null;
}
export function stripStartWing(level,area=1){
  const room=startRoomOf(level,area);
  const inStart=o=>!!room&&(o?.depthArea??area)===area&&Number.isFinite(o?.x)&&
    Math.abs(o.x-room.x)<=room.w/2+.5&&Math.abs(o.z-room.z)<=room.d/2+.5;
  const enc=(level.encounters??[]).filter(inStart);
  const gone=new Set(enc.flatMap(e=>[e.enemyId,...(e.enemyIds??[])]).filter(Boolean));
  const spawnerIds=new Set(enc.map(e=>e.spawnerId).filter(Boolean));
  const keep=e=>!inStart(e)&&!gone.has(e.id);
  const removed=(level.enemies??[]).filter(e=>!keep(e)).length;
  level.enemies=(level.enemies??[]).filter(keep);
  if(level.encounters)level.encounters=level.encounters.filter(e=>!inStart(e));
  if(level.spawners)level.spawners=level.spawners.filter(s=>!inStart(s)&&!spawnerIds.has(s.id));
  return removed;
}
