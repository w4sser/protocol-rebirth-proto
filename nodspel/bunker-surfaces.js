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
