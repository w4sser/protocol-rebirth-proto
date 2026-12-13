// Protocol Rebirth co-op server. One Node process holds many rooms; each room runs the same raid
// simulation as the game (nodspel/raid-sim.mjs) and sends snapshots over WebSocket.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {WebSocketServer} from 'ws';
import {createRooms} from './room.mjs';
import {decode} from '../nodspel/net-sync.mjs';
import {TICK_MS} from '../nodspel/raid-sim.mjs';

const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
const port=Number(process.env.PORT)||2567;
const MAX_MESSAGE_BYTES=2048;
const hub=createRooms({version});

const http=createServer((req,res)=>{
  // Render health check and a human-readable status line. No game data is served over HTTP.
  res.writeHead(200,{'content-type':'application/json','access-control-allow-origin':'*','cache-control':'no-store'});
  res.end(JSON.stringify({ok:true,service:'protocol-rebirth-coop',version,rooms:hub.rooms.size}));
});
const wss=new WebSocketServer({server:http,maxPayload:MAX_MESSAGE_BYTES});
wss.on('connection',socket=>{
  const conn={send:text=>{if(socket.readyState===socket.OPEN)socket.send(text);},room:null,player:null};
  socket.on('message',data=>{
    let message;try{message=decode(String(data));}catch{return;}
    try{hub.handle(conn,message);}catch(error){console.error('[coop] message failed',error);}
  });
  socket.on('close',()=>hub.close(conn));
  socket.on('error',()=>hub.close(conn));
});

let last=Date.now();
setInterval(()=>{
  const now=Date.now(),elapsed=now-last;last=now;
  try{hub.advance(elapsed,now);}catch(error){console.error('[coop] tick failed',error);}
},Math.floor(TICK_MS/2));

http.listen(port,()=>console.log(`[coop] v${version} listening on :${port}`));
