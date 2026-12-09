// Exploration-first start (Graff playtest, 9 Dec 2026): no enemies, encounters or spawners in the
// Depth Raid's start room; other rooms untouched; and game.mjs applies it before the world is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateDepthLevel} from '../depth-level.js';
import {stripStartWing,startRoomOf} from '../start-room.js';

const inside=(r,o,m=.5)=>Math.abs(o.x-r.x)<=r.w/2+m&&Math.abs(o.z-r.z)<=r.d/2+m;
test('the Depth Raid start room is empty of enemies, encounters and spawners; the rest keep theirs',()=>{
  for(const seed of ['entry-node','b2e56d00-meta','seed-two','qa-3']){
    const level=generateDepthLevel(seed),room=startRoomOf(level);
    assert.ok(room&&inside(room,level.start,0),seed);
    const outside=level.enemies.filter(e=>!inside(room,e)).length;
    stripStartWing(level);
    assert.equal(level.enemies.filter(e=>inside(room,e)).length,0,seed);
    assert.equal((level.encounters??[]).filter(e=>inside(room,e)).length,0,seed);
    assert.equal((level.spawners??[]).filter(e=>Number.isFinite(e.x)&&inside(room,e)).length,0,seed);
    assert.ok(level.enemies.length<=outside&&level.enemies.length>=outside-2,`${seed}: other rooms keep their enemies`);
    assert.ok(level.enemies.some(e=>e.depthArea===1),`${seed}: wing 1's second room still holds the first fight`);
    assert.ok(level.enemies.every(e=>Math.hypot(e.x-level.start.x,e.z-level.start.z)>8),`${seed}: nothing near the spawn`);
  }
});

test('game.mjs strips the start wing before building the world, with a ?startEnemies=1 escape hatch',()=>{
  const src=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
  const strip=src.indexOf('stripStartWing(round.level)'),build=src.indexOf('world=buildWorld(round.level');
  assert(strip>0&&build>strip,'strip must run before buildWorld');
  assert.match(src,/get\('startEnemies'\)==='1'/);
});
