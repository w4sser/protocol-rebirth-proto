// Leaf-card Archipelago trees (PRB-17). Default Archipelago trees since 2.30.1; ?trees=painted brings back the painted ones, ?trees=cards shows both.
// Two trees, a Scots pine and a silver birch. Structure (trunk, branches, where the foliage clusters sit) comes from ProcThreeTree
// (MIT, third_party/). The crown is the standard stylised-foliage recipe: many small intersecting alpha-cutout quads ("cards")
// painted with a procedural leaf-cluster texture (canvas, no external assets), with SPHERIZED normals baked per vertex so the
// lighting reads as a soft crown volume instead of loose cards, a dark-inside to sunlit-tips colour ramp, a cheap back-light
// (translucency) term and a gentle vertex-shader sway. Alpha TEST only (no blending, no sorting). One InstancedMesh for the wood
// and one for the foliage of each tree, so the whole pair of species costs 4 draw calls however many trees stand on the island.
import * as THREE from './vendor/three.module.js';
import {CARD_TREE_DATA} from './archipelago-card-trees-data.mjs?v=2.34.1';

const TAU=Math.PI*2;
function hash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}
const lin=c=>{const v=c/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);};

// Default (2.30.1): card pines instead of the painted trees. ?trees=painted keeps the painted trees (and ?trees=test|lineup the blob test);
// ?trees=cards puts a card pine beside each painted tree for comparison.
export function cardTreesMode(search=typeof location!=='undefined'?location.search:''){
  const v=new URLSearchParams(search).get('trees');
  if(v==='painted'||v==='test'||v==='lineup')return null;
  return v==='cards'?'cards':'cards-only';
}

const b64=s=>{const bin=atob(s),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u;};
const i16=s=>new Int16Array(b64(s).buffer),i8=s=>new Int8Array(b64(s).buffer),u16=s=>new Uint16Array(b64(s).buffer);

let cache=null;
function trees(){
  if(cache)return cache;
  cache=new Map();
  for(const t of CARD_TREE_DATA){
    const wg=new THREE.BufferGeometry();
    wg.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(i16(t.wood.pos),v=>v/1000),3));
    wg.setAttribute('color',new THREE.BufferAttribute(Float32Array.from(b64(t.wood.col),lin),3));
    wg.setIndex(new THREE.BufferAttribute(u16(t.wood.idx),1));wg.computeVertexNormals();wg.computeBoundingSphere(); // flat-shaded bark needs face normals
    const lg=new THREE.BufferGeometry();
    lg.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(i16(t.leaf.pos),v=>v/1000),3));
    lg.setAttribute('normal',new THREE.BufferAttribute(Float32Array.from(i8(t.leaf.nrm),v=>v/127),3));
    lg.setAttribute('uv',new THREE.BufferAttribute(Float32Array.from(b64(t.leaf.uv),v=>v/254),2));
    lg.setAttribute('color',new THREE.BufferAttribute(Float32Array.from(b64(t.leaf.col),lin),3));
    lg.setAttribute('aWind',new THREE.BufferAttribute(Float32Array.from(b64(t.leaf.wind),v=>v/255),1));
    lg.setIndex(new THREE.BufferAttribute(u16(t.leaf.idx),1));lg.computeBoundingSphere();
    cache.set(t.id,{...t,wood:{...t.wood,geometry:wg},leaf:{...t.leaf,geometry:lg}});
  }
  return cache;
}

