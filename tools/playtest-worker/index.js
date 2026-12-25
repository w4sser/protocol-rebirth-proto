// Playtest log ingest (docs/playtest-log.md): POST /ingest writes one session JSON to a private GitHub repo.
// Zero dependencies. The sender's IP and approximate place are saved in the session file only. Nothing is ever written
// to Worker logs, commit messages or responses: not the token, not client addresses, not payloads.
export const MAX_BYTES=64*1024;
const SESSION_ID=/^[a-zA-Z0-9_-]{8,64}$/;
const DAY_MS=86400000;

// The game's address, and its old GitHub Pages address until that is gone.
const ORIGINS=new Set(['https://raid.protocolrebirth.com','https://w4sser.github.io']);
export function allowedOrigin(origin){
  return ORIGINS.has(origin)||/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origin??'')?origin:null;
}
// Player-controlled text ends up in files that agents read: bound every string, list and depth.
function clean(value,depth=0){
  if(typeof value==='string')return value.replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,300);
  if(typeof value==='number'||typeof value==='boolean'||value===null)return value;
  if(depth>6||typeof value!=='object')return null;
  if(Array.isArray(value))return value.slice(0,200).map(v=>clean(v,depth+1));
  return Object.fromEntries(Object.entries(value).slice(0,40).map(([k,v])=>[k.slice(0,40),clean(v,depth+1)]));
}
// Returns {session} or {error}. Only the known top-level blocks are kept.
export function parseSession(body){
  let raw;try{raw=JSON.parse(body);}catch{return {error:'invalid json'};}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {error:'invalid session'};
  const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  if(!isObject(raw.meta)||!isObject(raw.bossFightMetrics)||!Array.isArray(raw.timeline))return {error:'invalid session'};
  if(typeof raw.meta.sessionId!=='string'||!SESSION_ID.test(raw.meta.sessionId))return {error:'invalid sessionId'};
  return {session:{schemaVersion:Number(raw.schemaVersion)||1,rev:Number.isSafeInteger(raw.rev)&&raw.rev>0?raw.rev:0,
    meta:clean(raw.meta),bossFightMetrics:clean(raw.bossFightMetrics),timeline:clean(raw.timeline),feedback:typeof raw.feedback==='string'?clean(raw.feedback):null}};
}
// Added here, never read from the body, so a player's browser cannot set it. The place is Cloudflare's estimate from the IP.
export function clientInfo(request){
  const text=v=>typeof v==='string'&&v?clean(v):null,cf=request.cf??{};
  return {ip:text(request.headers.get('CF-Connecting-IP')),city:text(cf.city),region:text(cf.region),country:text(cf.country)};
}
// The day the session started, so a session that passes midnight or is retried later stays one file.
export function sessionDay(startedAt,now){
  const t=typeof startedAt==='string'?Date.parse(startedAt):NaN;
  return new Date(t<=now+DAY_MS&&t>=now-30*DAY_MS?t:now).toISOString().slice(0,10);
}
function toBase64(text){
  let binary='';for(const byte of new TextEncoder().encode(text))binary+=String.fromCharCode(byte);return btoa(binary);
}
function fromBase64(text){
  return new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g,'')),c=>c.charCodeAt(0)));
}

// Returns true when the session is safely in the repo.
export async function store(session,env,{fetch:request=fetch,now=Date.now()}={}){
  const id=session.meta.sessionId,dir=`sessions/${sessionDay(session.meta.startedAt,now)}`,content=toBase64(JSON.stringify(session,null,2)+'\n');
  const call=(path,init={})=>request(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`,{...init,
    headers:{Authorization:`Bearer ${env.GITHUB_TOKEN}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'playtest-worker'}});
  const put=(path,sha)=>call(path,{method:'PUT',body:JSON.stringify({message:`playtest ${id}`,content,...(sha?{sha}:{})})});
  const path=`${dir}/${id}.json`;
  for(let attempt=0;attempt<2;attempt++){
    const current=await call(path);
    let sha;
    if(current.ok){
      const file=await current.json();sha=file.sha;
      // A late or retried delivery must not replace a newer snapshot of the same session.
      try{if(JSON.parse(fromBase64(file.content)).rev>=session.rev)return true;}catch{}
    }else if(current.status!==404)return false;
    const saved=await put(path,sha);
    if(saved.ok)return true;
    if(saved.status!==409&&saved.status!==422)return false; // 422: created by someone else since our read
  }
  return (await put(`${dir}/${id}-${now}.json`)).ok;
}

async function readLimited(request){
  if(Number(request.headers.get('Content-Length'))>MAX_BYTES)return null;
  if(!request.body)return '';
  const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,text='';
  for(;;){
    const {done,value}=await reader.read();if(done)return text+decoder.decode();
    size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();return null;}
    text+=decoder.decode(value,{stream:true});
  }
}

export async function handle(request,env,options={}){
  const url=new URL(request.url),origin=allowedOrigin(request.headers.get('Origin'));
  const cors=origin?{'Access-Control-Allow-Origin':origin,Vary:'Origin'}:{Vary:'Origin'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
  if(url.pathname==='/health'&&request.method==='GET')return reply(200,{ok:true});
  if(url.pathname!=='/ingest')return reply(404,{error:'not found'});
  if(!origin)return reply(403,{error:'origin not allowed'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type, X-Ingest-Key','Access-Control-Max-Age':'86400'}});
  if(request.method!=='POST')return reply(405,{error:'method not allowed'});
  if(env.INGEST_KEY&&(request.headers.get('X-Ingest-Key')??url.searchParams.get('k'))!==env.INGEST_KEY)return reply(403,{error:'bad key'});
  if(!/^(application\/json|text\/plain)\b/i.test(request.headers.get('Content-Type')??''))return reply(415,{error:'unsupported content type'});
  const body=await readLimited(request);
  if(body===null)return reply(413,{error:'too large'});
  const {session,error}=parseSession(body);
  if(error)return reply(400,{error});
  session.client=clientInfo(request);
  if(env.INGEST_LIMIT&&!(await env.INGEST_LIMIT.limit({key:'ingest'})).success)return reply(429,{error:'busy'});
  // 502: the client keeps the session and retries it on the next page load.
  try{return await store(session,env,options)?reply(200,{ok:true}):reply(502,{error:'storage failed'});}
  catch{return reply(502,{error:'storage failed'});}
}
export default {fetch:(request,env)=>handle(request,env)};
