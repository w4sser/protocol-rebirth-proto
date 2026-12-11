// Painted archipelago trees (Dec 2026, art direction koncept-03-mellanskargard): Scots pines with warm
// orange bark and high, flat crowns, and dark Norway spruces in tiers. They stand in clusters along the
// island edges, so the middle of each island reads as open meadow and rock, as in the concept painting.
// Visual only. Each tree is built like archipelagoCoastalPine (pineMeshes + pineFadeMaterials), so the
// existing camera occlusion fade in world.js works unchanged.
import * as THREE from './vendor/three.module.js';

const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pick=(list,n)=>list[((n%list.length)+list.length)%list.length]; // seeds can be negative
function hash(n){const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);}

function shared(o){o.userData.shared=true;return o;}
const mat=color=>shared(new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true}));
const barkLow=mat('#6e4a33'),barkHigh=mat('#a8653a'),spruceBark=mat('#3e342c');
const pineCrown=['#40592c','#4b6631','#577238'].map(mat);
const spruceCrown=['#1d3a2d','#234333','#2a4b37'].map(mat);
const trunkGeo=shared(new THREE.CylinderGeometry(.07,.13,1,6));
const clumpGeo=shared(new THREE.IcosahedronGeometry(1,0));
const tierGeo=shared(new THREE.ConeGeometry(1,1,8));

// Island edge ring, spaced, capped per island. Candidates come from propSpots, which already keeps
// paths, objectives and doors free.
export function planPaintedTrees(level,spots){
  const result=[],floors=level.floors.filter(f=>!f.dir);
  for(let fi=0;fi<floors.length;fi++){
    const f=floors[fi];
    const ring=spots.filter(p=>Math.abs(p.x-f.x)<f.w/2&&Math.abs(p.z-f.z)<f.d/2)
      .map(p=>({...p,r:Math.hypot((p.x-f.x)/(f.w/2),(p.z-f.z)/(f.d/2))}))
      .filter(p=>p.r>.58)
      .sort((a,b)=>hash(Math.round(a.x*61+a.z*97))-hash(Math.round(b.x*61+b.z*97)));
    const limit=clamp(Math.round(f.w*f.d/60),3,9),chosen=[];
    for(const p of ring){
      if(chosen.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>2.1)){
        const seed=Math.round(p.x*211+p.z*163+fi*41);
        // species in patches of roughly 6 m, so spruces stand together like in a real stand
        const spruce=hash(Math.round(p.x/6)*17+Math.round(p.z/6)*31+fi)<.42;
        chosen.push({x:p.x,z:p.z,treeSeed:seed,species:spruce?'spruce':'pine'});
      }
      if(chosen.length>=limit)break;
    }
    result.push(...chosen);
  }
  return result;
}

function part(g,mesh){mesh.pineOpaqueMaterial=mesh.material;mesh.castShadow=true;g.pineMeshes.push(mesh);g.add(mesh);return mesh;}

export function paintedArchipelagoTree(spot,{low=false}={}){
  const seed=spot.treeSeed??Math.round(spot.x*111+spot.z*37);
  const g=new THREE.Group();
  g.position.set(spot.x,-.02,spot.z);g.rotation.y=hash(seed+113)*TAU;
  g.name='arch-v2-coastal-pine';g.userData.visualOnly=true;g.userData.pineOpacity=1;
  g.pineMeshes=[];g.pineFadeMaterials=new Map();
  if(spot.species==='spruce'){
    const h=3.9+hash(seed+7)*1.6,w=.95+hash(seed+9)*.25;g.userData.pineVariant='spruce';g.userData.pineHeight=h;
    const t=part(g,new THREE.Mesh(trunkGeo,spruceBark));t.position.y=h*.2;t.scale.set(1.1,h*.4,1.1);
    const tiers=low?3:4;
    for(let i=0;i<tiers;i++){
      const k=i/(tiers-1),c=part(g,new THREE.Mesh(tierGeo,pick(spruceCrown,i+seed)));
      const tw=w*(1-k*.62),th=h*(.34-k*.06),j=hash(seed+i*19)-.5;
      c.position.set(j*.08,h*(.30+k*.52)+th*.5,-j*.06);c.scale.set(tw,th,tw*(.92+j*.12));c.rotation.y=hash(seed+i*31)*TAU;
    }
  }else{
    const h=4.4+hash(seed+7)*1.8,lean=(hash(seed+11)-.5)*.16;g.userData.pineVariant='scots-pine';g.userData.pineHeight=h;
    const a=part(g,new THREE.Mesh(trunkGeo,barkLow));a.position.set(lean*h*.12,h*.25,0);a.scale.set(1.15,h*.52,1.15);a.rotation.z=-lean;
    const b=part(g,new THREE.Mesh(trunkGeo,barkHigh));b.position.set(lean*h*.36,h*.68,0);b.scale.set(.8,h*.42,.8);b.rotation.z=-lean*1.4;
    // Scots pine crown: a broad, uneven umbrella of 4-5 flat clumps around the top of the trunk
    const clumps=low?3:4+(hash(seed+3)<.5?1:0),cx=lean*h*.5;
    for(let i=0;i<clumps;i++){
      const ang=i/clumps*TAU+hash(seed+i*23)*1.2,rad=i===0?0:.62+hash(seed+i*29)*.38,s=(i===0?1.05:.78)*(.9+hash(seed+i*41)*.25);
      const c=part(g,new THREE.Mesh(clumpGeo,pick(pineCrown,i+seed)));
      c.position.set(cx+Math.cos(ang)*rad,h*(.84+hash(seed+i*43)*.07)-(i?.32:-.05),Math.sin(ang)*rad);
      c.scale.set(s,s*.5,s*.88);c.rotation.y=hash(seed+i*37)*TAU;
    }
  }
  return g;
}

