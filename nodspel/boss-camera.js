// Boss camera lead (docs/GAME-notes.md): while a menacing boss (the DEAD AIR turret, enemy.menace) is alive
// and within `range`, whether or not it has noticed the player yet, the camera goal leans `fraction` of the way from the player toward it, capped at
// `maxShift` metres. On a landscape phone the turret otherwise winds up under the AIM/BIT/DASH cluster when the
// player walks in from the west door. Pure and allocation-free: writes into `out` and returns it.
export function bossCameraLead(position,enemies,rule,out){
  out.x=0;out.z=0;out.boss=null;
  if(!rule||!enemies)return out;
  let best=null,bestD=Infinity;
  for(let i=0;i<enemies.length;i++){
    const e=enemies[i];
    if(!e.menace||!(e.health>0)||e.active===false)continue;
    const d=Math.hypot(e.x-position.x,e.z-position.z);
    if(d<=rule.range&&d<bestD){best=e;bestD=d;}
  }
  if(!best||bestD<1e-6)return out;
  const shift=Math.min(rule.maxShift,bestD*rule.fraction);
  out.x=(best.x-position.x)/bestD*shift;out.z=(best.z-position.z)/bestD*shift;out.boss=best;
  return out;
}