// ---- procedural leaf-cluster atlases (2x2 cells of 256 px, alpha cutout) ---------------------------------------
function rnd(seed){let s=seed>>>0||1;return()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const grey=(v,a=1)=>'rgba('+Math.round(v*255)+','+Math.round(v*255)+','+Math.round(v*246)+','+a+')';
function pineCell(g,ox,oy,r){
  // needle clumps: a dense core plus spiky wedges (solid enough to survive mip-mapping) and fine needle strands for the fringe.
  // v5: same style, needle tips slightly shorter and a touch wider so the tufts are a little less spiky.
  const cx=ox+128,cy=oy+128,spikes=28+Math.floor(r()*10);
  for(let layer=0;layer<3;layer++){
    const val=[.62,.82,1][layer],len=[100,84,66][layer];
    for(let i=0;i<spikes;i++){
      const a=(i/spikes)*TAU+r()*.5+layer*.19,L=len*(.62+r()*.38),w=.12+r()*.07;
      g.fillStyle=grey(val*(.88+r()*.12));g.beginPath();
      g.moveTo(cx+Math.cos(a-w)*6,cy+Math.sin(a-w)*6);
      g.quadraticCurveTo(cx+Math.cos(a+.07)*L*.55,cy+Math.sin(a+.07)*L*.55,cx+Math.cos(a+(r()-.5)*.08)*L,cy+Math.sin(a)*L);
      g.quadraticCurveTo(cx+Math.cos(a-.04)*L*.5,cy+Math.sin(a-.04)*L*.5,cx+Math.cos(a+w)*6,cy+Math.sin(a+w)*6);g.fill();
    }
  }
  g.lineCap='round';
  for(let i=0;i<40;i++){const a=r()*TAU,L=48+r()*52;g.strokeStyle=grey(.6+r()*.4);g.lineWidth=2.4;g.beginPath();g.moveTo(cx,cy);g.quadraticCurveTo(cx+Math.cos(a+.12)*L*.5,cy+Math.sin(a+.12)*L*.5,cx+Math.cos(a)*L,cy+Math.sin(a)*L);g.stroke();}
  g.fillStyle=grey(.62);g.beginPath();g.arc(cx,cy,38,0,TAU);g.fill();
}
function pinePlateCell(g,ox,oy,r){
  // v5: flat needle plate, as in Robert's Scots pine references: a wide, shallow, filled clump with a ragged painterly fringe of short needles.
  const cx=ox+128,cy=oy+146;
  const edge=(a,base)=>base*(1+.10*Math.sin(a*7+1.3)+.07*Math.sin(a*13+.4)+.05*Math.sin(a*23+2.1));
  // fringe: short needles sticking out of the plate edge, longer toward the sides
  for(let i=0;i<70;i++){
    const a=(i/70)*Math.PI*2+r()*.06, ex=Math.cos(a), ey=Math.sin(a);
    const R=edge(a,1),x0=cx+ex*100*R,y0=cy+ey*40*R, L=12+r()*16+(Math.abs(ex)>.7?8:0);
    g.strokeStyle=grey(.62+r()*.36);g.lineWidth=3.2;g.lineCap='round';g.beginPath();g.moveTo(x0,y0);g.lineTo(x0+ex*L*1.5,y0+ey*L*.8);g.stroke();
  }
  // body layers: darker underside, lighter top
  for(const [val,sc,dy] of [[.62,1,3],[.82,.88,-2],[1,.7,-6]]){
    g.fillStyle=grey(val);g.beginPath();
    for(let i=0;i<=80;i++){const a=i/80*Math.PI*2,R=edge(a,1)*sc;const x=cx+Math.cos(a)*104*R,y=cy+dy+Math.sin(a)*42*R;i?g.lineTo(x,y):g.moveTo(x,y);}
    g.fill();
  }
  // painterly needle strokes across the plate, fanning slightly outward
  for(let i=0;i<60;i++){const x=cx+(r()-.5)*170,y=cy+(r()-.5)*50,a=-Math.PI/2+(x-cx)/170*1.1+(r()-.5)*.4,L=10+r()*16;g.strokeStyle=grey(.55+r()*.45,.75);g.lineWidth=2.4;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L*.7);g.stroke();}
  // short twig under the plate
  g.strokeStyle=grey(.42);g.lineWidth=4;g.beginPath();g.moveTo(cx,cy+52);g.lineTo(cx,cy+20);g.stroke();
}
function birchCell(g,ox,oy,r){
  // hanging sprigs: thin dark twigs from the top edge with many small pointed leaves; the gaps make the crown airy
  const leaf=(x,y,a,s,val)=>{
    g.save();g.translate(x,y);g.rotate(a);g.fillStyle=grey(val);g.beginPath();
    g.moveTo(0,0);g.bezierCurveTo(s*.55,-s*.2,s*.62,-s*.78,0,-s*1.35);g.bezierCurveTo(-s*.62,-s*.78,-s*.55,-s*.2,0,0);g.fill();
    g.strokeStyle=grey(val*.62);g.lineWidth=1.2;g.beginPath();g.moveTo(0,-s*.05);g.lineTo(0,-s*1.15);g.stroke();g.restore();};
  const twigs=3+Math.floor(r()*2);
  for(let k=0;k<twigs;k++){
    let x=ox+60+r()*136,y=oy+4,a=Math.PI/2+(r()-.5)*.5;
    g.strokeStyle=grey(.32);g.lineWidth=3;g.lineCap='round';
    const pts=[[x,y]];
    for(let i=0;i<9;i++){x+=Math.cos(a)*24+(r()-.5)*6;y+=Math.sin(a)*24;a+=(r()-.5)*.35;pts.push([x,y]);if(y>oy+246)break;}
    g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(const p of pts)g.lineTo(p[0],p[1]);g.stroke();
    pts.forEach((p,i)=>{if(i<1)return;for(const side of [-1,1]){const aa=Math.PI+side*(.7+r()*.7)+(r()-.5)*.4;leaf(p[0],p[1],aa,17+r()*13,.62+r()*.38);}});
    const e=pts[pts.length-1];leaf(e[0],e[1],Math.PI+(r()-.5)*.5,21+r()*10,.85);
  }
}
const atlases=new Map();
function atlas(kind){
  if(atlases.has(kind))return atlases.get(kind);
  let tex=null;
  if(typeof document!=='undefined'){
    const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),r=rnd(kind==='pine'?91:57);
    for(let i=0;i<4;i++)(kind==='pine'?pinePlateCell:birchCell)(g,(i%2)*256,Math.floor(i/2)*256,r);
    tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=2;tex.userData.shared=true;
  }
  atlases.set(kind,tex);return tex;
}

