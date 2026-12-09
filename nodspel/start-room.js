// Exploration-first start (Graff playtest, 9 Dec 2026): the player first walks and loots, then fights,
// then finds the way out. In a Depth Raid that means wing 1 holds no enemies, swarm encounters or
// spawners; everything from wing 2 on is untouched. Mutates the generated level in place before the
// world is built, so level generation (seeds, layouts) stays identical.
export function stripStartWing(level,area=1){
  const keep=o=>(o?.depthArea??area)!==area;
  const removed=(level.enemies??[]).filter(e=>!keep(e)).length;
  level.enemies=(level.enemies??[]).filter(keep);
  if(level.encounters)level.encounters=level.encounters.filter(keep);
  if(level.spawners)level.spawners=level.spawners.filter(keep);
  return removed;
}
