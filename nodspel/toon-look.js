// PRB-16 look test: ?look=toon (INFILTRATE only). Everything here is opt-in; the default look never imports a pass from this file.
//  - ToonPass:   3-4 band cel ramp on the lit colour (hue kept), depth-Laplacian ink outlines, world-space tone noise that breaks
//                tiling. One full-screen pass, five depth taps, no extra scene render.
//  - FinishPass: cyan/amber split-tone, light scanlines, vignette.
//  - ToonGlow:   pooled additive floor decals (cap 8) standing in for short-lived point lights. Real PointLights would add per-fragment
//                cost to every lit material for the whole session; a decal is one quad.
// Tiers follow the existing quality picker: full (High) = cel+ink+noise+finish, cheap (Medium) = cel+ink+finish, lite (Low) = cel+ink.
import * as THREE from './vendor/three.module.js';
import {ShaderPass} from './vendor/postprocessing/ShaderPass.js';
import {tagBloom} from './postfx.js?v=2.28.103';

export function lookModeFrom(search,infiltrate){
  if(!infiltrate)return 'default';
  try{return new URLSearchParams(search).get('look')==='toon'?'toon':'default';}catch{return 'default';}
}
export const TOON_TIERS=Object.freeze({
  full:{bands:3,lift:.8,ink:1.5,noise:.07,finish:true,scan:.055,vignette:.2,split:.5},
  cheap:{bands:3,lift:.8,ink:1.25,noise:0,finish:true,scan:.04,vignette:.16,split:.4},
  lite:{bands:3,lift:.8,ink:1,noise:0,finish:false,scan:0,vignette:0,split:0},
});
export function toonTierFor(quality){return quality==='low'?'lite':quality==='medium'?'cheap':'full';}
export const MAX_GLOWS=8;

