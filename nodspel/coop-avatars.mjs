// Other players' operators in a co-op raid (render only; docs/multiplayer-plan.md).
// Each avatar eases toward the latest server position so 15 snapshots a second look smooth.
export function createCoopAvatars({THREE,scene,loadOperator,smoothingPerSecond,onOperator=()=>{}}){
  const avatars=new Map(),opts={moving:false,groundSpeed:0,dashing:false,dead:false,aiming:false,interacting:false,keepFacing:false,walkYaw:0,aimYaw:0};
  function nameSprite(text,color){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
    const g=canvas.getContext('2d');g.font='600 30px system-ui, sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.lineWidth=6;g.strokeStyle='rgba(8,18,24,.85)';g.strokeText(text,128,32);g.fillStyle=color;g.fillText(text,128,32);
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthTest:false,transparent:true,toneMapped:false}));
    sprite.scale.set(2.2,.55,1);sprite.position.y=2.45;sprite.renderOrder=20;return sprite;
  }
  function ensure(info){
    let a=avatars.get(info.id);if(a)return a;
    const group=new THREE.Group(),color=new THREE.Color(info.color);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.48,.56,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,side:THREE.DoubleSide,toneMapped:false}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.03;
    // Stand-in body until (or unless) the operator model loads.
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(.3,.9,4,10),new THREE.MeshStandardMaterial({color,roughness:.7}));body.position.y=.8;
    const label=nameSprite(info.name,info.color);
    const facing=new THREE.Group();facing.add(body);group.add(facing,ring,label);scene.add(group);
    a={id:info.id,group,facing,body,label,op:null,x:0,z:0,tx:0,tz:0,aimYaw:0,walkYaw:0,moving:false,dashing:false,over:0,health:100,placed:false,speed:0};
    avatars.set(info.id,a);
    loadOperator().then(op=>{a.op=op;facing.remove(body);facing.add(op.root);onOperator(op);}).catch(error=>console.warn('[coop] operator model unavailable, using stand-in',error));
    return a;
  }
  return {
    // row: [id,x,z,aimX,aimZ,moving,dashing,over,health,extracting] from a server snapshot.
    set(info,row){
      const a=ensure(info);a.tx=row[1];a.tz=row[2];a.aimYaw=Math.atan2(row[3],row[4]);a.moving=!!row[5];a.dashing=!!row[6];a.over=row[7];a.health=row[8];
      if(!a.placed){a.placed=true;a.x=a.tx;a.z=a.tz;}
    },
    update(dt){
      const k=1-Math.exp(-dt*smoothingPerSecond);
      for(const a of avatars.values()){
        const dx=a.tx-a.x,dz=a.tz-a.z,gap=Math.hypot(dx,dz);
        if(gap>6){a.x=a.tx;a.z=a.tz;}else{a.x+=dx*k;a.z+=dz*k;}
        if(gap>.02)a.walkYaw=Math.atan2(dx,dz);
        a.speed=dt>0?Math.min(8,gap*k/dt):0;
        const gone=a.over==='extract'||a.over==='complete'||a.over==='abandon';
        a.group.visible=a.placed&&!gone;
        a.group.position.set(a.x,0,a.z);a.facing.rotation.y=a.aimYaw;
        if(a.op){opts.moving=a.moving&&!a.over;opts.groundSpeed=a.speed;opts.dashing=a.dashing&&!a.over;opts.dead=a.over==='death'||a.over==='timeout';opts.aiming=!a.moving;opts.walkYaw=a.walkYaw;opts.aimYaw=a.aimYaw;a.op.update(dt,opts);}
        else a.body.rotation.z=a.over==='death'?Math.PI/2:0;
      }
    },
    shoot(id){avatars.get(id)?.op?.shoot?.();},
    hit(id){avatars.get(id)?.op?.hit?.();},
    get:id=>avatars.get(id),
    get size(){return avatars.size;},
  };
}
