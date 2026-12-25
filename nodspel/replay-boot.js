// Replay / recording boot (docs/determinism.md, PR 2). game.mjs imports this FIRST, so it runs before any
// module reads location.search or localStorage.
//
// ?replay=<key|last|url.json>: load a recording, swap localStorage for an in-memory copy of the values the
// recorded raid read (the player's real save is never read or written during a replay), and put the recorded
// launch URL back in the address bar so the launch, seed and mode are the recorded ones.
// Otherwise (normal play): note the first value of every localStorage key the page touches, so a recording
// can carry exactly the stored state its raid depended on.
import {loadRecording,STORE_KEY} from './raid-replay.js?v=2.55.1';

const params=new URLSearchParams(location.search);
const key=params.get('replay');
const capture=new Map();
let replay=null;

function memoryStorage(entries){
  const mem=new Map(entries);
  return {getItem:k=>mem.has(String(k))?mem.get(String(k)):null,setItem:(k,v)=>{mem.set(String(k),String(v));},removeItem:k=>{mem.delete(String(k));},
    clear:()=>mem.clear(),key:i=>[...mem.keys()][i]??null,get length(){return mem.size;}};
}

if(key){
  let rec=null,error=null;
  try{
    if(/^https?:\/\/|\.json(\?|$)/.test(key)){const r=await fetch(key,{cache:'no-store'});rec=r.ok?await r.json():null;}
    else rec=loadRecording(localStorage,key);
  }catch(e){error=String(e?.message??e);}
  if(rec){
    Object.defineProperty(globalThis,'localStorage',{value:memoryStorage(Object.entries(rec.storage??{}).filter(([,v])=>v!=null)),configurable:true});
    const url=new URL(location.href);url.search=rec.search||'';url.searchParams.set('replay',key);
    for(const keep of ['debug','q'])if(params.has(keep))url.searchParams.set(keep,params.get(keep));
    history.replaceState(null,'',url);
    replay={key,rec};
  }else replay={key,error:error??'recording not found'};
}else{
  try{
    const proto=Storage.prototype,get=proto.getItem,set=proto.setItem,remove=proto.removeItem;
    // Recordings themselves are never part of a recording's stored state.
    const note=(store,k)=>{k=String(k);if(store===globalThis.localStorage&&!capture.has(k)&&!k.startsWith(STORE_KEY))capture.set(k,get.call(store,k));};
    proto.getItem=function(k){note(this,k);return get.call(this,k);};
    proto.setItem=function(k,v){note(this,k);return set.call(this,k,v);};
    proto.removeItem=function(k){note(this,k);return remove.call(this,k);};
  }catch{}
}

// Current value of every key the page has touched so far, plus later first reads (see recordingStorage).
export function storageSnapshot(){
  const out={};
  for(const k of capture.keys()){try{out[k]=globalThis.localStorage.getItem(k);}catch{out[k]=null;}}
  return out;
}
export function storageFirstSeen(){return Object.fromEntries(capture);}
export const REPLAY=replay;
