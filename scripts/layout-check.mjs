// Layout guardrail: drives the real game in headless Chrome at phone-landscape sizes and fails on overlapping controls,
// covered controls, controls outside the viewport, popups that don't fit, overlapping world labels and a non-full-bleed canvas.
// Usage: node scripts/layout-check.mjs   (env: LAYOUT_OUT=verify-out, CHROME_PATH=/usr/bin/google-chrome)
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {chipSave,questChipRoomOverlaps,baseBitCardRoomOverlaps} from './ftue-fixes-states.mjs';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const viewportCheck=spawnSync(process.execPath,[join(root,'scripts/viewport-check.mjs')],{cwd:root,stdio:'inherit'});
if(viewportCheck.status!==0)process.exit(viewportCheck.status??1);
const OUT=resolve(process.env.LAYOUT_OUT||join(root,'verify-out'));
const VIEWPORTS=[[844,390],[932,430],[667,375]];
// Short landscape heights for the post-raid result popup (widths 667/844/932/1024).
const RESULT_VIEWPORTS=[[667,375],[844,390],[932,430],[1024,471]];
const EXTRACT_URL=`nodspel/?seed=layout&debug=1&q=high&area=bunker&return=..%2Findex.html&gear=scout_rig&goal=${encodeURIComponent(JSON.stringify({module:'fabricator',level:1,name:'Fabricator',parts:[{id:'cable',need:2,secured:0}]}))}`;
// Notch phone in landscape (iPhone 14-class): left/right 47 px, bottom home indicator 21 px.
const INSETS={left:47,right:47,top:0,bottom:21};
const INS_ARG=()=>({...INSETS,textSel:SAFE_TEXT});
const failures=[];
// Text UI that must stay inside the safe area too (checked like controls).
const SAFE_TEXT='.progress-goal,#bitdock,.bag-panel,#level-corner,#seed-label,.round-hud,#weapon-name,#encounter-hint,.area-notice,.pickup-toast,.room-pips,#ammo-hud';
const fail=(ctx,msg)=>{failures.push(`${ctx}: ${msg}`);};