// ---- Painted granite (rocks and stone cover) -------------------------------------------------------------
// The textured granite kit and the stone cover read near-black against the painted meadow. This lifts them
// toward the concept's warm grey granite: world-space triplanar granite.jpg (the same texture as the ground's
// rock layer, so rock and ground match), blended over the material's own colour, with moss and lichen on
// faces that look up. Face normals come from screen derivatives, so it works on unindexed, normal-less kits.
let graniteTex=null;
function paintedGraniteTexture(){
  if(!graniteTex&&typeof document!=='undefined'){
    graniteTex=new THREE.TextureLoader().load(new URL('../assets/env/surfaces/archipelago/granite.jpg?v=2.28.124',import.meta.url).href);
    graniteTex.wrapS=graniteTex.wrapT=THREE.RepeatWrapping;graniteTex.colorSpace=THREE.SRGBColorSpace;
  }
  return graniteTex;
}
export function applyPaintedGranite(material,{own=.35,lift=1.18}={}){
  if(!material||material.userData.paintedGranite)return material;
  const tex=paintedGraniteTexture();if(!tex)return material;
  material.userData.paintedGranite=true;
  material.onBeforeCompile=shader=>{
    shader.uniforms.paintedGranite={value:tex};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPgWorld;')
      .replace('#include <project_vertex>',['#include <project_vertex>',
        'vec4 pgW=vec4(transformed,1.0);',
        '#ifdef USE_INSTANCING','pgW=instanceMatrix*pgW;','#endif',
        'vPgWorld=(modelMatrix*pgW).xyz;'].join('\n'));
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vPgWorld;\nuniform sampler2D paintedGranite;')
      .replace('#include <map_fragment>',['#include <map_fragment>',
        'vec3 pgN=normalize(cross(dFdx(vPgWorld),dFdy(vPgWorld)));',
        'vec3 pgB=pow(abs(pgN),vec3(4.0));pgB/=pgB.x+pgB.y+pgB.z;',
        'vec3 pgT=texture2D(paintedGranite,vPgWorld.zy/2.6).rgb*pgB.x+texture2D(paintedGranite,vPgWorld.xz/2.6).rgb*pgB.y+texture2D(paintedGranite,vPgWorld.xy/2.6).rgb*pgB.z;',
        `diffuseColor.rgb=mix(pgT*${lift.toFixed(3)},diffuseColor.rgb*${(lift*1.25).toFixed(3)},${own.toFixed(3)});`,
        'float pgMoss=smoothstep(0.55,0.92,abs(pgN.y))*smoothstep(0.35,0.75,texture2D(paintedGranite,vPgWorld.xz/7.0).g);',
        'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.40,0.45,0.25)*(0.8+pgT.g*0.5),pgMoss*0.55);'].join('\n'));
  };
  material.customProgramCacheKey=()=>'painted-granite-v1';
  material.needsUpdate=true;
  return material;
}
const coverStone=['#a49c95','#958e87'].map(c=>applyPaintedGranite(mat(c),{own:.25}));
export function paintedCoverStone(tone=0){return pick(coverStone,tone);}

// ---- Painted shrubs ---------------------------------------------------------------------------------------
// Low juniper and young-pine clumps in the trees' muted greens replace the bright round Polyfork bushes.
// One InstancedMesh per crown colour, so a whole island of shrubs costs three draw calls.
const shrubCrown=['#44602f','#4e6a34','#3a5530'].map(mat);
export function buildPaintedShrubs(items,{low=false}={}){
  const group=new THREE.Group();group.name='painted-shrubs';group.userData.visualOnly=true;
  if(!items.length)return group;
  const per=low?2:3,lists=shrubCrown.map(()=>[]);
  const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),P=new THREE.Vector3(),S=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
  items.forEach((it,n)=>{
    const seed=Math.round(it.x*131+it.z*71),size=clamp((it.h??.7)*.95,.42,.85);
    for(let i=0;i<per;i++){
      const a=hash(seed+i*13)*TAU,r=i?size*(.35+hash(seed+i*7)*.25):0,s=size*(i?.62:.8)*(.85+hash(seed+i*5)*.3);
      P.set(it.x+Math.cos(a)*r,s*.32,it.z+Math.sin(a)*r);Q.setFromAxisAngle(UP,hash(seed+i*3)*TAU);S.set(s,s*.62,s*.9);
      lists[((seed+i+n)%3+3)%3].push(M.compose(P,Q,S).clone());
    }
  });
  lists.forEach((list,k)=>{if(!list.length)return;
    const mesh=new THREE.InstancedMesh(clumpGeo,shrubCrown[k],list.length);list.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=!low;mesh.name='painted-shrub';group.add(mesh);});
  return group;
}