const VERT='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const TOON_FRAG=`uniform sampler2D tDiffuse;uniform sampler2D tDepth;uniform vec2 texel;uniform float inkPx;uniform float inkThr;
uniform float near;uniform float far;uniform mat4 projInv;uniform mat4 camWorld;uniform float bands;uniform float lift;uniform float noiseAmt;uniform vec3 inkColor;
varying vec2 vUv;
float depthAt(vec2 uv){return near+texture2D(tDepth,uv).r*(far-near);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec4 base=texture2D(tDiffuse,vUv);
  float rawC=texture2D(tDepth,vUv).r;float dC=near+rawC*(far-near);
  vec2 o=texel*inkPx;
  float dL=depthAt(vUv-vec2(o.x,0.)),dR=depthAt(vUv+vec2(o.x,0.)),dU=depthAt(vUv+vec2(0.,o.y)),dD=depthAt(vUv-vec2(0.,o.y));
  // Second difference: zero on any flat (even tilted) plane, spikes on silhouettes and creases.
  float lap=abs(dL+dR-2.*dC)+abs(dU+dD-2.*dC);
  float ink=smoothstep(inkThr,inkThr*2.5,lap);
  // sky/clear (depth=1) never inks
  float sky=step(0.9999,rawC);
  ink*=1.0-sky;
  vec3 c=base.rgb;
  float L=max(dot(c,vec3(.2126,.7152,.0722)),1e-4);
  float s=pow(min(L,1.6),1./2.2);
  if(noiseAmt>0.){
    vec4 ndc=vec4(vUv*2.-1.,rawC*2.-1.,1.);
    vec4 v=projInv*ndc;vec3 w=(camWorld*vec4(v.xyz/v.w,1.)).xyz;
    s+=(vnoise(w.xz*.21)-.5)*2.*noiseAmt+(vnoise(w.xz*.9+17.)-.5)*noiseAmt;
  }
  float x=s*bands,f=floor(x),fr=fract(x);
  float q=(f+smoothstep(.4,.6,fr))/bands;
  q=mix(q,s,step(1.,s));   // HDR highlights stay hot for bloom
  q=pow(max(q,0.),lift);   // lift the ramp a little so the two flat tones read against dark ink
  float Lq=pow(max(q,0.),2.2);
  float ratio=clamp(Lq/L,.4,3.2);
  c=mix(c,c*ratio,.92*(1.-sky));
  c=mix(c,inkColor,ink*.92);
  gl_FragColor=vec4(c,base.a);
}`;
const FINISH_FRAG=`uniform sampler2D tDiffuse;uniform float scan;uniform float scanPeriod;uniform float vig;uniform float split;varying vec2 vUv;
void main(){
  vec4 b=texture2D(tDiffuse,vUv);vec3 c=b.rgb;
  float L=dot(c,vec3(.2126,.7152,.0722));
  float s=pow(min(L,1.5),1./2.2);
  vec3 shadow=vec3(.86,1.02,1.12),hi=vec3(1.1,.99,.9);   // cyan shadows, amber highlights
  c*=mix(vec3(1.),mix(shadow,hi,smoothstep(.12,.8,s)),split);
  c=mix(vec3(L),c,1.1);
  c*=1.-scan*(.5+.5*cos(6.2831853*gl_FragCoord.y/scanPeriod));
  vec2 d=(vUv-.5)*vec2(1.,.8);
  c*=1.-vig*smoothstep(.3,.78,length(d));
  gl_FragColor=vec4(c,b.a);
}`;

class ToonPass extends ShaderPass{
  constructor(camera,uniforms){super({vertexShader:VERT,fragmentShader:TOON_FRAG,uniforms});this.camera=camera;}
  render(renderer,writeBuffer,readBuffer,dt,mask){
    const u=this.uniforms,cam=this.camera;
    u.tDepth.value=readBuffer.depthTexture;u.near.value=cam.near;u.far.value=cam.far;
    u.projInv.value.copy(cam.projectionMatrixInverse);u.camWorld.value.copy(cam.matrixWorld);
    super.render(renderer,writeBuffer,readBuffer,dt,mask);
  }
}

// Returns the toon passes for the composer. `rtWidth/rtHeight` are drawing-buffer pixels (ink width follows them).
export function createToonPasses({camera,tier='full',drawingHeight=390}){
  const t=TOON_TIERS[tier]??TOON_TIERS.full;
  const px=Math.min(2,Math.max(1,drawingHeight/390));
  const toon=new ToonPass(camera,{tDiffuse:{value:null},tDepth:{value:null},texel:{value:new THREE.Vector2(1,1)},inkPx:{value:px*t.ink},
    inkThr:{value:.05},near:{value:1},far:{value:100},projInv:{value:new THREE.Matrix4()},camWorld:{value:new THREE.Matrix4()},
    bands:{value:t.bands},lift:{value:t.lift},noiseAmt:{value:t.noise},inkColor:{value:new THREE.Color(.012,.01,.03)}});
  let finish=null;
  if(t.finish)finish=new ShaderPass({vertexShader:VERT,fragmentShader:FINISH_FRAG,uniforms:{tDiffuse:{value:null},scan:{value:t.scan},
    scanPeriod:{value:Math.max(2,Math.round(px*2.5))},vig:{value:t.vignette},split:{value:t.split}}});
  return {toon,finish,setSize(w,h){toon.uniforms.texel.value.set(1/w,1/h);}};
}

// Pooled additive floor glows. flash(x,z,color,radius,ms); update(nowMs) fades and retires. Oldest is recycled when the pool is full.
function glowTexture(){
  const N=32,d=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const r=Math.hypot(i+.5-N/2,j+.5-N/2)/(N/2),a=r>=1?0:Math.pow(1-r,1.6),k=(j*N+i)*4;d[k]=d[k+1]=d[k+2]=255;d[k+3]=Math.round(a*255);}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
}
export function createToonGlow(scene,cap=MAX_GLOWS){
  const tex=glowTexture(),geo=new THREE.PlaneGeometry(2,2);geo.rotateX(-Math.PI/2);
  const pool=[];
  for(let i=0;i<cap;i++){
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,color:0xffffff,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false}));
    m.visible=false;m.renderOrder=1;m.frustumCulled=false;m.position.y=.045;scene.add(m);pool.push({m,t0:0,ms:1,peak:1});
  }
  let next=0;
  return {
    pool,
    flash(x,z,color,radius,ms,now,peak=.5){
      let slot=null;for(const p of pool)if(!p.m.visible){slot=p;break;}
      if(!slot){slot=pool[next];next=(next+1)%pool.length;}
      slot.t0=now;slot.ms=ms;slot.peak=peak;slot.m.position.x=x;slot.m.position.z=z;slot.m.scale.set(radius,1,radius);
      slot.m.material.color.set(color);slot.m.material.opacity=peak;slot.m.visible=true;
    },
    frozen:false,
    update(now){
      if(this.frozen)return;
      for(const p of pool){if(!p.m.visible)continue;const a=(now-p.t0)/p.ms;
        if(a>=1){p.m.visible=false;continue;}p.m.material.opacity=p.peak*(1-a)*(1-a);}
    },
    activeCount(){let n=0;for(const p of pool)if(p.m.visible)n++;return n;},
    dispose(){for(const p of pool){scene.remove(p.m);p.m.material.dispose();}geo.dispose();tex.dispose();},
  };
}

// One-time (per world build) tagging of emissive world meshes - screens, lamps, door lights, neon - for the existing bloom mask.
export function tagEmissives(scene,tag){
  scene.traverse(n=>{
    if(!n.isMesh||!n.material||Array.isArray(n.material)||n.layers.mask&2)return;
    const m=n.material;if(!m.emissive||!(m.emissiveIntensity>0))return;
    const e=Math.max(m.emissive.r,m.emissive.g,m.emissive.b)*m.emissiveIntensity;
    if(m.emissiveMap?e>.12:e>.3)tag(n);
  });
}
