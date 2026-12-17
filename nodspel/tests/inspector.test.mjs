// Agent inspector input log (docs/determinism.md, PR 4): who consumed each input, and "input eaten by".
import test from 'node:test';
import assert from 'node:assert/strict';
import {createInputLog,layerOf} from '../inspector.js';

// Minimal element: closest() walks a parent chain by selector part (enough for the layer selectors).
function el(tag,{id='',cls='',parent=null,hidden=false}={}){
  const node={tagName:tag.toUpperCase(),id,className:cls,parentElement:parent,hidden,ownerDocument:null,
    matches(sel){return sel.split(',').some(p=>{p=p.trim();if(p.startsWith('#'))return p.slice(1)===id;if(p.startsWith('.'))return cls.split(' ').includes(p.slice(1));if(p.startsWith('[role='))return false;if(p.includes(' '))return false;return p===tag;});},
    closest(sel){for(let n=this;n;n=n.parentElement)if(n.matches(sel))return n;return null;}};
  return node;
}
test('layers: popup over menu over hud; anything else is the game',()=>{
  const inv=el('section',{id:'inventory'}),card=el('div',{cls:'pop-card',parent:inv}),btn=el('button',{parent:card});
  assert.equal(layerOf(btn),'popup');assert.equal(layerOf(el('div',{parent:inv})),'menu');
  assert.equal(layerOf(el('button',{id:'dash'})),'hud');assert.equal(layerOf(el('canvas')),'game');
  assert.equal(layerOf(el('div',{parent:el('section',{id:'inventory',hidden:true})})),'game','hidden layers do not catch input');
});
test('a press on the play area that lands on a menu backdrop or while paused is "eaten"; a button press is not',()=>{
  const lines=[],log=createInputLog({log:t=>lines.push(t),now:()=>1});
  const tut=el('section',{id:'tutorial'});
  log.pointer({type:'pointerdown',pointerType:'touch',clientX:10,clientY:20,target:el('div',{parent:tut})});
  log.pointer({type:'pointerdown',pointerType:'touch',clientX:10,clientY:20,target:el('button',{parent:tut})});
  assert.deepEqual(log.recent().map(e=>[e.consumer,e.eatenBy]),[['menu','menu'],['menu',null]]);
  assert.equal(lines.length,1);assert.match(lines[0],/^input eaten by menu/);
  let paused=true;const log2=createInputLog({gamePaused:()=>paused,log:()=>{}});
  log2.key({type:'keydown',code:'KeyW',target:el('body')});paused=false;log2.key({type:'keydown',code:'KeyW',target:el('body')});
  log2.consumed('fire');
  assert.deepEqual(log2.recent().map(e=>[e.consumer,e.eatenBy,e.action??null]),[['paused','paused',null],['game',null,'fire']]);
});
test('keeps only the last 20 inputs',()=>{
  const log=createInputLog({log:()=>{}});
  for(let i=0;i<30;i++)log.key({type:'keydown',code:'KeyA',target:el('body')});
  assert.equal(log.recent().length,20);
});
