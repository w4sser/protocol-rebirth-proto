// Automatic playtest logger (docs/playtest-log.md). Classic script in the head of both pages, so it sees early
// errors and the first input. The base and the raid are separate documents: one play session is one tab visit,
// carried between them in sessionStorage. The game only calls window.PR_PLAYTEST?.x(); with no ingest URL,
// or without a ?tester= link while testersOnly is set, that is null and nothing is stored or sent. Nothing here may throw, block input or run per frame.
(function(root){
  'use strict';
  var SESSION_KEY='pr_playtest_session_v1',QUEUE_KEY='pr_playtest_queue_v1';
  var MAX_EVENTS=200,MAX_ERRORS=20,MAX_RAIDS=50,MAX_QUEUE=5,MAX_BODY=50000,SESSION_GAP_MS=30*60*1000,RETRY_DELAY_MS=5000;
  // Dropped first when the timeline is full, so late raid starts, deaths and extracts always fit.
  var MINOR={loot_pickup:1,ui_open:1,stall_detected:1,objective_progress:1,page_load:1};
  var PROGRESS={area_cleared:1,door_passed:1,hack_done:1,deadair_objective_taken:1,deadair_power_cut:1,deadair_turret_down:1,infil_vault:1};
  var COMBAT={first_shot:1,first_hit:1,infil_knife:1,infil_takedown:1};

  function isLocal(host){return host==='localhost'||host==='127.0.0.1';}
  function text(value,max){return value==null?null:String(value).replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,max);}
  // No page query strings in stored errors: they hold launch data and the tester tag.
  function errorText(value){return text(value==null?'Unknown error':value,1000).replace(/(https?:\/\/[^\s?#)]+)[?#][^\s:)]*/g,'$1').slice(0,200);}
  function shortUserAgent(ua){
    ua=String(ua||'');
    var os=/iPad|iPhone|iPod/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac OS X/.test(ua)?'macOS':/CrOS/.test(ua)?'ChromeOS':/Linux/.test(ua)?'Linux':'Other';
    var browser=/Edg/.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/SamsungBrowser/.test(ua)?'Samsung':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';
    return browser+'/'+os;
  }
  // The live site uses the configured URL. Local pages and automation never send unless ?playtestIngest= names a
  // local Worker; that override is ignored everywhere else, so a link cannot redirect a player's log.
  function ingestUrl(win,config){
    var override=new URLSearchParams(win.location.search).get('playtestIngest'),local=isLocal(win.location.hostname);
    try{
      if(local){var o=override||win.sessionStorage.getItem('pr_playtest_local_ingest');if(!o||!isLocal(new URL(o).hostname))return null;
        win.sessionStorage.setItem('pr_playtest_local_ingest',o);return o;}
      if(win.navigator.webdriver)return null;
      var url=config&&config.ingestUrl;
      return url&&new URL(url).protocol==='https:'?url:null;
    }catch(e){return null;}
  }

  function create(win,config,options){
    var url=ingestUrl(win,config);if(!url)return null;
    options=options||{};
    var doc=win.document,nav=win.navigator,now=options.now||function(){return Date.now();};
    var page=options.page||'base',version=options.version||null,state,stats=null,fought=false,lastError=null,dirty=true;
    if(config&&config.ingestKey)url+=(url.indexOf('?')<0?'?':'&')+'k='+encodeURIComponent(config.ingestKey);

    function read(storage,key){try{return JSON.parse(win[storage].getItem(key)||'null');}catch(e){return null;}}
    function write(storage,key,value){try{win[storage].setItem(key,JSON.stringify(value));}catch(e){}}
    function newId(){
      if(win.crypto&&win.crypto.randomUUID)return win.crypto.randomUUID();
      var a=win.crypto.getRandomValues(new Uint32Array(4));return Array.prototype.map.call(a,function(n){return n.toString(16).padStart(8,'0');}).join('');
    }
    function tMs(){return Math.max(0,now()-state.startedMs);}
    function event(type,data){
      dirty=true;
      var list=state.timeline;
      if(list.length>=MAX_EVENTS){
        if(MINOR[type])return;
        var i=list.findIndex(function(e){return MINOR[e.type];});if(i<0)return;list.splice(i,1);
      }
      list.push({tMs:tMs(),type:type,data:data||{}});
    }
    function count(value){return Math.max(0,Math.round(Number(value)||0));}
    // Copies the running raid's numbers into plain state. A raid with no end yet counts as an abort.
    function syncLive(){
      if(!state.live||!stats)return;
      try{var s=stats();state.live.durationMs=count(s.durationMs);state.live.kills=count(s.kills);state.live.damageTaken=count(s.damageTaken);state.live.maxStallMs=count(s.maxStallMs);state.live.perf=s.perf||null;state.live.combat=s.combat||null;if(s.progressed)state.signals.progressedObjective=true;}catch(e){}
    }
    function closeRaid(outcome,cause){
      if(!state.live)return;
      syncLive();state.live.outcome=outcome;state.live.causeOfDeath=outcome==='death'?text(cause||'Unknown',80):null;
      state.raids.push(state.live);if(state.raids.length>MAX_RAIDS)state.raids.shift();
      state.live=null;stats=null;dirty=true;
    }
    function payload(){
      syncLive();
      // Read here, not at load: this script runs before the viewport meta tag has been applied.
      state.viewport={w:win.innerWidth||0,h:win.innerHeight||0,dpr:Math.round((win.devicePixelRatio||1)*100)/100};
      return {schemaVersion:1,rev:state.rev,
        meta:{buildVersion:state.version,sessionId:state.sessionId,testerTag:state.tester,seed:state.seed,viewport:state.viewport,isTouch:state.isTouch,userAgentShort:state.ua,startedAt:new Date(state.startedMs).toISOString()},
        bossFightMetrics:{msToFirstInput:state.msToFirstInput,msToRaid1Start:state.msToRaid1Start,understoodGoalSignals:state.signals,
          raidsStarted:state.raidsStarted,startedRaid2:state.startedRaid2,raidOutcomes:state.live?state.raids.concat(state.live):state.raids},
        timeline:state.timeline,feedback:null};
    }
    function persist(){syncLive();state.lastMs=now();write('sessionStorage',SESSION_KEY,state);}
    function enqueue(item){
      var list=read('localStorage',QUEUE_KEY);if(!Array.isArray(list))list=[];
      if(list.some(function(q){return q.id===item.id&&q.rev>item.rev;}))return;
      list=list.filter(function(q){return q.id!==item.id;});list.push(item);write('localStorage',QUEUE_KEY,list.slice(-MAX_QUEUE));
    }
    function dequeue(item){
      var list=read('localStorage',QUEUE_KEY);if(!Array.isArray(list))return;
      write('localStorage',QUEUE_KEY,list.filter(function(q){return q.id!==item.id||q.rev>item.rev;}));
    }
    // text/plain keeps this a "simple" request: no CORS preflight that could be lost while the page closes.
    function post(item,failed){
      try{
        win.fetch(url,{method:'POST',body:item.body,keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain'}}).then(function(r){
          // A 4xx will never succeed later (429 will), so it is not kept.
          if(r.ok||(r.status>=400&&r.status<500&&r.status!==429))dequeue(item);else failed(item);
        }).catch(function(){failed(item);});
      }catch(e){failed(item);}
    }
    function flush(beacon){
      if(!dirty&&!state.live){persist();return;}
      state.rev++;
      var data=payload(),body=JSON.stringify(data);
      while(body.length>MAX_BODY&&data.timeline.length){data.timeline=data.timeline.slice(0,data.timeline.length>>1);body=JSON.stringify(data);}
      var item={id:state.sessionId,rev:state.rev,body:body};
      dirty=false;persist();
      if(nav.onLine===false){enqueue(item);return;}
      if(!beacon){post(item,enqueue);return;}
      var sent=false;
      try{sent=nav.sendBeacon(url,new win.Blob([body],{type:'text/plain'}));}catch(e){}
      if(!sent)enqueue(item);
    }
    function testerTag(){return text(new URLSearchParams(win.location.search).get('tester'),40);}
    function savedSession(){
      var s=read('sessionStorage',SESSION_KEY),at=now();
      return s&&s.sessionId&&Array.isArray(s.timeline)&&at-s.lastMs<=SESSION_GAP_MS&&at>=s.startedMs?s:null;
    }
    // The tag is only in the first link; the raid page knows a tester by the session the base page started.
    if(config&&config.testersOnly&&!testerTag()&&!(savedSession()||{}).tester)return null;

    function load(){
      var saved=savedSession(),at=now();
      stats=null;
      if(saved)state=saved;
      else{
        // timeOrigin, not now: the time a new player spends loading counts toward the 30 s target.
        var origin=options.now?at:Math.round((win.performance&&win.performance.timeOrigin)||at);
        state={sessionId:newId(),startedMs:Math.min(origin,at),lastMs:at,rev:0,version:version,tester:null,seed:null,
          viewport:null,isTouch:(nav.maxTouchPoints||0)>0,ua:shortUserAgent(nav.userAgent),
          msToFirstInput:null,msToRaid1Start:null,signals:{moved:false,engagedCombat:false,looted:false,progressedObjective:false,extracted:false},
          raidsStarted:0,startedRaid2:false,raids:[],live:null,timeline:[],errors:0};
      }
      closeRaid('abort'); // a raid left by closing or reloading its page
      state.tester=testerTag()||state.tester;
      if(state.seed==null)state.seed=text(new URLSearchParams(win.location.search).get('seed'),64);
      event('page_load',{page:page});persist();
    }
    // Every entry point is guarded: a logging bug must never reach the game.
    function guard(fn){return function(){try{return fn.apply(null,arguments);}catch(e){}};}

    var api={
      // info: {seed,mode,start:'voluntary'|'auto_retry'}; getStats: () => {durationMs,kills,damageTaken,maxStallMs,progressed,perf,combat} (perf, combat: nodspel/playtest-stats.js)
      raidStart:guard(function(info,getStats){
        closeRaid('abort');
        state.raidsStarted++;stats=getStats||null;fought=false;
        if(state.seed==null)state.seed=text(info.seed,64);
        if(state.msToRaid1Start==null)state.msToRaid1Start=tMs();
        var retry=info.start==='auto_retry';
        state.live={raidIndex:state.raidsStarted,mode:text(info.mode,20),start:retry?'auto_retry':'voluntary',durationMs:0,outcome:'abort',causeOfDeath:null,kills:0,lootCount:0,damageTaken:0,maxStallMs:0,perf:null,combat:null};
        event('raid_start',{raid:state.raidsStarted,mode:state.live.mode,start:state.live.start});
        // The player's own choice after a raid that really ended; not the FTUE auto-retry, not a reload.
        if(!retry&&!state.startedRaid2&&state.raids.some(function(r){return r.outcome!=='abort';})){state.startedRaid2=true;event('raid_2_start',{raid:state.raidsStarted});}
        persist();
      }),
      // One entry from the raid run log (nodspel/run-log.js), as it is recorded.
      raidEvent:guard(function(e){
        if(!state.live)return;
        var raid=state.live.raidIndex,s=state.signals;
        if(e.type==='first_move'){s.moved=true;event('first_move',{raid:raid});}
        else if(COMBAT[e.type]){s.engagedCombat=true;if(!fought){fought=true;event('first_combat',{raid:raid});}}
        else if(e.type==='loot_collected'){s.looted=true;state.live.lootCount++;event('loot_pickup',{raid:raid,item:text(e.item,40),rarity:text(e.rarity,20)});}
        else if(PROGRESS[e.type]){s.progressedObjective=true;event('objective_progress',{raid:raid,what:e.type,zone:e.zone==null?null:e.zone});}
        else if(e.type==='stall_detected')event('stall_detected',{raid:raid,ms:count(e.ms)});
      }),
      // outcome: 'extract'|'death'|'abort'
      raidEnd:guard(function(outcome,cause){
        if(!state.live)return;
        var raid=state.live.raidIndex;
        if(outcome==='extract'){state.signals.extracted=true;state.signals.progressedObjective=true;}
        closeRaid(outcome,cause);
        event(outcome,outcome==='death'?{raid:raid,cause:text(cause||'Unknown',80)}:{raid:raid});
        flush(false);
      }),
      ui:guard(function(name){event('ui_open',{ui:text(name,40)});}),
      error:guard(function(value){
        // The raid's own fatal handler reports the same error object as the window listener.
        if(value&&typeof value==='object'&&value===lastError)return;lastError=value;
        if(state.errors>=MAX_ERRORS)return;state.errors++;
        event('js_error',{message:errorText(value&&value.message?(value.name||'Error')+': '+value.message:value)});
      }),
      snapshot:guard(payload)
    };

    load();
    var firstInput=guard(function(){
      ['pointerdown','touchstart','keydown'].forEach(function(t){win.removeEventListener(t,firstInput,true);});
      if(state.msToFirstInput==null){state.msToFirstInput=tMs();dirty=true;}
    });
    ['pointerdown','touchstart','keydown'].forEach(function(t){win.addEventListener(t,firstInput,{capture:true,passive:true});});
    win.addEventListener('error',function(e){api.error(e.error||e.message);});
    win.addEventListener('unhandledrejection',function(e){api.error(e.reason);});
    doc.addEventListener('visibilitychange',guard(function(){if(doc.visibilityState==='hidden')flush(true);}));
    win.addEventListener('pagehide',guard(function(){flush(true);}));
    // Back/forward cache: this page's copy of the session is older than what the other page has saved since.
    win.addEventListener('pageshow',guard(function(e){if(e.persisted)load();}));
    win.setTimeout(guard(function(){
      var list=read('localStorage',QUEUE_KEY);if(Array.isArray(list))list.forEach(function(item){post(item,function(){});}); // stays queued on failure
    }),RETRY_DELAY_MS);
    return api;
  }

  if(typeof module!=='undefined'&&module.exports){module.exports={create:create,ingestUrl:ingestUrl,shortUserAgent:shortUserAgent,MAX_EVENTS:MAX_EVENTS,SESSION_KEY:SESSION_KEY,QUEUE_KEY:QUEUE_KEY};return;}
  root.PR_PLAYTEST=null;
  try{
    var script=root.document.currentScript,v=script&&/[?&]v=([\d.]+)/.exec(script.src);
    root.PR_PLAYTEST=create(root,root.DATA&&root.DATA.playtest,{page:script&&script.dataset.page,version:v?v[1]:null});
  }catch(e){}
})(typeof window!=='undefined'?window:globalThis);
