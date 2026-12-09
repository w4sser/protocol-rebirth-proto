// Fortet theme (?bunker=fortet, concept koncept-fortet-paintover-v2, Dec 2026): the bunker's outer walls
// read as blasted blue-grey granite built from big angular blocks above a low painted concrete plinth.
// Render-only: blocks never come further into the room than the collision face (+2 cm), and collision
// (level.walls) is untouched. One merged mesh, one material, per-block vertex shade for variation/moss.
import * as THREE from './vendor/three.module.js';

export const FORTET={plinth:.6,rockTint:'#a3b0ba',moss:'#7f9a6a',lamp:'#ffc46e',floorRoughness:.72,floorTint:'#d2ecdf',edge:'#d6dfcf',wash:'#a8d2c0'};
export function bunkerTheme(search){
  const v=new URLSearchParams(search||'').get('bunker');return v==='fortet'?'fortet':null;
}
// +1 / -1: which side of the wall's thin axis has floor; 0 = both or neither (interior / free-standing).
export function roomSide(b,floors){
  const along=b.w>=b.d,off=(along?b.d:b.w)/2+.5;
  const has=s=>floors.some(f=>Math.abs(b.x+(along?0:s*off)-f.x)<f.w/2&&Math.abs(b.z+(along?s*off:0)-f.z)<f.d/2);
  const p=has(1),n=has(-1);return p===n?0:p?1:-1;
}
export function isRockWall(b,floors){return roomSide(b,floors)!==0;}

