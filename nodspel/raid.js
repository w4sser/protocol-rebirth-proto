// Order integration is paused.
/*
export const DEFAULT_ORDER=Object.freeze({zone:'industrial',route:'maintenance_tunnels',risk:'standard',objective:['cable','fuse'],loadout:{weapon:'basic_carbine',ammo:12},health:100});
*/
import '../data/items.js?v=2.28.121';
import {RULES} from './levels.js?v=2.28.121';
export const ITEM_NAMES=Object.fromEntries(globalThis.DATA.items.map(i=>[i.id,i.name]));
export const emptyBag=()=>Object.fromEntries(RULES.loot.types.map(id=>[id,0]));
/*
export function readOrder(value){
  if(!value||value.loadout?.weapon!=='basic_carbine'||!Number.isInteger(value.loadout.ammo)||value.loadout.ammo<0||!Number.isFinite(value.health)||value.health<=0||value.health>100||!Array.isArray(value.objective)||value.objective.some(id=>!ITEM_NAMES[id])||!['zone','route','risk'].every(key=>typeof value[key]==='string'&&value[key]))throw new Error('Invalid raid order.');
  return JSON.parse(JSON.stringify(value));
}
*/
// Ignore depleted entries, including quantities serialized as strings.
export const bagItems=bag=>Object.entries(bag).flatMap(([id,count])=>{
  const n=Number(count);return Number.isFinite(n)&&n>0?Array(Math.floor(n)).fill(id):[];
});
export const bagText=bag=>Object.entries(bag).filter(([,count])=>count>0).map(([id,count])=>`${count} ${ITEM_NAMES[id]}`).join(' · ')||'Empty';
// v2.7.0 carried-value HUD line: estimated Scrap value of the material bag (sellValue, data/items.js).
export const ITEM_SELL=Object.fromEntries(globalThis.DATA.items.map(i=>[i.id,i.sellValue??0]));
export const bagValue=bag=>Object.entries(bag??{}).reduce((sum,[id,n])=>sum+(ITEM_SELL[id]??0)*Math.max(0,Number(n)||0),0);
// Result serialization is paused.
/*
export function raidResult(round,weapon,outcome){
  const success=outcome==='extraction';
  return {extracted:success?[...(round.exitLoot??[])]:[],lost:success?[]:bagItems(round.lost),died:outcome==='death',weaponReturned:success?round.order.loadout.weapon:null,ammoReturned:success?weapon.ammo+weapon.reserve:0,seen:round.order.zone};
}
export const resultJSON=result=>JSON.stringify(result,null,2)+'\n';

*/
