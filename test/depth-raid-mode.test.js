// PRB-9 (28 Nov 2026): Depth Raid is the default Bunker raid. There is no NODE RAID / DEPTH RAID
// picker in prep any more -- every post-FTUE custom Bunker launch deploys straight into Depth Raid.
// FTUE/first raid, non-Bunker areas and BIG MAP keep their old (unaffected) Node Raid behavior.
// ?depth=0 on the meta URL is the one override, forcing a Node Raid through for old debug links/
// tests; ?depth=1 still forces Depth Raid explicitly.
const { JSDOM } = require("jsdom"), fs = require("fs"), assert = require("assert"), path = __dirname + "/..";
const DATA_FILES = ["data/items.js","data/modules.js","data/bit.js","data/bit-talents.js","data/raid_zones.js","data/recipes.js","data/vendors.js","data/retention.js","data/quests.js","data/progression.js","data/combat.js","data/raid-depth.js"];
function boot(save, url){
  const dom = new JSDOM(fs.readFileSync(path + "/index.html", "utf8"), { runScripts:"outside-only", url: url || "http://localhost/index.html", pretendToBeVisual:true });
  const w = dom.window; if(save) w.localStorage.setItem("pr_meta_save", JSON.stringify(save));
  for(const s of DATA_FILES) w.eval(fs.readFileSync(path + "/" + s, "utf8"));
  w.PR_NAVIGATE = u => { w.__nav = u; };
  w.eval(fs.readFileSync(path + "/app.js", "utf8") + "\n;window.__T={ S:()=>S, ingestRaidResult, extractScrapBonus, depthRaidAvailable, depthRaidSelected, depthRaidOverride, coreLaunchUrl, ftueOver:typeof ftueOver==='function'?ftueOver:undefined, guidedRaid:typeof guidedRaid==='function'?guidedRaid:undefined };");
  return { w, A:w.A, S:() => w.__T.S(), T:w.__T, d:w.document, D:w.DATA };
}
const g = boot(null); g.A.dismissIntro();
const base = JSON.parse(JSON.stringify(g.S()));
Object.assign(base.modules, { rebirth_core:3, fabricator:1, bit_bay:1, storage:1 }); base.baseState = "core_habitable"; base.introSeen = true;
base.roomUnlocks = { fabricator:true, storage:true, bit_bay:true }; base.beat = g.D.progression.beats.length - 1;
base.area = "bunker";
const fresh = (mut, url) => { const st = JSON.parse(JSON.stringify(base)); if(mut) mut(st); return boot(st, url); };

// coreLaunchUrl: no opts.depth means no depth param at all (nodspel decides its own default);
// an explicit "0"/"1" override forwards literally so it can force Node Raid through.
{
  const url = g.T.coreLaunchUrl("r1", "s1", "./", {});
  assert(!/depth=/.test(url), "no opts.depth means no depth param on the URL: " + url);
  assert(/[?&]depth=1(&|$)/.test(g.T.coreLaunchUrl("r1", "s1", "./", { depth:"1" })), "depth:\"1\" forwards as depth=1");
  assert(/[?&]depth=0(&|$)/.test(g.T.coreLaunchUrl("r1", "s1", "./", { depth:"0" })), "depth:\"0\" forwards as depth=0");
}

// First-raid / pre-Fabricator prep: no mode picker (never existed for this build), mission label
// names the destination, and the guided/intro launch never carries a depth override either way.
{
  const b = boot(null); b.A.dismissIntro(); b.A.go("prep");
  assert(!b.d.querySelector(".pr-mode-sel"), "no Node/Depth Raid mode selector exists in prep");
  assert.equal(b.d.querySelector(".pr-mission-btn b")?.textContent, "BUNKER");
  b.A.deployNodeRaid();
  assert(!/depth=/.test(b.w.__nav || ""), "first-raid (guided/intro) deploy carries no depth override: " + b.w.__nav);
}

