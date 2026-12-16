// PRB-14: decide whether a raid URL should play the INFILTRATE floor, and which area to load
// for that raid. Pure (no DOM, no storage writes) -- the caller decides whether to persist nr_area.
// A ?mode=infiltrate launch always uses the bunker floor for this raid only, even if the URL or
// a remembered nr_area says otherwise, and must not overwrite that remembered area.
//
// Slack and copy-paste often turn "&" into "&amp;" in the query. decodeSearch repairs that so
// ?mode=infiltrate&amp;level=2 still yields mode, level and style.
export function decodeSearch(search){
  let s=String(search??'');
  for(let i=0;i<4;i++){const n=s.replace(/&(?:amp|#0*38|#x0*26);/gi,'&');if(n===s)break;s=n;}
  const q=s.indexOf('?');if(q>=0)s=s.slice(q+1);
  const h=s.indexOf('#');if(h>=0)s=s.slice(0,h);
  return new URLSearchParams(s);
}
export function infilLevelFromSearch(search,hasLevel){
  const n=Number(decodeSearch(search).get('level'));
  if(!Number.isInteger(n)||n<1)return 1;
  return !hasLevel||hasLevel(n)?n:1;
}
export function infilStyleFromSearch(search,level){
  const lvl=level??infilLevelFromSearch(search);
  return lvl>1&&decodeSearch(search).get('style')==='combat'?'combat':'active';
}
// ?mode=infiltrate on the raid URL always wins, including over ?ftue=1 / ?intro=1 (those used to
// silently cancel the floor, which broke tester links after a progress reset).
export function infiltrateRequested({mode,ftue,intro}={}){
  return mode==='infiltrate';
}
// {area, persistArea, infiltrate}. persistArea is true only when the URL named an area AND this
// is not an infiltrate launch, so a forced bunker never clobbers the player's saved nr_area.
export function resolveInfiltrateArea({mode,areaParam,storedArea,ftue,intro}={}){
  if(infiltrateRequested({mode,ftue,intro}))return {area:'bunker',persistArea:false,infiltrate:true};
  // DEAD AIR (?mode=deadair, Raid Prep after the FTUE): one authored Bunker raid. Never during the FTUE or the
  // intro raid -- the meta never sends it there, and a stray link falls back to the ordinary raid.
  if(deadAirRequested({mode,ftue,intro}))return {area:'bunker',persistArea:false,infiltrate:false,deadAir:true};
  return {area:areaParam||storedArea||'bunker',persistArea:!!areaParam,infiltrate:false};
}
export function deadAirRequested({mode,ftue,intro}={}){
  return mode==='deadair'&&!ftue&&!intro;
}
