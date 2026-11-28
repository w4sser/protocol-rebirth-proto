// PRB-9 (28 Nov 2026): Depth Raid's extraction beam must be open from area entry on every floor,
// with only the current area's beam ever recognized as "in extract" (previous areas' beams are
// inactive), and the pause-menu minimap must show a lit marker for the current area.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import vm from 'node:vm';
import {createRound} from '../round.js';
import {initDepthRound,stepDepthRaid,inDepthExtract,DEPTH} from '../depth-raid.js';

function startDepth(seed,now=0){
  const r=createRound(seed,now);
  initDepthRound(r,true,now);
  return r;
}
function killArea(r,zone){for(const e of r.level.enemies)if(e.depthArea===zone)e.health=0;}
function walkTo(r,now,area){
  const dest=r.level.depthStarts.find(s=>s.depthArea===area);
  return stepDepthRaid(r,now,dest);
}

test('extractOpen is true at raid start and after every area entry; only the current area beam is "in extract"',()=>{
  const r=startDepth('always-lit');
  assert.equal(r.depth.extractOpen,true,'lit from raid start');
  let now=0;
  for(let zone=1;zone<=3;zone++){
    if(zone>1){
      killArea(r,zone-1);
      assert.equal(stepDepthRaid(r,now+=100,r.level.depthStarts[zone-2]),'area-cleared');
      assert.equal(walkTo(r,now+=100,zone),'area-entered');
    }
    assert.equal(r.depth.extractOpen,true,`area ${zone}: lit on entry`);
    assert.equal(r.depth.zone,zone);
    const current=r.level.depthExits[zone-1];
    assert.equal(r.level.exit.x,current.x);assert.equal(r.level.exit.z,current.z);
    assert.equal(inDepthExtract(r,current),true,`area ${zone}: current beam is active`);
    for(let other=1;other<=3;other++){
      if(other===zone)continue;
      assert.equal(inDepthExtract(r,r.level.depthExits[other-1]),false,`area ${zone}: area ${other}'s beam is inactive`);
    }
  }
});

const source=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
function extractFn(name){
  const start=source.indexOf(`function ${name}(`);
  if(start<0)throw new Error(`function ${name} not found in game.mjs`);
  let i=source.indexOf('{',start),depth=0;
  for(;i<source.length;i++){
    if(source[i]==='{')depth++;
    else if(source[i]==='}'){depth--;if(depth===0)return source.slice(start,i+1);}
  }
  throw new Error(`unbalanced braces extracting ${name}`);
}

function domContext(){
  const dom=new JSDOM('<div id="pause-map"></div>');
  const document=dom.window.document;
  const svgIcon=name=>{const el=document.createElement('svg');el.dataset.icon=name;return el;};
  const ctx=vm.createContext({document,$:s=>document.querySelector(s),svgIcon,DEPTH,round:null});
  vm.runInContext(extractFn('renderDepthPauseMap'),ctx);
  return {dom,document,ctx};
}

test('the pause-map DOM shows a lit marker for the current area and marks earlier areas cleared',()=>{
  const {document,ctx}=domContext();
  const round=startDepth('pause-map-dom');
  ctx.round=round;
  vm.runInContext('renderDepthPauseMap();',ctx);
  const rows=[...document.querySelectorAll('.depth-pause-area')];
  assert.equal(rows.length,DEPTH.zoneTimerMs.length,'one row per area');
  assert.equal(rows[0].classList.contains('done'),true,'area 1 is lit while current');
  assert.equal(rows[0].querySelector('small').textContent,'EXTRACT LIT');
  assert.equal(rows[1].classList.contains('depth-pause-area-pending'),true,'area 2 has not been reached yet');
  assert.equal(rows[2].classList.contains('depth-pause-area-pending'),true,'area 3 has not been reached yet');

  // Clear area 1 and move into area 2: re-opening the pause panel must refresh the same strip.
  for(const e of round.level.enemies)if(e.depthArea===1)e.health=0;
  assert.equal(stepDepthRaid(round,100,round.level.depthStarts.find(s=>s.depthArea===1)),'area-cleared');
  assert.equal(stepDepthRaid(round,200,round.level.depthStarts.find(s=>s.depthArea===2)),'area-entered');
  vm.runInContext('renderDepthPauseMap();',ctx);
  const refreshed=[...document.querySelectorAll('.depth-pause-area')];
  assert.equal(refreshed.length,DEPTH.zoneTimerMs.length,'no duplicate rows on a second render');
  assert.equal(refreshed[0].classList.contains('depth-pause-area-cleared'),true,'area 1 now reads cleared');
  assert.equal(refreshed[0].querySelector('small').textContent,'CLEARED');
  assert.equal(refreshed[1].classList.contains('done'),true,'area 2 is now the lit current area');
  assert.equal(refreshed[1].querySelector('small').textContent,'EXTRACT LIT');
  assert.equal(refreshed[2].classList.contains('depth-pause-area-pending'),true,'area 3 still pending');
});

test('a Node Raid round (no round.depth) never populates the pause-map',()=>{
  const {document,ctx}=domContext();
  ctx.round={depth:null};
  vm.runInContext('renderDepthPauseMap();',ctx);
  assert.equal(document.querySelectorAll('.depth-pause-area').length,0);
});
