// Headless raid replay on raid-sim (docs/determinism.md, PR 3). Runs a raid from a seed and an input file in
// Node, faster than real time, with no DOM, Three.js or clock: the fixed 30 Hz tick of raid-sim.mjs.
//
// Input file (v1): {v, seed, area, ticks, inputs:[{tick, action, data}]}
//   move {x,z} and aim {x,z} hold until the next move/aim; fire, tap, dash, heal act on their tick only.
// Result: {ticks, over, reason, hash, hashes:[[tick,hash]...]} with a state hash every HASH_TICKS ticks.
import {createRaidSim,stepRaidSim,emptyInput,simDigest,TICK_HZ} from './raid-sim.mjs?v=2.38.2';

export const SIM_REPLAY_VERSION=1;
export const HASH_TICKS=60;
const ONE_SHOT=new Set(['fire','tap','dash','heal']);

export function digestHash(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;
  return h.toString(16).padStart(8,'0');
}
export const simHash=sim=>digestHash(simDigest(sim));

export function createSimReplay(file){
  if(file?.v!==SIM_REPLAY_VERSION)throw new Error(`sim replay v${file?.v} is not supported (v${SIM_REPLAY_VERSION})`);
  const sim=createRaidSim({seed:file.seed,area:file.area??'bunker',players:[{id:'p1',name:'OP-01'}],startMs:file.startMs??0});
  const byTick=new Map();for(const ev of file.inputs??[]){const list=byTick.get(ev.tick)??[];list.push(ev);byTick.set(ev.tick,list);}
  const held={move:{x:0,z:0},aim:null},hashes=[];
  return {
    sim,hashes,
    // Add input events while running (a bot playing live writes its own file this way).
    inject(events){for(const ev of events){const list=byTick.get(ev.tick)??[];list.push(ev);byTick.set(ev.tick,list);}},
    // One tick: apply this tick's input events, step the simulation, hash on the schedule.
    step(){
      const t=sim.tick,input=emptyInput();
      for(const ev of byTick.get(t)??[]){
        if(ev.action==='move')held.move={x:+ev.data.x||0,z:+ev.data.z||0};
        else if(ev.action==='aim')held.aim={x:+ev.data.x||0,z:+ev.data.z||0};
        else if(ONE_SHOT.has(ev.action))input[ev.action]=true;
        else throw new Error(`unknown action ${ev.action} at tick ${t}`);
      }
      input.move={...held.move};input.aim=held.aim?{...held.aim}:null;
      stepRaidSim(sim,[input]);
      if(sim.tick%HASH_TICKS===0)hashes.push([sim.tick,simHash(sim)]);
      return sim;
    },
  };
}

export function runSimReplay(file,{maxTicks=file.ticks??TICK_HZ*600}={}){
  const r=createSimReplay(file);
  while(r.sim.tick<maxTicks&&!r.sim.round.over)r.step();
  return {ticks:r.sim.tick,over:!!r.sim.round.over,reason:r.sim.round.reason??null,hash:simHash(r.sim),hashes:r.hashes,sim:r.sim};
}