// ---- tiny static server (free port) ----
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.avif':'image/avif','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  const p=decodeURIComponent(new URL(req.url,'http://x').pathname);
  const target=resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));
  if(!target.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  try{let body=await readFile(target);const ext=extname(target);
    // Headless Chrome reports env(safe-area-inset-*) as 0. Rewrite them to a notch-landscape phone so UI that ignores the
    // insets (or hardcodes 0px) shows up as leaving the safe area. A page that sets the opt-out header (the iPhone CDP
    // safe-area check) keeps the real env() calls so Emulation.setSafeAreaInsetsOverride can resolve them live instead.
    if((ext==='.css'||ext==='.html')&&req.headers['x-real-safe-area']!=='1')body=String(body).replace(/env\(\s*safe-area-inset-(left|right|top|bottom)\s*(?:,[^()]*(?:\([^()]*\))?[^()]*)?\)/g,(_,side)=>INSETS[side]+'px');
    res.writeHead(200,{'Content-Type':types[ext]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);}
  catch{res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const BASE=`http://127.0.0.1:${server.address().port}`;

// ---- puppeteer (puppeteer, else puppeteer-core + CHROME_PATH) ----
const require=createRequire(import.meta.url);
let puppeteer,launchOpts={headless:true,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']};
try{puppeteer=require('puppeteer');}
catch{try{puppeteer=require('puppeteer-core');launchOpts.executablePath=process.env.CHROME_PATH||'/usr/bin/google-chrome';}
  catch{console.error('layout-check: install puppeteer (npm i --no-save puppeteer) or puppeteer-core + CHROME_PATH');process.exit(2);}}
if(process.env.CHROME_PATH)launchOpts.executablePath=process.env.CHROME_PATH;
await mkdir(OUT,{recursive:true});
const browser=await puppeteer.launch(launchOpts);

// ---- in-page collectors (serialised into the page) ----
function collect(extraSel,ins={left:0,right:0,top:0,bottom:0}){
  const vw=innerWidth,vh=innerHeight,items=[];
  const sel='button,a[href],[role=button],input,select,textarea,.tab,[onclick]'+(extraSel?','+extraSel:'');
  const name=el=>(el.id?'#'+el.id:el.tagName.toLowerCase())+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).slice(0,2).join('.'):'')+((el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,18)?` "${(el.getAttribute('aria-label')||el.textContent).trim().replace(/\s+/g,' ').slice(0,18)}"`:'');
  // an open modal layer (splash, popup, mission panel, settings menu) is the only thing that can be tapped
  const shown=e=>!e.hidden&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
  const layers=[...document.querySelectorAll('#splash,#overlay,#mission-panel,#settings-menu,.pop-x.mission-x,#tutorial,#round-over,#inventory,#swap-row,#fatal')].filter(shown);
  for(const el of document.querySelectorAll(sel)){
    if(el.matches('#overlay,#splash,.pop-backdrop,#tutorial,#round-over,#inventory,#fatal'))continue;
    if(layers.length&&!layers.some(l=>l.contains(el)))continue;
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity<.05||(cs.pointerEvents==='none'&&!el.matches(ins.textSel||'#__none'))||el.closest('[hidden]')||!el.getClientRects().length)continue;
    const r=el.getBoundingClientRect();if(r.width<4||r.height<4)continue;
    let c={l:-1e9,t:-1e9,r:1e9,b:1e9},scrolls=false;
    for(let p=el.parentElement;p&&p!==document.documentElement;p=p.parentElement){
      const o=getComputedStyle(p);
      if(/auto|scroll/.test(o.overflowX+o.overflowY))scrolls=true;
      if(o.overflowX!=='visible'||o.overflowY!=='visible'){const pr=p.getBoundingClientRect();let pt=pr.top,pb=pr.bottom;
        if(p.id==='app'){ // v1.78 floating HUD: #app is full-bleed, so scrolling content hidden under the chips/buttons counts as scrolled away
          const tb=document.getElementById('topbar'),nv=document.getElementById('tabs');
          if(scrolls&&tb&&tb.offsetHeight)pt=Math.max(pt,tb.getBoundingClientRect().bottom);
          if(scrolls&&nv&&nv.offsetHeight)pb=Math.min(pb,nv.getBoundingClientRect().top);}
        c={l:Math.max(c.l,pr.left),t:Math.max(c.t,pt),r:Math.min(c.r,pr.right),b:Math.min(c.b,pb)};}
    }
    // pannable world content (base plates, world-map regions) may legitimately sit under HUD panels / scroll away
    const world=el.matches('.mapspot,.wm-region,.wm-beacon,.wm-label');
    // `outside` is judged on the ORIGINAL rect: clipping or being parked off-screen must not hide overflow. Only content
    // inside a scroller (or pannable world content) may legitimately be scrolled/clipped away.
    const outside=!world&&!scrolls&&(r.left<-1||r.top<-1||r.right>vw+1||r.bottom>vh+1);
    const v=scrolls||world?{l:Math.max(r.left,c.l),t:Math.max(r.top,c.t),r:Math.min(r.right,c.r),b:Math.min(r.bottom,c.b)}:{l:r.left,t:r.top,r:r.right,b:r.bottom};
    if(!outside&&(v.r<=v.l||v.b<=v.t||(v.r-v.l)*(v.b-v.t)<.6*r.width*r.height))continue;   // scrolled/clipped away
    if(!outside&&(v.r<=0||v.l>=vw||v.b<=0||v.t>=vh))continue;                               // parked fully off-screen
    const top=outside?null:document.elementFromPoint((v.l+v.r)/2,(v.t+v.b)/2);
    const covered=!!top&&!(top===el||el.contains(top)||top.contains(el));
    const unsafe=!world&&!outside&&!scrolls&&(r.left<ins.left-1||r.right>vw-ins.right+1||r.top<ins.top-1||r.bottom>vh-ins.bottom+1);
    // text-only HUD panels (SAFE_TEXT) are checked for the safe area and the viewport only, not as tappable controls
    if(ins.textSel&&el.matches(ins.textSel)&&!el.matches('button,a[href],[role=button],input')){items.push({n:name(el),l:v.l,t:v.t,r:v.r,b:v.b,el,world:true,textOnly:true,outside,unsafe,covered:null});continue;}
    items.push({n:name(el),l:v.l,t:v.t,r:v.r,b:v.b,el,world,outside,unsafe,covered:covered&&!world?name(top):null});
  }
  // drop wrappers: if an item contains another item it's a container, not a competing control
  const res=[];
  for(const a of items){res.push({n:a.n,l:a.l,t:a.t,r:a.r,b:a.b,covered:a.covered,
    outside:a.outside,unsafe:a.unsafe,
    overlaps:a.textOnly?[]:items.filter(o=>o!==a&&!o.textOnly&&!o.el.contains(a.el)&&!a.el.contains(o.el)&&a.world===o.world&&Math.min(a.r,o.r)-Math.max(a.l,o.l)>2&&Math.min(a.b,o.b)-Math.max(a.t,o.t)>2&&items.indexOf(o)>items.indexOf(a)).map(o=>o.n)});}
  return res;
}
function popupFit(){
  const vw=innerWidth,vh=innerHeight,out=[];
  for(const el of document.querySelectorAll('#overlay .pop-card,#mission-panel,#settings-menu,.inventory-card,.swap-row,.tutorial-card,.round-card')){
    if(el.closest('[hidden]')||!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;
    const r=el.getBoundingClientRect();if(r.width<4)continue;
    const x=el.querySelector(':scope>.pop-x'),xr=x&&x.getBoundingClientRect();
    out.push({n:(el.id?'#'+el.id:'.'+el.className.split(' ')[0]),scroll:el.scrollHeight>el.clientHeight+1,
      outside:r.left<-1||r.top<-1||r.right>vw+1||r.bottom>vh+1||(xr&&(xr.left<-1||xr.top<-1))});
  }
  // quest detail buttons (RAID / HAND IN / Track) must sit fully inside the detail pane, which does not scroll
  for(const d of document.querySelectorAll('.qlog .qdet')){
    const dr=d.getBoundingClientRect();
    for(const b of d.querySelectorAll('.qact button')){const r=b.getBoundingClientRect();
      out.push({n:'.qdet '+b.textContent.trim(),scroll:false,outside:r.left<dr.left-1||r.right>dr.right+1||r.top<dr.top-1||r.bottom>dr.bottom+1||r.bottom>vh+1||r.height<43});}
  }
  return out;
}

// World-space overlays: every label in #world-labels (loot, node, exit, enemy badge + health bar ...), their nested bars/meters, the
// player bars and transient notices must not overlap each other, nor the HUD (timer, bag, dash, sticks ...). Real client rects.
function worldOverlaps(){
  const vis=e=>!e.hidden&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden'&&+getComputedStyle(e).opacity>.05&&e.getClientRects().length;
  const box=(e,k,t)=>{const r=e.getBoundingClientRect();return {k,e,t:t||e.textContent.trim().replace(/\s+/g,' ').slice(0,28)||e.id,l:r.left,tp:r.top,r:r.right,b:r.bottom};};
  const sel=s=>[...document.querySelectorAll(s)].filter(vis);
  const L=sel('#world-labels>*:not(.enemy-damage):not(.enemy-hit-flash):not(.kill-marker)').map(e=>box(e,'label')).filter(r=>r.t)
    .concat(sel('#world-labels .enemy-health-bar,#world-labels .node-meter').map(e=>box(e,'bar',`${e.closest('.node-label')?.textContent.trim().slice(0,16)||e.id} ${e.className}`)))
    .concat(sel('.area-notice,#encounter-hint,#kit-toast,#bag-toast,#gear-toast,#goal-pickup,.pickup-toast,#level-toast,#extract-toast').map(e=>box(e,'notice'))).filter(r=>r.r-r.l>2&&r.b-r.tp>1);
  const H=sel('.round-hud,#level-corner,.bag-panel,#dash,#bit-distract,#tool-btn,#abandon,#reset,#use-kit,#ammo-hud,#weapon-name,.stick').map(e=>box(e,'hud')).filter(r=>r.r-r.l>2);
  const hit=(a,o)=>Math.min(a.r,o.r)-Math.max(a.l,o.l)>2&&Math.min(a.b,o.b)-Math.max(a.tp,o.tp)>2;
  const out=[];
  for(let i=0;i<L.length;i++){
    for(let j=i+1;j<L.length;j++)if(!L[i].e.contains(L[j].e)&&!L[j].e.contains(L[i].e)&&hit(L[i],L[j]))out.push(`${L[i].k} "${L[i].t}" overlaps ${L[j].k} "${L[j].t}"`);
    for(const h of H)if(hit(L[i],h))out.push(`${L[i].k} "${L[i].t}" overlaps HUD ${h.t}`);
  }
  return out;
}
// the boot loader (raid + base) covers everything until the first frame; checks and screenshots wait for it to be gone
const loaderGone=page=>page.waitForFunction(()=>!document.getElementById('boot-loader'),{timeout:20000}).catch(()=>fail('loader','boot loader never went away'));
// Base shell must fill the visual viewport: #phone covers it and the bottom tab bar sits at the true bottom, leaving no dead band
// (only the real safe-area inset lives INSIDE #tabs as padding, so its bottom edge still reaches the viewport bottom).
function shellFill(){
  const vh=innerHeight,vv=window.visualViewport,ph=document.getElementById('phone'),tabs=document.getElementById('tabs');
  const pr=ph&&ph.getBoundingClientRect(),shown=tabs&&getComputedStyle(tabs).display!=='none'&&tabs.getClientRects().length,tr=shown&&tabs.getBoundingClientRect();
  return {vh,vvh:vv?vv.height:vh,phoneTop:pr&&pr.top,phoneBottom:pr&&pr.bottom,tabsBottom:tr?tr.bottom:null,tabsTop:tr?tr.top:null,bodyH:document.body.getBoundingClientRect().height};
}
async function checkShell(page,ctx){
  const m=await page.evaluate(shellFill);
  if(m.phoneBottom==null){fail(ctx,'#phone missing');return;}
  if(Math.abs(m.phoneTop)>1||Math.abs(m.phoneBottom-m.vh)>1)fail(ctx,`#phone (${Math.round(m.phoneTop)} to ${Math.round(m.phoneBottom)}) does not fill the viewport height ${m.vh}`);
  if(m.tabsBottom!=null){
    const gap=m.vh-m.tabsBottom;
    if(gap>2)fail(ctx,`dead band of ${Math.round(gap)}px below #tabs (tabs bottom ${Math.round(m.tabsBottom)}, viewport ${m.vh}; at most the ${INSETS.bottom}px safe-area inset may sit under the buttons, inside the bar)`);
    if(gap<-2)fail(ctx,`#tabs bottom ${Math.round(m.tabsBottom)} is below the viewport bottom ${m.vh}`);
  }
}
async function report(page,ctx,extraSel=''){
  await loaderGone(page);
  if(/^base /.test(ctx))await checkShell(page,ctx);
  for(const it of await page.evaluate(collect,extraSel+(extraSel?',':'')+SAFE_TEXT,INS_ARG())){
    if(it.unsafe)fail(ctx,`${it.n} is outside the safe area (${Math.round(it.l)},${Math.round(it.t)} to ${Math.round(it.r)},${Math.round(it.b)}; insets L${INSETS.left} R${INSETS.right} B${INSETS.bottom})`);
    if(it.covered)fail(ctx,`${it.n} is covered by ${it.covered}`);
    if(it.outside)fail(ctx,`${it.n} leaves the viewport (${Math.round(it.l)},${Math.round(it.t)} to ${Math.round(it.r)},${Math.round(it.b)})`);
    for(const o of it.overlaps)fail(ctx,`${it.n} overlaps ${o}`);
  }
  for(const p of await page.evaluate(popupFit)){
    if(p.outside)fail(ctx,`popup ${p.n} does not fit inside the viewport`);
    if(p.scroll&&p.n!=='#mission-panel')fail(ctx,`popup ${p.n} needs its own scroll (scrollHeight > clientHeight)`);
  }
}
// never screenshot mid-fade: wait until the splash is gone, then assert it really is (no half-transparent overlay left)
const shot=async(page,name)=>{
  await loaderGone(page);
  await page.evaluate(()=>{if(window.A)A.startFtueDirect=()=>{};});await page.evaluate(()=>document.getElementById('splash')?.click());
  await page.waitForFunction(()=>!document.getElementById('splash'),{timeout:8000}).catch(()=>{});
  const left=await page.evaluate(()=>{const s=document.getElementById('splash');return s?getComputedStyle(s).opacity:null;});
  if(left!==null)fail(`${name}`,`splash still in DOM (opacity ${left}) when base should be interactive`);
  return page.screenshot({path:join(OUT,name+'.png')});
};
const settle=ms=>new Promise(r=>setTimeout(r,ms));
// Resolves after two requestAnimationFrame callbacks: at least one full game frame has rendered.
const nextFrames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
async function newPage(w,h){
  // Isolated context so one raid scenario cannot leak localStorage (FTUE hint
  // completion) or a dangling Chromium touch into the next.
  const context=await browser.createBrowserContext();
  const page=await context.newPage();
  const close=page.close.bind(page);
  page.close=async()=>{try{await close.call(page,{runBeforeUnload:false});}finally{await context.close().catch(()=>{});}};
  await page.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  page.on('pageerror',e=>{console.log('  pageerror',String(e).slice(0,160));fail('pageerror',String(e).slice(0,160));});
  return page;
}

// ---- base (meta) ----
const PROGRESSED="document.getElementById('splash')?.click();S.ftuePath=false;S.introSeen=true;S.beat=PROG.beats.length-1;S.modules.rebirth_core=1;S.modules.fabricator=1;S.roomUnlocks.fabricator=true;S.bitCardsSeen={core_restored:true,first_death:true,fabricator_built:true,raid_briefing:true,quest_intro:true,vault_intro:true};S.baseState=D.baseStates[D.baseStates.length-1].id;session.screen='base';refresh();document.querySelectorAll('#overlay').forEach(o=>o.remove());";
// v1.77 stash: stuffed stash (OVERFLOW + usage icons), sell/recycle popup, quest-warning confirm, quick-clean popup.
const STUFF='S.modules.storage=0;S.stash={cable:7,fuse:10,scrap_alloy:20,servo:10,med_gel:10,bio_sample:10,power_cell:5,polymer_plate:10,circuit_board:10,optical_sensor:5,memory_module:5,purification_filter:5,hydraulic_component:5,transmitter:3,power_relay:5,tidal_coil:5,frost_glass:5,core_ash:3,prewar_relic:5};S.fir={polymer_plate:10,scrap_alloy:4};S.chains={bunker:{step:2,prog:0}};';
// Chip regressions also run at taller/narrower landscape sizes. Portrait uses the rotate guard.
async function baseChipRun([w,h]){
  for(const built of [false,true]){
    const state=built?'chip-guard-duty':'chip-fabricator-locked',ctx=`base ${w}x${h} ${state}`;
    console.log(ctx);
    const page=await newPage(w,h);
    await page.evaluateOnNewDocument(()=>{sessionStorage.setItem('pr_splash_seen',String(Date.now()));window.PR_NAVIGATE=()=>{};});
    await page.goto(BASE+'/index.html',{waitUntil:'load'});
    await page.waitForFunction(()=>window.A);
    const st=await page.evaluate(()=>({st:freshState(),beats:PROG.beats}));
    const save=chipSave(st.st,st.beats,built);
    await page.evaluateOnNewDocument(save=>localStorage.setItem('pr_meta_save',JSON.stringify(save)),save);
    await page.reload({waitUntil:'load'});await loaderGone(page);await settle(350);
    await page.evaluate(()=>{A.startFtueDirect=()=>{};document.getElementById('splash')?.remove();closeAllPopups();session.screen='base';refresh();});
    await page.evaluate(()=>document.fonts.ready);await settle(100);
    const expected=built?'Guard Duty':'Fabricator';
    const text=await page.$eval('.baseviewer>.progress-goal,.baseviewer>.goalpill',e=>e.textContent);
    if(!text.includes(expected))fail(ctx,`wrong goal state: ${text}`);
    for(const error of await page.evaluate(questChipRoomOverlaps))fail(ctx,error);
    await shot(page,`base-${w}x${h}-${state}`);
    if(!built){
      await page.evaluate(()=>{const card=document.querySelector('section.progress-goal');if(card){card.classList.add('open');placeBaseGoal(document.querySelector('.baseviewer'));}});
      for(const error of await page.evaluate(questChipRoomOverlaps))fail(ctx+' expanded',error);
      await page.evaluate(()=>{document.querySelector('section.progress-goal')?.classList.remove('open');placeBaseGoal(document.querySelector('.baseviewer'));});
    }
    if(!built){
      // Affordable FTUE unlocks retain a labelled action, clear of room hitboxes.
      await page.evaluate(()=>{
        S.ftuePath=true;const cost=MODS.fabricator.levels[0].cost;
        Object.assign(S.stash,cost.items);S.cur.scrap=cost.scrap;refresh();
      });
      await settle(100);
      const label=await page.$eval('.progress-goal button',el=>el.textContent);
      if(!label.includes('BUILD FABRICATOR'))fail(ctx,'affordable unlock is missing its labelled BUILD button');
      for(const error of await page.evaluate(questChipRoomOverlaps))fail(ctx+' affordable BUILD',error);
      await shot(page,`base-${w}x${h}-affordable-build`);
    }
    // Real room taps select a room; the chip cannot intercept them.
    const target=await page.$eval('[data-room="fabricator"]',e=>{const b=e.getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2};});
    await page.touchscreen.tap(target.x,target.y);await settle(80);
    if(!await page.$('.baseviewer .mapspot.selected[data-room="fabricator"]'))fail(ctx,'Fabricator room tap did not select the room');
    await page.evaluate(()=>selectBaseSpot(null));
    // Cover map pan/zoom and orientation resize without changing the camera implementation.
    for(const [x,y,zoom] of [[.35,.35,1],[.65,.65,1.4],[.5,.5,2]]){
      await page.evaluate(([x,y,zoom])=>{session.camera={x,y,zoom};session.cameraLayoutFn();},[x,y,zoom]);
      for(const error of await page.evaluate(questChipRoomOverlaps))fail(ctx+' panned',error);
    }
    await page.setViewport({width:h,height:w,isMobile:true,hasTouch:true,deviceScaleFactor:1});await settle(120);
    const guarded=await page.evaluate(()=>!!document.getElementById('rotate')?.offsetHeight);
    if(!guarded)fail(ctx+' rotated','portrait rotate guard is missing');
    for(const error of await page.evaluate(questChipRoomOverlaps))fail(ctx+' rotated',error);
    await page.close();
  }
}

async function baseBriefingRun([w,h]){
  for(const id of ['fabricator','storage']){
    const ctx=`base BIT briefing ${id} ${w}x${h}`,page=await newPage(w,h);console.log(ctx);
    await page.evaluateOnNewDocument(()=>{sessionStorage.setItem('pr_splash_seen',String(Date.now()));window.PR_NAVIGATE=()=>{};});
    await page.goto(BASE+'/index.html',{waitUntil:'load'});await page.waitForFunction(()=>window.A);
    await page.evaluate(id=>{
      PRBitCard.dismiss();document.getElementById('splash')?.remove();closeAllPopups();A.startFtueDirect=()=>{};
      S.introSeen=true;S.ftuePath=true;S.raids=1;S.modules.rebirth_core=1;S.modules.fabricator=id==='storage'?1:0;S.modules.storage=0;
      S.baseState='core_habitable';S.beat=PROG.beats.findIndex(b=>b.id==='raid_1')+1;S.bitCardsSeen={core_restored:true,raid_briefing:id==='storage',fabricator_built:true,vault_intro:false};
      S.stash={};S.cur.scrap=0;A.go('base');
    },id);
    await page.evaluate(()=>document.fonts.ready);await settle(350);
    for(const error of await page.evaluate(baseBitCardRoomOverlaps))fail(ctx,error);
    await shot(page,`base-briefing-${id}-${w}x${h}`);
    await page.evaluate(id=>{const cost=MODS[id].levels[0].cost;Object.assign(S.stash,cost.items);S.cur.scrap=cost.scrap;refresh();},id);
    await settle(100);
    for(const error of await page.evaluate(baseBitCardRoomOverlaps))fail(ctx+' affordable',error);
    await shot(page,`base-briefing-${id}-affordable-${w}x${h}`);await page.close();
  }
}

async function baseRun([w,h]){
  const tag=`base ${w}x${h}`;console.log(tag);
  for(const mode of ['fresh','progressed']){
    const page=await newPage(w,h);
    await page.goto(BASE+'/index.html',{waitUntil:'load'});await settle(900);
    if(mode==='progressed')await page.evaluate(PROGRESSED);
    // v2.28.33: PLAY is gone -- every start screen (full flight or lite water) now waits for the
    // single tap-anywhere prompt, then taps #splash itself like a player would.
    if(mode==='fresh'){await page.waitForSelector('#splash-prompt',{visible:true,timeout:6000}).catch(()=>{});await new Promise(r=>setTimeout(r,2600));await page.evaluate(()=>document.getElementById('splash')?.click());}
    if(mode==='fresh')await page.waitForFunction(()=>{const s=document.getElementById('splash');return !s||!s.isConnected;},{timeout:8000}).catch(e=>fail(`${tag} fresh landing`,`splash never went away: ${String(e).slice(0,60)}`));
    await settle(300);
    await report(page,`${tag} ${mode} landing`);await shot(page,`base-${w}x${h}-${mode}-landing`);
    if(mode==='progressed'){
      const steps=[['base','A.go("base")'],['prep','A.go("prep")'],['stash','A.go("stash")'],['vendor','A.go("vendor")'],['bit','A.go("bit")'],['worldmap','A.go("worldmap")'],['worldmap-new','S.modules.rebirth_core=2;S.areaScouted={archipelago:true};S.areaSeen={};session.screen="base";session.wmCam=null;A.go("worldmap")'],['prep-new','S.modules.rebirth_core=2;S.areaScouted={archipelago:true};S.areaSeen={};A.go("prep")'],['operator','A.go("operator")'],
        ['prep-mission','A.go("prep");A.planToggle(true)'],['prep-slot','A.go("prep");A.pickSlot("weapon")'],
        ['pop-core','A.go("base");A.openBuilding("rebirth_core")'],['pop-fabricator','A.go("base");A.openBuilding("fabricator")'],['pop-storage','A.go("base");A.openBuilding("storage")'],['pop-room-locked','A.go("base");A.openRoom("bit_bay")'],['pop-quarters','S.roomUnlocks.living_quarters=true;A.go("base");A.openRoom("living_quarters")'],['pop-quarters-rested','S.roomUnlocks.living_quarters=true;A.go("base");A.openRoom("living_quarters");A.rest()'],['pop-vest-missing','A.go("base");S.stash.polymer_plate=0;S.stash.scrap_alloy=0;S.cur.scrap=0;A.craftConfirm("armor_patch")'],['pop-fabricator-l2','S.modules.fabricator=2;S.modules.rebirth_core=2;S.cur.scrap=300;A.go("base");A.openRoom("fabricator")'],
        ['reward-fab','A.go("base");{const b=S.modules.bit_bay;S.modules.bit_bay=0;overlay(upgradeRewardHtml("fabricator",1,false),null,"reward");S.modules.bit_bay=b;}'],['reward-storage','A.go("base");overlay(upgradeRewardHtml("storage",2,false),null,"reward")'],
        ['pop-quests','A.go("base");A.questLog("bunker",0)'],['pop-quests-daily','A.go("base");A.questLog("daily")'],['pop-handin','A.go("base");A.handInDemo()'],['pop-handin-extract','A.go("base");A.handInDemo("extract")'],['pop-quests-fir','A.questLogDemo()'],['pop-quests-late','A.go("base");S.debugAreas=true;S.chains.archipelago={step:4,prog:1};A.questLog("archipelago",4)'],
        ['stash-stuffed',STUFF+'A.go("stash")'],['pop-stash-sell',STUFF+'A.go("stash");A.openStashItem("cable");A.stashQty(1)'],['pop-stash-warn',STUFF+'A.go("stash");A.openStashItem("polymer_plate");A.stashQty(0);A.stashAct("sell")'],['pop-stash-free',STUFF+'A.go("stash");A.openStashItem("basic_carbine")'],['pop-stash-clean',STUFF+'A.go("stash");A.openQuickClean()'],
        ['settings','A.go("base");document.getElementById("menubtn").click()'],
        ['profiles','A.go("base");document.getElementById("menubtn").click();document.getElementById("profiles-btn").click()'],
        ['profiles-import','A.go("base");A.openProfiles();A.profilesToggleImport()']];
      for(const [name,js] of steps){
        try{await page.evaluate(`closeAllPopups();A.planToggle(false);${js}`);}catch(e){fail(`${tag} ${name}`,`action threw: ${String(e).slice(0,100)}`);continue;}
        await settle(name==='worldmap-new'?1300:name==='pop-quests-late'?800:350);await report(page,`${tag} ${name}`);await shot(page,`base-${w}x${h}-${name}`);
        if(name==='worldmap-new'){
          const gap=await page.evaluate(()=>{
            const a=document.querySelector('.wm-label[data-label="bunker"]').getBoundingClientRect();
            const b=document.querySelector('.wm-label[data-label="archipelago"]').getBoundingClientRect();
            return a.left<b.right&&a.right>b.left ? b.top-a.bottom : Infinity;
          });
          if(gap<4)fail(`${tag} worldmap-new`,'Bunker and new Archipelago labels need a visible gap');
        }
        if(name==='settings'){
          const checkSettings=()=>{
            const errors=[],menu=document.getElementById('settings-menu'),phone=document.getElementById('phone');
            const visible=el=>{
              if(!el||el.hidden)return false;
              for(let p=el;p;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||+s.opacity===0)return false;}
              const r=el.getBoundingClientRect(),s=getComputedStyle(el);
              if(!r.width||!r.height||r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth||s.visibility==='hidden'||+s.opacity===0)return false;
              const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
              return !!hit&&(el.contains(hit)||hit.contains(el));
            };
            if(!visible(menu))errors.push('settings menu is invisible or outside viewport');
            if(!visible(document.getElementById('menubtn')))errors.push('settings gear/HUD disappeared');
            if(phone.scrollTop!==0||phone.scrollLeft!==0)errors.push('shell scrolled the HUD away');
            const hud=document.getElementById('topbar').getBoundingClientRect();
            if(hud.top<0||hud.bottom>innerHeight)errors.push('top HUD moved outside viewport');
            if(menu.querySelectorAll('.audio-settings input').length!==7)errors.push('missing master, volume or mute controls');
            return errors;
          };
          for(const error of await page.evaluate(checkSettings))fail(`${tag} settings`,error);
          const hiddenAudio=await page.evaluate(()=>[...document.querySelectorAll('.audio-settings input')].filter(el=>{
            const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
            return !hit||!(el.contains(hit)||hit.contains(el));
          }).map(el=>el.getAttribute('aria-label')));
          for(const label of hiddenAudio)fail(`${tag} settings`,`audio control is not visible: ${label}`);
          await page.evaluate(()=>{const body=document.querySelector('#settings-menu .audio-menu-body');body.scrollTop=body.scrollHeight;});
          await settle(100);
          for(const error of await page.evaluate(checkSettings))fail(`${tag} settings scrolled`,error);
          await shot(page,`base-${w}x${h}-settings-scrolled`);
        }
        if(name==='base'){ // v1.67: room plates never sit under the goal card
          // v2.28.0 Clean Base UI: with nothing selected the bunker art fills >=80% of the screen, no bottom bar/nameplates, rooms >=44px hit areas.
          const env=await page.evaluate(()=>{let ok=0,n=0;const W=innerWidth,H=innerHeight;for(let x=4;x<W;x+=W/40)for(let y=4;y<H;y+=H/30){n++;const e=document.elementFromPoint(x,y);if(e&&(e.matches('.baseplate,.baseviewer,.baseworld')||e.closest('.mapspot')))ok++;}
            const small=[...document.querySelectorAll('.baseworld .mapspot')].filter(p=>{const r=p.getBoundingClientRect();return r.width&&(r.width<44||r.height<44);}).map(p=>p.getAttribute('aria-label'));
            const tabs=[...document.querySelectorAll('#tabs>button')].filter(b=>b.offsetWidth&&!b.classList.contains('nav-prep')).length;
            const plates=[...document.querySelectorAll('.baseworld .mapspot .tag b')].filter(b=>b.offsetWidth).map(b=>b.textContent);
            return {pct:ok/n*100,small,tabs,plates,sel:!!document.querySelector('.mapspot.selected')};});
          console.log(`  ${tag} base environment ${env.pct.toFixed(1)}%`);
          if(!env.sel&&env.pct<80)fail(`${tag} base`,`environment covers only ${env.pct.toFixed(1)}% of the screen (need >=80%)`);
          for(const l of env.small)fail(`${tag} base`,`room hit area "${l}" below 44px`);
          if(env.tabs)fail(`${tag} base`,`${env.tabs} bottom-bar buttons visible besides RAID`);
          if(!env.sel&&env.plates.length>1)fail(`${tag} base`,`permanent nameplates visible: ${env.plates.join(', ')}`);
          const hit=await page.evaluate(()=>{const c=document.querySelector('.s-base .progress-goal'),vw=document.querySelector('.baseviewer'),nav=document.getElementById('tabs'),tbar=document.getElementById('topbar');if(!c||!vw)return [];
            const a=c.getBoundingClientRect(),v=vw.getBoundingClientRect(),n=nav&&nav.offsetHeight?nav.getBoundingClientRect():null,tbr=tbar&&tbar.offsetHeight?tbar.getBoundingClientRect():null,ov=(x,y)=>Math.min(x.right,y.right)-Math.max(x.left,y.left)>2&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>2,out=[];
            for(const p of document.querySelectorAll('.baseworld .mapspot.plate')){const r=p.getBoundingClientRect(),t=(p.querySelector('b')||p).textContent.trim();
              if(ov(a,r))out.push(t+'" sits under the goal card');else if(n&&ov(n,r))out.push(t+'" sits under the nav bar');else if(tbr&&!p.classList.contains('gate')&&ov(tbr,r))out.push(t+'" sits under the top chips');
              else if(!p.classList.contains('gate')&&(r.left<v.left-1||r.right>v.right+1||r.top<v.top-1||r.bottom>v.bottom+1))out.push(t+'" is not fully inside the viewer');}
            return out;});
          for(const t of hit)fail(`${tag} ${name}`,`room plate "${t}`);
          // v2.26.1 bug lint (owner phone 820x377): selected-room action sheet never overlaps RAID/menu, its buttons never overlap its text, >=44px.
          const sheetErr=await page.evaluate(()=>{const c=document.querySelector('.core-spot');if(!c||typeof selectBaseSpot!=='function')return [];selectBaseSpot(c);
            const R=e=>e&&e.offsetWidth?e.getBoundingClientRect():null,ov=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>0&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0,out=[];
            const sh=R(document.querySelector('.roomsheet'));if(!sh){selectBaseSpot(null);return ['no action sheet after selecting the Core'];}
            if(ov(sh,R(document.querySelector('#tabs .nav-prep'))))out.push('action sheet overlaps the RAID button');
            if(ov(sh,R(document.querySelector('.basemenu-btn'))))out.push('action sheet overlaps the menu button');
            const txt=[...document.querySelectorAll('.roomsheet .rs-head > *')].map(R).filter(Boolean);
            for(const b of document.querySelectorAll('.roomsheet button')){const r=R(b);if(!r)continue;const l=b.textContent.trim()||b.getAttribute('aria-label');
              if(r.width<44||r.height<44)out.push(`sheet button "${l}" below 44px`);if(txt.some(t=>ov(r,t)))out.push(`sheet button "${l}" overlaps the title/level/cost text`);
              if(r.left<sh.left-1||r.right>sh.right+1)out.push(`sheet button "${l}" overflows the sheet`);}
            selectBaseSpot(null);return out;});
          for(const e of sheetErr)fail(`${tag} base sheet`,e);
        }
      }
    }
    await page.close();
  }
}