// ---- materials -------------------------------------------------------------------------------------------------
const TIME={value:0};
const FADE_VS='\nattribute float aFade;\nvarying float vFade;';
const FADE_FS='if(vFade<.995){float dn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(vFade<dn)discard;}';
let woodMat=null;
function woodMaterial(){
  if(woodMat)return woodMat;
  woodMat=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1});woodMat.userData.shared=true;
  woodMat.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>'+FADE_VS).replace('#include <begin_vertex>','#include <begin_vertex>\nvFade=aFade;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFade;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+FADE_FS);
  };
  woodMat.customProgramCacheKey=()=>'arch-card-wood-v1';
  return woodMat;
}
const leafMats=new Map();
function leafMaterial(kind){
  if(leafMats.has(kind))return leafMats.get(kind);
  const birch=kind==='birch';
  const m=new THREE.MeshStandardMaterial({map:atlas(kind),vertexColors:true,alphaTest:.45,side:THREE.DoubleSide,roughness:1,metalness:0});
  m.userData.shared=true;
  const amp=birch?.07:.035,trans=birch?.5:.38;
  m.onBeforeCompile=sh=>{
    sh.uniforms.uTime=TIME;
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>','#include <common>'+FADE_VS+'\nattribute float aWind;\nvarying float vWind;\nuniform float uTime;')
      .replace('#include <begin_vertex>',[ '#include <begin_vertex>','vFade=aFade;vWind=aWind;',
        '#ifdef USE_INSTANCING','vec3 ip=instanceMatrix[3].xyz;','#else','vec3 ip=vec3(0.);','#endif',
        'float ph=ip.x*.7+ip.z*.9;',
        'float sw=sin(uTime*1.7+ph+position.y*.9)+.5*sin(uTime*2.9+ph*1.7+position.x*1.3);',
        'transformed.x+=sw*'+amp.toFixed(3)+'*aWind;transformed.z+=cos(uTime*1.3+ph)*'+(amp*.7).toFixed(3)+'*aWind;'].join('\n'));
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vFade;\nvarying float vWind;')
      .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+FADE_FS)
      // spherized normals must not flip on the back face of a card: light the card as a piece of the crown volume
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <opaque_fragment>',[
        '#if NUM_DIR_LIGHTS > 0',
        'float tr=saturate(-dot(directionalLights[0].direction,geometryViewDir));tr*=tr;',
        'outgoingLight+=diffuseColor.rgb*directionalLights[0].color*tr*(.25+.75*vWind)*'+trans.toFixed(2)+';',
        '#endif','#include <opaque_fragment>'].join('\n'));
  };
  m.customProgramCacheKey=()=>'arch-card-leaf-v1-'+kind;
  leafMats.set(kind,m);return m;
}

// ---- placement: a card tree beside every painted tree (cards), or in its place (cards-only) --------------------
const K=Math.SQRT1_2;
export function planCardTrees(paintedProps,{mode='cards'}={}){
  const out=[];
  for(const p of paintedProps){
    const seed=Math.round(p.position.x*211+p.position.z*163);
    // birches are saved for another biome (Robert, 15 Dec 2026): every Archipelago spot gets a card Scots pine. card-birch stays in the data for the preview.
    const id='card-pine',off=mode==='cards-only'?0:2.1;
    out.push({x:p.position.x+off*K,z:p.position.z-off*K,treeSeed:seed,variant:id,painted:p});
  }
  return out;
}

