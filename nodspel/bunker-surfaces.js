// Bunker surface themes (art direction "Bunkrar & Hangar", Dec 2026): tileable colour textures for the
// bunker floor and wall shell. Three environments: Bergrummet (Aeroseum rock cavern), Fortet
// (Femoresfortet coastal fort) and Hangaren (Vasteras hangar). Textures live in
// assets/env/bunker/surfaces/ (512 px sRGB JPG, no normal maps). One texture tile = 2 m.
//
// Opt-in for now: ?surf=bergrummet | fortet | hangaren. Without it the bunker keeps its current look.
// Render-only: collision and layout never change.
import * as THREE from './vendor/three.module.js';

// Wall shell material slots (see wallSolids in structure-shell.js): 0 skirting, 1 body, 2 cap, 3 band.
// Slot 4 = exterior rock body (walls with floor on one side only), slot 5 = exterior rock cap.
export const SURFACE_THEMES={
  bergrummet:{floor:'berg_floor_slab',corridor:'berg_floor_gravel',wall:'berg_wall_mint',rock:'berg_rock_pale',
    skirt:'#8fb3a0',band:'#e2b23a',cap:'#2b3532',rockCap:'#9a978c',light:'#ffd9a8',foundation:'#3a3f3c'},
  fortet:{floor:'fort_floor_dark',corridor:'fort_floor_dark',wall:'fort_wall_palegreen',rock:'fort_rock_rust',
    skirt:'#7d8877',band:'#c8392f',cap:'#26231f',rockCap:'#5a4434',light:'#ffb070',foundation:'#2a2420'},
  hangaren:{floor:'hang_floor_concrete',corridor:'hang_floor_concrete',wall:'hang_wall_panel',rock:'hang_wall_panel',
    skirt:'#d7b23c',band:'#d7b23c',cap:'#5b4636',rockCap:'#5b4636',light:'#ffe2b8',foundation:'#3d3a35'}
};
// Light rig per theme: warmer, brighter and less blue than the default bunker rig so painted
// surfaces read as their real colour (AD: light and colourful, not brown, not navy).
export const SURFACE_LIGHT={
  bergrummet:{sky:'#e8e6dc',ground:'#4a4c44',fill:1.35,key:'#fff0dc',keyPower:1.9,exposure:1.12,bg:'#14171a'},
  fortet:{sky:'#d8d2c4',ground:'#3a3026',fill:1.05,key:'#ffd7a8',keyPower:1.5,exposure:1.1,bg:'#100d0b'},
  hangaren:{sky:'#f2e6d2',ground:'#5a4a3a',fill:1.45,key:'#ffe3b5',keyPower:2.3,exposure:1.12,bg:'#1a1612'}
};
export function applySurfaceLight(theme,{hemi,sun,renderer,scene}){
  const r=SURFACE_LIGHT[theme];if(!r)return false;
  hemi.color.set(r.sky);hemi.groundColor.set(r.ground);hemi.intensity=r.fill;
  sun.color.set(r.key);sun.intensity=r.keyPower;renderer.toneMappingExposure=r.exposure;
  scene.background.set(r.bg);if(scene.fog)scene.fog.color.set(r.bg);
  return true;
}
export function surfaceThemeFrom(search){
  const v=new URLSearchParams(search||'').get('surf');
  return v&&SURFACE_THEMES[v]?v:null;
}
const cache=new Map();
function tex(base,name,anisotropy){
  const key=name;if(cache.has(key))return cache.get(key);
  const t=new THREE.TextureLoader().load(new URL(`surfaces/${name}.jpg?v=2.28.103`,base).href);
  t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.anisotropy=anisotropy;cache.set(key,t);return t;
}
// world-space UVs are in metres; one texture tile = 2 m
const TILE=.5;
export function surfaceMaterials(theme,base,{anisotropy=4}={}){
  const T=SURFACE_THEMES[theme];if(!T)return null;
  const m=(map,color='#ffffff',roughness=.92)=>{const mat=new THREE.MeshStandardMaterial({map,color,roughness,metalness:0});
    if(map){map.repeat?.set(1,1);}mat.userData.surfaceTile=TILE;return mat;};
  const wall=tex(base,T.wall,anisotropy),rock=tex(base,T.rock,anisotropy);
  return {
    theme:T,
    floor:m(tex(base,T.floor,anisotropy),'#ffffff',.95),
    corridor:m(tex(base,T.corridor,anisotropy),'#ffffff',.97),
    // wall shell slots 0..5
    wall:[m(wall,T.skirt),m(wall),m(null,T.cap,.9),m(null,T.band,.8),m(rock,'#ffffff',.97),m(null,T.rockCap,.95)]
  };
}
// Flat floor mesh with world-space UVs (u = x / 2 m, v = z / 2 m) so every tile lines up across rooms.
export function surfaceFloorMesh(tiles,material,{y=0}={}){
  const pos=[],nrm=[],uv=[],idx=[];
  for(const t of tiles){const x0=t.x-t.w/2,x1=t.x+t.w/2,z0=t.z-t.d/2,z1=t.z+t.d/2,yy=(t.y??0)+y,s=pos.length/3;
    for(const [x,z] of [[x0,z0],[x1,z0],[x1,z1],[x0,z1]]){pos.push(x,yy,z);nrm.push(0,1,0);uv.push(x*TILE,-z*TILE);}
    idx.push(s,s+2,s+1,s,s+3,s+2);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nrm,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;return mesh;
}
// Shell UVs from shellMesh are raw world metres on the face's two in-plane axes; scale them to 2 m tiles.
export function scaleShellUVs(mesh,scale=TILE){
  // x-facing faces carry (y, z) as (u, v): swap so u always runs along the wall and v up it,
  // keeping vertical board/seam textures vertical on every face.
  const uv=mesh.geometry.getAttribute('uv'),n=mesh.geometry.getAttribute('normal');
  for(let i=0;i<uv.count;i++){const a=uv.getX(i),b=uv.getY(i);
    if(Math.abs(n.getX(i))>.5)uv.setXY(i,b*scale,a*scale);else uv.setXY(i,a*scale,b*scale);}
  uv.needsUpdate=true;return mesh;
}
// A wall box is exterior when only one of its long sides has floor next to it.
export function isExteriorWall(b,floors){
  const along=b.w>=b.d,off=(along?b.d:b.w)/2+.5;
  const hasFloor=s=>floors.some(f=>Math.abs(b.x+(along?0:s*off)-f.x)<f.w/2&&Math.abs(b.z+(along?s*off:0)-f.z)<f.d/2);
  return hasFloor(1)!==hasFloor(-1);
}
// Which side of a wall box the room is on: +1 / -1 along the wall's thin axis, 0 if both or neither.
export function roomSide(b,floors){
  const along=b.w>=b.d,off=(along?b.d:b.w)/2+.5;
  const has=s=>floors.some(f=>Math.abs(b.x+(along?0:s*off)-f.x)<f.w/2&&Math.abs(b.z+(along?s*off:0)-f.z)<f.d/2);
  const p=has(1),n=has(-1);return p===n?0:p?1:-1;
}
// Smooth 2D value noise in world metres (continuous across neighbouring walls).
function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,y){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);
  const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);return a+(b-a)*ux+(c-a)*uy+(a-b-c+d)*ux*uy;}