// 3D menu smoke: exercise the real Three.js preview on iPhone landscape.
async function cinematicPrep3DRun([w,h]){
  const tag="prep 3D "+w+"x"+h;console.log(tag);
  const page=await newPage(w,h);
  try{
    await page.goto(BASE+'/index.html?preview=deploy',{waitUntil:'load'});
    await loaderGone(page);
    await page.waitForFunction(()=>{
      const h=document.getElementById('pr-operator-stage');
      return !!(h&&h.dataset.menuModel==='op01-menu'&&h.dataset.bit==='3d'&&h.querySelector('canvas'));
    },{timeout:17000}).catch(e=>fail(tag,"real 3D menu and BIT failed to mount: "+String(e).slice(0,90)));
    const before=await page.evaluate(()=>{
      const h=document.getElementById('pr-operator-stage');
      return {yaw:Number(h?.dataset.rotation),nCanvas:h?.querySelectorAll('canvas').length||0,
        width:h?.getBoundingClientRect().width||0,height:h?.getBoundingClientRect().height||0};
    });
    if(before.nCanvas!==1 || before.width<80 || before.height<100)
      fail(tag,"3D canvas not placed in hero area: "+JSON.stringify(before));
    const composition=await page.evaluate(()=>{
      const hero=document.querySelector('.lobby-hero');
      const left=document.querySelector('.lobby-side.left');
      const right=document.querySelector('.lobby-side.right');
      const img=left?.querySelector('.pr-weapon-render');
      const art=hero?.querySelector('.hero-art');
      const canvas=hero?.querySelector('canvas');
      const stage=document.getElementById('pr-operator-stage');
      return {heroWidth:hero?.getBoundingClientRect().width||0,
        leftWidth:left?.getBoundingClientRect().width||0,
        rightWidth:right?.getBoundingClientRect().width||0,
        pngHidden:art&&getComputedStyle(art).opacity==='0',
        canvasVisible:canvas&&getComputedStyle(canvas).opacity==='1',
        poseReady:stage?.dataset.presentation==='ready',
        model:stage?.dataset.menuModel,
        weaponSrc:img?.getAttribute('src')||'',
        weaponLoaded:!!img?.naturalWidth,
        allSlots:['weapon','armor','c1','c2'].every(k=>!!left?.querySelector('[data-slot="'+k+'"]'))};
    });
    // Raid prep in steps (Graff playtest, 10 Dec 2026) puts the GEAR card beside the operator by design;
    // Robert approved 11 Dec: the stage only has to stay clearly wider than that card (was 1.8x).
    if(composition.heroWidth<=composition.leftWidth*1.2 ||
       composition.heroWidth<=composition.rightWidth*1.2)
      fail(tag,"approved character stage was squeezed by side panels: "+JSON.stringify(composition));
    if(!composition.pngHidden||!composition.canvasVisible||!composition.poseReady)
      fail(tag,"3D first-frame handoff is not clean: "+JSON.stringify(composition));
    if(!composition.weaponSrc.includes('assets/weapons/')||!composition.weaponLoaded||!composition.allSlots)
      fail(tag,"real featured weapon or selectable equipment missing: "+JSON.stringify(composition));
    // Keep an unrotated visual capture as the primary owner-facing pose QA.
    // Previously only the post-drag angle was captured, hiding the
    // end-on/vertical-looking gun seen at the default Deploy angle.
    await settle(300);
    await shot(page,"base-"+w+"x"+h+"-cinematic-deploy-3d-default");
    await page.evaluate(()=>{
      const host=document.getElementById('pr-operator-stage');
      if(!host)return;
      const r=host.getBoundingClientRect(),x=r.left+r.width*.5,y=r.top+r.height*.5;
      const ev=(type,xx)=>host.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,pointerId:3,pointerType:'touch',
        button:0,clientX:xx,clientY:y
      }));
      ev('pointerdown',x);ev('pointermove',x+94);ev('pointerup',x+94);
    });
    const after=Number(await page.$eval('#pr-operator-stage',h=>h.dataset.rotation));
    if(!Number.isFinite(after)||Math.abs(after-before.yaw)<.5)
      fail(tag,"touch drag did not rotate 3D operator ("+before.yaw+" -> "+after+")");
    await settle(450);
    await shot(page,"base-"+w+"x"+h+"-cinematic-deploy-3d-rotated");
  }finally{await page.close();}
}

// ---- raid (Node Raid) ----

