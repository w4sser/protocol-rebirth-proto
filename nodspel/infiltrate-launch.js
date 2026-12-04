// PRB-14: decide whether a raid URL should play the INFILTRATE floor, and which area to load
// for that raid. Pure (no DOM, no storage writes) -- the caller decides whether to persist nr_area.
// A ?mode=infiltrate launch always uses the bunker floor for this raid only, even if the URL or
// a remembered nr_area says otherwise, and must not overwrite that remembered area.
export function infiltrateRequested({mode,ftue,intro}={}){
  return mode==='infiltrate'&&!ftue&&!intro;
}
// {area, persistArea, infiltrate}. persistArea is true only when the URL named an area AND this
// is not an infiltrate launch, so a forced bunker never clobbers the player's saved nr_area.
export function resolveInfiltrateArea({mode,areaParam,storedArea,ftue,intro}={}){
  if(infiltrateRequested({mode,ftue,intro}))return {area:'bunker',persistArea:false,infiltrate:true};
  return {area:areaParam||storedArea||'bunker',persistArea:!!areaParam,infiltrate:false};
}
