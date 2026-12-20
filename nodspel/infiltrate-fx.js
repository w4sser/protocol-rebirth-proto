// PRB-14 INFILTRATE presentation: everything the stealth layer needs to read on a muted phone at 844x390.
// Render-only; reads round/stealth state, never mutates gameplay.
//  - floor chevrons toward the next objective (cyan = system)
//  - guard vision cones clipped by walls/cover, brightening with suspicion (coral = danger)
//  - a suspicion arc at each guard's feet + yellow "?" / red "!" glyphs; a radio ring while an alerted guard calls it in
//  - smoke clouds (toolkit) as a grey disc + slow puffs
//  - a takedown ring, the powered-down sleeper's charging dock, a hangar-seal countdown on the door itself
import {infilObjective,infilGuidePath,samplePathAnchored,doorRequirement,DOOR_COLORS,INFIL_SLEEPER,hangarPhase} from './infiltrate-level.js?v=2.46.0';
import {aimConePoints} from './physics.mjs?v=2.46.0';
import {STEALTH,coneRangeOf} from './stealth.js?v=2.46.0';
import {GADGETS,laserOn,laserWarn} from './infiltrate-gadgets.js?v=2.46.0';
import {INFIL_SIGNS} from './infiltrate-level.js?v=2.46.0';

const GUIDE='#3FE0D0',DANGER='#E4705F',BONE='#F2E6C8',JAM='#3FE0D0',GOLD='#F2C14E',SMOKE='#9aa6ad';
const CHEVRONS=4,CONE_CAP=220,RING_SEG=48;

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

