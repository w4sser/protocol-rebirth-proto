// Playtest performance log (Robert, 14 Dec 2026: small spikes when new things load in).
// Switched on from the raid's Paused / Settings menu (the game runs from a home-screen shortcut, so no
// URL flags). Records every frame slower than SPIKE_MS with what happened just before it: loads that
// started or finished, shader programs compiled, geometries/textures added, level and room changes.
// "Copy report" puts a plain-text report on the clipboard to paste into a chat. Allocation-free per frame;
// it only allocates when a spike or an event is recorded. Called from the frame loop with plain numbers.
const KEY='pr.perfLog',REPORT_KEY='pr.perfLog.last';
const SPIKE_MS=50,EVENT_WINDOW_MS=600,MAX_EVENTS=80,MAX_SPIKES=60,IGNORE_OVER_MS=3000;

export function createPerfLog(storage=globalThis.localStorage){
  let enabled=false;try{enabled=storage?.getItem(KEY)==='1';}catch{}
  const events=[],spikes=[];
  let frames=0,slow=0,worst=0,totalMs=0,startedAt=null;
  let lastPrograms=-1,lastGeo=-1,lastTex=-1;
  const log={
    get enabled(){return enabled;},
    get spikeCount(){return spikes.length;},
    setEnabled(on){
      enabled=!!on;try{if(enabled)storage?.setItem(KEY,'1');else storage?.removeItem(KEY);}catch{}
      if(enabled)log.clear();
    },
    clear(){events.length=0;spikes.length=0;frames=slow=worst=totalMs=0;startedAt=null;lastPrograms=lastGeo=lastTex=-1;},
    // Something that may cost a frame: a load start/finish, a level build, a room change.
    note(kind,detail,now){
      if(!enabled)return;
      events.push({at:now,kind,detail:String(detail??'').slice(0,120)});
      if(events.length>MAX_EVENTS)events.shift();
    },
    // Once per rendered frame, after render. Plain numbers only, so the hot loop never allocates.
    frame(now,ms,programs,geometries,textures,level,room){
      if(!enabled)return;
      if(startedAt===null)startedAt=now;
      const dPrograms=lastPrograms<0?0:programs-lastPrograms,dGeo=lastGeo<0?0:geometries-lastGeo,dTex=lastTex<0?0:textures-lastTex;
      lastPrograms=programs;lastGeo=geometries;lastTex=textures;
      if(!(ms>0)||ms>IGNORE_OVER_MS)return; // app in background, not a game hitch
      frames++;totalMs+=ms;if(ms>worst)worst=ms;
      if(ms<SPIKE_MS)return;
      slow++;
      if(spikes.length>=MAX_SPIKES)return;
      const recent=events.filter(e=>now-e.at<=EVENT_WINDOW_MS).map(e=>`${e.kind} ${e.detail} (${Math.round(now-e.at)} ms before)`);
      spikes.push({atS:(now-startedAt)/1000,ms,dPrograms,dGeo,dTex,level,room,recent});
      try{storage?.setItem(REPORT_KEY,log.report());}catch{}
    },
    report(meta={}){
      const lines=['Protocol Rebirth performance log'];
      for(const [k,v] of Object.entries(meta))lines.push(`${k}: ${v}`);
      const avg=frames?totalMs/frames:0;
      lines.push(`frames: ${frames}, avg ${avg.toFixed(1)} ms (${avg?Math.round(1000/avg):0} fps), worst ${Math.round(worst)} ms, spikes over ${SPIKE_MS} ms: ${slow}`);
      if(!spikes.length)lines.push('No spikes recorded.');
      for(const s of spikes){
        const what=[s.dPrograms?`+${s.dPrograms} shader`:'',s.dGeo?`${s.dGeo>0?'+':''}${s.dGeo} geometry`:'',s.dTex?`${s.dTex>0?'+':''}${s.dTex} texture`:''].filter(Boolean).join(', ');
        lines.push(`- ${s.atS.toFixed(1)} s: ${Math.round(s.ms)} ms | level ${s.level??'-'} room ${s.room??'-'}${what?' | '+what:''}`);
        for(const r of s.recent)lines.push(`    ${r}`);
      }
      return lines.join('\n');
    },
    lastSavedReport(){try{return storage?.getItem(REPORT_KEY)||'';}catch{return '';}},
  };
  return log;
}

// Hook three.js loaders (GLTF, textures, files) through the default loading manager, keeping any handlers.
export function watchLoads(manager,log,clock=()=>performance.now()){
  const short=url=>String(url).split('?')[0].split('/').slice(-2).join('/');
  const prevStart=manager.onStart,prevLoad=manager.onLoad,prevError=manager.onError;
  const itemStart=manager.itemStart.bind(manager),itemEnd=manager.itemEnd.bind(manager);
  manager.itemStart=url=>{log.note('load start',short(url),clock());return itemStart(url);};
  manager.itemEnd=url=>{log.note('load done',short(url),clock());return itemEnd(url);};
  manager.onStart=prevStart;manager.onLoad=prevLoad;manager.onError=prevError;
}

// Settings group in the raid's Paused / Settings popup, same pattern as Vibration and Graphics.
// getReplay (docs/determinism.md): returns the last raid recording; shown as a third button while the log is on.
export function createPerfLogUI({document,container,log,getMeta=()=>({}),onNotice=()=>{},getReplay=null}){
  const group=document.createElement('fieldset');group.className='quality-settings';
  const legend=document.createElement('legend');legend.textContent='Performance log';group.append(legend);
  const row=document.createElement('div');row.className='quality-row';
  const toggle=document.createElement('button');toggle.type='button';
  const copy=document.createElement('button');copy.type='button';
  const save=document.createElement('button');save.type='button';save.textContent='Save replay';
  function render(){
    toggle.textContent=log.enabled?'On':'Off';toggle.setAttribute('aria-pressed',String(log.enabled));
    toggle.setAttribute('aria-label',`Performance log ${log.enabled?'on':'off'}`);
    copy.textContent=`Copy report (${log.spikeCount})`;copy.disabled=!log.enabled&&!log.lastSavedReport();
    save.hidden=!getReplay||!log.enabled;
  }
  toggle.onclick=()=>{log.setEnabled(!log.enabled);render();onNotice(log.enabled?'Performance log on: play a few rooms, then Copy report':'Performance log off');};
  copy.onclick=async()=>{
    const text=log.enabled?log.report(getMeta()):log.lastSavedReport();
    let ok=false;
    try{await navigator.clipboard.writeText(text);ok=true;}catch{}
    if(!ok){try{const t=document.createElement('textarea');t.value=text;t.setAttribute('readonly','');t.style.position='absolute';t.style.left='-9999px';document.body.append(t);t.select();ok=document.execCommand('copy');t.remove();}catch{}}
    onNotice(ok?'Report copied. Paste it into the chat.':'Could not copy the report');
  };
  save.onclick=()=>{
    const rec=getReplay?.();if(!rec){onNotice('No raid recorded yet on this device');return;}
    try{
      const url=URL.createObjectURL(new Blob([JSON.stringify(rec)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download=`raid-${rec.seed}-${rec.startWall}.json`;document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),5000);onNotice('Replay saved. Send the file with your report.');
    }catch{onNotice('Could not save the replay');}
  };
  render();row.append(toggle,copy,save);group.append(row);container.append(group);
  return {render};
}
