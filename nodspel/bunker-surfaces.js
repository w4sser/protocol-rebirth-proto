// Painted bunker surfaces (art direction v1, Dec 2026): floors and wall faces use textures painted
// from the locked signal-station concept (art-direction/bunker/ in the design folder). Two floor and
// two wall paintings per zone are mixed with world-space noise, so nothing reads as copy-pasted.
// Render-only: collision (level.walls / level.floors) is untouched.
import * as THREE from './vendor/three.module.js';
import {shellFaces} from './structure-shell.js?v=2.49.0';

export const SURFACE_ZONES={
  signal:{floor:['floor_a','floor_b'],wall:['wall_a','wall_b'],floorScale:2.5,capTint:'#2c2f32'},
};
// Colour grade on the painted surfaces. ?bunkerTint=cool previews a less brown, grey-green take.
const TINT=typeof location!=='undefined'?new URLSearchParams(location.search).get('bunkerTint'):null;
// Colour pass (Robert, 8 Dec 2026): the base is neutral cool grey so colour is reserved for what matters:
// amber = loot, coral = enemies/danger, teal = BIT/goals. Zone colour comes from light, not from albedo.
// ?bunkerTint=raw shows the paintings ungraded.
export const SURFACE_GRADE=TINT==='raw'?{sat:1,tint:[1,1,1]}:{sat:.42,tint:[.9,.97,1.03]};
export const FLOOR_SCALE_M=SURFACE_ZONES.signal.floorScale;

let cache=null;
export function loadSurfaceTextures(base,zone='signal',{anisotropy=1}={}){
  if(cache)return cache;
  const z=SURFACE_ZONES[zone],loader=new THREE.TextureLoader(),out={};
  const load=name=>{const t=loader.load(new URL(`${zone}/${name}.jpg?v=2.49.0`,base).href);
    t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=anisotropy;return t;};
  [out.floorA,out.floorB]=z.floor.map(load);[out.wallA,out.wallB]=z.wall.map(load);
  out.wallA.wrapT=out.wallB.wrapT=THREE.ClampToEdgeWrapping;
  out.decals=loader.load(new URL(`${zone}/decals.webp?v=2.49.0`,base).href);
  out.decals.colorSpace=THREE.SRGBColorSpace;out.decals.anisotropy=anisotropy;
  out.props=loader.load(new URL(`${zone}/props.jpg?v=2.49.0`,base).href);
  out.props.colorSpace=THREE.SRGBColorSpace;out.props.anisotropy=anisotropy;
  out.zone=z;cache=out;return out;
}

// Cheap 2-octave value noise (no texture fetch) shared by floor and wall mixes.
const NOISE=`
float prbHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float prbNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(prbHash(i),prbHash(i+vec2(1,0)),f.x),mix(prbHash(i+vec2(0,1)),prbHash(i+vec2(1,1)),f.x),f.y);}
float prbFbm(vec2 p){return prbNoise(p)*.65+prbNoise(p*2.7+11.3)*.35;}`;

