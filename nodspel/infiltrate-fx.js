// PRB-14 INFILTRATE presentation: everything the stealth layer needs to read on a muted phone at 844x390.
// Render-only; reads round/stealth state, never mutates gameplay.
//  - floor chevrons toward the next objective (cyan = system)
//  - guard vision cones clipped by walls/cover, brightening with suspicion (coral = danger)
//  - a suspicion arc at each guard's feet + "?" / "!" glyphs; a radio ring while an alerted guard calls it in
//  - noise rings sized to the noise radius (footsteps / dash in bone white, gunshots in coral)
//  - a detection arc at the player's feet, a takedown ring, the powered-down sleeper's charging dock
import {infilObjective,infilGuidePath,samplePath,INFIL_SLEEPER} from './infiltrate-level.js?v=2.28.94';
import {aimConePoints} from './physics.mjs?v=2.28.94';
import {STEALTH,coneRangeOf} from './stealth.js?v=2.28.94';

const GUIDE='#3FE0D0',DANGER='#E4705F',BONE='#F2E6C8',JAM='#3FE0D0';
const CHEVRONS=4,CONE_CAP=220,RING_SEG=48,NOISE_POOL=14;

function glyphTexture(THREE,text,color,size=128){
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  g.font=`900 ${Math.round(size*.78)}px system-ui, sans-serif`;g.textAlign='center';g.textBaseline='middle';
  g.lineWidth=size*.12;g.strokeStyle='rgba(10,14,18,.95)';g.strokeText(text,size/2,size*.54);g.fillStyle=color;g.fillText(text,size/2,size*.54);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function labelTexture(THREE,text,color){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');
  g.font='800 30px system-ui, sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle='rgba(10,14,18,.82)';g.fillRect(8,10,240,44);g.strokeStyle=color;g.lineWidth=3;g.strokeRect(8,10,240,44);
  g.fillStyle=color;g.fillText(text,128,33);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
// Flat arc ring in the XZ plane; drawRange reveals a fraction of it (0..1) starting on the camera-facing side (+x+z,
// the bottom of the screen) so the body standing in the ring never hides the first part of the fill.
function arcGeometry(THREE,inner,outer,seg=RING_SEG){
  const pos=[];
  for(let i=0;i<seg;i++){
    const a0=Math.PI/4+i/seg*Math.PI*2,a1=Math.PI/4+(i+1)/seg*Math.PI*2;
    const p=(r,a)=>[Math.sin(a)*r,0,Math.cos(a)*r];
    pos.push(...p(inner,a0),...p(outer,a0),...p(outer,a1),...p(inner,a0),...p(outer,a1),...p(inner,a1));
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));return g;
}
const setArc=(mesh,f)=>{const n=Math.max(0,Math.min(RING_SEG,Math.round(f*RING_SEG)));mesh.geometry.setDrawRange(0,n*6);mesh.visible=n>0;};
const basic=(THREE,color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false,toneMapped:false,fog:false});