// Seeded per-wall rng (mulberry32) so blocks are stable across reloads.
function rngFor(b){let a=(Math.round(b.x*97)*73856093)^(Math.round(b.z*97)*19349663)^0x9e3779b9;
  return ()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

// Blocks for one rock wall in wall-local space: u along the wall, n = distance toward the room from the
// wall's centre line (room face at n = T/2), y up. Each block: {u,w,y,h,n0,n1,rot,shade,moss}.
export function planRockBlocks(b,{plinth=FORTET.plinth}={}){
  // Bergrum, not cave (Robert, 9 Dec): one smooth blasted face per 1.4-2.2 m panel, full height, leaning
  // back a little; neighbouring panels differ slightly in lean and top height so the wall reads as
  // drilled-and-blasted rock with soft facets instead of loose stones.
  const rnd=rngFor(b),along=b.w>=b.d,L=along?b.w:b.d,T=along?b.d:b.w,top=Math.max(b.h,.9);
  const out=[];let u=-L/2;
  while(u<L/2-.05){
    const w=Math.min(1.4+rnd()*.8,L/2-u);const cu=u+w/2;
    const H=top*(1.02+rnd()*.06),y=plinth-.02,lean=.08+rnd()*.14;
    const n1=T/2-.015-rnd()*.03,n0=n1-.9;
    out.push({u:cu,w:w+.02,y,h:H-y,n0,n1,rot:0,lean,shade:.9+rnd()*.1,moss:false});
    u+=w;
  }
  return out;
}

const BOX=[ // 6 faces: normal, 4 corners in unit box (-.5..5, 0..1, 0..1 for n)
  [[0,0,1],[[-.5,0,1],[.5,0,1],[.5,1,1],[-.5,1,1]]],   // front (+n)
  [[0,0,-1],[[.5,0,0],[-.5,0,0],[-.5,1,0],[.5,1,0]]],  // back
  [[0,1,0],[[-.5,1,1],[.5,1,1],[.5,1,0],[-.5,1,0]]],   // top
  [[1,0,0],[[.5,0,1],[.5,0,0],[.5,1,0],[.5,1,1]]],     // +u
  [[-1,0,0],[[-.5,0,0],[-.5,0,1],[-.5,1,1],[-.5,1,0]]],// -u
];
// World-space merged geometry for all rock walls. UVs are box-projected in world metres (1 tile = 2 m).
export function rockGeometry(walls,floors,opts={}){
  const pos=[],nor=[],uv=[],col=[];const moss=new THREE.Color(opts.moss??FORTET.moss);
  const n=new THREE.Vector3();
  for(const b of walls){const side=roomSide(b,floors);if(!side)continue;
    const along=b.w>=b.d,base=b.y??0;
    for(const k of planRockBlocks(b,opts)){
      const c=Math.cos(k.rot),s=Math.sin(k.rot),d=k.n1-k.n0;
      // jitter the top corners a little so blocks read chipped, not cut
      const jt=[0,0];
      for(const [fn,corners] of BOX){
        const lu=fn[0]*c-fn[2]*s,ln=fn[0]*s+fn[2]*c; // rotated normal in (u,n)
        const ww=[];
        for(const [cu,cy,cn] of corners){
          const lu0=cu*k.w,ln0=cn*d-d/2-(cy>0&&cn>0?(k.lean??0):0);const ru=lu0*c-ln0*s,rn=lu0*s+ln0*c;
          const U=k.u+ru,N=(k.n0+k.n1)/2+rn,Y=base+k.y+cy*k.h+(cy>0?jt[cn>.5?0:1]:0);
          // wall-local (u along, n toward the room by `side`) -> world
          const wx=b.x+(along?U:side*N),wz=b.z+(along?side*N:U);ww.push([wx,Y,wz]);}
        n.set(along?lu:side*ln,fn[1],along?side*ln:lu).normalize();
        // pick the winding that faces along the normal (mirroring an axis per wall side flips it)
        const e1=[ww[1][0]-ww[0][0],ww[1][1]-ww[0][1],ww[1][2]-ww[0][2]],e2=[ww[2][0]-ww[0][0],ww[2][1]-ww[0][1],ww[2][2]-ww[0][2]];
        const cx=e1[1]*e2[2]-e1[2]*e2[1],cy=e1[2]*e2[0]-e1[0]*e2[2],cz=e1[0]*e2[1]-e1[1]*e2[0];
        const order=cx*n.x+cy*n.y+cz*n.z<0?[0,2,1,0,3,2]:[0,1,2,0,2,3];
        const tint=k.moss&&fn[1]>0?moss:null;
        for(const i of order){const [x,y,z]=ww[i];pos.push(x,y,z);nor.push(n.x,n.y,n.z);
          const ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z);
          if(ay>=ax&&ay>=az)uv.push(x*.5,z*.5);else if(ax>=az)uv.push(z*.5,y*.5);else uv.push(x*.5,y*.5);
          const sh=k.shade*(fn[1]>0?1.08:fn[2]<0?.55:1);
          if(tint)col.push(tint.r*sh*1.2,tint.g*sh*1.2,tint.b*sh*1.2);else col.push(sh,sh,sh);}
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.computeBoundingSphere();return g;
}
let rockTex=null;
export function rockMesh(walls,floors,base,{anisotropy=4}={}){
  rockTex??=(()=>{const t=new THREE.TextureLoader().load(new URL('fortet/rock.jpg?v=2.28.112',base).href);
    t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=anisotropy;return t;})();
  const m=new THREE.MeshStandardMaterial({map:rockTex,color:FORTET.rockTint,vertexColors:true,roughness:.93,metalness:0,
    emissive:'#ffffff',emissiveMap:rockTex,emissiveIntensity:.06});
  const mesh=new THREE.Mesh(rockGeometry(walls,floors),m);mesh.name='bunker-rock-fortet';mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
// Plinth: rock walls keep only their bottom FORTET.plinth metres of painted wall.
export function clipToPlinth(walls,floors){return walls.map(w=>isRockWall(w,floors)?{...w,h:Math.min(w.h,FORTET.plinth)}:w);}
// Lamp spots on rock walls the camera can see (room on the +z / +-x side): every ~5.5 m.
export function rockLamps(walls,floors){const out=[];
  for(const b of walls){const side=roomSide(b,floors);if(!side)continue;const along=b.w>=b.d,L=along?b.w:b.d,T=along?b.d:b.w;
    if(along&&side<0)continue;if(L<3)continue;const n=Math.max(1,Math.round(L/5.5));
    for(let i=0;i<n;i++){const o=-L/2+L*(i+.5)/n,face=T/2+.02;
      out.push({x:b.x+(along?o:side*face),z:b.z+(along?side*face:o),y:Math.min(1.15,Math.max(.7,b.h-.3)),
        ry:along?(side>0?Math.PI:0):(side>0?-Math.PI/2:Math.PI/2),lightX:b.x+(along?o:side*(face+.6)),lightZ:b.z+(along?side*(face+.6):o)});}}
  return out;}

// Concept detail: a pale dashed safety line on the floor ~0.45 m in front of every room wall (rock walls and
// painted partitions alike). One merged, unlit-ish mesh; render-only.
export function edgeLineMesh(walls,floors,{inset=.45,width=.07,dash=.55,gap=.32,y=.006}={}){
  const pos=[],nor=[];
  const onFloor=(x,z)=>floors.some(f=>Math.abs(x-f.x)<f.w/2-.05&&Math.abs(z-f.z)<f.d/2-.05);
  for(const b of walls){const along=b.w>=b.d,L=along?b.w:b.d,T=along?b.d:b.w;if(L<1.6)continue;
    for(const s of [1,-1]){const off=T/2+inset;
      for(let u=-L/2+.6;u+dash<=L/2-.6;u+=dash+gap){
        const m=u+dash/2,cx=b.x+(along?m:s*off),cz=b.z+(along?s*off:m);
        if(!onFloor(cx,cz)||!onFloor(b.x+(along?u:s*off),b.z+(along?s*off:u))||!onFloor(b.x+(along?u+dash:s*off),b.z+(along?s*off:u+dash)))continue;
        const hw=along?dash/2:width/2,hd=along?width/2:dash/2;
        for(const [x,z] of [[-hw,-hd],[-hw,hd],[hw,hd],[-hw,-hd],[hw,hd],[hw,-hd]]){pos.push(cx+x,y,cz+z);nor.push(0,1,0);}}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.computeBoundingSphere();
  const m=new THREE.MeshStandardMaterial({color:FORTET.edge,roughness:.7,metalness:0,emissive:FORTET.edge,emissiveIntensity:.18,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  const mesh=new THREE.Mesh(g,m);mesh.name='bunker-edge-line';mesh.receiveShadow=true;mesh.renderOrder=1;return mesh;
}