export function rockNoise(x,y){return vnoise(x*1.7,y*1.7)*.55+vnoise(x*4.1+7,y*4.1+3)*.3+vnoise(x*9.3+1,y*9.3+5)*.15;}
// Render-only blasted-rock mass replacing a straight exterior wall: a heightfield band along the wall whose
// cross-section rises from the floor at the wall face to an irregular ridge and falls away outside the room.
// The face never comes further into the room than the collision face (+4 cm), so what you see still blocks.
export function rockWallGeometry(walls,floors,{step=.42}={}){
  const pos=[],col=[],uvs=[],idx=[];
  // profile: [offset into the room (m, <=0 = behind the face), height fraction]; noise scales per row
  const PROF=[[.04,0],[.0,.18],[-.08,.45],[-.16,.75],[-.3,1],[-.62,.92],[-1.05,.55],[-1.4,0]];
  const AMP=[.02,.2,.28,.3,.24,.28,.22,.05];
  for(const b of walls){
    const side=roomSide(b,floors);if(!side)continue;
    const along=b.w>=b.d,L=along?b.w:b.d,T=along?b.d:b.w,base=b.y??0,h=b.h;
    const n=Math.max(2,Math.ceil((L+.5)/step)),start=pos.length/3;
    for(let i=0;i<=n;i++){
      const u=-L/2-.25+(L+.5)*i/n;
      const wx=b.x+(along?u:0),wz=b.z+(along?0:u);
      const endFade=Math.min(1,(L/2+.25-Math.abs(u))/.35);
      for(let r=0;r<PROF.length;r++){
        const [o,f]=PROF[r];const nz=rockNoise(wx+r*.37,wz+r*.53)-.5;
        const off=Math.min(.04,o+nz*AMP[r]*(r===0?.5:1));
        const top=h*(1+(rockNoise(wx*.7+11,wz*.7+4)-.5)*.5);
        const y=base+Math.max(0,f*top*(.6+.4*endFade)+(r>0&&r<PROF.length-1?nz*AMP[r]*.8:0));
        const d=side*(T/2+off);
        pos.push(wx+(along?0:d),y,wz+(along?d:0));
        // vertex shade: darker low in the crevices, lighter on the ridge; noise breaks up the texture repeat
        const shade=.62+.38*Math.min(1,f*1.2)*(.75+.5*rockNoise(wx*2.3+5,wz*2.3+9));
        col.push(shade,shade,shade);
        uvs.push(u*.43+b.x*.21+b.z*.17,(y-base)*.5+r*.11);
      }
    }
    const R=PROF.length;
    for(let i=0;i<n;i++)for(let r=0;r<R-1;r++){const a=start+i*R+r,c=a+R;
      // winding so the face looks toward the room (side) / up
      if(along===(side>0))idx.push(a,a+1,c,c,a+1,c+1);else idx.push(a,c,a+1,c,c+1,a+1);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(idx);
  // faceted like blasted rock: split shared vertices so every triangle gets its own flat normal
  const flat=g.toNonIndexed();flat.computeVertexNormals();flat.computeBoundingSphere();g.dispose();
  // box-projected UVs per facet (world metres, 1 tile = 2 m): no stretching on steep or flat facets
  const P=flat.getAttribute('position'),N=flat.getAttribute('normal'),U=flat.getAttribute('uv');
  for(let i=0;i<P.count;i++){const ax=Math.abs(N.getX(i)),ay=Math.abs(N.getY(i)),az=Math.abs(N.getZ(i)),x=P.getX(i),y=P.getY(i),z=P.getZ(i);
    if(ay>=ax&&ay>=az)U.setXY(i,x*TILE,z*TILE);else if(ax>=az)U.setXY(i,z*TILE,y*TILE);else U.setXY(i,x*TILE,y*TILE);}
  U.needsUpdate=true;return flat;
}
