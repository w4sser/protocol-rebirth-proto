// Agent inspector (docs/determinism.md, PR 4). Dev only: game.mjs installs it behind ?debug=1 or a replay.
// Keeps the last 20 player inputs with who consumed them (game, popup, menu, hud, paused) and logs
// "input eaten by <X>" when a press aimed at the play area lands on a UI layer instead.
// Pure DOM listeners in the capture phase: it only observes, never stops or changes an event.

// Most specific first. Anything not matched by a layer reaches the game (canvas, sticks).
export const INPUT_LAYERS=Object.freeze([
  ['popup','.pop-card,.pop-backdrop,.swap-row,.raid-tap-gate,.boot-tap'],
  ['menu','#raid-settings,#inventory,#round-over,#tutorial,#level-intro,#boot-loader,[role=dialog]'],
  ['hud','#dash,#bit-distract,#tool-btn,#use-kit,.bag-panel,#raid-settings-open,#abandon,#reset,.hud button,button'],
]);
const GAME_KEYS=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyQ','KeyE','KeyC','KeyX']);

export function layerOf(target){
  const el=target?.closest?target:target?.parentElement;
  if(!el?.closest)return 'game';
  for(const [name,selector] of INPUT_LAYERS){const hit=el.closest(selector);if(hit&&!hit.hidden&&!hit.closest('[hidden]'))return name;}
  return 'game';
}

export function createInputLog({max=20,now=()=>performance.now(),gamePaused=()=>false,inPlayArea=()=>true,log=console.info}={}){
  const entries=[];
  const push=e=>{entries.push(e);if(entries.length>max)entries.shift();if(e.eatenBy)log(`input eaten by ${e.eatenBy}: ${e.type} ${e.what}`);return e;};
  return {
    entries,
    pointer(ev){
      const layer=layerOf(ev.target),aimedAtGame=inPlayArea(ev.clientX,ev.clientY);
      const consumer=layer==='game'&&gamePaused()?'paused':layer;
      // A press on a control (button, link, field) is a deliberate UI press, not input the game lost.
      const control=!!ev.target?.closest?.('button,a,input,select,label,[role=button]');
      const eatenBy=aimedAtGame&&!control&&(consumer==='popup'||consumer==='menu'||consumer==='paused')?consumer:null;
      return push({at:Math.round(now()),type:ev.type,what:`${ev.pointerType??'pointer'} ${Math.round(ev.clientX)},${Math.round(ev.clientY)}`,consumer,eatenBy,target:describe(ev.target)});
    },
    key(ev){
      if(ev.repeat)return null;
      const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target?.tagName??'');
      const active=ev.target?.ownerDocument?.activeElement??null;
      const layer=typing?'input':layerOf(active&&active!==ev.target?.ownerDocument?.body?active:null);
      const consumer=typing?'input':gamePaused()?'paused':layer==='popup'||layer==='menu'?layer:'game';
      const eatenBy=GAME_KEYS.has(ev.code)&&consumer!=='game'?consumer:null;
      return push({at:Math.round(now()),type:ev.type,what:ev.code,consumer,eatenBy,target:describe(ev.target)});
    },
    // The game confirms an action it acted on (replayGate), so the last matching input reads "game:<kind>".
    consumed(kind){const e=entries.at(-1);if(e&&e.consumer==='game')e.action=kind;},
    recent(){return entries.map(e=>({...e}));},
  };
}
function describe(el){if(!el?.tagName)return null;return el.id?`#${el.id}`:el.className&&typeof el.className==='string'?`${el.tagName.toLowerCase()}.${el.className.split(/\s+/)[0]}`:el.tagName.toLowerCase();}

export function installInputLog(win,inputLog){
  const opts={capture:true,passive:true};
  for(const type of ['pointerdown','pointerup'])win.addEventListener(type,ev=>inputLog.pointer(ev),opts);
  for(const type of ['keydown','keyup'])win.addEventListener(type,ev=>inputLog.key(ev),opts);
}
