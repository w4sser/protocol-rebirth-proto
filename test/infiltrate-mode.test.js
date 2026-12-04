// PRB-14: ?mode=infiltrate on the meta URL must launch the INFILTRATE floor on the next
// (post-FTUE, non-intro) raid, even when the player last selected Archipelago, has ?depth=0,
// or has BIG MAP on. The saved area is left alone. FTUE/intro launches stay unchanged.
const { JSDOM } = require("jsdom"), fs = require("fs"), assert = require("assert"), path = __dirname + "/..";
const DATA_FILES = ["data/items.js","data/modules.js","data/bit.js","data/bit-talents.js","data/raid_zones.js","data/recipes.js","data/vendors.js","data/retention.js","data/quests.js","data/progression.js","data/combat.js","data/raid-depth.js"];
function boot(save, url){
  const dom = new JSDOM(fs.readFileSync(path + "/index.html", "utf8"), { runScripts:"outside-only", url: url || "http://localhost/index.html", pretendToBeVisual:true });
  const w = dom.window; if(save) w.localStorage.setItem("pr_meta_save", JSON.stringify(save));
  for(const s of DATA_FILES) w.eval(fs.readFileSync(path + "/" + s, "utf8"));
  w.PR_NAVIGATE = u => { w.__nav = u; };
  w.eval(fs.readFileSync(path + "/app.js", "utf8") + "\n;window.__T={ S:()=>S, coreLaunchUrl, raidModeParam, depthRaidSelected };");
  return { w, A:w.A, S:() => w.__T.S(), T:w.__T, d:w.document };
}
const g = boot(null); g.A.dismissIntro();
const base = JSON.parse(JSON.stringify(g.S()));
Object.assign(base.modules, { rebirth_core:3, fabricator:1, bit_bay:1, storage:1 }); base.baseState = "core_habitable"; base.introSeen = true;
base.roomUnlocks = { fabricator:true, storage:true, bit_bay:true }; base.beat = g.w.DATA.progression.beats.length - 1;
base.area = "bunker";
const fresh = (mut, url) => { const st = JSON.parse(JSON.stringify(base)); if(mut) mut(st); return boot(st, url); };
const q = u => { const x = new URL(u, "http://localhost/index.html"); return x.searchParams; };

// Sticky storage: opening ?mode=infiltrate remembers the mode after the query is dropped.
{
  const b = fresh(null, "http://localhost/index.html?mode=infiltrate");
  assert.equal(b.T.raidModeParam(), "infiltrate");
  assert.equal(b.w.localStorage.getItem("pr.raidMode"), "infiltrate");
  const again = boot(b.S(), "http://localhost/index.html");
  again.w.localStorage.setItem("pr.raidMode", b.w.localStorage.getItem("pr.raidMode"));
  assert.equal(again.T.raidModeParam(), "infiltrate", "mode stays sticky once the return path drops the query");
  const off = boot(again.S(), "http://localhost/index.html?mode=off");
  assert.equal(off.T.raidModeParam(), null);
  assert.equal(off.w.localStorage.getItem("pr.raidMode"), null);
}

// A returning player whose saved area is Archipelago still deploys into the bunker INFILTRATE
// floor; S.area is not rewritten.
{
  const b = fresh(st => { st.area = "archipelago"; st.debugAreas = true; }, "http://localhost/index.html?mode=infiltrate");
  assert.equal(b.S().area, "archipelago", "opening the link does not change the saved area");
  b.A.go("prep");
  assert.equal(b.d.querySelector(".pr-mission-btn b")?.textContent, "INFILTRATE");
  assert(b.d.querySelector(".pr-infil-note"), "prep explains that INFILTRATE is active");
  assert(!b.d.querySelector(".bigmap-btn"), "BIG MAP is hidden while INFILTRATE is on");
  b.A.deployNodeRaid();
  const p = q(b.w.__nav);
  assert.equal(p.get("mode"), "infiltrate", "deploy URL: " + b.w.__nav);
  assert.equal(p.get("area"), "bunker", "infiltrate deploy forces bunker, not the saved archipelago: " + b.w.__nav);
  assert.notEqual(p.get("depth"), "0");
  assert.notEqual(p.get("levels"), "big");
  assert.equal(b.S().area, "archipelago", "deploy must not overwrite the saved area");
}

// Sticky mode (no query) + ?depth=0 + BIG MAP still launch INFILTRATE on bunker.
{
  const b = fresh(st => { st.area = "archipelago"; st.debugAreas = true; }, "http://localhost/index.html?depth=0");
  b.w.localStorage.setItem("pr.raidMode", "infiltrate");
  b.w.localStorage.setItem("pr.bigMap", "1");
  // re-read: raidModeParam is called live from localStorage, no need to reboot
  b.A.go("prep");
  b.A.deployNodeRaid();
  const p = q(b.w.__nav);
  assert.equal(p.get("mode"), "infiltrate", "sticky mode wins over ?depth=0: " + b.w.__nav);
  assert.equal(p.get("area"), "bunker");
  assert.equal(p.get("depth"), null, "depth=0 is not forwarded on an infiltrate launch: " + b.w.__nav);
  assert.equal(p.get("levels"), null, "BIG MAP is not forwarded on an infiltrate launch: " + b.w.__nav);
  assert.equal(b.S().area, "archipelago");
}

// FTUE / intro launches never carry the mode, even if the link set it.
{
  const b = boot(null, "http://localhost/index.html?mode=infiltrate");
  b.A.dismissIntro();
  b.A.go("prep");
  b.A.deployNodeRaid();
  assert(!/mode=infiltrate/.test(b.w.__nav || ""), "guided/intro deploy must not carry infiltrate: " + b.w.__nav);
}

console.log("INFILTRATE MODE LAUNCH TEST PASSED");