const FOOT=new THREE.BoxGeometry(1,1,1);FOOT.userData.shared=true;
const FOOT_MAT=new THREE.MeshBasicMaterial();FOOT_MAT.userData.shared=true;

export function createCardTrees({low=false}={}){
  const V=trees(),list=[];
  let meshes=[];
  function handle(spot){
    const d=V.get(spot.variant),seed=spot.treeSeed;
    const g=new THREE.Group();g.position.set(spot.x,0,spot.z);g.name='arch-card-tree';g.userData.cardTree=true;g.userData.visualOnly=true;g.userData.pineOpacity=1;
    const scale=.9+hash(seed+9)*.25;
    const foot=new THREE.Mesh(FOOT,FOOT_MAT);foot.visible=false;foot.scale.set(d.crownR*1.6*scale,d.height*scale,d.crownR*1.6*scale);foot.position.y=d.height*scale/2;g.add(foot);
    g.userData.tree={variant:spot.variant,seed,scale,rot:hash(seed+113)*TAU,x:spot.x,z:spot.z};
    return g;
  }
  function commit(handles,parent){
    const by=new Map();
    for(const h of handles){const t=h.userData.tree;if(!by.has(t.variant))by.set(t.variant,[]);by.get(t.variant).push(h);}
    const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),P=new THREE.Vector3(),S=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
    list.length=0;meshes=[];
    for(const [id,hs] of by){
      const d=V.get(id),fades=[];
      for(const part of ['wood','leaf']){
        const geo=d[part].geometry.clone();geo.userData.shared=false;
        const fade=new THREE.InstancedBufferAttribute(new Float32Array(hs.length).fill(1),1);fade.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('aFade',fade);
        const mesh=new THREE.InstancedMesh(geo,part==='wood'?woodMaterial():leafMaterial(d.kind),hs.length);
        hs.forEach((h,i)=>{const t=h.userData.tree;M.compose(P.set(t.x,-.02,t.z),Q.setFromAxisAngle(UP,t.rot),S.setScalar(t.scale));mesh.setMatrixAt(i,M);});
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
        mesh.castShadow=!low;mesh.name='arch-card-'+id+'-'+part;mesh.userData.visualOnly=true;
        if(part==='leaf')mesh.onBeforeRender=()=>{TIME.value=performance.now()/1000;};
        parent.add(mesh);meshes.push(mesh);fades.push(fade);
      }
      hs.forEach((h,i)=>{
        const t=h.userData.tree,H=d.height*t.scale,R=d.crownR*t.scale,mid=(d.crownLo+d.height)/2*t.scale;
        list.push({handle:h,id,fades,index:i,opacity:1,
          spheres:[[t.x,mid,t.z,Math.max(.5,R*.62)],[t.x,H*.25,t.z,.3]]});
      });
    }
    return {meshes};
  }
  function collect(ray,far,into){
    const o=ray.origin,d=ray.direction;
    for(const t of list)for(const s of t.spheres){
      const dx=s[0]-o.x,dy=s[1]-o.y,dz=s[2]-o.z,u=dx*d.x+dy*d.y+dz*d.z;
      if(u<0||u>far)continue;
      if(dx*dx+dy*dy+dz*dz-u*u<=s[3]*s[3]){into.add(t.handle);break;}
    }
  }
  function fadeStep(occluded,dt){
    for(const t of list){
      const wanted=occluded.has(t.handle)?.22:1,cur=t.opacity;
      if(cur===wanted)continue;
      const k=1-Math.exp(-Math.min(Math.max(dt,0),.10)*(wanted<cur?13:7));
      let next=cur+(wanted-cur)*k;if(Math.abs(wanted-next)<.01)next=wanted;
      t.opacity=next;t.handle.userData.pineOpacity=next;
      for(const f of t.fades){f.array[t.index]=next;f.needsUpdate=true;}
    }
  }
  function stats(){
    let tris=0,count=0;const per={};
    for(const m of meshes){tris+=(m.geometry.index.count/3)*m.count;if(m.name.endsWith('-wood')){count+=m.count;per[m.name.replace('arch-card-','').replace('-wood','')]=m.count;}}
    return {drawCalls:meshes.length,instances:count,triangles:tris,perVariant:per,fading:list.filter(t=>t.opacity<.995).length};
  }
  return {handle,commit,collect,fadeStep,stats,get meshes(){return meshes;}};
}
export const CARD_TREE_IDS=CARD_TREE_DATA.map(t=>t.id);