export function createInfiltrateFx(THREE,scene){
  const group=new THREE.Group();group.name='infiltrate-fx';scene.add(group);
  const disposables=[];const keep=x=>{disposables.push(x);return x;};
  // ---- chevrons ----
  const shape=new THREE.Shape();
  shape.moveTo(-.55,-.25);shape.lineTo(0,.3);shape.lineTo(.55,-.25);shape.lineTo(.55,.02);shape.lineTo(0,.57);shape.lineTo(-.55,.02);shape.closePath();
  const chevGeo=keep(new THREE.ShapeGeometry(shape));chevGeo.rotateX(Math.PI/2);
  const chevrons=[];
  for(let i=0;i<CHEVRONS;i++){const m=new THREE.Mesh(chevGeo,keep(basic(THREE,GUIDE,.6)));m.renderOrder=4;m.visible=false;group.add(m);chevrons.push(m);}
  // ---- shared textures ----
  const tex={q:keep(glyphTexture(THREE,'?',BONE)),bang:keep(glyphTexture(THREE,'!',DANGER)),z:keep(glyphTexture(THREE,'z',GUIDE)),
    takedown:keep(labelTexture(THREE,'TAKEDOWN · STAY',GUIDE)),off:keep(labelTexture(THREE,'POWERED DOWN',GUIDE)),radio:keep(labelTexture(THREE,'RADIOING',DANGER))};
  const sprite=(t,w,h)=>{const s=new THREE.Sprite(keep(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false})));s.scale.set(w,h,1);s.renderOrder=9;s.visible=false;group.add(s);return s;};
  const arcGeo=keep(arcGeometry(THREE,.6,.84)),radioGeo=keep(arcGeometry(THREE,.9,1.04)),playerArcGeo=keep(arcGeometry(THREE,.78,1.0)),tdGeo=keep(arcGeometry(THREE,.9,1.04));
  // ---- per guard visuals (lazily created) ----
  const guards=new Map();
  function guardFx(e){
    let g=guards.get(e.id);if(g)return g;
    const coneGeo=new THREE.BufferGeometry();coneGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(CONE_CAP*9),3));keep(coneGeo);
    const fill=new THREE.Mesh(coneGeo,keep(basic(THREE,DANGER,.18)));fill.renderOrder=2;fill.frustumCulled=false;
    const edgeGeo=new THREE.BufferGeometry();edgeGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array((CONE_CAP+2)*3),3));keep(edgeGeo);
    const edge=new THREE.Line(edgeGeo,keep(new THREE.LineBasicMaterial({color:DANGER,transparent:true,opacity:.7,toneMapped:false,fog:false})));edge.renderOrder=3;edge.frustumCulled=false;
    const arc=new THREE.Mesh(arcGeo.clone(),keep(basic(THREE,DANGER,.95)));keep(arc.geometry);arc.renderOrder=5;
    const radio=new THREE.Mesh(radioGeo.clone(),keep(basic(THREE,BONE,.95)));keep(radio.geometry);radio.renderOrder=5;
    group.add(fill,edge,arc,radio);
    g={fill,edge,arc,radio,glyph:sprite(tex.q,.95,.95),tag:sprite(tex.off,1.9,.48)};guards.set(e.id,g);return g;
  }
  // ---- noise rings ----
  const ringGeo=keep(new THREE.RingGeometry(.955,1,64));ringGeo.rotateX(-Math.PI/2);
  const rings=[];for(let i=0;i<NOISE_POOL;i++){const m=new THREE.Mesh(ringGeo,keep(basic(THREE,BONE,.6)));m.renderOrder=6;m.visible=false;group.add(m);rings.push(m);}
  // ---- player arc + takedown ring ----
  const playerArc=new THREE.Mesh(playerArcGeo,keep(basic(THREE,DANGER,.95)));playerArc.renderOrder=6;group.add(playerArc);
  const tdRing=new THREE.Mesh(tdGeo,keep(basic(THREE,GUIDE,.95)));tdRing.renderOrder=6;group.add(tdRing);
  const tdOutline=new THREE.Mesh(keep(arcGeometry(THREE,.9,1.04)),keep(basic(THREE,GUIDE,.3)));tdOutline.renderOrder=5;group.add(tdOutline);
  const tdTag=sprite(tex.takedown,2.1,.52);
  // ---- charging dock for the powered-down sleeper (primitives only) ----
  const dock=new THREE.Group();dock.position.set(INFIL_SLEEPER.x,0,INFIL_SLEEPER.z);group.add(dock);
  const pad=new THREE.Mesh(keep(new THREE.BoxGeometry(1.6,.08,1.6)),keep(new THREE.MeshStandardMaterial({color:'#2a333b',roughness:.8,metalness:.2})));pad.position.y=.04;dock.add(pad);
  const strip=new THREE.Mesh(keep(new THREE.BoxGeometry(1.4,.02,.08)),keep(basic(THREE,GUIDE,.7)));strip.position.set(0,.09,-.7);dock.add(strip);
  for(const sx of [-.72,.72]){const post=new THREE.Mesh(keep(new THREE.BoxGeometry(.14,1.1,.14)),keep(new THREE.MeshStandardMaterial({color:'#3a4650',roughness:.7,metalness:.3})));post.position.set(sx,.55,-.74);dock.add(post);
    const lamp=new THREE.Mesh(keep(new THREE.BoxGeometry(.16,.1,.16)),keep(basic(THREE,GUIDE,.9)));lamp.position.set(sx,1.12,-.74);dock.add(lamp);}
  const zSprite=sprite(tex.z,.6,.6);

  let cachedKey='',cachedPath=null;
  function update(round,position,clock,{solids=[],takedown=null}={}){
    const on=!!round?.infiltrate;group.visible=on;
    if(!on)return null;
    const st=round.stealth,over=!!round.over;
    // chevrons
    const obj=infilObjective(round),near=Math.hypot(obj.point.x-position.x,obj.point.z-position.z)<2.6;
    const key=`${obj.id}:${Math.round(position.x*4)}:${Math.round(position.z*4)}`;
    if(key!==cachedKey){cachedKey=key;cachedPath=infilGuidePath(position,obj.point);}
    const pts=near||over?[]:samplePath(cachedPath,1.3,1.4,CHEVRONS),wave=(clock/650)%1;
    for(let i=0;i<CHEVRONS;i++){const m=chevrons[i],p=pts[i];m.visible=!!p;if(!p)continue;m.position.set(p.x,.05,p.z);m.rotation.y=p.angle;
      const phase=(i/CHEVRONS-wave+1)%1;m.material.opacity=(.4+.55*(1-phase))*(1-i*.1);}
    // guards
    const live=new Set();
    for(const e of round.level.enemies){
      const s=e.stealth;if(!s)continue;live.add(e.id);
      const g=guardFx(e),alive=e.health>0&&!over,asleep=s.state==='asleep',groggy=s.state==='groggy';
      const aware=s.state==='alert'||s.state==='hunt';
      // cone
      const showCone=alive&&!asleep&&!groggy&&!aware;
      g.fill.visible=g.edge.visible=showCone;
      if(showCone){
        const range=coneRangeOf(e,round),half=STEALTH.coneHalfDeg*Math.PI/180,dir={x:Math.sin(e.facing??0),z:Math.cos(e.facing??0)};
        const near=solids.filter(o=>Math.abs(o.x-e.x)<range+o.w/2+.5&&Math.abs(o.z-e.z)<range+o.d/2+.5);
        const fan=aimConePoints(e,{x:dir.x,z:dir.z},range,half,near);
        const n=Math.min(fan.length-1,CONE_CAP),fp=g.fill.geometry.attributes.position.array,ep=g.edge.geometry.attributes.position.array;
        const y=.04;let k=0;
        for(let i=1;i<n;i++){fp[k++]=fan[0].x;fp[k++]=y;fp[k++]=fan[0].z;fp[k++]=fan[i].x;fp[k++]=y;fp[k++]=fan[i].z;fp[k++]=fan[i+1].x;fp[k++]=y;fp[k++]=fan[i+1].z;}
        g.fill.geometry.setDrawRange(0,(n-1)*3);g.fill.geometry.attributes.position.needsUpdate=true;
        let j=0;ep[j++]=fan[0].x;ep[j++]=y+.005;ep[j++]=fan[0].z;for(let i=1;i<=n;i++){ep[j++]=fan[i].x;ep[j++]=y+.005;ep[j++]=fan[i].z;}ep[j++]=fan[0].x;ep[j++]=y+.005;ep[j++]=fan[0].z;
        g.edge.geometry.setDrawRange(0,n+2);g.edge.geometry.attributes.position.needsUpdate=true;
        const searching=s.state==='search'||s.state==='investigate',pulse=searching?.08*Math.sin(clock/140):0;
        g.fill.material.opacity=Math.min(.6,.13+.37*s.sus+pulse+(searching?.06:0));
        g.edge.material.opacity=Math.min(1,.5+.5*s.sus);
        g.fill.material.color.set(e.coneJammed?JAM:DANGER);g.edge.material.color.set(e.coneJammed?JAM:DANGER);
      }
      // suspicion arc at the feet, radio ring while calling it in
      g.arc.position.set(e.x,.06,e.z);g.radio.position.set(e.x,.065,e.z);
      setArc(g.arc,alive&&!asleep?(aware?1:s.sus):0);
      g.arc.material.opacity=aware?.6+.35*Math.abs(Math.sin(clock/120)):.95;
      const radioing=alive&&s.state==='alert'&&s.radioAt!=null;
      setArc(g.radio,radioing?1-Math.max(0,s.radioAt-clock)/STEALTH.radioMs:0);
      // glyph above the head
      const head=(e.labelY??1.7)+.5;
      let glyph=null;
      if(alive){if(aware)glyph=tex.bang;else if(groggy||s.state==='investigate'||s.state==='search'||(s.state==='suspicious'&&s.sus>.08))glyph=tex.q;}
      g.glyph.visible=!!glyph;if(glyph){g.glyph.material.map=glyph;const pop=1+.18*Math.max(0,Math.sin(clock/110));g.glyph.scale.set(.95*pop,.95*pop,1);g.glyph.position.set(e.x,head,e.z);}
      // tag: POWERED DOWN on the dock / RADIOING while calling
      const tagTex=alive&&asleep?tex.off:radioing?tex.radio:null;
      g.tag.visible=!!tagTex;if(tagTex){g.tag.material.map=tagTex;g.tag.position.set(e.x,head-.2+(radioing?.75:0),e.z);}
      if(e.infilSleeper){zSprite.visible=alive&&asleep;if(zSprite.visible){const t=(clock/900)%1;zSprite.position.set(e.x+.35+t*.25,1.25+t*.6,e.z);zSprite.material.opacity=1-t;}}
    }
    for(const [id,g] of guards)if(!live.has(id)){for(const o of [g.fill,g.edge,g.arc,g.radio,g.glyph,g.tag])o.visible=false;}
    // noise rings
    const noises=st?.noises??[];let r=0;
    for(let i=noises.length-1;i>=0&&r<NOISE_POOL;i--){
      const n=noises[i],age=clock-n.at;if(age<0||age>STEALTH.noiseShowMs)continue;
      const m=rings[r++],t=age/STEALTH.noiseShowMs,grow=Math.min(1,age/320);
      m.visible=true;m.position.set(n.x,.07,n.z);m.scale.setScalar(Math.max(.3,n.r*(.35+.65*grow)));
      m.material.color.set(n.kind==='shot'?DANGER:BONE);
      m.material.opacity=(n.kind==='shot'?.95:n.kind==='takedown'?.35:.7)*(1-t*t);
    }
    for(;r<NOISE_POOL;r++)rings[r].visible=false;
    // player detection arc
    playerArc.position.set(position.x,.08,position.z);
    setArc(playerArc,over?0:Math.min(1,st?.maxSuspicion??0));
    // takedown
    const td=takedown&&!over?takedown:null;
    tdRing.visible=tdOutline.visible=tdTag.visible=!!td;
    if(td){tdOutline.position.set(td.x,.075,td.z);tdRing.position.set(td.x,.08,td.z);setArc(tdRing,td.progress);tdTag.visible=true;tdTag.position.set(td.x,(td.labelY??1.7)+1.15,td.z);}
    return obj;
  }
  function dispose(){scene.remove(group);for(const d of disposables)d.dispose?.();}
  return {group,update,dispose};
}
