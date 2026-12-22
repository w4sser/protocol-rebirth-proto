// The DEAD AIR final stand once stamped its camera shake with gameClock() (epoch ms) while shakeOffset() reads the
// frame clock (ms since page load). The shake never expired and threw the camera out of the world: a black raid.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../game.mjs',import.meta.url),'utf8');
function extractFn(name){
  const start=source.indexOf(`function ${name}(`);assert.ok(start>=0,`${name} not found in game.mjs`);
  let i=source.indexOf('{',start),depth=0;
  for(;i<source.length;i++){if(source[i]==='{')depth++;else if(source[i]==='}'&&--depth===0)return source.slice(start,i+1);}
  throw new Error(`unbalanced braces extracting ${name}`);
}
const onDepthStep=extractFn('onDepthStep'),noop=()=>{};
function raid(frameNow){
  const ctx=vm.createContext({lastFrameAt:frameNow,fxEnabled:()=>true,gameClock:()=>Date.now(),raidStartClock:0,runLog:null,EXTRACT_COLOR:'',standDoneUntil:0,
    round:{depth:{standWave:1,standWaveCount:2,standFlare:[]},level:{exit:{x:0,z:0},finalStand:{waves:[{},{}],finaleMs:900}}},
    world:{burst:noop},audio:{play:noop},recordEvent:noop,notice:noop,infilBit:noop,hapticPulse:noop,updateHUD:noop});
  vm.runInContext(`let shakes=[];const shakeScratch={x:0,z:0};${extractFn('addShake')}\n${extractFn('shakeOffset')}\n${onDepthStep}`,ctx);
  return {step:e=>vm.runInContext(`onDepthStep('${e}')`,ctx),offset:now=>{const o=ctx.shakeOffset(now);return o?Math.hypot(o.x,o.z):0;}};
}

test('every final stand shake stays small and ends',()=>{
  for(const event of ['stand-started','stand-wave','stand-finale']){
    const r=raid(60000);r.step(event);
    let max=0;for(let t=0;t<700;t+=16)max=Math.max(max,r.offset(60000+t));
    assert.ok(max>0&&max<1,`${event}: the camera moved ${max} m`);
    assert.equal(r.offset(60000+701),0,`${event}: the shake ends`);
  }
});
