// Co-op client connection (docs/multiplayer-plan.md). Used by the lobby page (coop.html) and the
// raid (game.mjs). Thin on purpose: one WebSocket, JSON messages, automatic reconnect with the
// player's token so a dropped phone connection returns to the same operator.
import '../data/raid-coop.js?v=2.28.125';
import {encode,decode} from './net-sync.mjs?v=2.28.125';

export const COOP=globalThis.DATA.raidCoop;
const SESSION_KEY='pr_coop_session',NAME_KEY='pr_coop_name';
const safe=fn=>{try{return fn();}catch{return null;}};

// Only ws:// and wss:// URLs are accepted from the address bar.
export function serverUrl(search=globalThis.location?.search??''){
  const requested=new URLSearchParams(search).get('server');
  return requested&&/^wss?:\/\/[\w.:\-\[\]]+(\/[\w\-./]*)?$/.test(requested)?requested:COOP.serverUrl;
}
export const cleanCode=text=>String(text??'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
export const loadName=()=>safe(()=>localStorage.getItem(NAME_KEY))||'';
export const saveName=name=>safe(()=>localStorage.setItem(NAME_KEY,String(name).slice(0,14)));
// The lobby hands the room over to the raid page through sessionStorage (same tab, survives the navigation).
export const saveSession=session=>safe(()=>sessionStorage.setItem(SESSION_KEY,JSON.stringify(session)));
export const loadSession=()=>safe(()=>JSON.parse(sessionStorage.getItem(SESSION_KEY)));
export const clearSession=()=>safe(()=>sessionStorage.removeItem(SESSION_KEY));
// The raid page is in co-op mode when the URL carries ?coop=CODE and the lobby left a matching session.
export function raidSession(search=globalThis.location?.search??''){
  const code=cleanCode(new URLSearchParams(search).get('coop'));if(code.length!==4)return null;
  const session=loadSession();
  return session&&session.code===code&&session.token?{...session,url:session.url||serverUrl(search)}:null;
}

// connect({url,hello,onMessage,onStatus}) -> {send,close}. `hello()` returns the first message to
// send on every (re)connection (create/join, with the token once known).
export function connect({url,hello,onMessage,onStatus=()=>{},retryMs=1500,WebSocketImpl=globalThis.WebSocket}){
  let socket=null,closed=false,attempts=0,timer=null;
  function open(){
    onStatus(attempts?'reconnecting':'connecting');
    socket=new WebSocketImpl(url);
    socket.onopen=()=>{attempts=0;onStatus('open');const first=hello();if(first)socket.send(encode(first));};
    socket.onmessage=event=>{let message;try{message=decode(String(event.data));}catch{return;}onMessage(message);};
    socket.onclose=()=>{socket=null;if(closed)return;attempts++;onStatus('reconnecting');timer=setTimeout(open,Math.min(retryMs*attempts,8000));};
    socket.onerror=()=>{};
  }
  open();
  return {
    send(message){if(socket&&socket.readyState===1){socket.send(encode(message));return true;}return false;},
    close(){closed=true;clearTimeout(timer);socket?.close();},
    get open(){return !!socket&&socket.readyState===1;},
  };
}
