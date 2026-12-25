// Copies the files the game needs into _site/, which wrangler.jsonc deploys to Cloudflare. No bundling.
//   node scripts/build-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'_site');
const FILES=['index.html','manifest.json','app.js','save-slots.js','start-quality.js','start-scene.js','archipelago-visual-target.html'];
const DIRS=['assets','data','nodspel','ui'];
// Source art, tests and dependencies never go public.
const SKIP=new Set(['assets/reference','nodspel/node_modules','nodspel/tests','nodspel/test'].map(p=>path.join(root,p)));
// Cloudflare refuses a larger file on Workers static assets.
const MAX_FILE=25*1024*1024;

// Same cache time as GitHub Pages had. noindex: these are internal tests, protocolrebirth.com is the public site.
const HEADERS=`/*
  Cache-Control: public, max-age=600
  X-Robots-Tag: noindex
  X-Content-Type-Options: nosniff
`;

fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out);
for(const f of FILES)fs.copyFileSync(path.join(root,f),path.join(out,f));
for(const d of DIRS)fs.cpSync(path.join(root,d),path.join(out,d),{recursive:true,filter:src=>!SKIP.has(src)});
fs.writeFileSync(path.join(out,'_headers'),HEADERS);

let count=0,bytes=0;
for(const e of fs.readdirSync(out,{recursive:true,withFileTypes:true})){
  if(!e.isFile())continue;
  const file=path.join(e.parentPath,e.name),size=fs.statSync(file).size;
  if(size>MAX_FILE)throw Error(`${path.relative(out,file)} is over Cloudflare's 25 MB limit per file`);
  count++;bytes+=size;
}
console.log(`_site: ${count} files, ${(bytes/1048576).toFixed(0)} MB`);
