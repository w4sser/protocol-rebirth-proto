// PRB-14 INFILTRATE toolkit (pure: no DOM, no three). One-tap tools for an active-stealth run:
//  - silenced pistol <-> MP on one tap (pistol: quiet, slow; MP: fast, loud). Ammo is scarce, no free reloads.
//  - out of ammo: the knife (fire button, melee reach) plus BIT's JACK (EMP) are what is left.
//  - smoke: 2 charges; a cloud blocks guard and camera sight lines through it (tools.js kind 'smoke').
// Hunt wave on protected loot lives in stealth.js (stepHuntWave); this file only holds the kit.
import {INFIL_SMOKE} from './tools.js?v=2.28.125';
import {createWeapon} from './weapon.js?v=2.28.125';
import {hitEnemy} from './round.js?v=2.28.125';

export const INFIL_KIT=Object.freeze({
  // stats override RULES.weapon (createWeapon). total = magazine + reserve for the whole run.
  pistol:Object.freeze({id:'infil_pistol',label:'Pistol · silent',short:'PISTOL',total:12,stats:Object.freeze({capacity:6,damage:1,shotIntervalMs:420,reloadMs:900,range:7.5,spreadDegrees:0}),alertRadius:1.4}),
  mp:Object.freeze({id:'smg_vector',label:'MP · loud',short:'MP',total:24,stats:Object.freeze({capacity:12,damage:1,shotIntervalMs:120,reloadMs:450,range:7,spreadDegrees:5}),alertRadius:9}),
  knife:Object.freeze({reach:1.5,damage:2,cooldownMs:650,alertRadius:1}),
  smoke:INFIL_SMOKE,
});
export const KIT_ORDER=Object.freeze(['pistol','mp']);
export const ammoLeft=w=>(w?.ammo??0)+(w?.reserve??0);

// combat=true (?style=combat): normal ammo, like a regular raid -- the totals are unlimited, the guns keep their feel
export function createInfilKit(combat=false){
  const weapons={};
  for(const k of KIT_ORDER){const d=INFIL_KIT[k];weapons[k]=createWeapon(combat?Infinity:d.total,{...d.stats,id:d.id});weapons[k].kitKey=k;weapons[k].label=d.label;}
  return {active:'pistol',weapons,knifeAt:-Infinity,knives:0,swaps:0,dryNoted:false};
}
export const activeWeapon=kit=>kit.weapons[kit.active];
export const kitDry=kit=>KIT_ORDER.every(k=>ammoLeft(kit.weapons[k])<=0);
// One tap: the other gun. If the other gun is empty, stay (returns false) so a tap never strands you on nothing.
export function swapWeapon(kit,force=false){
  const next=kit.active==='pistol'?'mp':'pistol';
  if(!force&&ammoLeft(kit.weapons[next])<=0)return false;
  kit.active=next;kit.swaps++;return true;
}
// Active gun ran completely dry but the other has rounds: switch for the player.
export function autoSwapIfDry(kit){
  if(ammoLeft(activeWeapon(kit))>0)return false;
  return swapWeapon(kit);
}
// How far a shot from this gun carries to guards who cannot see it (stealth.alertFromPoint radius).
export const shotAlertRadius=kit=>INFIL_KIT[kit?.active]?.alertRadius??INFIL_KIT.mp.alertRadius;

// Knife: nearest living enemy within reach. Unaware guards from behind already die to any hit (combat rule).
export function knifeTarget(round,position){
  let best=null,bd=INFIL_KIT.knife.reach;
  for(const e of round.level.enemies){
    if(!(e.health>0)||e.active===false||e.depthTerminal)continue;
    const d=Math.hypot(e.x-position.x,e.z-position.z);
    if(d<=bd){best=e;bd=d;}
  }
  return best;
}
export function knifeStrike(round,kit,position,now){
  if(now-kit.knifeAt<INFIL_KIT.knife.cooldownMs)return {ok:false,reason:'cooldown'};
  const target=knifeTarget(round,position);
  if(!target)return {ok:false,reason:'none'};
  kit.knifeAt=now;kit.knives++;
  const killed=hitEnemy(round,target.id,now,INFIL_KIT.knife.damage,position);
  return {ok:true,target,killed:!!killed||!(target.health>0)};
}
// The run's tool slot in INFILTRATE is always smoke (overrides ?tool=).
export const infilSmokeLaunch=()=>({id:INFIL_SMOKE.id,n:INFIL_SMOKE.charges});
