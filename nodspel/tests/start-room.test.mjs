// Exploration-first start (Graff playtest, 9 Dec 2026): no enemies, encounters or spawners in the
// Depth Raid's first wing; later wings untouched; and game.mjs applies it before the world is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateDepthLevel} from '../depth-level.js';
import {stripStartWing} from '../start-room.js';

test('Depth Raid wing 1 is empty of enemies, encounters and spawners; wings 2-3 keep theirs',()=>{
  for(const seed of ['entry-node','b2e56d00-meta','seed-two','qa-3']){
    const level=generateDepthLevel(seed);
    const later=level.enemies.filter(e=>e.depthArea>1).length;
    stripStartWing(level);
    assert.equal(level.enemies.filter(e=>e.depthArea===1).length,0,seed);
    assert.equal((level.encounters??[]).filter(e=>e.depthArea===1).length,0,seed);
    assert.equal((level.spawners??[]).filter(e=>e.depthArea===1).length,0,seed);
    assert.equal(level.enemies.length,later,`${seed}: later wings untouched`);
  }
});

test('game.mjs strips the start wing before building the world, with a ?startEnemies=1 escape hatch',()=>{
  const src=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
  const strip=src.indexOf('stripStartWing(round.level)'),build=src.indexOf('world=buildWorld(round.level');
  assert(strip>0&&build>strip,'strip must run before buildWorld');
  assert.match(src,/get\('startEnemies'\)==='1'/);
});