// Gameplay sweep: walk the player from the start to each node in small steps (as real movement does) and sample the
// world labels every frame-ish. Fails on labels overlapping each other in ANY sample, and on flicker: a label that
// toggles visibility 3+ times, or jumps more than 40 px between two samples while the camera only moves a little.
function sampleLabels(){
  window.__lc=window.__lc||0;
  const vis=e=>!e.hidden&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden'&&+getComputedStyle(e).opacity>.05&&e.getClientRects().length;
  const out={labels:{},overlaps:[],at:performance.now()},L=[];
  for(const e of document.querySelectorAll('#world-labels>*:not(.enemy-damage):not(.enemy-hit-flash):not(.kill-marker)')){
    if(!e.dataset.lc)e.dataset.lc=String(++window.__lc);
    const v=!!vis(e),r=e.getBoundingClientRect(),t=e.textContent.trim().replace(/\s+/g,' ').slice(0,24);
    // timed hazards (shock pads) switch on and off by design: they count for overlaps, not for flicker
    out.labels[e.dataset.lc]={v,x:r.left+r.width/2,y:r.top+r.height/2,t:t||'.'+String(e.className).split(' ').slice(0,2).join('.'),timed:e.matches('.hazard-label')};
    // kill marks and other icon-only labels have no caption; they are pinned to the body on purpose
    if(v&&r.width>2&&r.height>2&&t)L.push({t,l:r.left,tp:r.top,r:r.right,b:r.bottom,bar:e.matches('.enemy-label')&&e.dataset.mode==='bar'});
  }
  // Two compact enemy health bars may coincide when enemies cluster: bars are pinned to their own anchor by
  // design (tests/enemy-health-bar.test.mjs 'clustered enemies ... stay visible and pinned'). Captions still count.
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],o=L[j];if(a.bar&&o.bar)continue;
    if(Math.min(a.r,o.r)-Math.max(a.l,o.l)>2&&Math.min(a.b,o.b)-Math.max(a.tp,o.tp)>2)out.overlaps.push(`"${a.t}" overlaps "${o.t}"`);}
  return out;
}
async function sweepLabels(page,ctx){
  // v2.9.0: the label sweep checks DOM label placement, not post FX; software-GL CI runners drop to a few fps with bloom on,
  // which starves the time-based label settle between 70 ms samples. Sweep on Low and restore the previous quality after.
  const prevQ=await page.evaluate(()=>window.__NR.quality?.()??null);if(prevQ)await page.evaluate(()=>window.__NR.setQuality('low'));
  await page.evaluate(hardenRaid);
  const pts=await page.evaluate(()=>{const s=window.__NR.state();return {start:s.position,targets:s.level.nodes.map(n=>({x:n.x+1.2,z:n.z+1.2}))};});
  const path=[];let cur=pts.start;
  for(const t of pts.targets){const d=Math.hypot(t.x-cur.x,t.z-cur.z),n=Math.max(1,Math.ceil(d/.18));for(let i=1;i<=n;i++)path.push({x:cur.x+(t.x-cur.x)*i/n,z:cur.z+(t.z-cur.z)*i/n});cur=t;}
  // v2.11.1: an overlap must persist across 2 consecutive samples (~140 ms); a one-sample overlap is the declutter's
  // own one-frame settle on slow software-GL CI, invisible in play.
  const hist={},overl=new Set();let prevOv=new Set();
  for(const p of path.slice(0,90)){
    // v2.41.2: wait for two real frames after each step, then the usual settle. A long frame (shader warm-up after
    // an enemy GLB lands, swiftshader stalls) used to let several teleports pass unrendered, and the next sample
    // saw every label jump together by the whole skipped distance (CI raid-town 667x375, 16 Dec 2026).
    await page.evaluate(q=>window.__NR.teleport(q.x,q.z),p);await page.evaluate(nextFrames);await settle(70);
    await page.evaluate(hardenRaid);
    const s=await page.evaluate(sampleLabels);
    const curOv=new Set(s.overlaps);for(const m of curOv)if(prevOv.has(m))overl.add(m);prevOv=curOv;
    for(const [id,l] of Object.entries(s.labels))(hist[id]=hist[id]||[]).push({...l,at:s.at});
  }
  if(prevQ)await page.evaluate(q=>window.__NR.setQuality(q),prevQ);
  for(const m of overl)fail(ctx,`world label ${m} during gameplay`);
  for(const h of Object.values(hist)){
    if(h.some(x=>x.timed))continue;
    let toggles=0,jump=0;
    // flicker = 3+ visibility flips inside any 12 consecutive samples (~2 m of walking, longer than the 1.2 s show-hold); passing a range threshold once is fine
    const flips=[];for(let i=1;i<h.length;i++){if(h[i].v!==h[i-1].v)flips.push(i);if(h[i].v&&h[i-1].v)jump=Math.max(jump,Math.hypot(h[i].x-h[i-1].x,h[i].y-h[i-1].y));}
    // time-based (runner speed independent): 3 flips inside 1.1 s is faster than the game's 1.2 s show-hold allows
    for(let i=0;i+2<flips.length;i++)if(h[flips[i+2]].at-h[flips[i]].at<1100)toggles=Math.max(toggles,3);
    const name=h.find(x=>x.t)?.t||'label';
    if(toggles>=3)fail(ctx,`world label "${name}" flickers (3 visibility flips within 1.1 s during a ${h.length}-step walk)`);
    if(jump>40)fail(ctx,`world label "${name}" jitters (jumped ${Math.round(jump)} px between two frames)`);
  }
}
// Owner playtest 2026-10-17: the meta intro raid with a tracked goal (NEEDED labels next to the node label).
async function introGoalRun([w,h]){
  const tag=`raid intro-goal ${w}x${h}`;console.log(tag);
  const goal={module:'fabricator',level:1,name:'Fabricator',benefit:'Scavenger Vest',parts:[{id:'cable',need:2,secured:0},{id:'scrap_alloy',need:2,secured:1}]};
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=77d97187-meta&area=bunker&debug=1&q=high&intro=1&kit=medkit%3A1&goal=${encodeURIComponent(JSON.stringify(goal))}`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));await settle(1500);
  await report(page,`${tag} L1`,'.stick,#reset,#open-bag,#use-kit');
  await sweepLabels(page,`${tag} L1`);
  await shot(page,`raid-intro-goal-${w}x${h}`);
  await page.close();
}
// Playtest 2026-11-08 item 2: the top-left bag/NEED-materials panel (backpack count, tool slots, upgrade material
// chips) grew so tall on a short phone screen it ate close to half the viewport. A 4-part goal is the worst case
// (base screenshots show up to 4 room-upgrade materials tracked at once); cap the whole panel's height and keep
// its own tap target (#open-bag) at the 44px floor.
async function raidGoalCompactRun([w,h]){
  const tag=`raid goal-compact ${w}x${h}`;console.log(tag);
  const goal={module:'rebirth_core',level:3,name:'Rebirth Core',parts:[
    {id:'power_relay',need:2,secured:2},{id:'memory_module',need:2,secured:0},
    {id:'encrypted_drive',need:1,secured:1},{id:'circuit_board',need:2,secured:0}]};
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=goal-compact&area=bunker&debug=1&q=high&bag=6&goal=${encodeURIComponent(JSON.stringify(goal))}`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));await settle(1200);
  await report(page,`${tag} L1`,'.stick,#reset,#open-bag,#use-kit');
  const m=await page.evaluate(()=>{
    const panel=document.querySelector('.bag-panel').getBoundingClientRect(),open=document.querySelector('#open-bag').getBoundingClientRect();
    return {panelH:panel.height,panelW:panel.width,openW:open.width,openH:open.height,vh:innerHeight};
  });
  const budget=m.vh*.4;
  if(m.panelH>budget)fail(tag,`bag/NEED panel is ${Math.round(m.panelH)}px tall, over ${Math.round(budget)}px (40% of the ${m.vh}px viewport) -- make it compact on phone`);
  if(m.openW<44||m.openH<44)fail(tag,`bag button hit target ${Math.round(m.openW)}x${Math.round(m.openH)} is under 44px`);
  await shot(page,`raid-goal-compact-${w}x${h}`);
  await page.close();
}
// v1.67: first-upgrade payoff raid (bunker, bag cache near spawn + BIT notice) must not overlap HUD, timer or world labels.
async function payoffRun([w,h]){
  const tag=`raid payoff ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=77d97187-payoff&area=bunker&debug=1&q=high&bag=5&kit=medkit%3A1&payoff=loot_cluster`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));await settle(1200);
  await report(page,`${tag} L1`,'.stick,#reset,#open-bag,#use-kit');
  await sweepLabels(page,`${tag} L1`);
  // RULES lives in the raid page's module scope, not in this evaluate: pass the payoff source in.
  const payoffSource=(await readFile(join(root,'nodspel/levels.js'),'utf8')).match(/loot_cluster:\{[^}]*source:'([^']+)'/)[1];
  const pay=await page.evaluate(payoffSource=>{const st=window.__NR.state(),L=st.level,sp=window.__NR.project(st.position.x,st.position.z),hud=[...document.querySelectorAll('.round-hud,#level-corner,.bag-panel,#dash,#bit-distract,#tool-btn,#abandon,#reset,#use-kit,#ammo-hud,.stick')].filter(e=>e.offsetHeight).map(e=>e.getBoundingClientRect());
    return {sp,n:L.lootBoxes.filter(b=>b.source===payoffSource).length,pts:L.lootBoxes.filter(b=>b.source===payoffSource).map(b=>window.__NR.project(b.x,b.z)),hud,w:innerWidth,h:innerHeight};},payoffSource);
  const vis=pay.pts.filter(p=>p.x>10&&p.x<pay.w-10&&p.y>10&&p.y<pay.h-10&&Math.hypot(p.x-pay.sp.x,p.y-pay.sp.y)>34&&!pay.hud.some(r=>p.x>r.left-4&&p.x<r.right+4&&p.y>r.top-4&&p.y<r.bottom+4));
  if(!pay.n||pay.n>3)fail(tag,`payoff must use at most three existing caches (${pay.n})`);
  await shot(page,`raid-payoff-${w}x${h}`);
  await page.close();
}

// Keep layout raids still: the 10 FPS dt floor lets slow CI frames accumulate enough
// raid time for hunter waves and doorway swarms to cluster, which kills a stationary
// player and makes enemy captions overlap during the label sweep.
function hardenRaid(){
  const r=window.__NR.round?.();
  if(!r||r.over)return;
  r.health=100000;
  for(const e of r.level.enemies??[]){e.sleeping=true;e.aggro=false;}
  for(const sp of r.level.spawners??[])sp.sleeping=true;
  const s=r.stakes;if(s){s.alarmTriggered=true;s.nextWaveAt=1e12;s.pendingSpawn=null;s.hunterDirection=null;}
}

async function raidRun([w,h],area){
  const tag=`raid ${area} ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  // PRB-9: this run exercises Node Raid nodes directly (goLevel/openExit below are Node-Raid-only
  // debug hooks); explicit ?depth=0 keeps it on Node Raid now that Bunker defaults to Depth Raid.
  await page.goto(`${BASE}/nodspel/?seed=layout&debug=1&q=high&area=${area}&depth=0&quest=extract%3Acable%3A1%3A3`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await report(page,`${tag} tutorial`);await shot(page,`raid-${area}-${w}x${h}-tutorial`);
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});
  await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));
  await page.evaluate(hardenRaid);await settle(1500);
  const fb=await page.evaluate(()=>{const c=document.querySelector('#game').getBoundingClientRect();return [c.left,c.top,c.width,c.height,innerWidth,innerHeight];});
  if(Math.abs(fb[0])>1||Math.abs(fb[1])>1||Math.abs(fb[2]-fb[4])>1||Math.abs(fb[3]-fb[5])>1)fail(tag,`canvas is not full-bleed (${fb.slice(0,4).map(Math.round)} vs ${fb[4]}x${fb[5]})`);
  for(const level of [1,2,3]){
    const ctx=`${tag} L${level}`;
    await page.evaluate(n=>{
      window.__NR.goLevel(n);
      const r=window.__NR.round?.();
      if(!r||r.over)return;
      r.health=100000;
      for(const e of r.level.enemies??[]){e.sleeping=true;e.aggro=false;}
      for(const sp of r.level.spawners??[])sp.sleeping=true;
      const s=r.stakes;if(s){s.alarmTriggered=true;s.nextWaveAt=1e12;s.pendingSpawn=null;s.hunterDirection=null;}
    },level);await settle(1800);
    if(await page.$('.perk-overlay'))fail(ctx,'unexpected perk modal element during gameplay layout -- the picker was removed in v2.28.25');
    await report(page,ctx,'.stick,#reset,#open-bag');
    if(await page.$eval('#pause-map',el=>el.offsetHeight>0))fail(ctx,'pause map visible in raid HUD');
    await page.evaluate(()=>{window.__NR.openExit();const e=window.__NR.state().level.exit;window.__NR.teleport(e.x,e.z-1.4);});
    await settle(300);
    const exitLit=await page.$eval('.exit-label',el=>el.classList.contains('done'));
    if(!exitLit)fail(ctx,'exit label is not marked done once every node is active');
    await report(page,`${ctx} exit lit`,'.exit-label,.stick,#dash,#bit-distract,#tool-btn,#ammo-hud,#use-kit');
    await page.evaluate(()=>{const p=window.__NR.state().level.start;window.__NR.teleport(p.x,p.z);});

    const dashPlacement=await page.evaluate(()=>{
      const d=document.querySelector('#dash').getBoundingClientRect(),v=document.querySelector('#viewport').getBoundingClientRect(),m=document.querySelector('#move-stick').getBoundingClientRect();
      const R=q=>{const e=document.querySelector(q);if(!e||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
      return {left:d.left,right:d.right,top:d.top,bottom:d.bottom,mid:v.left+v.width/2,moveRight:m.right,moveVisible:m.width>0,move:R('#move-stick'),bag:R('.bag-panel'),kit:R('#use-kit'),aim:R('#aim-stick'),ammo:R('#ammo-hud'),wname:R('#weapon-name'),tool:R('#tool-btn'),reset:R('#reset'),vl:v.left,vr:v.right,vb:v.bottom};
    });
    const near=(a,o,m)=>a&&o&&Math.min(a.right,o.right+m)-Math.max(a.left,o.left-m)>0&&Math.min(a.bottom,o.bottom+m)-Math.max(a.top,o.top-m)>0;
    if(dashPlacement.left<dashPlacement.mid)fail(ctx,'DASH must sit on the right, by the aim stick');
    if(near(dashPlacement,dashPlacement.aim,16))fail(ctx,'DASH within 16px of the aim stick');
    for(const [k,r] of [['weapon panel',dashPlacement.ammo],['weapon name',dashPlacement.wname],['tool button',dashPlacement.tool],['restart',dashPlacement.reset]])if(near(dashPlacement,r,6))fail(ctx,`DASH overlaps the ${k}`);
    if(dashPlacement.left<dashPlacement.vl||dashPlacement.right>dashPlacement.vr||dashPlacement.bottom>dashPlacement.vb)fail(ctx,'DASH outside the safe-area viewport');
    // v2.8.0: DASH must not intersect the move-stick zone (8px clearance), nor the loot panel / heal button.
    if(dashPlacement.moveVisible&&near(dashPlacement,dashPlacement.move,8))fail(ctx,'DASH intersects the move-stick zone');
    if(near(dashPlacement,dashPlacement.bag,4))fail(ctx,'DASH overlaps the loot panel');
    if(near(dashPlacement,dashPlacement.kit,4))fail(ctx,'DASH overlaps the heal button');

    const labels=await page.evaluate(()=>{
      const vis=e=>!e.hidden&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden'&&+getComputedStyle(e).opacity>.05&&e.getClientRects().length;
      const box=(e,k)=>{const r=e.getBoundingClientRect();return {k,t:e.textContent.trim().replace(/\s+/g,' ').slice(0,28)||e.id,l:r.left,tp:r.top,r:r.right,b:r.bottom};};
      // world labels + transient notices must not overlap each other, nor the HUD (timer, bag, dash, sticks ...)
      const L=[...document.querySelectorAll('#world-labels>*:not(.enemy-damage):not(.kill-marker)')].filter(vis).map(e=>box(e,'label')).filter(r=>r.t).concat([...document.querySelectorAll('.area-notice,#encounter-hint,#kit-toast,#bag-toast,#gear-toast,#goal-pickup,.pickup-toast,#level-toast,#extract-toast')].filter(vis).map(e=>box(e,'notice'))).filter(r=>r.r-r.l>2);
      const H=[...document.querySelectorAll('.round-hud,#level-corner,.bag-panel,#dash,#bit-distract,#tool-btn,#abandon,#reset,#use-kit,#ammo-hud,.stick')].filter(vis).map(e=>box(e,'hud')).filter(r=>r.r-r.l>2);
      const hit=(a,o)=>Math.min(a.r,o.r)-Math.max(a.l,o.l)>2&&Math.min(a.b,o.b)-Math.max(a.tp,o.tp)>2;
      const out=[];
      for(let i=0;i<L.length;i++){for(let j=i+1;j<L.length;j++)if(hit(L[i],L[j]))out.push(`${L[i].k} "${L[i].t}" overlaps ${L[j].k} "${L[j].t}"`);
        for(const h of H)if(hit(L[i],h))out.push(`${L[i].k} "${L[i].t}" overlaps HUD ${h.t}`);}
      return out;});
    for(const m of labels)fail(ctx,`world label ${m}`);
    await sweepLabels(page,ctx);
    await shot(page,`raid-${area}-${w}x${h}-L${level}`);
    if(level===1){ // v1.76: four quick pickups -> at most 3 toasts, stacked under the bag panel, inside the safe area, clear of HUD and labels
      await page.evaluate(()=>window.__NR.pickupDemo());await settle(1300);
      const n=await page.evaluate(()=>document.querySelectorAll('.pickup-toast').length);
      if(n<1||n>3)fail(ctx,`pickup toasts visible: ${n} (expected 1 to 3)`);
      await report(page,`${ctx} pickup-toasts`,'.stick,#reset,#open-bag');
      for(const m of await page.evaluate(worldOverlaps))fail(`${ctx} pickup-toasts`,`world label ${m}`);
      await shot(page,`raid-${area}-${w}x${h}-pickup-toasts`);
      await settle(1200);
    }
  }
  await page.close();
}

// Regression: the guard's badge/health bar and the loot "?" sat on the node label ("STAND CLOSE") in the bunker encounter shot.
async function encShotRun([w,h]){
  const tag=`raid enc-shot ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=enc-shot&area=bunker&debug=1&q=high`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));
  for(const wait of [3000,1500]){
    await settle(wait);
    for(const m of await page.evaluate(worldOverlaps))fail(`${tag} L1`,`world label ${m}`);
  }
  await report(page,`${tag} L1`,'.stick,#reset,#open-bag');await shot(page,`raid-enc-shot-${w}x${h}-L1`);
  await page.close();
}

// iPhone landscape, real safe-area insets via CDP (not the server-side env() rewrite): catches HUD elements that
// hardcode 0px or otherwise ignore --sl/--sr/--sb, which desktop puppeteer at the default 47px inset can miss
// (regression: DASH once sat outside the notch safe area on an actual iPhone). Covers the declutter v2.12.1
// additions explicitly: ability slot, pause button, chips (bag/level-corner/round-hud) and the ammo display.
async function iphoneSafeAreaRun(){
  const tag='raid iphone-safe-area 852x393';console.log(tag);
  const insets={top:0,left:59,right:59,bottom:21};
  const page=await browser.newPage();
  await page.setExtraHTTPHeaders({'x-real-safe-area':'1'});
  await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1');
  await page.setViewport({width:852,height:393,isMobile:true,hasTouch:true,deviceScaleFactor:3});
  const cdp=await page.createCDPSession();
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
  page.on('pageerror',e=>fail(tag,`pageerror ${String(e).slice(0,160)}`));
  await page.goto(`${BASE}/nodspel/?seed=iphone-safe&debug=1&q=high&area=bunker`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});
  await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));await settle(1200);
  // --sl is a custom property (coarse-pointer page -> "max(59px,12px)"): substitution happens, but max() itself
  // stays unevaluated text until used on a real layout property, so check substring, not an exact px match.
  const resolved=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--sl').trim());
  if(!resolved.includes('59px'))fail(tag,`env(safe-area-inset-left) did not resolve to the CDP override (--sl is "${resolved}")`);
  const issues=await page.evaluate(ins=>{
    const vw=innerWidth,safeLeft=ins.left,safeRight=vw-ins.right,safeBottom=innerHeight-ins.bottom;
    const rect=sel=>{const e=document.querySelector(sel);if(!e||e.hidden||e.closest('[hidden]')||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return r.width>1&&r.height>1?{left:r.left,right:r.right,top:r.top,bottom:r.bottom}:null;};
    const overlaps=(a,b)=>!!a&&!!b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>0&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0;
    const targets={'ability slot':rect('#dash'),'pause button':rect('#raid-settings-open'),'bag chip':rect('.bag-panel'),'objective chip':rect('#level-corner'),'timer/quest chip':rect('.round-hud'),'ammo display':rect('#ammo-hud')};
    const move=rect('#move-stick'),aim=rect('#aim-stick'),out=[];
    for(const [name,r] of Object.entries(targets)){
      if(!r)continue;
      if(r.left<safeLeft-1||r.right>safeRight+1)out.push(`${name} outside the horizontal safe area (${Math.round(r.left)}-${Math.round(r.right)}, safe ${Math.round(safeLeft)}-${Math.round(safeRight)})`);
      if(r.bottom>safeBottom+1)out.push(`${name} sits below the bottom safe inset (${Math.round(r.bottom)} > ${Math.round(safeBottom)})`);
      if(overlaps(r,move))out.push(`${name} overlaps the move-stick touch zone`);
      if(overlaps(r,aim))out.push(`${name} overlaps the aim-stick touch zone`);
    }
    return out;
  },insets);
  for(const issue of issues)fail(tag,issue);
  await shot(page,'raid-iphone-safe-area-852x393');
  await page.close();
}

// Raid boot loader: while the scene loads it must cover the whole viewport (HUD included), then fade out and leave the DOM.
async function raidLoadingRun([w,h]){
  const tag=`raid-loading ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=layout&debug=1&q=high&area=bunker`,{waitUntil:'domcontentloaded'});
  const info=await page.evaluate(()=>{const l=document.getElementById('boot-loader');if(!l)return null;const r=l.getBoundingClientRect(),cs=getComputedStyle(l);
    const hud=document.querySelector('.round-hud'),hr=hud&&hud.getBoundingClientRect(),top=hr&&document.elementFromPoint(hr.left+hr.width/2,hr.top+hr.height/2);
    return {full:Math.abs(r.width-innerWidth)<2&&Math.abs(r.height-innerHeight)<2,opacity:+cs.opacity,covers:!top||l.contains(top),face:!!l.querySelector('use[href$="#bit-face"]'),bar:!!l.querySelector('.pr-loader-bar i')};});
  if(!info)fail(tag,'boot loader missing at DOM ready');
  else{if(!info.full)fail(tag,'loader is not full-screen');if(!info.covers)fail(tag,'HUD is drawn above the loader');if(!info.face||!info.bar)fail(tag,'loader lacks BIT face or progress bar');
    await page.screenshot({path:join(OUT,`raid-loading-${w}x${h}.png`)});}
  await loaderGone(page);
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await page.close();
}
// Base after a raid: the secured-loot strip and the level toast queue (one at a time, never over a popup, never over the HUD).
async function baseAfterRaidRun([w,h]){
  const tag=`base-after-raid ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html',{waitUntil:'load'});await settle(900);
  await page.evaluate(PROGRESSED);await settle(200);
  await page.waitForFunction(()=>!document.querySelector('#toast .toastmsg')&&!toastQ.length,{timeout:20000}).catch(()=>{});
  await page.evaluate(()=>{
    const res=ingestRaidResult({schema:'protocol-rebirth/raid-result',version:1,raidId:'layout-'+Date.now(),seed:'s',area:'bunker',outcome:'extract',levelsCleared:3,enemiesDefeated:4,nodesLit:6,remainingMs:1,extracted:['cable','power_cell','scrap_alloy','fuse'],lost:[],endedAt:1});
    toast('',coreResultStripHtml({outcome:'extract',lost:[]},res)||'');toast('Operator level 4');toast('Second notice');
    window.__q=document.querySelectorAll('#toast .toastmsg').length;
  });
  await settle(500);
  const one=await page.evaluate(()=>document.querySelectorAll('#toast .toastmsg').length);
  if(one!==1)fail(tag,`toasts overlap: ${one} visible at once (queue must show one at a time)`);
  const bad=await page.evaluate(()=>{const t=document.querySelector('#toast .toastmsg');if(!t)return ['no toast shown'];const a=t.getBoundingClientRect(),out=[],vw=innerWidth;
    for(const e of document.querySelectorAll('#topbar,#tabs,#bitdock,.progress-goal,.goalpill')){if(!e.offsetHeight||getComputedStyle(e).visibility==='hidden')continue;const r=e.getBoundingClientRect();
      if(Math.min(a.right,r.right)-Math.max(a.left,r.left)>2&&Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>2)out.push('toast overlaps '+(e.id||e.className));}
    if(a.right>vw-1||a.left<0||(!t.querySelector('.qt use')&&!toastQ.some(q=>q.html&&q.html.includes('secured'))))out.push('toast outside viewport or without item tiles');return out;});
  for(const m of bad)fail(tag,m);
  await shot(page,`base-after-raid-${w}x${h}`);
  // a popup opened while toasts are queued hides/defers them
  await page.evaluate(()=>{A.questLog('daily');});await settle(700);
  const vis=await page.evaluate(()=>{const t=document.querySelector('#toast .toastmsg'),o=document.getElementById('overlay');return !!(o&&t&&getComputedStyle(document.getElementById('toast')).visibility!=='hidden');});
  if(vis)fail(tag,'toast visible while a popup is open');
  await page.close();
}

