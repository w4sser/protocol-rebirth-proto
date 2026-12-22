#!/usr/bin/env node
// Runs the real Worker code locally with a folder instead of GitHub: no Cloudflare account, no token.
// Run: node tools/playtest-worker/dev.mjs [folder]   then open the game with ?playtestIngest=http://127.0.0.1:8787/ingest
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {handle} from './index.js';
const root=path.resolve(process.argv[2]??'verify-out/playtests'),port=Number(process.env.PORT)||8787;
const shaOf=buffer=>createHash('sha1').update(buffer).digest('hex');
// The two GitHub Contents API calls the Worker makes. Paths are already validated by the Worker.
async function folderGitHub(url,init={}){
  const file=path.join(root,new URL(url).pathname.split('/contents/')[1]),old=fs.existsSync(file)?fs.readFileSync(file):null;
  if(init.method!=='PUT')return old?Response.json({sha:shaOf(old),content:old.toString('base64')}):new Response('{}',{status:404});
  const {content,sha}=JSON.parse(init.body);
  if(old&&sha!==shaOf(old))return new Response('{}',{status:409});
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(content,'base64'));console.log('saved',file);
  return Response.json({},{status:old?200:201});
}
http.createServer(async(req,res)=>{
  const hasBody=!['GET','HEAD','OPTIONS'].includes(req.method);
  const request=new Request(`http://127.0.0.1:${port}${req.url}`,{method:req.method,headers:req.headers,...(hasBody?{body:req,duplex:'half'}:{})});
  const r=await handle(request,{GITHUB_REPO:'local/folder',GITHUB_TOKEN:'local'},{fetch:folderGitHub});
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());
}).listen(port,'127.0.0.1',()=>console.log(`Playtest Worker on http://127.0.0.1:${port}, saving to ${root}`));
