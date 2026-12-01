// PRB-9 (28 Nov 2026): BIT's dry line for the now-default Depth Raid must read exactly as
// specified, under a new introId, and show at most once per profile (existing bitSeen/
// bitCardsSeen once-only mechanism -- PRBitCard, same pattern as power_pad_intro/shelf_intro).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createRound} from '../round.js';
import {initDepthRound,DEPTH} from '../depth-raid.js';

test('the exact dry line and a new stable introId',()=>{
  assert.equal(DEPTH.bitLines.intro,"Exit's always lit. Whether you live to reach it is your problem.");
  assert.equal(DEPTH.bitLines.introId,'depth_default_exit_lit');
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
function introContext(overrides={}){
  const ctx=vm.createContext({
    round:null,depthHudRevealed:false,renderDepthHud:()=>{},
    depthIntroShownThisSession:false,bitAlong:true,tutorialOpen:false,depthIntroSeenAtLaunch:false,
    PRBitCard:{shown:[],show(opts){this.shown.push(opts);}},DEPTH,
    ...overrides,
  });
  // maybeIntroduceDepth reads globalThis.PRBitCard; in a vm sandbox globalThis IS the context object.
  vm.runInContext(extractFn('maybeIntroduceDepth'),ctx);
  return ctx;
}
function depthRound(seed){const r=createRound(seed,0);initDepthRound(r,true,0);return r;}

test('shows the dry line exactly once per raid session, with the exact text/id/mood',()=>{
  const ctx=introContext();
  ctx.round=depthRound('bit-intro-once');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,1,'shows on the first call');
  const shown=ctx.PRBitCard.shown[0];
  assert.equal(shown.id,'depth_default_exit_lit');
  assert.equal(shown.text,"Exit's always lit. Whether you live to reach it is your problem.");
  assert.equal(shown.mood,'skeptical');
  assert.equal(ctx.depthIntroShownThisSession,true,'session flag is now set');
  assert.equal(ctx.round.bitSeen.length,1);assert.equal(ctx.round.bitSeen[0],'depth_default_exit_lit');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,1,'a second call in the same raid does not show it again');
});

test('a profile that already saw the intro (bitCardsSeen) never shows it again, even on a fresh session flag',()=>{
  const ctx=introContext({depthIntroSeenAtLaunch:true});
  ctx.round=depthRound('bit-intro-already-seen');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,0,'already-seen profile never shows the line again');
});

test('no BIT along for the raid never shows the line',()=>{
  const ctx=introContext({bitAlong:false});
  ctx.round=depthRound('bit-intro-no-bit');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,0);
});

test('a Node Raid round (no round.depth) never shows the Depth Raid intro',()=>{
  const ctx=introContext();
  ctx.round={depth:null};
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,0);
});

test('a round reset after the line played keeps the seen-id on the new round, without replaying it',()=>{
  const ctx=introContext();
  ctx.round=depthRound('bit-intro-reset-a');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  ctx.round=depthRound('bit-intro-reset-b');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,1,'not shown twice in one session');
  assert.deepEqual([...ctx.round.bitSeen],['depth_default_exit_lit'],'the new round still reports it seen');
});

test('never plays behind the first-run tutorial overlay; plays once the overlay is gone',()=>{
  const ctx=introContext({tutorialOpen:true});
  ctx.round=depthRound('bit-intro-tutorial');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,0);
  ctx.tutorialOpen=false;ctx.round=depthRound('bit-intro-tutorial-2');
  vm.runInContext('maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,1);
});


test('archipelago intro uses the exact pier line and its own once-only id',()=>{
  const ctx=introContext();
  const r=createRound('arch-pier-intro',0);initDepthRound(r,true,0,{area:'archipelago'});ctx.round=r;
  vm.runInContext('maybeIntroduceDepth();maybeIntroduceDepth();',ctx);
  assert.equal(ctx.PRBitCard.shown.length,1);
  assert.equal(ctx.PRBitCard.shown[0].text,"Exit's on the pier. The next bridge is if you want to go deeper.");
  assert.equal(ctx.PRBitCard.shown[0].id,'depth_archipelago_pier_intro');
  assert.deepEqual([...r.bitSeen],['depth_archipelago_pier_intro']);
  const seen=introContext({round:r,depthIntroSeenAtLaunch:true});
  vm.runInContext('maybeIntroduceDepth();',seen);assert.equal(seen.PRBitCard.shown.length,0);
});