// Robert (phone, landscape, v2.28.81): the lighthouse splash flashed for one frame between rounds
// because #splash is visible-by-default in CSS and only setupSplash() (which can run late, after
// several blocking <script src> loads) ever hides it. index.html's inline head script now pre-hides
// it via CSS off the same pending-raid-result signal, before any of those loads -- sample from
// document start (evaluateOnNewDocument, which runs before ANY page script) so a regression that
// drops that pre-paint hide is caught even though the window it would show in is a few milliseconds.
async function splashReturnFromRaidRun([w,h]){
  const tag=`splash-return ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html',{waitUntil:'load'});
  const pending=JSON.stringify({schema:'protocol-rebirth/raid-result',version:1,raidId:'layout-splash-'+w+'x'+h,seed:'s',area:'bunker',outcome:'extract',levelsCleared:1,enemiesDefeated:0,nodesLit:1,remainingMs:1,extracted:[],lost:[],endedAt:1});
  await page.evaluateOnNewDocument(pending=>{
    localStorage.setItem('pr_raid_result_v1',pending);
    window.__splashFlashed=false;
    const check=()=>{
      const el=document.getElementById('splash');
      if(el){
        const cs=getComputedStyle(el);
        if(cs.display!=='none'&&cs.visibility!=='hidden'&&+cs.opacity>0){
          const r=el.getBoundingClientRect();
          if(r.width>0&&r.height>0)window.__splashFlashed=true;
        }
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
    // document itself (unlike document.documentElement) always exists this early -- observing it
    // with subtree:true still catches <html>/<body>/#splash being inserted or restyled.
    new MutationObserver(check).observe(document,{childList:true,subtree:true,attributes:true});
  },pending);
  await page.reload({waitUntil:'load'});
  await page.waitForFunction(()=>window.A,{timeout:20000}).catch(()=>fail(tag,'app never booted'));
  await settle(1500);
  const flashed=await page.evaluate(()=>window.__splashFlashed);
  if(flashed)fail(tag,'the lighthouse splash was visible for at least one frame when returning from a raid');
  const consumed=await page.evaluate(()=>localStorage.getItem('pr_raid_result_v1')===null);
  if(!consumed)fail(tag,'pending raid result was never consumed (test fixture is invalid)');
  await page.close();
}

// Robert: the "lost if you die" risk card (pr-risk-card) is gone from Raid Preparation entirely --
// both the at-risk and "No gear at risk" variants. The amber dot already on each loadout tile stays
// as the only at-risk indicator. Checks the right column (destination/mission/goal/launch) still
// lays out well with the card gone, at all three phone-landscape sizes.
async function prepNoRiskCardRun([w,h]){
  const tag=`prep-no-risk-card ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html?preview=deploy',{waitUntil:'load'});
  await loaderGone(page);
  await page.waitForSelector('.lobby.pr-cinematic',{timeout:15000}).catch(()=>fail(tag,'Raid Preparation never rendered'));
  await settle(300);
  const m=await page.evaluate(()=>{
    const right=document.querySelector('.lobby-side.right'),btn=document.querySelector('.node-raid-launch');
    const r=right?right.getBoundingClientRect():null,b=btn?btn.getBoundingClientRect():null;
    const hit=b&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {
      hasRiskCard:!!document.querySelector('.pr-risk-card,.riskbar'),
      hasAmberDot:!!document.querySelector('.lslot .rdot'),
      btnText:btn&&btn.textContent.trim(),
      btnAria:btn&&btn.getAttribute('aria-label'),
      rightFits:!!r&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.top>=-1,
      btnOk:!!b&&b.width>=44&&b.height>=44,
      btnReachable:!!hit&&(btn.contains(hit)||hit.contains(btn)),
    };
  });
  if(m.hasRiskCard)fail(tag,'pr-risk-card/.riskbar is still rendered on Raid Preparation');
  if(!m.hasAmberDot)fail(tag,'the per-tile amber "at risk" dot is missing (demo loadout should have equipped gear)');
  if(m.btnText!=='RAID')fail(tag,`launch button reads ${JSON.stringify(m.btnText)}, expected RAID`);
  if(m.btnAria!=='Raid')fail(tag,`launch button aria-label is ${JSON.stringify(m.btnAria)}, expected "Raid"`);
  if(!m.rightFits)fail(tag,'the right column (destination/mission/goal/launch) no longer fits the viewport once the risk card was removed');
  if(!m.btnOk)fail(tag,'launch button touch target below 44px');
  if(!m.btnReachable)fail(tag,'launch button is covered and cannot be tapped');
  await shot(page,`prep-no-risk-card-${w}x${h}`);
  await page.close();
}

// Exercise the actual deploy URL, raid result writer, navigation and base boot
// ingestion. Screenshots must show the v2.1.0 summary, not the standalone card.
// Extraction still hands off to the base immediately (v2.28.13/v1.77.0 behaviour): the shared
// raid-summary overlay is the first and only thing the player sees.
async function raidSummaryRun([w,h]){
  const tag=`raid-summary ${w}x${h} extract`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html',{waitUntil:'load'});await loaderGone(page);
  await page.evaluate(PROGRESSED);
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(()=>{
    S.retentionMode='core';S.bondXp=0;S.secureItem=null;
    addItem('scout_rig',1);addItem('smg_vector',1);A.go('prep');
    session.prep.loadout={weapon:'smg_vector',armor:'scout_rig'};
    // Debug only enables deterministic fixture hooks; launch identity/return URL
    // and all reward accounting are produced by the normal deploy action.
    window.PR_NAVIGATE=u=>{const url=new URL(u,location.href);url.searchParams.set('debug','1');location.assign(url);};
    A.deployNodeRaid();
  })]);
  await loaderGone(page);await page.waitForFunction(()=>window.__NR&&document.querySelector('#loading').hidden,{timeout:30000});
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(()=>{
    document.querySelector('#tutorial-start').click();window.__NR.setRoomClearsEnabled(false);
    const ids=DATA.items.filter(it=>!it.slot&&!it.free&&!it.scouts&&!it.grantsCurrency).map(it=>it.id);
    sessionStorage.setItem('layout-summary-items',JSON.stringify(ids));
    window.__NR.extractDemo(ids);
  })]);
  await loaderGone(page);
  await page.evaluate(()=>document.getElementById('splash')?.click());
  await page.waitForSelector('#overlay.raid-summary-ov .raid-summary',{visible:true});await settle(800);
  const issues=await page.evaluate(insets=>{
    const issues=[],summary=document.querySelector('.raid-summary'),grid=summary.querySelector('.loot-grid'),cards=[...grid.querySelectorAll('.loot-card')];
    const expected=JSON.parse(sessionStorage.getItem('layout-summary-items'));
    const missing=expected.filter(id=>!cards.some(el=>el.dataset.item===id));
    if(missing.length)issues.push('carried items missing from the real summary: '+missing.join(', '));
    if(document.querySelector('.loot-extra'))issues.push('summary has a +N overflow');
    const values=cards.map(el=>DATA.items.find(it=>it.id===el.dataset.item)?.sellValue||0);
    if(!values.every((v,i)=>!i||values[i-1]>=v))issues.push('cards are not sorted by descending value');
    grid.scrollTop=grid.scrollHeight;if(grid.scrollTop<=0)issues.push('loot grid cannot scroll');
    const last=cards.at(-1).getBoundingClientRect(),gr=grid.getBoundingClientRect();
    if(last.bottom>gr.bottom+1)issues.push('last loot card cannot be scrolled into view');
    grid.scrollTop=0;
    const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=insets.left-1&&r.right<=innerWidth-insets.right+1&&r.top>=insets.top-1&&r.bottom<=innerHeight-insets.bottom+1;};
    for(const selector of ['.rs-title','.summary-portrait','.rs-bubble','.rs-right-head','.rs-xp','.raid-summary-pop>button.primary']){
      const el=document.querySelector(selector);if(!el||!visible(el))issues.push(selector+' is clipped or outside the safe area');
    }
    const button=document.querySelector('.raid-summary-pop>button.primary'),br=button.getBoundingClientRect(),hit=document.elementFromPoint(br.left+br.width/2,br.top+br.height/2);
    if(!button.contains(hit))issues.push('RETURN TO BASE is covered');
    const xp=summary.querySelector('.rs-xp').getBoundingClientRect();if(gr.bottom>xp.top+1)issues.push('grid overlaps XP');
    for(const selector of ['.rs-right','.raid-summary-pop']){const el=document.querySelector(selector);if(el.scrollHeight>el.clientHeight+1)issues.push(selector+' scrolls instead of the loot grid');}
    const lineId=localStorage.getItem('pr_bit_last_raid_line'),[trigger,index]=lineId.split(':');
    if(summary.querySelector('.rs-bubble p').textContent!==DATA.bitSummary.pools[trigger].lines[Number(index)])issues.push('context BIT line missing from bubble');
    const gear=summary.querySelector('.rs-gear');if(!gear||!gear.textContent.includes('Scout Rig')||!gear.textContent.includes('GEAR RETURNED'))issues.push('returned Scout Rig row missing');
    if(localStorage.getItem('pr_raid_result_v1')!==null)issues.push('base did not consume the result');
    if(!document.querySelector('#overlay.raid-summary-ov')||document.querySelectorAll('#overlay').length!==1)issues.push('summary is not the single shared overlay');
    return issues;
  },INSETS);
  for(const issue of issues)fail(tag,issue);
  await shot(page,`raid-summary-${w}x${h}`);
  await page.close();
}

