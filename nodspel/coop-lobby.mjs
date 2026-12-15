// Co-op lobby page (nodspel/coop.html): create or join a squad by code, wait for the leader to
// start, then hand the room over to the raid page. docs/multiplayer-plan.md.
import {COOP,connect,serverUrl,cleanCode,loadName,saveName,saveSession,clearSession} from './net-client.mjs?v=2.32.0';

const $=selector=>document.querySelector(selector);
const params=new URLSearchParams(location.search),url=serverUrl(location.search);
const VERSION=new URL(import.meta.url).searchParams.get('v')||''; // same tag the page was served with
const AREA_NAMES={bunker:'Bunker',archipelago:'Archipelago'};
// The base's CO-OP button opens this page with the area the player had picked (?area=).
let conn=null,room=null,area=COOP.areas.includes(params.get('area'))?params.get('area'):COOP.areas[0],intent=null,wakeTimer=null;

function status(text,error=false){const el=$('#status');el.textContent=text;el.classList.toggle('error',error);}
function busy(on){for(const id of ['#create','#join'])$(id).disabled=on;}
function showEntry(){$('#lobby').hidden=true;$('#entry').hidden=false;busy(false);}
function callsign(){const name=$('#name').value.trim().slice(0,14)||'OP-01';saveName(name);return name;}

function open(first){
  conn?.close();room=null;intent=first;busy(true);
  status('Connecting to the squad server');
  // The free server sleeps when nobody plays; waking it can take up to a minute.
  wakeTimer=setTimeout(()=>status('Waking the squad server. This can take up to a minute.'),4000);
  conn=connect({url,hello:()=>room?{t:'join',code:room.code,token:room.token,v:VERSION}:intent,onMessage,
    onStatus:state=>{if(state==='open'){clearTimeout(wakeTimer);status('');}else if(state==='reconnecting'&&room)status('Reconnecting');}});
}
function onMessage(message){
  if(message.t==='error'){clearTimeout(wakeTimer);status(message.message,true);if(!room){conn.close();showEntry();}return;}
  if(message.t==='room'){room={code:message.code,token:message.token,you:message.you,area:message.area};return;}
  if(message.t==='lobby'&&room)renderLobby(message);
  if(message.t==='start'&&room){
    saveSession({code:room.code,token:room.token,area:message.area,url});
    const next=new URL('index.html',location.href);
    next.searchParams.set('coop',room.code);next.searchParams.set('area',message.area);next.searchParams.set('depth','1');
    const back=params.get('return');if(back)next.searchParams.set('return',back);
    conn.close();location.assign(next);
  }
}
function renderLobby(lobby){
  $('#entry').hidden=true;$('#lobby').hidden=false;
  $('#room-code').textContent=lobby.code;$('#room-area').textContent=`Area: ${AREA_NAMES[lobby.area]??lobby.area}`;
  $('#count').textContent=`${lobby.players.length}/${COOP.maxPlayers}`;
  const list=$('#players');list.replaceChildren();
  for(const p of lobby.players){
    const li=document.createElement('li'),dot=document.createElement('i'),name=document.createElement('span');
    dot.style.setProperty('--dot',p.color);name.textContent=p.name;li.append(dot,name);
    const tag=p.id===lobby.host?'LEADER':p.id===room.you?'YOU':'';
    if(tag||p.id===room.you){const small=document.createElement('small');small.textContent=p.id===room.you&&p.id===lobby.host?'YOU · LEADER':tag;li.append(small);}
    list.append(li);
  }
  const leader=lobby.host===room.you;
  $('#start').hidden=!leader;$('#wait').hidden=leader;
}

$('#name').value=loadName();
for(const other of document.querySelectorAll('.area')){const on=other.dataset.area===area;other.classList.toggle('on',on);other.setAttribute('aria-checked',String(on));}
for(const button of document.querySelectorAll('.area'))button.addEventListener('click',()=>{
  area=button.dataset.area;
  for(const other of document.querySelectorAll('.area')){const on=other===button;other.classList.toggle('on',on);other.setAttribute('aria-checked',String(on));}
});
$('#code').addEventListener('input',event=>{event.target.value=cleanCode(event.target.value);});
$('#create').addEventListener('click',()=>open({t:'create',name:callsign(),area,v:VERSION}));
$('#join').addEventListener('click',()=>{
  const code=cleanCode($('#code').value);
  if(code.length!==4){status('Enter the 4-letter squad code.',true);return;}
  open({t:'join',code,name:callsign(),v:VERSION});
});
$('#start').addEventListener('click',()=>conn?.send({t:'start'}));
$('#leave').addEventListener('click',()=>{conn?.close();conn=null;room=null;clearSession();status('');showEntry();});
$('#share').addEventListener('click',async()=>{
  const link=new URL(location.href);link.search='';link.searchParams.set('join',room.code);
  const server=params.get('server');if(server)link.searchParams.set('server',server);
  try{
    if(navigator.share)await navigator.share({title:'Protocol Rebirth co-op',text:`Join my squad: ${room.code}`,url:link.href});
    else{await navigator.clipboard.writeText(link.href);status('Invite link copied');}
  }catch{status(`Share this code: ${room.code}`);}
});
// An invite link opens with the code filled in.
{const invited=cleanCode(params.get('join'));if(invited.length===4){$('#code').value=invited;$('#code').closest('.column').querySelector('h2').textContent='JOIN THIS SQUAD';}}
clearSession();
