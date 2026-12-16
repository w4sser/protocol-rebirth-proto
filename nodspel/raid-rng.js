// Seeded gameplay randomness (docs/determinism.md). Every random number that can change raid state comes from
// here, keyed by the raid seed, so the same seed and the same inputs give the same raid. The state is a plain
// uint32 on its holder (round.rngState), not a closure, so it survives cloning and JSON.
// Presentation randomness (dust, sparks, BIT result lines) stays on Math.random: it never touches game state.
export function seedState(text){
  let h=2166136261;
  for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return h||0x9e3779b9;
}
// mulberry32 step: returns [0,1) and advances holder[key].
export function nextRandom(holder,key='rngState'){
  let t=(holder[key]=(holder[key]+0x6d2b79f5)>>>0);
  t=Math.imul(t^(t>>>15),t|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
}