// v2.28.24 Wild Team playtest fix: death/timeout/abandon no longer throw the player straight back to
// the base -- they see the in-raid loss screen (same full item tiles as extract, equipped gear included,
// labelled lost) first, and only leave through RETURN TO BASE. This checks that screen fits 844x390 and
// 667x375 (and 932x430/1024x471) with a representative bag + gear, then that Return to base navigates
// and the base ingests the ledger silently -- no second full loss summary for a death already acknowledged
// in the raid.
async function raidDeathLossRun([w,h]){
  const tag=`raid-death-loss ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html',{waitUntil:'load'});await loaderGone(page);
  await page.evaluate(PROGRESSED);
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(()=>{
    S.retentionMode='core';S.bondXp=0;S.secureItem=null;
    addItem('scout_rig',1);addItem('smg_vector',1);A.go('prep');
    session.prep.loadout={weapon:'smg_vector',armor:'scout_rig'};
    window.PR_NAVIGATE=u=>{const url=new URL(u,location.href);url.searchParams.set('debug','1');location.assign(url);};
    A.deployNodeRaid();
  })]);
  await loaderGone(page);await page.waitForFunction(()=>window.__NR&&document.querySelector('#loading').hidden,{timeout:30000});
  await page.evaluate(()=>{
    document.querySelector('#tutorial-start').click();window.__NR.setRoomClearsEnabled(false);
    const ids=DATA.items.filter(it=>!it.slot&&!it.free&&!it.scouts&&!it.grantsCurrency).map(it=>it.id);
    sessionStorage.setItem('layout-summary-items',JSON.stringify(ids));
    const r=window.__NR.round();r.bag=Object.fromEntries(ids.map(id=>[id,1]));
    window.__NR.deathDemo();
  });
  await page.waitForFunction(()=>!document.getElementById('round-over').hidden,{timeout:10000}).catch(()=>fail(tag,'the in-raid death result never appeared -- it still auto-handed-off to the base'));
  await settle(400);
  const issues=await page.evaluate(insets=>{
    const issues=[],card=document.querySelector('#round-over .result-card'),body=card.querySelector('.result-body');
    const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=insets.left-1&&r.right<=innerWidth-insets.right+1&&r.top>=insets.top-1&&r.bottom<=innerHeight-insets.bottom+1;};
    if(document.getElementById('round-over').dataset.outcome!=='death')issues.push('outcome is not death');
    if(document.getElementById('round-over-title').textContent!=='YOU DIED')issues.push('YOU DIED title missing');
    const expected=JSON.parse(sessionStorage.getItem('layout-summary-items'));
    const tiles=[...document.querySelectorAll('#result-loot .result-tile')];
    const missing=expected.filter(id=>!tiles.some(t=>t.dataset.item===id));
    if(missing.length)issues.push('lost bag items missing from the in-raid tiles: '+missing.join(', '));
    if(document.querySelector('#result-loot .result-tile-more'))issues.push('death still uses the old compact +N preview instead of showing every loss');
    const gearTiles=[...document.querySelectorAll('#result-gear .result-tile')];
    if(!gearTiles.some(t=>t.dataset.item==='scout_rig'))issues.push('lost gear tile (Scout Rig) missing');
    if(document.querySelector('#result-gear .result-chip'))issues.push('lost gear still uses the tiny chip instead of the full loot tile');
    const btn=document.getElementById('return-base'),br=btn.getBoundingClientRect();
    if(btn.hidden||!visible(btn))issues.push('RETURN TO BASE is hidden or outside the viewport');
    else if(document.elementFromPoint(br.left+br.width/2,br.top+br.height/2)!==btn&&!btn.contains(document.elementFromPoint(br.left+br.width/2,br.top+br.height/2)))issues.push('RETURN TO BASE is covered');
    if(body.scrollHeight>body.clientHeight+1)issues.push('the result card scrolls as a whole instead of only the loss grid');
    const grid=document.getElementById('result-loot'),gr=grid.getBoundingClientRect(),footer=document.querySelector('.result-footer').getBoundingClientRect();
    if(gr.bottom>footer.top+1)issues.push('the loss grid overlaps the footer');
    const overflows=grid.scrollHeight>grid.clientHeight+1;grid.scrollTop=grid.scrollHeight;if(overflows&&grid.scrollTop<=0)issues.push('a long loss grid cannot scroll');
    return issues;
  },INSETS);
  for(const issue of issues)fail(tag,issue);
  await shot(page,`raid-death-loss-${w}x${h}`);
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.evaluate(()=>document.getElementById('return-base').click())]);
  await loaderGone(page);
  const after=await page.evaluate(()=>({
    resultConsumed:localStorage.getItem('pr_raid_result_v1')===null,
    secondSummary:!!document.querySelector('#overlay.raid-summary-ov'),
    deaths:S.deaths,
  }));
  if(!after.resultConsumed)fail(tag,'the base did not consume the raid result after Return to base');
  if(after.secondSummary)fail(tag,'the base showed a second full loss summary for a death already acknowledged in the raid');
  if(after.deaths<1)fail(tag,'the death was not recorded at the base');
  await page.close();
}

// Simulated ordinary extraction after raid_1: distinct from the Node Raid overlay.
async function metaResultExtractRun([w,h]){
  const tag=`meta-result-extract ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(BASE+'/index.html',{waitUntil:'load'});await loaderGone(page);
  await page.evaluate(()=>{A.startFtueDirect=()=>{};document.getElementById('splash')?.click();});
  await page.waitForFunction(()=>!document.getElementById('splash'));
  await page.evaluate(()=>{
    S.ftuePath=false;S.introSeen=true;S.raids=1;S.modules.rebirth_core=1;S.baseState='core_habitable';
    S.beat=PROG.beats.findIndex(b=>b.id==='raid_1');S.tracked={module:'fabricator',level:1};
    S.stash.scrap_alloy=Math.max(S.stash.scrap_alloy||0,1);
    A.go('prep');A.deploy();A.raidStep();
  });
  await page.waitForSelector('#app.s-result .actionbar button',{visible:true});await settle(800);
  const issues=await page.evaluate(insets=>{
    const issues=[],app=document.querySelector('#app.s-result'),summary=app.querySelector('.raid-summary');
    const rect=el=>el.getBoundingClientRect();
    const intersects=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
    const visible=el=>{const r=rect(el);return r.width>0&&r.height>0&&r.left>=insets.left-1&&r.right<=innerWidth-insets.right+1&&r.top>=insets.top-1&&r.bottom<=innerHeight-insets.bottom+1;};
    const uncovered=el=>{const r=rect(el);return [[.1,.1],[.5,.5],[.9,.9]].every(([x,y])=>el.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)));};
    const button=app.querySelector('.actionbar button'),br=rect(button);
    if(!visible(button)||!button.contains(document.elementFromPoint(br.left+br.width/2,br.top+br.height/2)))issues.push('RETURN TO BASE is outside the viewport or covered');
    const selectors=['.rs-bubble','.rs-xp','.rs-quest','.nextup','.rs-note'];
    for(const selector of selectors){
      const el=app.querySelector(selector);
      if(!el){issues.push(selector+' missing from crowded result');continue;}
      if(!visible(el)||!uncovered(el))issues.push(selector+' is clipped, outside the safe area or covered');
      if(intersects(br,rect(el)))issues.push('RETURN TO BASE overlaps '+selector);
    }
    const bubble=app.querySelector('.rs-bubble p');
    if(bubble.scrollHeight>bubble.clientHeight+1)issues.push('BIT speech text is clipped');
    if(!/Fabricator|READY BACK HOME|CLOSEST UPGRADE/.test(app.querySelector('.nextup')?.textContent||''))issues.push('next upgrade progress text missing');
    const note=rect(app.querySelector('.rs-note')),sr=rect(summary);
    if(note.left<sr.left||note.right>sr.right||note.top<sr.top||note.bottom>sr.bottom)issues.push('loot secured note stranded outside summary');
    const tabs=document.querySelector('#tabs');
    if(tabs.getClientRects().length&&getComputedStyle(tabs).visibility!=='hidden'){
      for(const el of [summary,button,...selectors.map(s=>app.querySelector(s)).filter(Boolean)])if(intersects(rect(tabs),rect(el)))issues.push('#tabs overlaps '+el.className);
    }
    if(app.scrollHeight>app.clientHeight+1)issues.push('meta result scrolls instead of fitting the viewport');
    if(document.body.dataset.screen!=='result')issues.push('body screen is stale');
    return issues;
  },INSETS);
  for(const issue of issues)fail(tag,issue);
  await shot(page,`meta-result-extract-${w}x${h}`);
  await page.click('#app.s-result .actionbar button');
  await page.waitForSelector('#app.s-base',{visible:true});
  if(!await page.$eval('#tabs',el=>el.getClientRects().length>0))fail(tag,'navigation stays hidden after returning to base');
  await page.close();
}

// Post-raid EXTRACTED popup: the panel fits the viewport and the primary button is fully visible, even with a long loot list.
async function extractPopupRun([w,h]){
  const tag=`extract-popup ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/${EXTRACT_URL}`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');await page.waitForFunction('window.__NR',{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));await settle(800);
  await page.evaluate(async()=>{
    window.__NR.backpackDemo(['shotgun_breach','smg_vector']);window.__NR.extractDemo();
    // Stress every known item type, beyond today's nine material drops, using the real presenter.
    const {createRound}=await import('./round.js?v=2.55.0');
    const {resultView,renderResult}=await import('./result-screen.js?v=2.55.0');
    const round=createRound('result-layout-stress',0);round.over=true;round.reason='extract';round.levelsCleared=3;
    round.extracted=Object.fromEntries(globalThis.DATA.items.map(i=>[i.id,1]));
    round.equip={weapon:'shotgun_breach',armor:'scout_rig'};round.backpack=['smg_vector','scavenger_vest'];
    renderResult(document.querySelector('#round-over'),resultView(round,{launch:{returnUrl:'../index.html',goal:{name:'Fabricator',level:1,parts:[{id:'cable',need:2,secured:0}]}}}));
  });await settle(500);
  const r=await page.evaluate(()=>{
    const card=document.querySelector('#round-over .result-card'),btn=document.querySelector('#return-base'),x=card.querySelector(':scope>.pop-x');
    const c=card.getBoundingClientRect(),b=btn.getBoundingClientRect(),f=document.querySelector('.result-footer').getBoundingClientRect(),xr=x.getBoundingClientRect();
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    const grid=card.querySelector('#result-loot'),body=card.querySelector('.result-body'),gr=grid.getBoundingClientRect(),gear=card.querySelector('#result-gear'),bit=card.querySelector('#result-bit-line');
    grid.scrollTop=grid.scrollHeight;
    const values=[...grid.querySelectorAll('[data-item]')].map(t=>globalThis.DATA.items.find(i=>i.id===t.dataset.item)?.sellValue??0);
    return {gridScroll:grid.scrollTop,bodyScroll:body.scrollHeight-body.clientHeight,gridBottom:gr.bottom,footerTop:f.top,expectedTiles:globalThis.DATA.items.length,overflowTile:!!grid.querySelector('.result-tile-more'),sorted:values.every((v,i)=>!i||values[i-1]>=v),gear:gear.textContent,bitVisible:!bit.hidden&&bit.getBoundingClientRect().height>0,
      vw:innerWidth,vh:innerHeight,card:[c.left,c.top,c.right,c.bottom],btn:[b.left,b.top,b.right,b.bottom],btnHidden:btn.hidden,btnVisible:!btn.hidden&&getComputedStyle(btn).visibility!=='hidden',onTop:!!hit&&(hit===btn||btn.contains(hit)),footerBottom:f.bottom,x:[xr.left,xr.top,xr.right,xr.bottom],
      emoji:/\p{Extended_Pictographic}/u.test(card.textContent),moreText:/more item types/i.test(card.textContent),tiles:card.querySelectorAll('#result-loot .result-tile').length};});
  if(!r.btnVisible)fail(tag,'primary button (Return to base) is not displayed');
  if(r.card[0]<-1||r.card[1]<-1||r.card[2]>r.vw+1||r.card[3]>r.vh+1)fail(tag,`panel does not fit the viewport (${r.card.map(Math.round)} in ${r.vw}x${r.vh})`);
  if(r.btn[0]<-1||r.btn[1]<-1||r.btn[2]>r.vw+1||r.btn[3]>r.vh+1)fail(tag,`primary button is cut off (${r.btn.map(Math.round)} in ${r.vw}x${r.vh})`);
  if(r.btn[3]>r.card[3]+1||r.btn[1]<r.card[1]-1)fail(tag,'primary button is outside the panel');
  if(!r.onTop)fail(tag,'primary button is covered by another element');
  if(r.tiles!==r.expectedTiles)fail(tag,`expected all ${r.expectedTiles} loot types, got ${r.tiles}`);
  if(r.overflowTile)fail(tag,'extraction still uses an overflow tile');
  if(!r.sorted)fail(tag,'loot is not sorted by descending item value');
  if(r.gridScroll<=0)fail(tag,'long loot grid cannot scroll');
  if(r.bodyScroll>1)fail(tag,'extraction body scrolls instead of only the grid');
  if(r.gridBottom>r.footerTop+1)fail(tag,'loot grid overlaps the footer');
  if(!/GEAR RETURNED/.test(r.gear)||!/Scout Rig/.test(r.gear))fail(tag,'returned gear label or name is missing');
  if(!r.bitVisible)fail(tag,'context BIT comment is hidden');
  if(r.x[0]<0||r.x[1]<0||r.x[2]>r.vw||r.x[3]>r.vh)fail(tag,`close badge not fully on screen (${r.x.map(Math.round)})`);
  if(r.moreText)fail(tag,'"more item types" text line is back');
  if(r.emoji)fail(tag,'emoji in result popup');
  if(!r.tiles)fail(tag,'no loot tiles');
  await shot(page,`extract-popup-${w}x${h}`);
  await page.close();
}

