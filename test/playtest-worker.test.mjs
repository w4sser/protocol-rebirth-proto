// Playtest ingest Worker (tools/playtest-worker/index.js) against a fake GitHub Contents API.
import test from 'node:test';import assert from 'node:assert/strict';
import {handle,allowedOrigin,sessionDay,parseSession,MAX_BYTES} from '../tools/playtest-worker/index.js';
const NOW=Date.parse('2026-12-22T00:10:00Z'),ID='abc-DEF_12345';
const session=(o={})=>({schemaVersion:1,rev:1,meta:{sessionId:ID,startedAt:'2026-12-21T23:50:00Z',...o.meta},bossFightMetrics:{raidsStarted:1},timeline:[{tMs:0,type:'page_load',data:{}}],feedback:null,...o.top});
const post=(body,{origin='https://w4sser.github.io',type='text/plain',url='https://w.dev/ingest',headers={}}={})=>new Request(url,{method:'POST',body:typeof body==='string'?body:JSON.stringify(body),headers:{Origin:origin,'Content-Type':type,...headers}});
function github({conflicts=0,down=false}={}){
  const files=new Map(),calls=[];let n=0;
  const fetch=async(url,init={})=>{
    const path=new URL(url).pathname.replace('/repos/o/r/contents/',''),method=init.method??'GET';calls.push({url,method,path,headers:init.headers});
    if(down)return new Response('{}',{status:500});
    const file=files.get(path);
    if(method==='GET')return file?Response.json({sha:file.sha,content:Buffer.from(file.text).toString('base64').replace(/.{60}/g,'$&\n')}):new Response('{}',{status:404});
    if(conflicts-->0)return new Response('{}',{status:409});
    const b=JSON.parse(init.body);
    if(file&&b.sha!==file.sha)return new Response('{}',{status:b.sha?409:422});
    files.set(path,{sha:'s'+(++n),text:Buffer.from(b.content,'base64').toString('utf8')});return Response.json({},{status:201});
  };
  return {files,calls,options:{fetch,now:NOW}};
}
const env={GITHUB_REPO:'o/r',GITHUB_TOKEN:'secret-token'};

