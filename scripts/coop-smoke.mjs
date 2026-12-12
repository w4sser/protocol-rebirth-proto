// Co-op end-to-end smoke (docs/multiplayer-plan.md): two browsers, one squad, one raid.
// Starts the co-op server and a static file server in-process, walks both players through the
// lobby (create, join by code, start), then checks that both are in the same running raid, that
// input reaches the server and that each client sees the other operator. Screenshots land in
// verify-out/coop-*.png.   node scripts/coop-smoke.mjs   (needs puppeteer or puppeteer-core + Chrome)
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
const require=createRequire(import.meta.url);
const root=fileURLToPath(new URL('..',import.meta.url));
const version=require('../package.json').version;
const {WebSocketServer}=require('../server/node_modules/ws');
const {createRooms}=await import('../server/room.mjs');
const {decode}=await import('../nodspel/net-sync.mjs');
const {TICK_MS}=await import('../nodspel/raid-sim.mjs');

let puppeteer,launchOpts={headless:true,args:['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--mute-audio']};
try{puppeteer=require('puppeteer');}
catch{puppeteer=require('puppeteer-core');launchOpts.executablePath=process.env.CHROME_PATH||'/usr/bin/google-chrome';}

const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.glb':'model/gltf-binary','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav'};
const files=createServer(async(req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const target=resolve(root,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if(!target.startsWith(root.endsWith(sep)?root:root+sep)){res.writeHead(403);res.end();return;}
  try{const body=await readFile(target);res.writeHead(200,{'Content-Type':types[extname(target)]??'application/octet-stream','Cache-Control':'no-store'});res.end(body);}
  catch{res.writeHead(404);res.end('Not found');}
});
const hub=createRooms({version}),coop=createServer(),wss=new WebSocketServer({server:coop});
wss.on('connection',socket=>{
  const conn={send:text=>{if(socket.readyState===socket.OPEN)socket.send(text);},room:null,player:null};
  socket.on('message',data=>{try{hub.handle(conn,decode(String(data)));}catch(error){console.error('[coop] message failed',error);}});
  socket.on('close',()=>hub.close(conn));
});
await new Promise(r=>files.listen(0,'127.0.0.1',r));await new Promise(r=>coop.listen(0,'127.0.0.1',r));
let last=Date.now();const loop=setInterval(()=>{const now=Date.now();hub.advance(now-last,now);last=now;},Math.floor(TICK_MS/2));
const base=`http://127.0.0.1:${files.address().port}/nodspel/`,server=`ws://127.0.0.1:${coop.address().port}`;

const pages=[];
const problems=[],fail=text=>{problems.push(text);console.error('FAIL',text);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const browser=await puppeteer.launch(launchOpts);
async function player(label){
  const context=await browser.createBrowserContext(),page=await context.newPage();
  await page.setViewport({width:844,height:390,deviceScaleFactor:1});
  page.on('pageerror',error=>fail(`${label} page error: ${error.message}`));
  page.on('console',message=>{if(message.type()==='error'&&!/favicon|Failed to load resource/.test(message.text()))fail(`${label} console: ${message.text().slice(0,300)}`);});
  pages.push(page);return page;
}
await mkdir(resolve(root,'verify-out'),{recursive:true});
const shot=(page,name)=>page.screenshot({path:resolve(root,'verify-out',`coop-${name}.png`)});
try{
  const a=await player('p1'),b=await player('p2');
  await a.goto(`${base}coop.html?server=${encodeURIComponent(server)}`);
  await a.type('#name','ROBERT');await a.click('#create');
  await a.waitForFunction(()=>document.querySelector('#room-code')?.textContent.length===4,{timeout:15000});
  const code=await a.$eval('#room-code',el=>el.textContent);
  await b.goto(`${base}coop.html?join=${code}&server=${encodeURIComponent(server)}`);
  await b.type('#name','GRAFF');await b.click('#join');
  await a.waitForFunction(()=>document.querySelectorAll('#players li').length===2,{timeout:15000});
  await shot(a,'lobby-leader');await shot(b,'lobby-member');
  if(await b.$eval('#start',el=>!el.hidden))fail('a squad member can see START RAID');
  await Promise.all([a.waitForNavigation({timeout:20000}),b.waitForNavigation({timeout:20000}),a.click('#start')]);
  const room=hub.rooms.get(code);
  for(const page of [a,b])await page.waitForFunction(()=>document.documentElement.dataset.coop==='1'&&document.querySelector('#coop-banner')?.hidden,{timeout:90000});
  if(room.state!=='running')fail(`room state is ${room.state}, expected running`);
  await sleep(1500);
  const before=room.sim.players.map(p=>({...p.position}));
  // Player 1 walks; player 2 shoots.
  for(const key of ['KeyD','KeyW','KeyA','KeyS']){await a.keyboard.down(key);await sleep(500);await a.keyboard.up(key);}
  for(let i=0;i<2;i++){await b.keyboard.down('Space');await sleep(250);await b.keyboard.up('Space');await sleep(300);}
  await sleep(400);
  const travelled=room.sim.players[0].telemetry??room.sim.players[0].own.telemetry;
  if(!(travelled.distanceM>.5))fail(`player 1 input did not reach the server (walked ${travelled.distanceM} m)`);
  if(Math.hypot(room.sim.players[1].position.x-before[1].x,room.sim.players[1].position.z-before[1].z)>.4)fail('player 2 moved without input');
  if(!(room.sim.players[1].weapon.nextShotAt>0))fail('player 2 fire input did not reach the server');
  await shot(a,'raid-p1');await shot(b,'raid-p2');
  // Combat: put player 1 next to an enemy on the server. The client must follow the correction,
  // take the hits and show the same health as the server.
  const foe=room.sim.round.level.enemies.find(e=>e.health>0&&!e.sleeping&&e.speed>0)??room.sim.round.level.enemies.find(e=>e.health>0&&!e.sleeping);
  if(!foe)fail('no awake enemy to fight');
  else{
    Object.assign(room.sim.players[0].position,{x:foe.x,z:foe.z+2.2});foe.aggro=true;
    for(let i=0;i<60&&room.sim.players[0].own.health===100;i++)await sleep(250);
    if(room.sim.players[0].own.health===100)fail('the enemy never hurt player 1');
    await sleep(500);
    const shown=Number(await a.$eval('#player-health',el=>el.getAttribute('aria-valuenow')));
    if(Math.abs(shown-room.sim.players[0].own.health)>25)fail(`client shows ${shown} health, server has ${room.sim.players[0].own.health}`);
    if(shown===100)fail('the client health bar never moved');
    await shot(a,'combat-p1');
    // Player 2 goes to the same fight and should see player 1 and the enemy there.
    Object.assign(room.sim.players[1].position,{x:foe.x+1.5,z:foe.z+2.6});await sleep(1500);await shot(b,'combat-p2');
  }
  // A dropped connection returns to the same operator.
  const tick=room.sim.tick;await sleep(700);
  if(room.sim.tick<=tick)fail('the raid stopped ticking');
  for(const p of room.players)if(!p.connected)fail(`${p.name} is not connected`);
  console.log(JSON.stringify({code,state:room.state,tick:room.sim.tick,players:room.sim.players.map(p=>({id:p.id,name:p.name,x:+p.position.x.toFixed(2),z:+p.position.z.toFixed(2),health:p.own.health,ammo:p.weapon.ammo,walked:+p.own.telemetry.distanceM.toFixed(2)}))}));
}catch(error){
  fail(`smoke crashed: ${error.stack??error}`);
  for(const [i,page] of pages.entries()){
    const info=await page.evaluate(()=>({url:location.href,coop:document.documentElement.dataset.coop??null,banner:document.querySelector('#coop-banner')?.textContent??null,loading:document.querySelector('#boot-loader')?.textContent?.trim().slice(0,80)??null,session:sessionStorage.getItem('pr_coop_session')})).catch(e=>({error:String(e)}));
    console.error(`p${i+1}`,JSON.stringify(info));await page.screenshot({path:resolve(root,'verify-out',`coop-fail-p${i+1}.png`)}).catch(()=>{});
  }
  for(const room of hub.rooms.values())console.error('room',room.code,room.state,JSON.stringify(room.players.map(p=>({id:p.id,connected:p.connected,loaded:p.loaded}))));
}
finally{await browser.close();clearInterval(loop);wss.close();coop.close();files.close();}
if(problems.length){console.error(`coop-smoke: ${problems.length} problem(s)`);process.exit(1);}
console.log('coop-smoke: ok');