export function createInfiltrateFx(THREE,scene,infil=null){
  const SLEEPER=infil?infil.sleeper:INFIL_SLEEPER,SIGNS=infil?infil.signs??[]:INFIL_SIGNS;
  const group=new THREE.Group();group.name='infiltrate-fx';scene.add(group);
  const disposables=[];const keep=x=>{disposables.push(x);return x;};
  // ---- chevrons ----
  const shape=new THREE.Shape();
  shape.moveTo(-.55,-.25);shape.lineTo(0,.3);shape.lineTo(.55,-.25);shape.lineTo(.55,.02);shape.lineTo(0,.57);shape.lineTo(-.55,.02);shape.closePath();
  const chevGeo=keep(new THREE.ShapeGeometry(shape));chevGeo.rotateX(Math.PI/2);
  const chevrons=[];
  for(let i=0;i<CHEVRONS;i++){const m=new THREE.Mesh(chevGeo,keep(basic(THREE,GUIDE,.6)));m.renderOrder=4;m.visible=false;group.add(m);chevrons.push(m);}
  // ---- shared textures ----
  const tex={q:keep(glyphTexture(THREE,'?',GOLD)),qBone:keep(glyphTexture(THREE,'?',BONE)),bang:keep(glyphTexture(THREE,'!',DANGER)),z:keep(glyphTexture(THREE,'z',GUIDE)),
    takedown:keep(labelTexture(THREE,'TAKEDOWN · STAY',GUIDE)),off:keep(labelTexture(THREE,'POWERED DOWN',GUIDE)),radio:keep(labelTexture(THREE,'RADIOING',DANGER)),jammed:keep(labelTexture(THREE,'JAMMED',GUIDE)),hacking:keep(labelTexture(THREE,'HACKING · LOUD',DANGER)),opens:keep(labelTexture(THREE,'OPENS IN 0:00',DANGER)),seals:keep(labelTexture(THREE,'SEALS IN 0:00',GOLD)),keycard:keep(labelTexture(THREE,'KEYCARD',GOLD)),incoming:keep(labelTexture(THREE,'INCOMING',DANGER)),shield:keep(labelTexture(THREE,'SHIELD',GUIDE))};
  const sprite=(t,w,h)=>{const s=new THREE.Sprite(keep(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false})));s.scale.set(w,h,1);s.renderOrder=9;s.visible=false;group.add(s);return s;};
  const arcGeo=keep(arcGeometry(THREE,.6,.84)),radioGeo=keep(arcGeometry(THREE,.9,1.04)),tdGeo=keep(arcGeometry(THREE,.9,1.04));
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
  // ---- takedown ring (no player detection ring, no noise rings) ----
  const tdRing=new THREE.Mesh(tdGeo,keep(basic(THREE,GUIDE,.95)));tdRing.renderOrder=6;group.add(tdRing);
  const tdOutline=new THREE.Mesh(keep(arcGeometry(THREE,.9,1.04)),keep(basic(THREE,GUIDE,.3)));tdOutline.renderOrder=5;group.add(tdOutline);
  const tdTag=sprite(tex.takedown,2.1,.52);
  // ---- charging dock for the powered-down sleeper (primitives only) ----
  const dock=new THREE.Group();if(SLEEPER){dock.position.set(SLEEPER.x,0,SLEEPER.z);group.add(dock);}
  const pad=new THREE.Mesh(keep(new THREE.BoxGeometry(1.6,.08,1.6)),keep(new THREE.MeshStandardMaterial({color:'#2a333b',roughness:.8,metalness:.2})));pad.position.y=.04;dock.add(pad);
  const strip=new THREE.Mesh(keep(new THREE.BoxGeometry(1.4,.02,.08)),keep(basic(THREE,GUIDE,.7)));strip.position.set(0,.09,-.7);dock.add(strip);
  for(const sx of [-.72,.72]){const post=new THREE.Mesh(keep(new THREE.BoxGeometry(.14,1.1,.14)),keep(new THREE.MeshStandardMaterial({color:'#3a4650',roughness:.7,metalness:.3})));post.position.set(sx,.55,-.74);dock.add(post);
    const lamp=new THREE.Mesh(keep(new THREE.BoxGeometry(.16,.1,.16)),keep(basic(THREE,GUIDE,.9)));lamp.position.set(sx,1.12,-.74);dock.add(lamp);}
  const zSprite=sprite(tex.z,.6,.6);

  // ---- gadgets (PR3): cameras on posts with a sweeping floor cone, laser beams, route signs, JACK zap, hack ring ----
  const camFx=new Map();
  const postMat=keep(new THREE.MeshStandardMaterial({color:'#3a4650',roughness:.7,metalness:.3}));
  const postGeo=keep(new THREE.BoxGeometry(.12,1.7,.12)),headGeo=keep(new THREE.BoxGeometry(.34,.24,.46)),camArcGeo=keep(arcGeometry(THREE,.42,.6));
  function cameraFx(c){
    let f=camFx.get(c.id);if(f)return f;
    const g=new THREE.Group();g.position.set(c.x,0,c.z);group.add(g);
    const post=new THREE.Mesh(postGeo,postMat);post.position.y=.85;g.add(post);
    const head=new THREE.Mesh(headGeo,keep(basic(THREE,'#1d252c',1)));head.position.y=1.75;g.add(head);
    const lens=new THREE.Mesh(keep(new THREE.BoxGeometry(.2,.12,.06)),keep(basic(THREE,DANGER,1)));lens.position.set(0,1.75,.25);head.add(lens);lens.position.set(0,0,.25);
    const coneGeo=new THREE.BufferGeometry();coneGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(CONE_CAP*9),3));keep(coneGeo);
    const fill=new THREE.Mesh(coneGeo,keep(basic(THREE,DANGER,.2)));fill.renderOrder=2;fill.frustumCulled=false;group.add(fill);
    const meter=new THREE.Mesh(camArcGeo.clone(),keep(basic(THREE,DANGER,.95)));keep(meter.geometry);meter.renderOrder=5;meter.position.set(c.x,.07,c.z);group.add(meter);
    const tag=sprite(tex.jammed,1.6,.4);
    f={g,head,lens,fill,meter,tag};camFx.set(c.id,f);return f;
  }
  const laserFx=new Map();const beamGeo=keep(new THREE.BoxGeometry(1,.08,.08)),emitGeo=keep(new THREE.BoxGeometry(.22,1.1,.22));
  function laserFxOf(l){
    let f=laserFx.get(l.id);if(f)return f;
    const len=Math.hypot(l.b.x-l.a.x,l.b.z-l.a.z),ang=Math.atan2(l.b.x-l.a.x,l.b.z-l.a.z)-Math.PI/2,mx=(l.a.x+l.b.x)/2,mz=(l.a.z+l.b.z)/2;
    const beams=[];for(const y of l.grid?[.3,.6,.9]:[.55]){const b=new THREE.Mesh(beamGeo,keep(basic(THREE,DANGER,.95)));b.scale.set(len,1,1);b.position.set(mx,y,mz);b.rotation.y=ang;b.renderOrder=6;group.add(b);beams.push(b);}
    const floor=new THREE.Mesh(beamGeo,keep(basic(THREE,DANGER,.35)));floor.scale.set(len,.25,5);floor.position.set(mx,.05,mz);floor.rotation.y=ang;group.add(floor);
    const emit=[l.a,l.b].map(p=>{const m=new THREE.Mesh(emitGeo,keep(basic(THREE,'#2a1f22',1)));m.position.set(p.x,.55,p.z);group.add(m);return m;});
    f={beams,floor,emit,mat:emit.map(m=>m.material)};laserFx.set(l.id,f);return f;
  }
  for(const sg of SIGNS){
    const c=document.createElement('canvas');c.width=512;c.height=96;const x=c.getContext('2d'),col=sg.tone==='quiet'?GUIDE:DANGER;
    x.font='900 54px system-ui, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='rgba(10,14,18,.55)';x.fillRect(0,8,512,80);
    x.strokeStyle=col;x.lineWidth=5;x.strokeRect(4,10,504,76);x.fillStyle=col;x.fillText(sg.text,256,50);
    const t=keep(new THREE.CanvasTexture(c));t.colorSpace=THREE.SRGBColorSpace;
    const holder=new THREE.Group();holder.position.set(sg.x,.06,sg.z);holder.rotation.y=Math.PI/4;
    const m=new THREE.Mesh(keep(new THREE.PlaneGeometry(3.8,.72)),keep(new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,fog:false})));m.rotation.x=-Math.PI/2;m.renderOrder=4;holder.add(m);group.add(holder);
    sg.mesh=holder;
  }
  const signMeshes=SIGNS.map(sg=>sg.mesh);
  const zapGeo=new THREE.BufferGeometry();zapGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));keep(zapGeo);
  const zap=new THREE.Line(zapGeo,keep(new THREE.LineBasicMaterial({color:GUIDE,transparent:true,opacity:1,toneMapped:false,fog:false})));zap.frustumCulled=false;zap.renderOrder=8;zap.visible=false;group.add(zap);
  const hackRing=new THREE.Mesh(keep(arcGeometry(THREE,1.0,1.18)),keep(basic(THREE,DANGER,.95)));hackRing.renderOrder=6;hackRing.visible=false;group.add(hackRing);
  const hackTag=sprite(tex.hacking,2.1,.52);

  // ---- onboarding (PR5): door frames by requirement, keycard highlight, incoming-reinforcement marker, Warden shield wedge ----
  const doorFx=new Map();const postGeo2=keep(new THREE.BoxGeometry(.16,1.9,.16)),barGeo=keep(new THREE.BoxGeometry(1,.06,.28));
  function doorFxOf(d){
    let f=doorFx.get(d.id);if(f)return f;
    const g=new THREE.Group();g.position.set(d.x,0,d.z);group.add(g);
    const horiz=d.w>=d.d,half=(horiz?d.w:d.d)/2;
    const bar=new THREE.Mesh(barGeo,keep(basic(THREE,GOLD,.9)));bar.scale.set(horiz?d.w:1,1,horiz?1:d.d);bar.position.y=.05;bar.renderOrder=5;g.add(bar);
    const posts=[-1,1].map(sgn=>{const m=new THREE.Mesh(postGeo2,keep(basic(THREE,GOLD,.9)));m.position.set(horiz?sgn*half:0,.95,horiz?0:sgn*half);g.add(m);return m;});
    f={g,bar,posts};doorFx.set(d.id,f);return f;
  }
  const cardRing=new THREE.Mesh(keep(arcGeometry(THREE,.8,1.05)),keep(basic(THREE,GOLD,.95)));cardRing.renderOrder=6;cardRing.visible=false;group.add(cardRing);
  const cardTag=sprite(tex.keycard,1.7,.42);
  const incRing=new THREE.Mesh(keep(arcGeometry(THREE,1.3,1.6)),keep(basic(THREE,DANGER,.9)));incRing.renderOrder=6;incRing.visible=false;group.add(incRing);
  const incTag=sprite(tex.incoming,1.8,.45);
  const wedgeGeo=new THREE.BufferGeometry();wedgeGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24*9),3));keep(wedgeGeo);
  const wedge=new THREE.Mesh(wedgeGeo,keep(basic(THREE,GUIDE,.32)));wedge.renderOrder=3;wedge.frustumCulled=false;wedge.visible=false;group.add(wedge);
  const shieldTag=sprite(tex.shield,1.3,.34);
  // hangar-seal countdown: a large world-space label on the door itself (not a decluttered DOM label)
  const sealTag=sprite(tex.opens,2.6,.64);let sealKey='';
  const sealCanvas=document.createElement('canvas');sealCanvas.width=512;sealCanvas.height=96;
  const sealTex=keep(new THREE.CanvasTexture(sealCanvas));sealTex.colorSpace=THREE.SRGBColorSpace;sealTag.material.map=sealTex;
  function paintSeal(text,color){
    const g=sealCanvas.getContext('2d');g.clearRect(0,0,512,96);
    g.font='800 48px system-ui, sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='rgba(10,14,18,.88)';g.fillRect(8,8,496,80);g.strokeStyle=color;g.lineWidth=5;g.strokeRect(8,8,496,80);
    g.fillStyle=color;g.fillText(text,256,52);sealTex.needsUpdate=true;
  }

  // HUD markers (read by game.mjs): the next doorway toward the objective, and where reinforcements are about to arrive
  const markers={obj:{on:false,x:0,z:0,label:''},inc:{on:false,x:0,z:0,label:''}};
  let cachedKey='',cachedPath=null;
  // ---- smoke clouds (toolkit): a grey floor disc + a few low puffs per cloud, pooled (2 charges per run) ----
  const SMOKE_PUFFS=6,smokeDiscGeo=keep(new THREE.CircleGeometry(1,40)),smokePuffGeo=keep(new THREE.IcosahedronGeometry(1,1));smokeDiscGeo.rotateX(-Math.PI/2);
  const smokes=[];
  function smokeFx(i){
    let c=smokes[i];if(c)return c;
    const disc=new THREE.Mesh(smokeDiscGeo,keep(basic(THREE,SMOKE,.42)));disc.renderOrder=6;group.add(disc);
    const puffs=[];for(let k=0;k<SMOKE_PUFFS;k++){const m=new THREE.Mesh(smokePuffGeo,keep(basic(THREE,SMOKE,.5)));m.renderOrder=7;group.add(m);puffs.push(m);}
    c={disc,puffs};smokes[i]=c;return c;
  }
  function update(round,position,clock,{solids=[],takedown=null}={}){
    const on=!!round?.infiltrate;group.visible=on;
    if(!on)return null;
    const st=round.stealth,over=!!round.over;
    // chevrons
    const obj=infilObjective(round,position),near=Math.hypot(obj.point.x-position.x,obj.point.z-position.z)<2.6;
    // The route between doorways is recomputed on a 0.25 m grid; its first point always follows the player exactly
    // (copied, not referenced), so nothing on the floor steps in 0.25 m jumps.
    const key=`${obj.id}:${Math.round(position.x*4)}:${Math.round(position.z*4)}`;
    if(key!==cachedKey){cachedKey=key;cachedPath=infilGuidePath({x:position.x,z:position.z},obj.point);}
    cachedPath[0].x=position.x;cachedPath[0].z=position.z;
    {const m=markers.obj;m.on=!over;m.label=obj.short;m.x=obj.point.x;m.z=obj.point.z;
      for(let i=1;i<cachedPath.length;i++){const q=cachedPath[i];if(Math.hypot(q.x-position.x,q.z-position.z)>3){m.x=q.x;m.z=q.z;break;}}}
    const FROM=1.3,STEP=1.4,pts=near||over?[]:samplePathAnchored(cachedPath,FROM,STEP,CHEVRONS),wave=(clock/650)%1;
    for(let i=0;i<CHEVRONS;i++){const m=chevrons[i],p=pts[i];m.visible=!!p;if(!p)continue;m.position.set(p.x,.05,p.z);m.rotation.y=p.angle;
      // fade in as a chevron enters ahead of the player and out as it leaves the far end; the travelling wave keys
      // on the chevron's own index from the end, so it never flips when the nearest one is passed
      const d=p.along,edge=Math.min(1,Math.max(0,(d-FROM)/.7),Math.max(0,(FROM+CHEVRONS*STEP-d)/.9));
      const phase=(((-p.m/CHEVRONS-wave)%1)+1)%1;m.material.opacity=(.4+.55*(1-phase))*(1-Math.min(.3,(d-FROM)/STEP*.1))*edge;}
    // guards
    const combatStyle=round.level.infil?.style==='combat',live=new Set();
    for(const e of round.level.enemies){
      const s=e.stealth;if(!s)continue;live.add(e.id);
      const g=guardFx(e),alive=e.health>0&&!over,asleep=s.state==='asleep',groggy=s.state==='groggy';
      const aware=s.state==='alert'||s.state==='hunt';
      // cone
      const showCone=alive&&!asleep&&!groggy&&!aware&&!combatStyle;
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
        const hot=Math.max(s.sus,searching?.45:0);
        g.fill.material.opacity=Math.min(.62,.22+.4*hot+pulse);
        g.edge.material.opacity=Math.min(1,.65+.35*hot);
        const col=e.coneJammed?JAM:(hot>.55?DANGER:GOLD);
        g.fill.material.color.set(col);g.edge.material.color.set(col);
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
      if(alive){if(aware)glyph=tex.bang;else if(s.state==='suspicious'&&s.sus>.05)glyph=tex.q;else if(groggy||s.state==='investigate'||s.state==='search')glyph=tex.qBone;}
      g.glyph.visible=!!glyph;if(glyph){g.glyph.material.map=glyph;const pop=1+.18*Math.max(0,Math.sin(clock/110));g.glyph.scale.set(.95*pop,.95*pop,1);g.glyph.position.set(e.x,head,e.z);}
      // tag: POWERED DOWN on the dock / RADIOING while calling
      const tagTex=alive&&asleep?tex.off:radioing?tex.radio:null;
      g.tag.visible=!!tagTex;if(tagTex){g.tag.material.map=tagTex;g.tag.position.set(e.x,head-.2+(radioing?.75:0),e.z);}
      if(e.infilSleeper){zSprite.visible=alive&&asleep;if(zSprite.visible){const t=(clock/900)%1;zSprite.position.set(e.x+.35+t*.25,1.25+t*.6,e.z);zSprite.material.opacity=1-t;}}
    }
    for(const [id,g] of guards)if(!live.has(id)){for(const o of [g.fill,g.edge,g.arc,g.radio,g.glyph,g.tag])o.visible=false;}
    // gadgets
    // Robert 20 Dec 2026: a coral ring "jittered" in DEAD AIR's first corridor. It was the vault-hack ring: created
    // visible, only ever updated on floors with gadgets, so on DEAD AIR it sat at the world origin at floor height
    // and z-fought with the floor. All rings now start hidden and are hidden whenever their floor lacks the system.
    const gd=round.gadgets;
    if(!gd){hackRing.visible=hackTag.visible=zap.visible=false;}
    if(gd){
      const keyOut=!!round.keys?.length||!round.level.lootBoxes.some(b=>b.infilCard&&!b.collected);
      for(const m of signMeshes)m.visible=keyOut&&!over;
      const camObs=[...round.level.walls,...round.level.doors.filter(d=>d.locked)];
      for(const c of gd.cameras){
        const f=cameraFx(c),blind=clock<c.blindUntil;f.head.rotation.y=c.facing;f.g.visible=true;
        const range=GADGETS.camRange,half=GADGETS.camHalfDeg*Math.PI/180,origin={x:c.x+Math.sin(c.facing)*.3,z:c.z+Math.cos(c.facing)*.3};
        const near=camObs.filter(o=>Math.abs(o.x-c.x)<range+o.w/2+.5&&Math.abs(o.z-c.z)<range+o.d/2+.5);
        const fan=aimConePoints(origin,{x:Math.sin(c.facing),z:Math.cos(c.facing)},range,half,near);
        const n=Math.min(fan.length-1,CONE_CAP),fp=f.fill.geometry.attributes.position.array;let k=0;
        for(let i=1;i<n;i++){fp[k++]=fan[0].x;fp[k++]=.035;fp[k++]=fan[0].z;fp[k++]=fan[i].x;fp[k++]=.035;fp[k++]=fan[i].z;fp[k++]=fan[i+1].x;fp[k++]=.035;fp[k++]=fan[i+1].z;}
        f.fill.geometry.setDrawRange(0,(n-1)*3);f.fill.geometry.attributes.position.needsUpdate=true;
        f.fill.visible=!over&&!st?.alarm;f.fill.material.color.set(blind?JAM:DANGER);f.fill.material.opacity=blind?.1:Math.min(.6,.16+.44*c.meter);
        f.lens.material.color.set(blind?JAM:DANGER);setArc(f.meter,over||blind?0:c.meter);
        f.tag.visible=blind&&!over;if(f.tag.visible)f.tag.position.set(c.x,2.45,c.z);
      }
      for(const l of gd.lasers){
        const f=laserFxOf(l),on=laserOn(l,clock),jam=clock<l.offUntil,warn=laserWarn(l,clock),blink=!on&&warn<GADGETS.laserWarnMs&&Math.floor(clock/70)%2===0;
        for(const b of f.beams){b.visible=(on||blink)&&!over;b.material.opacity=on?.95:.45;}
        f.floor.visible=!over&&(on||blink||!jam);f.floor.material.opacity=on?.55:.18;
        for(const m of f.mat)m.color.set(jam?JAM:on?DANGER:'#5a3a36');
      }
      const lj=gd.lastJack,za=lj?clock-lj.at:Infinity;zap.visible=za<450&&!over;
      if(zap.visible){const a=zap.geometry.attributes.position.array;a[0]=position.x;a[1]=1.2;a[2]=position.z;a[3]=lj.x;a[4]=1.0;a[5]=lj.z;zap.geometry.attributes.position.needsUpdate=true;zap.material.opacity=1-za/450;}
      const vd=round.level.doors.find(d=>d.infilVaultDoor),hk=gd.hack;
      hackRing.visible=hackTag.visible=!!(vd?.locked&&hk.progress>0&&!over);
      if(hackRing.visible){hackRing.position.set(vd.x,.09,vd.z);setArc(hackRing,hk.progress);hackTag.visible=hk.active;hackTag.position.set(vd.x,2.4,vd.z);}
    }
    // locked doors say what they need: a coloured frame by requirement (gold keycard / cyan JACK-HACK / coral sealed)
    for(const d of round.level.doors){
      if(combatStyle&&!d.locked){if(doorFx.has(d.id))doorFx.get(d.id).g.visible=false;continue;}
      const f=doorFxOf(d),req=doorRequirement(round,d);f.g.visible=!!req&&!over;
      if(req){const c=DOOR_COLORS[req.kind]??GOLD,pulse=.6+.4*Math.abs(Math.sin(clock/360));
        f.bar.material.color.set(c);f.bar.material.opacity=.55+.35*pulse;for(const m of f.posts){m.material.color.set(c);m.material.opacity=.5+.4*pulse;}}
    }
    // the keycard: pulsing gold ring + tag until it is picked up
    {let card=null,cd=Infinity;for(const b of round.level.lootBoxes){if(!b.infilCard||b.collected)continue;const dd=Math.hypot(b.x-position.x,b.z-position.z);if(dd<cd){cd=dd;card=b;}} // nearest uncollected card
      const on=!!card&&!over;
      cardRing.visible=cardTag.visible=on;
      if(on){const pulse=1+.12*Math.sin(clock/260);cardRing.material.color.set(DOOR_COLORS[card.infilColor]??GOLD);cardRing.position.set(card.x,.08,card.z);cardRing.scale.setScalar(pulse);setArc(cardRing,1);cardTag.position.set(card.x,1.7,card.z);}}
    // reinforcements about to arrive: a pulsing coral ring + tag where they come in
    {const inc=st?.alarm?.incoming,on=!!inc&&!over;
      incRing.visible=incTag.visible=on;markers.inc.on=on;
      if(on){const pulse=1+.18*Math.abs(Math.sin(clock/150));incRing.position.set(inc.x,.09,inc.z);incRing.scale.setScalar(pulse);setArc(incRing,1);incTag.position.set(inc.x,1.9,inc.z);
        markers.inc.x=inc.x;markers.inc.z=inc.z;markers.inc.label=inc.spawned?'INCOMING':`INCOMING · ${Math.max(0,Math.ceil((inc.spawnAt-clock)/1000))} s`;}}
    // Warden: the shield is the cyan wedge on the floor in front of it -- only that arc blocks shots
    {let w=null;for(const e of round.level.enemies)if(e.infilHeavy&&e.health>0){w=e;break;}
      const on=!!w&&!over&&w.stealth?.state!=='asleep'&&w.stealth?.state!=='groggy';
      wedge.visible=shieldTag.visible=on;
      if(on){const half=(w.frontShield??55)*Math.PI/180,f=w.facing??0,N=24,pa=wedgeGeo.attributes.position.array;let k=0;
        for(let i=0;i<N;i++){const a0=f-half+2*half*i/N,a1=f-half+2*half*(i+1)/N;
          pa[k++]=w.x;pa[k++]=.045;pa[k++]=w.z;pa[k++]=w.x+Math.sin(a0)*1.9;pa[k++]=.045;pa[k++]=w.z+Math.cos(a0)*1.9;pa[k++]=w.x+Math.sin(a1)*1.9;pa[k++]=.045;pa[k++]=w.z+Math.cos(a1)*1.9;}
        wedgeGeo.attributes.position.needsUpdate=true;shieldTag.position.set(w.x+Math.sin(f)*1.3,1.5,w.z+Math.cos(f)*1.3);}}
    // hangar door countdown (big, always-on while the lock is counting)
    {const seal=hangarPhase(round,clock),d=seal.door,show=!over&&d&&(seal.phase==='sealed'||seal.phase==='sealing');
      sealTag.visible=!!show;
      if(show){const key=seal.phase+':'+seal.text+(seal.phase==='sealed'?' · JACK -10 s':' · GET OUT');
        if(sealKey!==key){sealKey=key;paintSeal(key,seal.phase==='sealed'?DANGER:GOLD);}
        sealTag.position.set(d.x,2.15,d.z);}}
    // smoke
    {const list=over?null:round.toolFx?.smokes;let n=0;
      if(list)for(const c of list){if(clock<c.at||clock>=c.until)continue;const fx=smokeFx(n++),life=(clock-c.at)/(c.until-c.at),grow=Math.min(1,(clock-c.at)/350),fade=life>.8?(1-life)/.2:1;
        fx.disc.visible=true;fx.disc.position.set(c.x,.06,c.z);fx.disc.scale.setScalar(c.radius*grow);fx.disc.material.opacity=.42*fade;
        for(let k=0;k<SMOKE_PUFFS;k++){const m=fx.puffs[k],a=k/SMOKE_PUFFS*Math.PI*2+clock/2600,r=c.radius*(.25+.45*((k%3)/2))*grow;
          m.visible=true;m.position.set(c.x+Math.cos(a)*r,.45+.25*Math.sin(clock/700+k),c.z+Math.sin(a)*r);m.scale.setScalar((.7+.2*Math.sin(clock/500+k*1.7))*grow);m.material.opacity=.48*fade;}}
      for(let i=n;i<smokes.length;i++){smokes[i].disc.visible=false;for(const m of smokes[i].puffs)m.visible=false;}}
    // takedown
    const td=takedown&&!over?takedown:null;
    tdRing.visible=tdOutline.visible=tdTag.visible=!!td;
    if(td){tdOutline.position.set(td.x,.075,td.z);tdRing.position.set(td.x,.08,td.z);setArc(tdRing,td.progress);tdTag.visible=true;tdTag.position.set(td.x,(td.labelY??1.7)+1.15,td.z);}
    return obj;
  }
  function dispose(){scene.remove(group);for(const d of disposables)d.dispose?.();}
  return {group,update,dispose,markers};
}