// perkPopupRun (the mid-raid perk picker's 44px/modal check) was removed in v2.28.25 (PRB-146): the picker
// it exercised no longer exists. raidRun already asserts no .perk-overlay element appears per level, and
// raidDeathLossRun already covers the death-cause/last-hit presentation this run used to also exercise.

async function pauseMapRun([w,h]){
  const tag=`raid pause map ${w}x${h}`,page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=pause-map&debug=1&area=archipelago&levels=big`,{waitUntil:'load'});
  await loaderGone(page);await page.waitForSelector('#tutorial-start',{visible:true});await page.click('#tutorial-start');
  await page.waitForFunction('window.__NR');await settle(500);
  const hud=await page.evaluate(()=>({map:document.querySelector('#big-level-minimap').getClientRects().length,
    archipelago:window.__NR.state().level.archipelago}));
  if(hud.map)fail(tag,'minimap is visible in the raid HUD');
  if(!hud.archipelago)fail(tag,'big Archipelago level fell back to bunker environment');
  await page.evaluate(()=>window.__NR.openSettings());await settle(100);
  await report(page,tag);
  const map=await page.evaluate(()=>{
    const el=document.querySelector('#big-level-minimap'),r=el.getBoundingClientRect(),card=el.closest('.pop-card').getBoundingClientRect();
    return {width:r.width,height:r.height,inside:r.left>=card.left&&r.right<=card.right&&r.top>=card.top&&r.bottom<=card.bottom};
  });
  if(map.width<160||map.height<150||!map.inside)fail(tag,'pause map is too small or outside the shared popup');
  await shot(page,`pause-map-${w}x${h}`);await page.close();
}

// PRB-9 part E (default Depth Raid, 28 Nov 2026): a plain Bunker launch with NO depth param must
// still default to Depth Raid, with the exit beam lit from area entry and #pause-map (no node/room
// graph to draw any more) showing the current area's extraction as a lit marker. Hardened like
// raidRun so sleeping enemies/alarms never interfere with the assertions below.
async function raidDepthDefaultRun([w,h]){
  const tag=`raid depth-default ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=depth-default&area=bunker&debug=1&q=high`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');
  await page.waitForFunction(()=>window.__NR?.round?.()?.depth,{timeout:30000});
  await page.evaluate(()=>{window.__NR.setRoomClearsEnabled(false);window.__NR.depthDismissIntro?.();});
  await page.evaluate(hardenRaid);await settle(700);
  const beam=await page.evaluate(()=>{const el=document.querySelector('.exit-label');return {present:!!el,lit:!!el&&el.classList.contains('done'),text:el?.textContent?.trim()||''};});
  if(!beam.present||!beam.lit)fail(tag,`extraction beam label is not lit at raid start in default Depth Raid (${JSON.stringify(beam)})`);
  if(!/EXTRACT/.test(beam.text))fail(tag,`extraction beam label text "${beam.text}" does not read EXTRACT at raid start`);
  await report(page,tag);
  await page.evaluate(()=>window.__NR.openSettings());await settle(150);
  const map=await page.evaluate(()=>{
    const row=document.querySelector('.depth-pause-area.done'),card=document.querySelector('#pause-map')?.closest('.pop-card');
    if(!row||!card)return null;
    const r=row.getBoundingClientRect(),c=card.getBoundingClientRect();
    return {text:row.querySelector('small')?.textContent||'',icon:row.querySelector('svg')?.dataset.icon||'',
      inside:r.left>=c.left-1&&r.right<=c.right+1&&r.top>=c.top-1&&r.bottom<=c.bottom+1,width:r.width,height:r.height};
  });
  if(!map)fail(tag,'#pause-map has no lit (.depth-pause-area.done) extraction marker in default Depth Raid');
  else{
    if(map.icon!=='unlock')fail(tag,`extraction marker icon is "${map.icon}", expected the unlock icon`);
    if(map.text!=='EXTRACT LIT')fail(tag,`extraction marker label reads "${map.text}", expected EXTRACT LIT`);
    if(!map.inside||map.width<4||map.height<4)fail(tag,'extraction marker is not fully visible inside the pause popup');
  }
  await report(page,`${tag} pause`);
  await shot(page,`raid-depth-default-${w}x${h}`);
  await page.evaluate(()=>window.__NR.closeSettings());
  await page.close();
}

// PR2 (HUD diet + BIT top-right, v2.28.79): the seed/room-pips/quest-chip reminder moved out of the
// permanent raid HUD into the pause panel, and the raid BIT card moved from a centered overlay to the
// top-right corner, clear of #raid-settings-open, the sticks/buttons and the player/enemies. This boots a
// Depth raid, forces a BIT line via PRBitCard.show and checks both.
async function raidDepthBitTopRightRun([w,h]){
  const tag=`raid depth bit-top-right ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  await page.goto(`${BASE}/nodspel/?seed=bit-top-right&area=bunker&debug=1&q=high&depth=1`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  await loaderGone(page);await page.click('#tutorial-start');
  await page.waitForFunction(()=>window.__NR?.round?.()?.depth,{timeout:30000});
  await page.evaluate(()=>{
    window.__NR.setRoomClearsEnabled(false);window.__NR.depthDismissIntro?.();
    const r=window.__NR.round();r.health=100000;
    for(const e of r.level.enemies??[]){e.sleeping=true;e.aggro=false;}
  });
  await settle(700);
  // (c) the elements moved into the pause panel must not reappear in the permanent raid HUD
  const removed=await page.evaluate(()=>{
    const vis=el=>!!el&&!el.hidden&&!el.closest('[hidden]')&&getComputedStyle(el).visibility!=='hidden'&&el.getClientRects().length>0;
    return {seedLabel:vis(document.getElementById('seed-label')),roomPips:vis(document.getElementById('room-pips')),questChip:vis(document.getElementById('quest-chip'))};
  });
  for(const [k,v] of Object.entries(removed))if(v)fail(tag,`#${k} is visible in the permanent raid HUD -- it must only show inside the pause panel`);
  // (b) force a BIT line and check the card's rect
  await page.evaluate(()=>{
    while(window.PRBitCard.isOpen())window.PRBitCard.dismiss();
    window.PRBitCard.show({id:'layout-check-bit-top-right',text:'Area ahead. Stay sharp.',duration:60000});
  });
  await settle(200);
  const m=await page.evaluate(()=>{
    const el=document.querySelector('.bit-card.ctx-raid');
    if(!el||el.hidden||!el.getClientRects().length)return null;
    const r=el.getBoundingClientRect(),st=window.__NR.state(),sp=window.__NR.project(st.position.x,st.position.z);
    // "enemy within view": drop projections behind the camera or outside the viewport (THREE.Vector3.project
    // gives garbage-but-not-NaN coordinates for points behind the camera).
    const enemies=(st.level.enemies??[]).map(e=>window.__NR.project(e.x,e.z)).filter(p=>p.x>=0&&p.x<=innerWidth&&p.y>=0&&p.y<=innerHeight);
    const rect=sel=>{const e=document.querySelector(sel);if(!e||!e.getClientRects().length)return null;const rr=e.getBoundingClientRect();return {l:rr.left,t:rr.top,r:rr.right,b:rr.bottom};};
    return {rect:{l:r.left,t:r.top,r:r.right,b:r.bottom},vw:innerWidth,vh:innerHeight,sp,enemies,
      move:rect('#move-stick'),aim:rect('#aim-stick'),dash:rect('#dash'),tool:rect('#tool-btn'),distract:rect('#bit-distract'),
      health:rect('#player-health'),shield:rect('#shield-hud'),ammo:rect('#ammo-hud'),pause:rect('#raid-settings-open')};
  });
  if(!m)fail(tag,'BIT card did not appear when forced via PRBitCard.show');
  else{
    const ov=(a,b)=>!!b&&Math.min(a.r,b.r)-Math.max(a.l,b.l)>0&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0;
    if(m.rect.l<INSETS.left-1||m.rect.r>m.vw-INSETS.right+1||m.rect.t<INSETS.top-1||m.rect.b>m.vh-INSETS.bottom+1)
      fail(tag,`BIT card rect ${JSON.stringify(m.rect)} is outside the safe area (${m.vw}x${m.vh}, insets ${JSON.stringify(INSETS)})`);
    if(!(m.rect.l>=m.vw*.5&&m.rect.t<=m.vh*.5))
      fail(tag,`BIT card is not in the top-right quadrant (${JSON.stringify(m.rect)} in ${m.vw}x${m.vh})`);
    for(const [name,r] of [['move stick',m.move],['aim stick',m.aim],['DASH button',m.dash],['tool button',m.tool],['BIT distract button',m.distract],['health bar',m.health],['shield bar',m.shield],['ammo HUD',m.ammo],['pause button',m.pause]])
      if(ov(m.rect,r))fail(tag,`BIT card overlaps the ${name} (card ${JSON.stringify(m.rect)}, ${name} ${JSON.stringify(r)})`);
    // the central 40% width x 60% height region around the player is off-limits
    const cw=m.vw*.4,ch=m.vh*.6,central={l:m.sp.x-cw/2,t:m.sp.y-ch/2,r:m.sp.x+cw/2,b:m.sp.y+ch/2};
    if(ov(m.rect,central))fail(tag,`BIT card overlaps the central play area around the player (card ${JSON.stringify(m.rect)}, player ${JSON.stringify(m.sp)})`);
    for(const e of m.enemies){const er={l:e.x-20,t:e.y-20,r:e.x+20,b:e.y+20};if(ov(m.rect,er))fail(tag,'BIT card overlaps an enemy on screen');}
  }
  // A real touch must shoot even when its origin is underneath the narrator button.
  // The real weapon increments this ID only after creating a shot. Unlike ammo it
  // remains observable after auto-reload, without adding production debug instrumentation.
  const shots=()=>page.evaluate(()=>window.__NR.round().nextCombatShotId??0);
  const drag=async(point,pause=false)=>{
    const before=await shots();
    await page.touchscreen.touchStart(point.x,point.y);
    await page.touchscreen.touchMove(point.x-15,point.y+5);
    if(pause)await page.evaluate(()=>{window.__NR.openSettings();window.__NR.closeSettings();});
    await page.touchscreen.touchMove(point.x-40,point.y+10);
    await page.touchscreen.touchEnd();
    const after=await shots();
    if(after!==before+1)fail(tag,`touch drag ${pause?'across pause/resume':'under BIT card'} fired ${after-before} shots, expected one`);
  };
  if(m){
    const point={x:(m.rect.l+m.rect.r)/2,y:(m.rect.t+m.rect.b)/2};
    const hit=await page.evaluate(({x,y})=>{
      const card=document.querySelector('.bit-card.ctx-raid'),r=document.getElementById('viewport').getBoundingClientRect();
      const hud=document.querySelector('.hud').getBoundingClientRect();
      return {pointerEvents:getComputedStyle(card).pointerEvents,cardHit:card.contains(document.elementFromPoint(x,y)),
        aimZone:x>=r.left+r.width*.55&&y>=hud.bottom&&y<=r.bottom,
        aimZoneRect:{l:r.left+r.width*.55,t:hud.bottom,r:r.right,b:r.bottom}};
    },point);
    console.log(`${tag}: BIT ${JSON.stringify(m.rect)}, touch ${JSON.stringify(point)}, ${JSON.stringify(hit)}`);
    if(!hit.aimZone||hit.cardHit||hit.pointerEvents!=='none')fail(tag,`BIT touch must hit the aim zone beneath the card: ${JSON.stringify(hit)}`);
    await drag(point);
    await settle(800); // allow the normal magazine refill; do not alter weapon balance
    await drag({x:(m.aim.l+m.aim.r)/2,y:(m.aim.t+m.aim.b)/2},true);
  }
  await shot(page,`raid-depth-bit-top-right-${w}x${h}`);
  await page.close();
}

// PR 3 (non-blocking FTUE move/shoot hints, docs/ftue-design.md): the ghost-thumb hint over each
// stick must never intersect the sticks' own touch zones or other buttons, must stay pointer-events:
// none, and the raid must never pause while a hint is showing -- the whole point is that it is a
// nudge, not a blocking tutorial gate.
async function ftueHintsRun([w,h]){
  const tag=`raid ftue-hints ${w}x${h}`;console.log(tag);
  const page=await newPage(w,h);
  // Shared Chromium profile: earlier raid-bunker scenarios (including the v2.28.84
  // touch-drag shots under the BIT card) can persist pr_ftue_hints_v1=done. A replay
  // waits 12 s of idle before the hint appears, longer than this check's 8 s wait.
  await page.evaluateOnNewDocument(()=>{try{localStorage.removeItem('pr_ftue_hints_v1');}catch{}});
  await page.goto(`${BASE}/nodspel/?seed=ftue-hints&ftue=1&debug=1&q=high`,{waitUntil:'load'});
  await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});
  // The FTUE start card can move/hide while the loader fades; a DOM click is immune to the 'not clickable' race a pointer click hits.
  await loaderGone(page);await page.evaluate(()=>document.querySelector('#tutorial-start')?.click());
  await page.waitForFunction('window.__NR?.round?.()',{timeout:30000});
  await page.evaluate(()=>{
    window.__NR.setRoomClearsEnabled(false);
    const r=window.__NR.round();r.health=100000;
    for(const e of r.level.enemies??[]){e.sleeping=true;e.aggro=false;}
  });
  // 20 s: the first frames carry the shader warm-up, which takes seconds on software GL runners.
  await page.waitForFunction("document.getElementById('ftue-hint-move')?.classList.contains('show')",{timeout:20000,polling:'raf'}).catch(()=>{});
  const rectOf=sel=>page.$eval(sel,el=>{if(el.hidden||!el.getClientRects().length)return null;const r=el.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};}).catch(()=>null);
  const ov=(a,b)=>!!a&&!!b&&Math.min(a.r,b.r)-Math.max(a.l,b.l)>0&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>0;
  // One atomic in-page snapshot: the hint lives only a couple of game-clock seconds, so every rect/state is read in the same
  // task, and the wall clock (the game clock derives from it) is frozen at that moment so the screenshot below still sees the hint.
  const snapshot=(sel,ownStickKey)=>page.evaluate((sel,ownStickKey)=>{
    const el=document.querySelector(sel);
    if(!el||!el.classList.contains('show'))return {visible:false};
    if(!window.__realNow){window.__realNow=Date.now;const t=Date.now();Date.now=()=>t;}
    const rect=e=>{if(!e||e.hidden||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom};};
    const q=s=>document.querySelector(s);
    const others={move:rect(q('#move-stick')),aim:rect(q('#aim-stick')),dash:rect(q('#dash')),tool:rect(q('#tool-btn')),distract:rect(q('#bit-distract')),bag:rect(q('.bag-panel')),ammo:rect(q('#ammo-hud')),health:rect(q('#player-health'))};
    const labSel=sel.includes('aim')?'.aim-wrap .stick-label':'.stick-wrap:not(.aim-wrap) .stick-label';
    const lab=q(labSel);
    return {visible:true,pe:getComputedStyle(el).pointerEvents,rect:rect(el),cap:rect(el.querySelector('.ftue-hint-caption')),others,
      labelShown:!!lab&&!lab.hidden&&lab.getClientRects().length>0&&getComputedStyle(lab).visibility!=='hidden',paused:window.__NR.round().pauseAt};
  },sel,ownStickKey);
  const unfreeze=()=>page.evaluate(()=>{if(window.__realNow){Date.now=window.__realNow;delete window.__realNow;}});
  const checkHint=async(sel,ctx,ownStickKey)=>{
    const s=await snapshot(sel,ownStickKey);
    if(!s.visible)return fail(ctx,`${sel} is not visible when it should be`);
    if(s.pe!=='none')fail(ctx,`${sel} has pointer-events:${s.pe}, must be none`);
    const r=s.rect;
    if(!r)return fail(ctx,`${sel} has no client rect while visible`);
    const outside=b=>b.l<INSETS.left-1||b.r>w-INSETS.right+1||b.t<INSETS.top-1||b.b>h-INSETS.bottom+1;
    if(outside(r))fail(ctx,`${sel} rect ${JSON.stringify(r)} is outside the safe area (${w}x${h})`);
    for(const [k,rr] of Object.entries(s.others)){if(k===ownStickKey)continue;if(ov(r,rr))fail(ctx,`${sel} overlaps ${k}`);}
    const cap=s.cap;
    if(cap){
      if(outside(cap))fail(ctx,`${sel} caption ${JSON.stringify(cap)} is outside the safe area (${w}x${h})`);
      for(const [k,rr] of Object.entries(s.others))if(ov(cap,rr)&&k!==ownStickKey)fail(ctx,`${sel} caption overlaps ${k}`);
      const own=s.others[ownStickKey];if(own&&ov(cap,own))fail(ctx,`${sel} caption sits on its own stick ring (must be above it)`);
      if(s.others.ammo&&ov(cap,s.others.ammo))fail(ctx,`${sel} caption overlaps the ammo bars`);
    }
    if(s.labelShown)fail(ctx,`${sel} shows while the permanent stick label is still visible (two texts)`);
    if(s.paused!=null)fail(ctx,`round is paused (pauseAt=${s.paused}) while ${sel} is showing -- hints must never block the raid`);
  };
  await checkHint('#ftue-hint-move',`${tag} move`,'move');
  await shot(page,`ftue-hints-move-${w}x${h}`);
  // Cross the 3 m displacement threshold and let one real frame pick it up (teleport is a plain
  // position set, the same path real movement takes through the per-frame hint tick).
  await unfreeze();
  await page.evaluate(()=>{const s=window.__NR.state();window.__NR.teleport(s.level.start.x,s.level.start.z+4);});
  await settle(500);
  const moveHidden=await page.$eval('#ftue-hint-move',e=>!e.classList.contains('show'));
  if(!moveHidden)fail(tag,'#ftue-hint-move is still showing after the move step completed');
  await checkHint('#ftue-hint-aim',`${tag} aim`,'aim');
  await shot(page,`ftue-hints-aim-${w}x${h}`);
  // Firing (tapping the aim stick fires an auto-aim shot) must end the hints and the raid must stay unpaused.
  await unfreeze();
  const aimBox=await page.$eval('#aim-stick',el=>{const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
  const shotsBefore=await page.evaluate(()=>window.__NR.round().nextCombatShotId??0);
  // Dispatch on the stick itself. A CDP touchscreen tap can no-op here if an earlier
  // scenario in the same Chromium left a contact down (Input.dispatchTouchEvent is
  // browser-global even when pages use isolated contexts).
  await page.evaluate(({x,y})=>{
    const el=document.getElementById('aim-stick');
    for(const type of ['pointerdown','pointerup']){
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:x,clientY:y,button:0,buttons:type==='pointerdown'?1:0}));
    }
  },aimBox);
  await page.waitForFunction((before)=> (window.__NR.round().nextCombatShotId??0)>before && !document.getElementById('ftue-hint-aim').classList.contains('show'), {timeout:3000}, shotsBefore).catch(()=>{});
  const shotsAfter=await page.evaluate(()=>window.__NR.round().nextCombatShotId??0);
  const aimHidden=await page.$eval('#ftue-hint-aim',e=>!e.classList.contains('show'));
  if(shotsAfter<=shotsBefore)fail(tag,`aim-stick tap did not fire a shot (nextCombatShotId ${shotsBefore} -> ${shotsAfter})`);
  if(!aimHidden)fail(tag,'#ftue-hint-aim is still showing after a shot was fired');
  const pausedAfterShot=await page.evaluate(()=>window.__NR.round().pauseAt);
  if(pausedAfterShot!=null)fail(tag,'round is paused after the hint-ending shot');
  await page.close();
}