test('health, routing and CORS',async()=>{
  const r=await handle(new Request('https://w.dev/health'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
  assert.equal((await handle(new Request('https://w.dev/x'),env)).status,404);
  for(const o of ['https://raid.protocolrebirth.com','https://w4sser.github.io','http://localhost:8080','http://127.0.0.1:5500','http://localhost'])assert.equal(allowedOrigin(o),o);
  for(const o of [null,'null','https://evil.example','https://protocolrebirth.com','http://raid.protocolrebirth.com','https://raid.protocolrebirth.com.evil.example','https://w4sser.github.io.evil.example','http://localhost.evil.example','http://w4sser.github.io','http://localhost:1@evil.example'])assert.equal(allowedOrigin(o),null);
  assert.equal((await handle(post(session(),{origin:'https://evil.example'}),env)).status,403);
  const pre=await handle(new Request('https://w.dev/ingest',{method:'OPTIONS',headers:{Origin:'http://localhost:1'}}),env);
  assert.equal(pre.status,204);assert.equal(pre.headers.get('Access-Control-Allow-Origin'),'http://localhost:1');
});

test('stores text/plain and JSON bodies under the day the session started',async()=>{
  for(const type of ['text/plain;charset=UTF-8','application/json']){
    const g=github(),r=await handle(post(session({meta:{testerTag:'Åsa'}}),{type}),env,g.options);
    assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://w4sser.github.io');
    const saved=JSON.parse(g.files.get(`sessions/2026-12-21/${ID}.json`).text);assert.equal(saved.meta.testerTag,'Åsa');
    assert.ok(g.calls.every(c=>c.url.startsWith('https://api.github.com/repos/o/r/contents/')&&c.headers.Authorization==='Bearer secret-token'));
    assert.ok(!(await r.text()).includes('secret-token'));
  }
});

test('rejects bad ids, shapes, sizes, types and keys before touching GitHub',async()=>{
  const g=github(),status=async(...a)=>(await handle(post(...a),{...env,INGEST_KEY:'k'},g.options)).status,k={headers:{'X-Ingest-Key':'k'}};
  assert.equal(await status(session()),403);
  for(const sessionId of ['../../etc/passwd','a/b/c/d/e/f','short','a'.repeat(65),'abcdefgh\n','abcdefg%2F',12345678,null])assert.equal(await status(session({meta:{sessionId}}),k),400,String(sessionId));
  for(const body of ['{','[]','null','"x"','{}'])assert.equal(await status(body,k),400,body);
  assert.equal(await status(session({top:{feedback:'x'.repeat(MAX_BYTES)}}),k),413);
  assert.equal(await status(session(),{...k,type:'text/html'}),415);
  assert.equal(g.calls.length,0);
  assert.equal(await status(session(),{url:'https://w.dev/ingest?k=k'}),200);
});

test('size limit holds without a Content-Length header',async()=>{
  const chunk=new TextEncoder().encode('x'.repeat(40000));let n=0;
  const body=new ReadableStream({pull(c){if(n++<3)c.enqueue(chunk);else c.close();}});
  const r=await handle(new Request('https://w.dev/ingest',{method:'POST',body,duplex:'half',headers:{Origin:'http://localhost:1','Content-Type':'text/plain'}}),env,github().options);
  assert.equal(r.status,413);
});

test('updates in place, ignores older snapshots, survives conflicts, reports failure',async()=>{
  const g=github(),send=(rev,x=g)=>handle(post(session({top:{rev}})),env,x.options),path=`sessions/2026-12-21/${ID}.json`;
  await send(1);await send(3);assert.equal((await send(2)).status,200);
  assert.equal(g.files.size,1);assert.equal(JSON.parse(g.files.get(path).text).rev,3);
  const once=github({conflicts:1});assert.equal((await send(1,once)).status,200);assert.deepEqual([...once.files.keys()],[path]);
  const twice=github({conflicts:2});assert.equal((await send(1,twice)).status,200);assert.deepEqual([...twice.files.keys()],[`sessions/2026-12-21/${ID}-${NOW}.json`]);
  assert.equal((await send(1,github({down:true}))).status,502);
  const limited=await handle(post(session()),{...env,INGEST_LIMIT:{limit:async()=>({success:false})}},github().options);assert.equal(limited.status,429);
});

test('saves the IP and place from Cloudflare, never from the body, and only in the file',async()=>{
  const g=github(),request=post(session({top:{client:{ip:'6.6.6.6',city:'Forged'}}}),{headers:{'CF-Connecting-IP':'203.0.113.7'}});
  Object.defineProperty(request,'cf',{value:{city:'Malmö',region:'Skåne County',country:'SE',latitude:'55.6',postalCode:'211 20'}});
  const r=await handle(request,env,{...g.options,fetch:async(url,init)=>{
    assert.ok(!url.includes('203.0.113.7'));if(init?.body)assert.ok(!JSON.parse(init.body).message.includes('203.0.113.7'));return g.options.fetch(url,init);}});
  assert.equal(r.status,200);assert.ok(!(await r.text()).includes('203.0.113.7'));
  assert.deepEqual(JSON.parse([...g.files.values()][0].text).client,{ip:'203.0.113.7',city:'Malmö',region:'Skåne County',country:'SE'});
  const bare=github();await handle(post(session()),env,bare.options);
  assert.deepEqual(JSON.parse([...bare.files.values()][0].text).client,{ip:null,city:null,region:null,country:null});
});

test('day and content are bounded',()=>{
  assert.equal(sessionDay('2026-12-21T23:50:00Z',NOW),'2026-12-21');
  for(const bad of ['../../x','1999-01-01','2099-01-01T00:00:00Z',null,5])assert.equal(sessionDay(bad,NOW),'2026-12-22');
  const {session:s}=parseSession(JSON.stringify({...session(),extra:'dropped',timeline:Array(500).fill({type:'x'.repeat(999)})}));
  assert.equal(s.extra,undefined);assert.equal(s.timeline.length,200);assert.equal(s.timeline[0].type.length,300);
});
