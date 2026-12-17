// DEAD AIR 2: the magnetic recording plays at home once after it is first brought back, through the shared
// overlay(), leaves the BADGER lead, and can be replayed from the Mission panel.
const { JSDOM } = require("jsdom");
const fs = require("fs");
const assert = require("assert");
const path = __dirname + "/..";
const html = fs.readFileSync(path + "/index.html", "utf8");
const dom = new JSDOM(html, { runScripts:"outside-only", url:"http://localhost/index.html", pretendToBeVisual:true });
const w = dom.window;
for(const s of ["data/items.js","data/modules.js","data/bit.js","data/bit-talents.js","data/raid_zones.js","data/recipes.js","data/vendors.js","data/retention.js","data/progression.js","data/combat.js","data/dead-air-recording.js","ui/dead-air-tape.js"])
  w.eval(fs.readFileSync(path + "/" + s, "utf8"));
w.eval(fs.readFileSync(path + "/app.js", "utf8") + "\n;window.__T={ S:()=>S, session, maybeShowItemInfo, deadAirLead };");
const T = w.__T, S = () => T.S();
w.A.startFtueDirect = () => {};
const doc = w.document; w.A.dismissIntro(); w.A.go("base");
document_overlays_cleared();
function document_overlays_cleared(){ doc.querySelectorAll("#overlay").forEach(o => o.remove()); }

const R = w.DATA.deadAirRecording;
assert(R && R.lines.length >= 4 && R.bit && R.lead && R.lead.id === "badger", "recording data present");
for(let i = 1; i < R.lines.length; i++) assert(R.lines[i].at > R.lines[i - 1].at, "lines play in order");
assert(R.endAt > R.lines[R.lines.length - 1].at, "the reel ends after its last line");
for(const l of R.lines) if(l.morse) assert(/^[.\- ]+$/.test(l.morse), "morse is dots, dashes and spaces only");
assert(html.includes("data/dead-air-recording.js") && html.includes("ui/dead-air-tape.js") && html.includes("ui/dead-air-tape.css"), "index.html loads the tape");

// No recording home yet: nothing plays.
S().missions = {}; S().itemInfoQueue = []; T.session.screen = "base";
T.maybeShowItemInfo();
assert(!doc.querySelector(".da-tape"), "no tape before it comes home");

// First return with the recording: it plays before any New find card, in the shared overlay.
S().missions = { dead_air:{ runs:1, recovered:1 } }; S().itemInfoQueue = ["dead_air_tape"];
T.maybeShowItemInfo();
const card = doc.querySelector("#overlay .da-tape");
assert(card, "the recording plays");
assert(card.classList.contains("pop-card"), "through the shared popup component");
assert(doc.querySelector("#overlay .pop-x"), "with the shared close badge");
card.querySelector(".da-tape-skip").click();
assert(!card.querySelector(".da-tape-bit").hidden && card.querySelector(".da-tape-bit p").textContent === R.bit, "skip shows BIT's reaction");
assert(/BADGER/.test(card.querySelector(".da-tape-lead").textContent), "and the lead");
assert.equal(card.querySelectorAll(".da-tape-lines li").length, R.lines.length, "skip shows the whole reel");
card.querySelector(".da-tape-done").click();
const m = S().missions.dead_air;
assert.equal(m.played, 1); assert.equal(m.lead, "badger");
assert(!doc.querySelector(".da-tape"), "closed");

// It does not autoplay again; the Mission panel offers a replay with the lead.
document_overlays_cleared();
S().itemInfoQueue = []; T.maybeShowItemInfo();
assert(!doc.querySelector(".da-tape"), "autoplays once");
assert.equal(T.deadAirLead() && T.deadAirLead().id, "badger");
w.A.playDeadAirTape();
assert(doc.querySelector("#overlay .da-tape"), "replay from the Mission panel");
console.log("dead-air-tape.test: ok");
