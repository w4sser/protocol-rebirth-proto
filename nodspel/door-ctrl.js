// DOOR CTRL hack terminal (Robert's concept, 10 Dec 2026: art-direction/bunker/koncept-door-ctrl.png).
// Replaces the grey placeholder box for Depth Raid hack terminals: an olive steel cabinet on a hazard-striped
// plinth, slanted control panel (teal CRT, two toggles, red key, round status lamp), stencil header and a
// conduit arching from its side into a floor flange. Three states: idle (dim screen), hacking (bright,
// flickering screen + sparks at the key) and done (green lamp). Built from primitives, no assets.
import * as THREE from './vendor/three.module.js';

export const DOOR_CTRL={olive:'#8a9873',oliveDark:'#717d5c',metal:'#a2a69d',screenIdle:'#1c4a46',screen:'#55e3cc',lamp:'#3dff6a',key:'#9b2f26'};

function stencilTexture(){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
  g.fillStyle=DOOR_CTRL.olive;g.fillRect(0,0,256,64);
  g.fillStyle='#e6e2cf';g.font='bold 40px "Arial Narrow",Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText('DOOR CTRL',128,34);
  // stencil bridges
  g.fillStyle=DOOR_CTRL.olive;for(const x of [44,86,151,190])g.fillRect(x,16,3,36);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function hazardTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=32;const g=c.getContext('2d');
  g.fillStyle='#1d1d1b';g.fillRect(0,0,128,32);g.fillStyle='#d9a72a';
  for(let x=-32;x<160;x+=32){g.beginPath();g.moveTo(x,32);g.lineTo(x+16,32);g.lineTo(x+32,0);g.lineTo(x+16,0);g.fill();}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;return t;
}
let shared=null;
function sharedMats(){
  if(shared)return shared;
  const std=(color,o={})=>new THREE.MeshStandardMaterial({color,roughness:.7,metalness:.1,fog:false,emissive:color,emissiveIntensity:.12,...o});
  shared={olive:std(DOOR_CTRL.olive),oliveDark:std(DOOR_CTRL.oliveDark),metal:std(DOOR_CTRL.metal,{metalness:.6,roughness:.45}),
    bezel:std('#2a2e2a'),key:std(DOOR_CTRL.key,{roughness:.5}),
    hazard:std('#ffffff',{map:hazardTexture()}),stencil:std('#ffffff',{map:stencilTexture()})};
  return shared;
}
const geo=new THREE.BoxGeometry(1,1,1),cyl=new THREE.CylinderGeometry(1,1,1,16);
function part(g,mat,x,y,z,sx,sy,sz,geom=geo){const m=new THREE.Mesh(geom,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}

// Returns {group, setState(state, timeSeconds)} — state: 'idle' | 'hacking' | 'done'. Front faces +z.
export function buildDoorCtrl(){
  const M=sharedMats(),g=new THREE.Group();g.name='door-ctrl';
  const W=.72,D=.56;
  // hazard plinth, cabinet body with door panel + vents
  part(g,M.hazard,0,.08,0,W+.08,.16,D+.08);
  part(g,M.olive,0,.52,0,W,.72,D);
  part(g,M.oliveDark,0,.5,D/2+.006,W*.72,.5,.01);
  for(let i=0;i<4;i++)part(g,M.metal,0,.33+i*.045,D/2+.014,W*.28,.018,.01);
  // slanted control deck (leans back toward the top)
  const deck=new THREE.Group();deck.position.set(0,.88,.02);deck.rotation.x=-.42;g.add(deck);
  part(deck,M.olive,0,.17,0,W,.36,D*.86);
  const screenMat=new THREE.MeshStandardMaterial({color:'#0d1f1d',emissive:DOOR_CTRL.screenIdle,emissiveIntensity:1,roughness:.3,fog:false,toneMapped:false});
  part(deck,M.bezel,-.08,.24,D*.43+.008,.36,.2,.02);
  part(deck,screenMat,-.08,.24,D*.43+.02,.3,.15,.01);
  const lampMat=new THREE.MeshStandardMaterial({color:'#1d3a24',emissive:'#000000',roughness:.35,fog:false,toneMapped:false});
  const lamp=part(deck,lampMat,.22,.24,D*.43+.02,.055,.02,.055,cyl);lamp.rotation.x=Math.PI/2;
  for(const x of [-.2,-.08]){part(deck,M.metal,x,.06,D*.43+.02,.05,.05,.02);const s=part(deck,M.metal,x,.09,D*.43+.05,.016,.07,.016,cyl);s.rotation.x=-.5;}
  part(deck,M.metal,.13,.07,D*.43+.012,.13,.11,.014);
  const key=part(deck,M.key,.13,.07,D*.43+.03,.045,.03,.045,cyl);key.rotation.x=Math.PI/2;
  // header block with stencil, set on top of the deck
  part(g,M.olive,0,1.27,-.05,W,.24,D*.7);
  part(g,M.stencil,0,1.27,-.05+D*.35+.006,W*.92,.2,.01);
  // conduit: side outlet, bend down, floor flange
  const pipe=M.metal;
  part(g,pipe,W/2+.05,.95,-.05,.06,.06,.06);
  part(g,pipe,W/2+.14,.55,-.05,.05,.8,.05,cyl);
  part(g,pipe,W/2+.095,.95,-.05,.05,.12,.05,cyl).rotation.z=Math.PI/2;
  part(g,pipe,W/2+.14,.02,-.05,.11,.03,.11,cyl);
  // sparks + light for the hacking state
  const sparks=new THREE.Group();sparks.position.set(.13,.95,D*.43);g.add(sparks);
  const sparkMat=new THREE.MeshBasicMaterial({color:'#ffd27a',toneMapped:false,fog:false});
  for(let i=0;i<6;i++)part(sparks,sparkMat,0,0,0,.012,.012,.07);
  const glow=new THREE.PointLight(DOOR_CTRL.screen,0,3.5,1.8);glow.position.set(-.08,1.1,.5);g.add(glow);
  function setState(state,t=0){
    const hacking=state==='hacking',done=state==='done';
    screenMat.emissive.set(hacking||done?DOOR_CTRL.screen:DOOR_CTRL.screenIdle);
    screenMat.emissiveIntensity=hacking?1.6+Math.sin(t*31)*.35+Math.sin(t*7)*.2:done?1.1:.9;
    lampMat.emissive.set(done?DOOR_CTRL.lamp:'#000000');lampMat.emissiveIntensity=done?2.2:0;
    glow.intensity=hacking?2.2+Math.sin(t*23)*.6:done?.8:0;glow.color.set(done&&!hacking?DOOR_CTRL.lamp:DOOR_CTRL.screen);
    sparks.visible=hacking&&Math.sin(t*17)>-.2;
    if(sparks.visible)sparks.children.forEach((s,i)=>{const a=i*1.7+t*9;s.position.set(Math.cos(a)*.06,Math.sin(a*1.3)*.05,.04);s.rotation.set(a,a*.7,0);});
  }
  setState('idle');
  return {group:g,setState};
}