const layoutGroup=process.env.LAYOUT_GROUP||'all';
if(!['all','popups','base','raid-bunker','raid-town','ftue-hints','bit-top-right','pause-map'].includes(layoutGroup))throw Error('Unknown LAYOUT_GROUP');
const group=name=>layoutGroup==='all'||layoutGroup===name;
try{
  if(group('popups')){
  for(const vp of [[844,390],[667,375]])await metaResultExtractRun(vp);
  for(const vp of VIEWPORTS)await pauseMapRun(vp);
  for(const vp of VIEWPORTS)await raidSummaryRun(vp);
  for(const vp of RESULT_VIEWPORTS)await raidDeathLossRun(vp);
  for(const vp of RESULT_VIEWPORTS)await extractPopupRun(vp);
  await encShotRun([844,390]);
  await iphoneSafeAreaRun();
  for(const vp of VIEWPORTS)await raidLoadingRun(vp);
  for(const vp of VIEWPORTS)await introGoalRun(vp);
  for(const vp of VIEWPORTS)await raidGoalCompactRun(vp);
  // Playtest 2026-11-08 item 5: mid-raid result -> Continue raid is the green primary, Return to base stays reachable,
  // and tapping Continue actually resumes the raid on the next level.
  for(const [w,h] of VIEWPORTS){const tag=`raid continue-result ${w}x${h}`;console.log(tag);const page=await newPage(w,h);
    await page.goto(`${BASE}/nodspel/?seed=continue&area=bunker&debug=1&return=${encodeURIComponent(BASE+"/index.html")}`,{waitUntil:'load'});
    await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});await loaderGone(page);await page.click('#tutorial-start');
    await page.waitForFunction(()=>window.__NR&&window.__NR.round?.(),{timeout:30000});await page.evaluate(()=>window.__NR.setRoomClearsEnabled(false));
    const before=await page.evaluate(()=>window.__NR.round().level.number);
    const r=await page.evaluate(()=>window.__NR.pendingResultDemo());
    if(r!=='next'){fail(tag,`expected a mid-raid result, got ${r}`);await page.close();continue;}
    await page.waitForSelector('#continue-raid',{visible:true,timeout:10000}).catch(()=>fail(tag,'Continue raid not visible'));
    const m=await page.evaluate(()=>{const c=document.getElementById('continue-raid'),b=document.getElementById('return-base'),cs=getComputedStyle(c),rc=c.getBoundingClientRect(),rb=b.getBoundingClientRect();
      const top=(el,r)=>document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')===el;
      return {bg:cs.backgroundColor,cw:rc.width,ch:rc.height,bw:rb.width,bh:rb.height,bHidden:b.hidden,cTop:top(c,rc),bTop:b.hidden||top(b,rb)};});
    const [R,G,B]=(m.bg.match(/\d+/g)||[]).map(Number);
    if(!(G>R+40&&G>B+40))fail(tag,`Continue raid is not green (${m.bg})`);
    if(m.cw<44||m.ch<44||(!m.bHidden&&(m.bw<44||m.bh<44)))fail(tag,`result touch target under 44px ${JSON.stringify(m)}`);
    if(!m.cTop||!m.bTop)fail(tag,`a result action is covered and cannot be tapped ${JSON.stringify(m)}`);
    await shot(page,`raid-continue-result-${w}x${h}`);
    await page.click('#continue-raid');
    await page.waitForFunction(n=>document.getElementById('round-over').hidden&&window.__NR.round().level.number>n&&!window.__NR.round().over,{timeout:10000},before).catch(()=>fail(tag,'Continue raid did not resume the raid on the next level'));
    await page.close();}
  // Playtest 2026-11-08 item 4: the BUNKER LEVEL card itself (opted in; debug harnesses skip it otherwise).
  // PRB-9: this run covers the Node Raid "BUNKER LEVEL N" card; Depth Raid (the Bunker default) has its own title.
  for(const [w,h] of VIEWPORTS){const tag=`raid level-intro ${w}x${h}`;console.log(tag);const page=await newPage(w,h);
    await page.goto(`${BASE}/nodspel/?seed=intro&area=bunker&debug=1&levelIntro=1&depth=0`,{waitUntil:'load'});
    await page.waitForSelector('#tutorial-start',{visible:true,timeout:30000});await loaderGone(page);await page.click('#tutorial-start');
    // Measured inside the same poll that sees the card: on slow software-GL runners a frame can outlast the
    // 1.2 s card, so a separate evaluate() afterwards could land after it had already closed.
    const m=await (await page.waitForFunction(()=>{if(!(window.__NR&&window.__NR.round?.()&&!document.getElementById('level-intro').hidden))return false;const el=document.getElementById('level-intro'),t=document.getElementById('level-intro-text');const r=t.getBoundingClientRect();return {shown:!el.hidden,text:t.textContent,w:r.width,vw:innerWidth,paused:window.__NR.round().pauseAt!=null,card:(()=>{const c=el.getBoundingClientRect();return{l:c.left,t:c.top,r:c.right,b:c.bottom,ih:innerHeight,parent:el.parentElement.tagName,corners:(()=>{const pe=el.style.pointerEvents;el.style.pointerEvents='auto';/* the card is pointer-events:none, which elementFromPoint skips */const hit=[[1,1],[innerWidth-2,1],[1,innerHeight-2],[innerWidth-2,innerHeight-2]].map(([x,y])=>el.contains(document.elementFromPoint(x,y)));el.style.pointerEvents=pe;return hit;})()};})()};},{timeout:30000,polling:'raf'})).jsonValue();
    // v2.28.4 playtest: the Bunker 2/3 card must cover the WHOLE screen (it sat inside the transformed #viewport before).
    {const c=m.card;if(c.parent!=='BODY'||c.l>1||c.t>1||c.r<m.vw-1||c.b<c.ih-1||c.corners.includes(false))fail(tag,`level card does not fill the screen (${JSON.stringify(c)})`);}
    if(!m.shown||!/^BUNKER LEVEL \d+$/.test(m.text))fail(tag,`level card not shown (${JSON.stringify(m)})`);
    if(m.w>m.vw)fail(tag,'level card text wider than the viewport');
    if(!m.paused)fail(tag,'raid clock not paused under the level card');
    await shot(page,`raid-level-intro-${w}x${h}`);await page.close();}
  for(const vp of VIEWPORTS)await payoffRun(vp);
  }
  if(group('base')){
    await cinematicPrep3DRun([844,390]);
    for(const vp of VIEWPORTS)await baseBriefingRun(vp);
    for(const vp of [...VIEWPORTS,[720,600],[800,600],[1024,768]])await baseChipRun(vp);
    for(const vp of VIEWPORTS)await baseAfterRaidRun(vp);
    for(const vp of VIEWPORTS)await baseRun(vp);
    for(const vp of VIEWPORTS)await splashReturnFromRaidRun(vp);
    for(const vp of VIEWPORTS)await prepNoRiskCardRun(vp);
  }
  if(group('raid-bunker')){for(const vp of VIEWPORTS)await raidRun(vp,'bunker');for(const vp of VIEWPORTS)await raidDepthDefaultRun(vp);for(const vp of VIEWPORTS)await raidDepthBitTopRightRun(vp);for(const vp of VIEWPORTS)await ftueHintsRun(vp);}
  if(layoutGroup==='pause-map')for(const vp of VIEWPORTS)await pauseMapRun(vp);
  if(layoutGroup==='bit-top-right')for(const vp of VIEWPORTS)await raidDepthBitTopRightRun(vp);
  if(layoutGroup==='ftue-hints')for(const vp of VIEWPORTS)await ftueHintsRun(vp);
  if(group('raid-town'))for(const vp of VIEWPORTS)await raidRun(vp,'town');
}finally{await browser.close();server.close();}
// Debug-unlock sandbox smoke (both modes x every world, normal save untouched) rides on the
// required layout/base job; the token that ships PRs cannot add a dedicated workflow file.
if(group('base')&&process.env.DEBUG_UNLOCKS_SMOKE!=='0'){
  const smoke=spawnSync(process.execPath,[join(root,'scripts/debug-unlocks-smoke.mjs')],{cwd:root,stdio:'inherit'});
  if(smoke.status!==0)failures.push(`debug-unlocks smoke failed (exit ${smoke.status}) -- run node scripts/debug-unlocks-smoke.mjs`);
}
// FTUE one-path browser walk (raid1 -> wake BIT -> Core -> lit base -> raid2 -> Fabricator -> Vault) also rides on
// the required layout/base job for the same reason (no workflow-scope token).
if(group('base')&&process.env.FTUE_ONE_PATH_SMOKE!=='0'){
  const walk=spawnSync(process.execPath,[join(root,'scripts/ftue-one-path-smoke.mjs')],{cwd:root,stdio:'inherit'});
  if(walk.status!==0)failures.push(`ftue one-path browser walk failed (exit ${walk.status}) -- run npm run test:ftue-one-path-browser`);
}
// one line per problem, listing the viewports it happens at
const grouped=new Map();
for(const f of failures){const m=f.match(/^(\w+(?: \w+)?) (\d+x\d+)(.*)$/);const k=m?m[1]+m[3]:f;grouped.set(k,[...(grouped.get(k)||[]),m?m[2]:'']);}
const uniq=[...grouped].map(([k,v])=>`${k}  [${[...new Set(v)].join(', ')}]`);
if(uniq.length){console.error(`\nlayout-check: ${uniq.length} failure(s)\n - `+uniq.join('\n - '));console.error(`screenshots: ${OUT}`);process.exit(1);}
console.log(`layout-check: ok (screenshots in ${OUT})`);