// Post-FTUE Bunker: no mode picker, mission label now reads DEPTH RAID (the default), and the
// deploy URL is never an explicit depth=0 -- nodspel itself defaults a bare Bunker launch to Depth.
{
  const b = fresh(); b.A.go("prep");
  assert(!b.d.querySelector(".pr-mode-sel"), "no Node/Depth Raid mode selector exists in prep");
  assert.equal(b.d.querySelector(".pr-mission-btn b")?.textContent, "DEPTH RAID");
  assert(b.T.depthRaidSelected(), "post-FTUE Bunker selects Depth Raid by default");
  b.A.deployNodeRaid();
  assert(!/depth=0(&|$)/.test(b.w.__nav), "default post-FTUE Bunker deploy is never explicitly forced to Node Raid: " + b.w.__nav);
}

// Non-Bunker areas are unaffected: no mode picker, mission label names the destination, no depth
// override on deploy (unchanged from before PRB-9).
{
  const b = fresh();
  b.S().debugAreas = true;
  b.A.setArea("archipelago");
  b.A.go("prep");
  assert(!b.d.querySelector(".pr-mode-sel"), "no mode selector on Archipelago");
  assert.equal(b.d.querySelector(".pr-mission-btn b")?.textContent, "ARCHIPELAGO");
  assert(!b.T.depthRaidSelected(), "Depth Raid is never selected outside Bunker");
  b.A.deployNodeRaid();
  assert(!/depth=/.test(b.w.__nav), "Archipelago deploy carries no depth param: " + b.w.__nav);
}

// ?depth=0 on the meta URL is the one override: it must force Node Raid all the way through to
// the nodspel launch URL (the actual regression this PR fixes -- coreLaunchUrl used to drop the
// param entirely whenever depthRaidSelected() was false, so the override never reached nodspel).
{
  const off = fresh(null, "http://localhost/index.html?depth=0");
  off.A.go("prep");
  assert(!off.T.depthRaidSelected(), "?depth=0 overrides Bunker back to Node Raid");
  assert.equal(off.d.querySelector(".pr-mission-btn b")?.textContent, "BUNKER");
  off.A.deployNodeRaid();
  assert(/[?&]depth=0(&|$)/.test(off.w.__nav), "meta ?depth=0 must forward literally so nodspel also forces Node Raid: " + off.w.__nav);
}

// ?depth=1 on the meta URL is a redundant-but-honored explicit override: it still forwards
// literally (same code path as ?depth=0 above), even though Bunker already defaults to Depth Raid.
{
  const on = fresh(null, "http://localhost/index.html?depth=1");
  on.A.go("prep");
  assert(on.T.depthRaidSelected());
  assert.equal(on.d.querySelector(".pr-mission-btn b")?.textContent, "DEPTH RAID");
  on.A.deployNodeRaid();
  assert(/[?&]depth=1(&|$)/.test(on.w.__nav), "meta ?depth=1 deploy: " + on.w.__nav);
  assert(!/levels=big/.test(on.w.__nav), "Depth Raid does not also force BIG MAP");
}

// Real base ingestion must agree with the in-raid reward preview, including after prior clears.
for(const earlyExtract of [true,false]){
  const b=fresh(),before=b.S().cur.scrap||0,cableBefore=b.S().stash.cable||0;
  const r={schema:"protocol-rebirth/raid-result",version:1,raidId:"depth-payout-"+earlyExtract,
    outcome:"extract",area:"bunker",levelsCleared:3,extracted:["cable"],lost:[],
    earlyExtract,depthBonus:b.D.raidDepth.z3ClearBonusScrap};
  assert.equal(b.T.ingestRaidResult(r).ok,true);
  const expected=earlyExtract?0:b.T.extractScrapBonus(3)+b.D.raidDepth.z3ClearBonusScrap;
  assert.equal(b.S().cur.scrap-before,expected,"only a cleared extract pays the ladder and final bonus");
  assert.equal(b.S().stash.cable,cableBefore+1,"early extraction still keeps carried loot");
}
console.log("depth-raid-mode.test: ok");