function mixMaterial(a,b,{key,uv,mask,roughness,glow=0,shade=''}){
  const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness,metalness:0});
  m.onBeforeCompile=shader=>{
    shader.fragmentShader='#define PRB_SAT '+SURFACE_GRADE.sat.toFixed(2)+'\n#define PRB_TINT vec3('+SURFACE_GRADE.tint.map(v=>v.toFixed(2)).join(',')+')\n'+shader.fragmentShader;
    shader.uniforms.prbA={value:a};shader.uniforms.prbB={value:b};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vPrbW; varying vec2 vPrbUv;')
      .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvPrbW=(modelMatrix*vec4(transformed,1.0)).xyz; vPrbUv=uv;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vPrbW; varying vec2 vPrbUv; uniform sampler2D prbA,prbB;'+NOISE)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 prbUv=${uv};
        float prbM=smoothstep(.46,.66,${mask});
        vec3 prbCol=mix(texture2D(prbA,prbUv).rgb,texture2D(prbB,prbUv).rgb,prbM);
        {float prbL=dot(prbCol,vec3(.299,.587,.114));prbCol=mix(vec3(prbL),prbCol,PRB_SAT)*PRB_TINT;}
        diffuseColor.rgb*=prbCol;${shade}`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*'+glow.toFixed(3)+';');
  };
  m.customProgramCacheKey=()=>'prb-surface-'+key+glow+TINT;
  return m;
}

export function floorMaterial(tex){
  return mixMaterial(tex.floorA,tex.floorB,{key:'floor',roughness:.9,
    uv:`vPrbW.xz/${tex.zone.floorScale.toFixed(2)}`,mask:'prbFbm(vPrbW.xz*.22+3.1)'});
}
export function wallMaterial(tex){
  // vertical faces get little key light from the top-down rig: a small self-lit share keeps the
  // painted wall readable (Hollowcore-style) without adding lights
  // Readability (playtest Dec 2026: "can't see where floor ends and wall starts"): faces darken
  // toward their foot (the floor seam reads as a crisp shadow line) and get a pale lip just under
  // the dark cap, so every wall outline reads as light edge over dark face over light floor.
  return mixMaterial(tex.wallA,tex.wallB,{key:'wall',roughness:.92,glow:.26,
    uv:'vPrbUv',mask:'prbFbm(vec2(vPrbW.x+vPrbW.z,vPrbW.y*.5)*.35+7.7)',
    shade:`diffuseColor.rgb*=mix(.42,1.0,smoothstep(.0,.42,vPrbUv.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.8,.8),smoothstep(.9,.97,vPrbUv.y)*.85);`});
}

// One merged floor slab over the planned floor rectangles, UVs from world xz in the shader.
export function floorMesh(rects,tex){
  const position=[],normal=[],uv=[];
  for(const r of rects){const x0=r.x-r.w/2,x1=r.x+r.w/2,z0=r.z-r.d/2,z1=r.z+r.d/2,y=r.y??0;
    for(const [x,z] of [[x0,z0],[x0,z1],[x1,z1],[x0,z0],[x1,z1],[x1,z0]]){position.push(x,y,z);normal.push(0,1,0);uv.push(x,z);}}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,floorMaterial(tex));mesh.receiveShadow=true;mesh.name='bunker-floor-painted';return mesh;
}

// Wall boundary mesh: same shell faces as shellMesh (no interior/duplicate faces), but each
// SIDE face gets UVs scaled by its wall's own height so the painted dado band sits at the same
// relative height on 0.65 m cutaways and 1.7 m full walls alike. Top caps get a dark concrete tint.
export function wallShellMesh(walls,tex){
  const boxes=walls.map(w=>({...w,y:(w.y??0)+w.h/2}));
  const faces=shellFaces(boxes),position=[],normal=[],uv=[],side=[],cap=[];
  faces.forEach(f=>{const b=walls[f.box],base=b.y??0,h=Math.max(.4,b.h);
    if(f.axis===1&&f.sign<0)return; // bottom faces are never visible
    const [a,bb,c,d]=f.rect,corners=[[a,c],[bb,c],[bb,d],[a,d]],order=f.sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2],start=position.length/3;
    for(const i of order){const p=[0,0,0],n=[0,0,0];p[f.axis]=f.at;p[f.u]=corners[i][0];p[f.v]=corners[i][1];n[f.axis]=f.sign;
      position.push(...p);normal.push(...n);
      if(f.axis===1)uv.push(p[0]/tex.zone.floorScale,p[2]/tex.zone.floorScale);
      else{const along=f.axis===2?p[0]:p[2];uv.push(along/h*(f.sign>0?1:-1),(p[1]-base)/h);}}
    (f.axis===1?cap:side).push(start);});
  const g=new THREE.BufferGeometry(),index=[];
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  for(const s of side)for(let k=0;k<6;k++)index.push(s+k);
  g.addGroup(0,side.length*6,0);
  for(const s of cap)for(let k=0;k<6;k++)index.push(s+k);
  g.addGroup(side.length*6,cap.length*6,1);
  g.setIndex(index);g.computeBoundingSphere();
  // Caps are dark and plain (no floor pattern) so a wall top never reads as more floor.
  const capMat=new THREE.MeshStandardMaterial({color:tex.zone.capTint,map:tex.wallA,roughness:.95,metalness:0});
  const mesh=new THREE.Mesh(g,[wallMaterial(tex),capMat]);mesh.receiveShadow=true;mesh.name='bunker-wall-shell';
  return mesh;
}

// Decal atlas (decals.webp, 4x4 cells, painted from the concept). Cells 0-6 wall stencils, 7 hazard band,
// 8 oil, 9 puddle, 10 papers, 11 cracks, 12 moss, 13 cables, 14 rubble, 15 rust drip (wall).
export const DECAL={stencils:[0,1,2,3,4,5,6],hazard:7,floor:[8,9,10,11,12,13,14,8,10,11],rust:15};
// quads: {x,y,z,size,cell,face:'up'|'+z'|'+x'|'-x', rot}
export function decalMesh(quads,tex){
  const position=[],normal=[],uv=[];
  for(const q of quads){const c=q.cell%4,r=Math.floor(q.cell/4),u0=c/4,v0=1-(r+1)/4,u1=u0+.25,v1=v0+.25,h=q.size/2,w=(q.width??q.size)/2;
    const cs=Math.cos(q.rot??0),sn=Math.sin(q.rot??0);
    let pts,n;
    if(q.face==='up'){pts=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>[q.x+a*cs-b*sn,q.y,q.z-(a*sn+b*cs)]);n=[0,1,0];}
    else if(q.face==='+z'){pts=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>[q.x+a,q.y+b,q.z]);n=[0,0,1];}
    else{const sg=q.face==='+x'?1:-1;pts=[[-w,-h],[w,-h],[w,h],[-w,h]].map(([a,b])=>[q.x,q.y+b,q.z-a*sg]);n=[sg,0,0];}
    const uvs=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
    for(const i of [0,1,2,0,2,3]){position.push(...pts[i]);normal.push(...n);uv.push(...uvs[i]);}}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeBoundingSphere();
  const m=gradeMap(new THREE.MeshStandardMaterial({map:tex.decals,transparent:true,depthWrite:false,roughness:.9,metalness:0,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),'decals',.55);
  const mesh=new THREE.Mesh(g,m);mesh.renderOrder=1;mesh.receiveShadow=true;mesh.name='bunker-decals-painted';return mesh;
}

// Painted props (props.jpg, 3x3 cells): 0 console front, 1 locker bank, 2 radio rack, 3 filing cabinet,
// 4 crate side, 5 barrel side, 6 steel lid, 7 crate top, 8 barrel top. All in the neutral grey-green family
// so props sit in the world instead of popping out of it.
const CELL=(i,inset=.004)=>{const c=i%3,r=Math.floor(i/3);return [c/3+inset,1-(r+1)/3+inset,1/3-2*inset];};
// Box with its base at y=0, centred on x/z. Front = local -z (kit convention: hugWall turns it to the room).
// Faces are cut into segments so each segment shows one whole panel (no stretching).
function boxQuads(out,{x=0,z=0,y=0,w,h,d,front,side,top,back=side,east=side,west=side,segFront=null}){
  const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y0=y,y1=y+h;
  const quad=(P,n,cell)=>{const [u0,v0,s]=CELL(cell),uvs=[[u0,v0],[u0+s,v0],[u0+s,v0+s],[u0,v0+s]];
    for(const i of [0,1,2,0,2,3]){out.position.push(...P[i]);out.normal.push(...n);out.uv.push(...uvs[i]);}};
  const run=(a0,a1,at,axis,n,cell,seg)=>{const L=Math.abs(a1-a0),k=seg??Math.max(1,Math.round(L/Math.max(.45,h)));
    for(let i=0;i<k;i++){const s0=a0+(a1-a0)*i/k,s1=a0+(a1-a0)*(i+1)/k;
      quad(axis==='x'?[[s0,y0,at],[s1,y0,at],[s1,y1,at],[s0,y1,at]]:[[at,y0,s0],[at,y0,s1],[at,y1,s1],[at,y1,s0]],n,cell);}};
  run(x1,x0,z0,'x',[0,0,-1],front,segFront);run(x0,x1,z1,'x',[0,0,1],back);
  run(z1,z0,x1,'z',[1,0,0],east);run(z0,z1,x0,'z',[-1,0,0],west);
  const L=Math.max(w,d),k=Math.max(1,Math.round(L/Math.max(.45,Math.min(w,d))));
  for(let i=0;i<k;i++){const t0=i/k,t1=(i+1)/k;
    quad(w>=d?[[x0+w*t0,y1,z1],[x0+w*t1,y1,z1],[x0+w*t1,y1,z0],[x0+w*t0,y1,z0]]:[[x0,y1,z1-d*t0],[x1,y1,z1-d*t0],[x1,y1,z1-d*t1],[x0,y1,z1-d*t1]],[0,1,0],top);}
}
function geom(out){const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(out.position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(out.normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(out.uv,2));g.computeBoundingSphere();return g;}
let propMat=null;
function propMaterial(tex){return propMat??=gradeMap(new THREE.MeshStandardMaterial({map:tex.props,roughness:.8,metalness:.05,emissive:'#ffffff',emissiveMap:tex.props,emissiveIntensity:.1}),'props',.7);}
// Cover (level.boxes) as consoles or crates, sized exactly to the collider.
export function coverMesh(boxes,tex,rng){const out={position:[],normal:[],uv:[]};
  for(const b of boxes){const crate=rng()<.45;
    boxQuads(out,{x:b.x,z:b.z,y:b.y??0,w:b.w,h:b.h,d:b.d,front:crate?4:0,side:crate?4:0,back:crate?4:0,top:crate?7:6});}
  const mesh=new THREE.Mesh(geom(out),propMaterial(tex));mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='bunker-cover-painted';return mesh;}
// Kit kind -> painted stand-in with the kit's exact footprint (placement rules stay in planKitProps).
const PROP_SPECS={
  desk_metal_a:{front:0,side:6,top:6},locker_row_closed:{front:1,side:6,top:6,segFront:1},
  shelf_supply_full:{front:2,side:6,top:6,segFront:2},locker_row_open:{front:3,side:6,top:6,segFront:2},
  debris_pile_a:{front:4,side:4,top:7,crate:true},debris_pile_b:{front:4,side:4,top:7,crate:true},
};
const propGeoms=new Map();
export function paintedProp(kind,dims,tex){
  const key=kind;let g=propGeoms.get(key);
  if(!g){const [w,h,d]=dims;
    if(kind.startsWith('barrel')){g=new THREE.CylinderGeometry(w/2,w/2,h,18,1);g.translate(0,h/2,0);
      const uv=g.attributes.uv,pos=g.attributes.position,nor=g.attributes.normal,[su,sv,ss]=CELL(5),[tu,tv,ts]=CELL(8);
      for(let i=0;i<uv.count;i++){if(Math.abs(nor.getY(i))>.5)uv.setXY(i,tu+(pos.getX(i)/w+.5)*ts,tv+(pos.getZ(i)/w+.5)*ts);else uv.setXY(i,su+uv.getX(i)*ss,sv+uv.getY(i)*ss);}}
    else{const sp=PROP_SPECS[kind]??{front:4,side:4,top:7},cw=sp.crate?Math.min(w,.9):w,ch=sp.crate?Math.min(h,.7):h,cd=sp.crate?Math.min(d,.7):d;
      const out={position:[],normal:[],uv:[]};boxQuads(out,{w:cw,h:ch,d:cd,...sp});g=geom(out);}
    propGeoms.set(key,g);}
  const mesh=new THREE.Mesh(g,propMaterial(tex));mesh.castShadow=true;mesh.receiveShadow=true;
  const grp=new THREE.Group();grp.add(mesh);return grp;}
// DEAD AIR hero props (level.boxes with `hero`): authored furniture drawn from the same painted atlas, one merged
// mesh, sized exactly to the collider. `front` is the atlas cell of the face the prop turns to the room (ry = the
// kit convention: 0 faces -z, PI faces +z, -PI/2 faces +x, PI/2 faces -x); every other face uses side/back/top.
export function heroFaces(b){
  const dir=Math.round(((b.ry??0)/(Math.PI/2))%4+4)%4; // 0:-z 1:-x 2:+z 3:+x
  const f={n:b.side??6,s:b.back??b.side??6,e:b.side??6,w:b.side??6};
  f[['n','w','s','e'][dir]]=b.front??6;
  return f;
}
export function heroPropMesh(boxes,tex){
  const out={position:[],normal:[],uv:[]};
  for(const b of boxes){const f=heroFaces(b);boxQuads(out,{x:b.x,z:b.z,y:b.y??0,w:b.w,h:b.h,d:b.d,front:f.n,back:f.s,east:f.e,west:f.w,side:b.side??6,top:b.top??6});}
  const mesh=new THREE.Mesh(geom(out),propMaterial(tex));mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='bunker-hero-props';return mesh;}
// Same neutral grade for map-textured materials (cover, decals) as the painted surfaces.
function gradeMap(m,key,sat){
  m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    {float l=dot(diffuseColor.rgb,vec3(.299,.587,.114));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,${(TINT==='raw'?1:sat).toFixed(2)})*vec3(${SURFACE_GRADE.tint.map(v=>v.toFixed(2)).join(',')});}`);};
  m.customProgramCacheKey=()=>'prb-grade-'+key+TINT;return m;
}
