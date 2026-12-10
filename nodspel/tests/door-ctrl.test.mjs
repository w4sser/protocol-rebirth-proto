import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('depth hack terminals use the DOOR CTRL cabinet with idle/hacking/done states', () => {
  const src = fs.readFileSync(new URL('../door-ctrl.js', import.meta.url), 'utf8');
  assert.match(src, /export function buildDoorCtrl/);
  for (const s of ['hacking', 'done']) assert.ok(src.includes(`'${s}'`), s);
  const world = fs.readFileSync(new URL('../world.js', import.meta.url), 'utf8');
  assert.match(world, /node\.depthTerminal\)\{doorCtrl=buildDoorCtrl\(\);/);
  assert.match(world, /v\.doorCtrl\.setState\(/);
});
