// Must stay the FIRST import: it swaps in a replay's launch URL and stored state before anything reads them.
import {REPLAY,storageSnapshot,storageFirstSeen} from './replay-boot.js?v=2.55.1';
import {createInputLog,installInputLog} from './inspector.js?v=2.55.1';
import {createRecorder,createReplayer,stateHash,saveRecording,listRecordings,loadRecording,qStick,qAim,HASH_EVERY} from './raid-replay.js?v=2.55.1';
import {archipelagoDepthMapSVG} from './archipelago-depth-map.mjs?v=2.55.1';
import {shootShelf,stepShelves} from './round.js?v=2.55.1-ftue-opening-v1';
import {shelfBitLine} from './shelf-intro.js?v=2.55.1';
// @hot frameInner renderFrame renderLabels renderEncounterLabels renderWeaponHUD renderStakesHUD renderEnemyFeedback renderKillMarker renderToolHUD renderToolFx shakeOffset computeBitThreat bitNearExtract
import {initFtueRound,FTUE} from './ftue.js?v=2.55.1-ftue-opening-v1';
import {artilleryFlight} from './artillery-flight.mjs?v=2.55.1-bridge1';
import {isShieldTurret,ENEMY_COLORS,visualFor} from './enemies.js?v=2.55.1';
import {animateEnemyModel} from './enemy-animation.js?v=2.55.1';
import {loadEnemyModel} from './enemy-models.js?v=2.55.1';
import {applyEnemyDemo,applyEnemyDemoMixed} from './enemy-demo.js?v=2.55.1';
import {createBigLevelRuntime} from './big-level-runtime.js?v=2.55.1';
import {selectSkin,loadHumanOperator} from './operator.js?v=2.55.1-op01-default';
import {loadOP01GameplayOperator,createOP01FacingLatch} from './op01-gameplay.js?v=2.55.1-scale-rim-experiment';
import {createRobotPresence} from './robot-operator.js?v=2.55.1';
import {createOperatorFX} from './operator-fx.js?v=2.55.1';
import {createAudioSettings} from './audio-settings.js?v=2.55.1';
import {createPixelFX} from './fx-pixel.js?v=2.55.1';
import {createPixelFeedback} from './fx-feedback.js?v=2.55.1';
import {createHaptics,createVibrationUI} from './haptics.js?v=2.55.1';
import {audio,audioEvent,waitForRaidAudio} from './audio.js?v=2.55.1';
import {createFireInputGate,bindHUDTap} from './controls.js?v=2.55.1';
import {updateClears,pausePick,resumePick,gameTime,hitstop,advanceHitstop,inputPaused,roomAt,hasPerk,dashInterval,reloadInterval,PERKS,logCombat,resetPerks,lastCombatFeedback,reconLootVisible} from './perks.js?v=2.55.1';
import * as THREE from './vendor/three.module.js';
import {createPerfLog,watchLoads,createPerfLogUI} from './perf-log.js?v=2.55.1';
import {loadTownAssets,townLoad,loadKit} from './town.js?v=2.55.1';
import {loadBunkerAssets,bunkerSurfaces} from './bunker.js?v=2.55.1';
import {stripStartWing} from './start-room.js?v=2.55.1';
import {setArea,setHard,isHard,setQuestLoot,setLevelMode,setScouted,setGuaranteeLoot,isBigLevelMode} from './levels.js?v=2.55.1';
import {applyDifficulty} from './difficulty.js?v=2.55.1';
import {loadState as loadDdaState,saveState as saveDdaState,recordRaid as recordDdaRaid,lootMultiplier as ddaLootMultiplier,checkLapse as checkDdaLapse} from './dda.js?v=2.55.1';
import {nextPickupHint,hintText} from './item-hints.js?v=2.55.1';
import {CHARACTERS,overheadAnchorY} from './characters.js?v=2.55.1';
import {createRobotSocket} from './operator-gear.js?v=2.55.1';
// Item purpose lines (DATA.itemInfo) are derived from the real module costs + recipes.
import '../data/modules.js?v=2.55.1';import '../data/recipes.js?v=2.55.1';import '../data/vendors.js?v=2.55.1';
import {svgIcon,setIconText} from './svg-icons.js?v=2.55.1';
import {houseSolids,stepHouse,doorAssist,HOUSE} from './house.js?v=2.55.1';
import {moveWithActors,traceTargets,aimEndpoint,aimConePoints} from './physics.mjs?v=2.55.1-organic-v2';
import {rarityOf,updateReveal,RARITY_COLORS} from './rarity.js?v=2.55.1';
import {safeSpawn} from './spawn.js?v=2.55.1';
import {hitEnemy,extractRound,abandonRound,takeDamage,createRound,tickRound,enterExit,exitIsOpen,roundSummary,collectLoot,dropItem,swapLoot,useHealthKit,healthKitBlock,stepNodeInteraction,bagCapacityOf,lootAction,initEquip,swapGear,gearItem,gearSlotOf,doorSolids,stepDoors,stashWeapon,equipFromBackpack,compareWeapons,backpackCapacityOf,carriedCount,activateNode,detonateDrum,shootJunction} from './round.js?v=2.55.1-ftue-opening-v1';
import {createInfiltrateFx} from './infiltrate-fx.js?v=2.55.1';
import {infilObjective,doorRequirement,hangarPhase,INFIL_LINES,INFIL_KEY,hasInfilLevel} from './infiltrate-level.js?v=2.55.1';
import {stepStealth,queueAlert,takedownCandidate,triggerAlarm,STEALTH} from './stealth.js?v=2.55.1';
import {stepGadgets,tryJack,GADGETS} from './infiltrate-gadgets.js?v=2.55.1';
import {depthModeEnabled,initDepthRound,stepDepthRaid,areaIsCleared,nextAreaPreview,scaleDepthRules,inDepthExtract,extractRadiusOf,depthExtractProgress,DEPTH} from './depth-raid.js?v=2.55.1';
import {resolveInfiltrateArea,decodeSearch,infilLevelFromSearch,infilStyleFromSearch} from './infiltrate-launch.js?v=2.55.1';
import {createRunLog,touchSession,markRunLogSession,recordEvent,recordFirst,recordAreaEntered,recordAreaCleared,recordDoorPassed,recordChoice,recordExtract,recordDeath,recordTimeout,recordLootCollected,recordPauseOpen,noteActivity,longestIdleMs,finishRunLog,saveRunLog,loadRunLogs,clearRunLogs,buildDeviceInfo} from './run-log.js?v=2.55.1';
import {encountersOf,hintFor,deathTip} from './encounters.js?v=2.55.1';
import {createCombat,stepCombat,stepHazards,guardShotDirections} from './combat.js?v=2.55.1-ftue-opening-v1';
import {createTurretWarning,updateTurretWarning} from './turret-warning.mjs?v=2.55.1';
import {initTool,toolCharges,canUseTool,autoThrowPoint,previewThrow,throwTool,stepTools,toolDef} from './tools.js?v=2.55.1';
import {createInfilKit,activeWeapon,swapWeapon,autoSwapIfDry,kitDry,ammoLeft,shotAlertRadius,knifeStrike,infilSmokeLaunch,INFIL_KIT} from './infiltrate-kit.js?v=2.55.1';
import {buildWorld,setNodeHold} from './world.js?v=2.55.1-ftue-opening-v1-glacial-merge1';
import {buildPaintedShrubs} from './archipelago-painted-trees.mjs?v=2.55.1';
import {RULES,totalNodes,hazardState,hazardTiming,extractScrapBonus} from './levels.js?v=2.55.1';
import {createWeapon,fireAimedWeapon,shotReadyIn,applyMagOverride,stepWeapon,assistAim,assistPreview,playerDisplaced,playerShotObstacles} from './weapon.js?v=2.55.1-ftue-opening-v1';
import {beginAim,dragAim,stepAim,releaseAim,facingDirection,stickOffset,finishGesture} from './controls.js?v=2.55.1';
import {readAimMode,writeAimMode,stepFocus,focusHalfDeg,focusCrit,createAimModeUI,pickAutoTarget,pickConeTarget} from './aim-mode.js?v=2.55.1';
// import {readOrder,raidResult,resultJSON} from './raid.js?v=2.55.1';
import {bagText,bagItems,ITEM_NAMES} from './raid.js?v=2.55.1';
import {STAKES,RAID_CAMERA,speedMultiplier,carriedWeight,healBudget,healRemaining,stepStakes,waveCountdownMs,carryValuePulsed,carriedValue,hunterArrowScreenPoint} from './stakes.js?v=2.55.1-ftue-opening-v1';
import {bossCameraLead} from './boss-camera.js?v=2.55.1';
// import {stepScavenging} from './scavenging.js?v=2.55.1';
import {buildRaidResult,writeRaidResult,readLaunch,readWeapon,handoffRaidResult} from './raid-result.js?v=2.55.1';
import {tutorialNeeded,completeTutorial} from './tutorial.js?v=2.55.1';
import {routeComplete} from './objectives.js?v=2.55.1';
import {createDash,startDash,stepDash,dashCharge} from './dash.js?v=2.55.1';
import {createDashAbility,createBitDistractAbility,mountAbility,renderAbilitySlot} from './abilities.js?v=2.55.1';
import {createBIT,stepBIT} from './bit.js?v=2.55.1';
import {bitAccompaniesRaid} from './bit-presence.js?v=2.55.1';
import {createBitExpression,triggerBitThreat,triggerBitDamage,triggerBitLoot,triggerBitExtract,triggerBitFailure,currentBitExpression,bitExpressionPresentation,bitExpressionFace,mouthDepth,combatIsHot,forceBitExpression} from './bit-expression.js?v=2.55.1';
import {createPlaytestStats,noteFrame,noteShot,perfSummary,combatSummary} from './playtest-stats.js?v=2.55.1';
import {createDeadAirTrack,stepDeadAir} from './dead-air.js?v=2.55.1';
import {createBitDistract,bitDistractCooldownMs,tryActivateBitDistract,stepBitDistract} from './bit-distract.js?v=2.55.1';
import {createHealthSegments,renderHealthSegments,displayLevel,renderRoundClock,questChip,roomProgress,roomPips} from './hud.js?v=2.55.1';
import {pushPickup,liveToasts,TOAST_MS} from './pickup-toast.js?v=2.55.1';
import {sellValueText,neededForText,materialPickupBitLine} from './loot-value.js?v=2.55.1';
import {powerPadBitLine} from './pad-intro.js?v=2.55.1';
import {fuelDrumBitLine} from './drum-intro.js?v=2.55.1';
import {createFtuePopups,tickFtuePopups,popupView} from './ftue-popups.js?v=2.55.1';
import {ftueHintsEligible,hintsPreviouslyDone,markHintsDone,createFtueHintState,tickFtueHints,noteFtueHintShot,noteFtueHintHit,ftueHintKeepShooting,ftueHintDone} from './ftue-hints.js?v=2.55.1';
import {FTUE_HINT_MOVE_BIT_LINE,FTUE_HINT_AIM_BIT_LINE} from './hint-bit-lines.js?v=2.55.1';
import {isGameKey,isTypingTarget,releaseButtonFocus} from './input.js?v=2.55.1';
import {PALETTE,EXTRACT_COLOR,pickQuality,qualitySettings,fogTuning,fpsMonitorStep,initialFpsMonitorState} from './art.js?v=2.55.1';
import {applyEnvironmentLight,applyEnvironmentMap,bakeEnvironmentNow} from './environment-look.js?v=2.55.1';
import {createRaidProfiler} from './raid-profiler.js?v=2.55.1';
import {createPostFX,tagBloom} from './postfx.js?v=2.55.1';
import {createDustField} from './dust.js?v=2.55.1';
import {createQualityUI} from './quality-ui.js?v=2.55.1';
import {archipelagoDressingConfig,useTexturedGround} from './archipelago-dressing-policy.mjs?v=2.55.1-granite8';
import {MATERIALS,goalProgress,applyIntroEncounter,applyFirstPayoff} from './progression-goal.js?v=2.55.1';
import {planLabels,labelOpacity,overHUD,resolveLabels,labelPriority,placeEnemyLabel,FIXED_LABEL_KINDS,settleLabelY} from './labels.js?v=2.55.1';
import {resultView,renderResult,toggleResultDetails} from './result-screen.js?v=2.55.1';
import {swapItemStatus,suggestSwap} from './swap-guidance.js?v=2.55.1';
import {levelIntroTitle,LEVEL_INTRO_MS} from './level-intro.mjs?v=2.55.1';
import {attachBitModel} from './bit-model.js?v=2.55.1';
import {raidSession,connect as coopConnect,clearSession as clearCoopSession,COOP as COOP_RULES} from './net-client.mjs?v=2.55.1';
import {applyWorld,applyProjectiles,createServerClock} from './net-sync.mjs?v=2.55.1';
import {applyCoopLevelDefaults,scaleEnemiesForSquad,levelFingerprint,COOP_CONTEXT} from './raid-sim.mjs?v=2.55.1';
import {createCoopAvatars} from './coop-avatars.mjs?v=2.55.1';
// Playtest performance log (Paused / Settings > Performance log). Off unless switched on on this device.
const perfLog=createPerfLog();watchLoads(THREE.DefaultLoadingManager,perfLog);
let shaderWarmPending=false,shaderWarmAt=0,inShaderWarmUp=false; // see warmRender()
// With the log on (set at boot), every shader compiled outside a warm-up is noted with its material and the
// object that owns it, so a mid-raid "+1 shader" spike names its culprit. One shared hook function, so every
// material keeps one program cache key; only installed when the log was on at boot.
if(perfLog.enabled)THREE.Material.prototype.onBeforeCompile=function(){
  if(inShaderWarmUp)return;
  const m=this;let owner=null;
  try{scene.traverse(o=>{if(!owner&&(o.material===m||(Array.isArray(o.material)&&o.material.includes(m))))owner=o;});}catch{}
  const path=[];for(let o=owner;o&&path.length<3&&!o.isScene;o=o.parent)if(o.name)path.push(o.name);
  perfLog.note('compile',`${m.type}${m.name?':'+m.name:''}${path.length?' on '+path.join(' < '):''}`,performance.now());
};
// Boot progress (owner, 16 Dec 2026: the loading screen looked frozen). Every three.js load counts; the boot
// loader shows done/started and stays up until loads have settled and their shaders are warmed, so the
// first thing the player can tap (Ready card / TAP TO START) answers at once.
let loadsStarted=0,loadsDone=0,lastLoadAt=0,bootLoaderSince=0,bootLoaderWaiting=false,raidAudioSettled=true;
{const m=THREE.DefaultLoadingManager,start=m.itemStart.bind(m),end=m.itemEnd.bind(m);
  m.itemStart=url=>{loadsStarted++;lastLoadAt=performance.now();showBootProgress();return start(url);};
  m.itemEnd=url=>{loadsDone++;lastLoadAt=performance.now();showBootProgress();return end(url);};}
function showBootProgress(){
  const bar=document.querySelector('#boot-loader .pr-loader-bar'),status=document.getElementById('boot-status');
  if(!bar||!loadsStarted)return;
  bar.classList.add('det');bar.style.setProperty('--p',String(Math.min(1,loadsDone/loadsStarted)));
  if(status)status.textContent=loadsDone<loadsStarted?`LOADING ${loadsDone}/${loadsStarted}`:'PREPARING';
}
const bootLoadsSettled=now=>loadsDone>=loadsStarted&&now-lastLoadAt>400;
// Perf log 19 Dec 2026 (iPhone, v2.53.0): GLBs landing one by one behind the loader each paid their own
// compile (183, 991, 350, 1835 ms frames). While the loader still covers the screen and loads are in flight,
// nothing is drawn; once they settle, one warm-up compiles everything and the loader fades out.
const bootHoldsRender=now=>bootLoaderWaiting&&!bootLoadsSettled(now)&&now-bootLoaderSince<BOOT_LOADER_MAX_MS;
const BOOT_LOADER_MAX_MS=10000; // never hold the player longer than 10 s
function checkBootLoader(now){
  const settled=bootLoadsSettled(now)&&raidAudioSettled&&!shaderWarmPending&&shaderWarmAt===0;
  if(!settled&&now-bootLoaderSince<BOOT_LOADER_MAX_MS)return;
  bootLoaderWaiting=false;
  const bl=document.getElementById('boot-loader');if(!bl)return;
  bl.classList.add('out');setTimeout(()=>bl.remove(),260);
}
const keys=new Set(),sticks=[],fireInputGate=createFireInputGate();let mouseDown=false;

// File integration is paused; no order fetch or result export runs.
/*
const orderResponse=await fetch('./order.json?v=2.55.1');
if(!orderResponse.ok)throw new Error('The raid order could not be loaded.');
const raidOrder=readOrder(await orderResponse.json());
let latestResult=null,resultURL=null;
*/
let resultPending=false;
let tutorialHeldRound=null,levelIntroTimer=null,levelIntroArmed=null,raidGateOpen=false,levelIntroEndsAt=0,levelIntroFinish=null;
// Depth Raid prototype (PR1): the zone timer/pips/beam stay hidden until the one-time BIT intro card
// (or, for a profile that already saw it, immediately) reveals them -- bit-introduces-systems-first.
let depthHudRevealed=false,depthIntroShownThisSession=false;
const TOTAL_NODES=totalNodes();

const $=s=>document.querySelector(s),viewport=$('#viewport');
const playerHealthSegments=createHealthSegments($('#player-health'),100,10);
// PR 0 raid run log (docs/run-log.md): local-only telemetry for Robert's external playtests, no
// network, no paid tools. runLog is (re)created once per raid in reset(); the counters below are
// plain closures so frameInner (hot) only ever calls plain functions, never builds literals itself.
const CORE_VERSION=$('#core-version')?.textContent?.trim()||'';
let runLog=null,raidStartClock=0,runShotsFired=0,runShotsHit=0,runLootValue=0;
// One More Raid Rate (docs/run-log.md, "Sessions"): how the next raid starts. Everything is voluntary
// except the FTUE's automatic retry after a failed raid, which sets this right before its reset().
// Ids come from crypto, never the seeded RNG, so gameplay and replays are untouched.
let nextRaidStart='voluntary';
const newRunId=()=>globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${(globalThis.crypto?.getRandomValues?.(new Uint32Array(2))??[performance.now()*1000,0]).join('-')}`;
function markRunSession(patch){if(runLog?.session)markRunLogSession(runLog.session.rid,patch,localStorage);}
// Automatic playtest logs (docs/playtest-log.md, ui/playtest-log.js): null unless an ingest URL is configured. It
// listens to the run log's own events. The raid counts as started on its first running frame, not in reset(),
// which may build it behind the Ready card. A watched replay is not a raid.
let playtestPending=false,playStats=createPlaytestStats();
function startPlaytestRaid(){
  playtestPending=false;const log=runLog,raid=round,startClock=raidStartClock,stats=playStats;
  globalThis.PR_PLAYTEST.raidStart({seed:raid.seed,mode:log.mode,start:log.session?.start},()=>{const ms=log.totals?.durationMs??gameClock()-startClock;
    return {durationMs:ms,kills:raid.enemiesDefeated,damageTaken:raid.telemetry.damageTaken,maxStallMs:longestIdleMs(log,ms),progressed:raid.nodesLit>0||raid.levelsCleared>0,
      perf:perfSummary(stats,{quality:QUALITY,autoDowngraded}),
      combat:combatSummary(stats,{aimMode,weapon:raid.weaponState?.id,hits:runShotsHit,dashes:raid.telemetry.dashes,medkits:raid.telemetry.medkitsUsed,healed:raid.telemetry.healed||0,health:raid.health,maxHealth:raid.maxHealth})};});
}
function endPlaytestRaid(cause){
  if(!globalThis.PR_PLAYTEST||replayer)return;if(playtestPending)startPlaytestRaid();
  globalThis.PR_PLAYTEST.raidEnd(['extract','complete'].includes(round.reason)?'extract':round.reason==='abandon'?'abort':'death',cause);
}
function noteShotFired(ms,kind){runShotsFired++;noteShot(playStats,kind,playerMoving,position,round.level.enemies);recordFirst(runLog,'first_shot',ms);}
function noteHitFeel(kind,ms){runShotsHit++;recordFirst(runLog,'first_hit',ms);if(kind!=='hit')recordFirst(runLog,'first_kill',ms);}
function noteLootCollected(item,ms){
  const def=globalThis.DATA?.items?.find(i=>i.id===item),value=def?.sellValue>0?def.sellValue:0;
  runLootValue+=value;recordLootCollected(runLog,item,rarityOf(item),value,ms);
}
// FTUE direct path (docs/ftue-design.md): launch is read early so the tutorial card can be skipped
// for ?ftue=1 from the very first synchronous render, not just via the start-requested race below.
// ftue is distinct from intro: intro is the long-standing guided-raid script (any player still on
// their pre-Fabricator first raid, old save or new); ftue=1 only ever comes from app.js's
// startFtueDirect(), so a returning save mid-onboarding keeps the pre-v2.22.2 raid behaviour exactly.
const launch=readLaunch(location.search);
// Co-op (docs/multiplayer-plan.md): the lobby page left a session for this ?coop=CODE. Everyone in the
// squad must build the same level, so the raid uses the fixed co-op launch instead of own progress.
// NET is null in single player; every co-op branch below is behind it.
const COOP_SESSION=raidSession(location.search);let NET=null;
if(COOP_SESSION)Object.assign(launch,readLaunch(`?raids=${COOP_CONTEXT.completedRaids}`),{returnUrl:launch.returnUrl,kit:{medkit:Math.min(RULES.kitMax.medkit,COOP_RULES.startMedkits)}});
// D3.1/D3.2: BIT is first met inside the bunker after this raid.
const bitAlong=bitAccompaniesRaid(launch)&&!COOP_SESSION;
const FTUE_KEY='pr_ftue_v1';
// FTUE metrics are local-only (no network) and only ever written for a profile app.js already
// marked as tracked; a returning/legacy save has no pr_ftue_v1 key, so these are silent no-ops for it.
function ftueMark(key){try{const raw=localStorage.getItem(FTUE_KEY);if(raw===null)return;const ftue=JSON.parse(raw);if(!ftue||typeof ftue!=='object')return;ftue.t=ftue.t||{};if(ftue.t[key]===undefined)ftue.t[key]=Date.now();ftue.step=key;localStorage.setItem(FTUE_KEY,JSON.stringify(ftue));}catch{}}
function ftueBumpAttempt(){try{const raw=localStorage.getItem(FTUE_KEY);if(raw===null)return;const ftue=JSON.parse(raw);if(!ftue||typeof ftue!=='object')return;ftue.attempts=(ftue.attempts||0)+1;localStorage.setItem(FTUE_KEY,JSON.stringify(ftue));}catch{}}
function fadeStickLabel(el){if(!el||el.hidden)return;el.style.transition='opacity .4s ease';el.style.opacity='0';setTimeout(()=>{el.hidden=true;},400);}
let tutorialStorage;try{tutorialStorage=sessionStorage;}catch{tutorialStorage=null;}
const earlyStart=document.documentElement.dataset.startRequested==='true'||launch.ftue||!!COOP_SESSION;
// The first-ever raid keeps MOVE/AIM stick labels on screen; captured before completeTutorial marks it seen.
const firstRaid=tutorialNeeded(tutorialStorage)||launch.ftue;
document.querySelectorAll('.stick-label').forEach(el=>{el.hidden=!firstRaid;});
let ftueMoveLabel=null,ftueAimLabel=null;
if(launch.ftue){
  ftueMoveLabel=document.querySelector('.stick-wrap:not(.aim-wrap) .stick-label');ftueAimLabel=document.querySelector('.aim-wrap .stick-label');
  if(ftueAimLabel)ftueAimLabel.textContent='AIM + RELEASE TO SHOOT';
}
if(earlyStart)completeTutorial(tutorialStorage);
// A replay never shows the session tutorial card: the recorded frames already hold the time it was up.
let tutorialOpen=!REPLAY?.rec&&!earlyStart&&tutorialNeeded(tutorialStorage);
$('#tutorial').hidden=!tutorialOpen;
let gameReady=false,queuedStart=null,ftueShotMarked=false,ftueKillMarked=false,ftueMoveMarked=false;
// Non-blocking FTUE move/shoot hints (PR 3, docs/ftue-design.md): active for the scripted FTUE raid
// and, separately, a fresh profile's first ordinary raid -- never again once a profile has completed
// one raid. hintState is created once (lazily, once the player's spawn position is known) and, like
// ftueMoveMarked above, is never reset across an in-place FTUE retry -- only a fresh page load starts over.
const ftueHintsActive=ftueHintsEligible(launch);
const hintTickIn={x:0,z:0,active:false,clockMs:0};
let hintState=null,keepShootingNoticed=false,hintMoveIntroShown=false,hintAimIntroShown=false;
function raidMs(){return gameClock()-raidStartClock;}
// BIT is intentionally silent during the scripted FTUE raid (met in the bunker only after extraction,
// see data/raid-ftue.js) -- only the plain on-screen captions run there. A fresh profile's first
// ordinary raid already met BIT, so it gets one dry line per step through the shared card API.
function maybeShowHintBitIntro(step){
  if(launch.ftue)return;
  if(step==='move'&&!hintMoveIntroShown){hintMoveIntroShown=true;window.PRBitCard?.show({id:'hint_move_intro',text:FTUE_HINT_MOVE_BIT_LINE,mood:'smile'});}
  else if(step==='aim'&&!hintAimIntroShown){hintAimIntroShown=true;window.PRBitCard?.show({id:'hint_aim_intro',text:FTUE_HINT_AIM_BIT_LINE,mood:'smile'});}
}
function handleFtueHintEvent(ev){
  const ms=raidMs();
  if(ev.type==='shown'){recordEvent(runLog,'hint_shown',{step:ev.step},ms);maybeShowHintBitIntro(ev.step);}
  else if(ev.type==='reshow')recordEvent(runLog,'hint_reshow',{step:ev.step},ms);
  else if(ev.type==='done')recordEvent(runLog,'hint_done',{step:ev.step,ms:ev.ms},ms);
  if(hintState&&ftueHintDone(hintState))markHintsDone(localStorage);
}
// Optional lighter nudge (task item 1): a plain non-blocking notice() toast, independent of the
// ghost-thumb overlay above (which has already faded for good by the time a player has fired 3 shots).
function maybeFtueKeepShootingNotice(){
  if(hintState&&!keepShootingNoticed&&ftueHintKeepShooting(hintState)){keepShootingNoticed=true;notice('KEEP SHOOTING',2400);}
}
function renderFtueHints(){
  const moveEl=$('#ftue-hint-move'),aimEl=$('#ftue-hint-aim'),deskEl=$('#ftue-hint-desktop');
  const moveOn=!!hintState&&hintState.step==='move'&&hintState.visible,aimOn=!!hintState&&hintState.step==='aim'&&hintState.visible;
  moveEl?.classList.toggle('show',moveOn);aimEl?.classList.toggle('show',aimOn);
  // One text at a time: the permanent MOVE / AIM label under the stick hides while its hint caption is up.
  moveEl?.closest('.stick-wrap')?.classList.toggle('hint-on',moveOn);aimEl?.closest('.stick-wrap')?.classList.toggle('hint-on',aimOn);
  if(deskEl){
    deskEl.classList.toggle('show',moveOn||aimOn);
    if(moveOn)deskEl.textContent='WASD / arrows to move';
    else if(aimOn)deskEl.textContent='Hold mouse or Space to aim, release to fire';
  }
}
// FTUE lesson popups (move, shoot, find the hostile, find BIT): one non-blocking card, top centre.
let ftuePopups=null,ftuePopupShots=0,ftuePopupShown='',ftueBitNode=null,ftueGuard=null;
function renderFtuePopup(){
  const el=$('#ftue-popup');if(!el)return;
  const view=popupView(ftuePopups),key=view?view.step:'';
  if(key===ftuePopupShown)return;ftuePopupShown=key;
  el.classList.toggle('show',!!view);el.setAttribute('aria-hidden',view?'false':'true');
  if(view){el.querySelector('use')?.setAttribute('href','ui-icons.svg#'+view.icon);
    el.querySelector('.ftue-popup-title').textContent=view.title;el.querySelector('.ftue-popup-body').textContent=view.body;}
}
// BIT wake cutscene: picking dormant BIT up pauses the raid behind the cold open's art, lines and
// voice; CONTINUE resumes. The base then skips its own cold open (raid result bitFound).
let bitWakeShown=false;const FTUE_BIT_WAKE_RADIUS=2.4;
function showBitWake(){
  const cfg=FTUE.bitWake,el=$('#bit-wake');if(!cfg||!el||bitWakeShown)return;bitWakeShown=true;
  const forRound=round;pausePick(forRound,raidWall());clearInput(true);
  el.querySelector('.bit-wake-backdrop').src=cfg.backdrop;el.querySelector('.bit-wake-bit').src=cfg.bit;
  const lines=el.querySelector('.bit-wake-lines');lines.replaceChildren();
  cfg.lines.forEach((text,i)=>{const p=document.createElement('p');p.textContent=text;p.style.animationDelay=(1.4+i*1.6)+'s';lines.append(p);});
  const go=el.querySelector('.bit-wake-go');go.textContent=cfg.button;go.style.animationDelay=(1.6+cfg.lines.length*1.6)+'s';
  el.hidden=false;
  setTimeout(()=>{void audio.voice(cfg.voice);},1200);
  go.onclick=()=>{el.hidden=true;audio.cancelVoice?.(cfg.voice);resumePick(forRound,raidWall());clearInput(true);};
}
const ftuePopupFacts={x:0,z:0,shots:0,guardDown:false,bitFound:false};
function tickFtuePopupState(){
  if(!ftuePopups)return;
  ftuePopupFacts.x=position.x;ftuePopupFacts.z=position.z;ftuePopupFacts.shots=ftuePopupShots;
  ftuePopupFacts.guardDown=!!ftueGuard&&ftueGuard.health<=0;ftuePopupFacts.bitFound=!!ftueBitNode?.active;
  // Reaching dormant BIT starts the wake cutscene at once (no hold): BIT only wakes inside it.
  if(ftueBitNode&&!ftueBitNode.active&&!bitWakeShown&&Math.hypot(position.x-ftueBitNode.x,position.z-ftueBitNode.z)<FTUE_BIT_WAKE_RADIUS){
    activateNode(round,ftueBitNode.id,gameClock());ftuePopupFacts.bitFound=true;showBitWake();}
  if(tickFtuePopups(ftuePopups,ftuePopupFacts,raidMs()))renderFtuePopup();
}
// Block gameplay during calibration, including keyboard input and joystick holds. The shared
// window capture listener runs first, so these same touches still unlock WebKit synchronously.
for(const type of ['pointerdown','touchstart','keydown'])window.addEventListener(type,event=>{
  if(gameReady)return;
  event.stopImmediatePropagation();
},{capture:true,passive:true});
// Its Start tap is also this document's audio unlock (iOS needs unlockSync inside the gesture), so no TAP TO START gate is added on top of it.
$('#tutorial-start').onclick=()=>{audio.unlockSync?.();void audio.unlock();const go=()=>{completeTutorial(tutorialStorage);tutorialOpen=false;$('#tutorial').hidden=true;clearInput();
  // The raid behind the card is already built and warmed, and held paused: start it instead of building the
  // same seed again (owner's perf log 16 Dec 2026: a 1.9 s second level build right after Start).
  if(tutorialHeldRound&&tutorialHeldRound===round&&!round.over){tutorialHeldRound=null;
    // A level card still to come keeps the pause; its own timer resumes the round.
    if(levelIntroArmed===null&&levelIntroTimer==null)resumePick(round,raidWall());showRaidStartNotices();}
  else{tutorialHeldRound=null;reset(new URLSearchParams(location.search).get('seed'));}};if(gameReady)go();else queuedStart=go;};
const stage=$('#game');let viewWidth=stage.clientWidth,viewHeight=stage.clientHeight;
let QUALITY=pickQuality({search:location.search,storage:localStorage,nav:navigator,screen});const QS=qualitySettings(QUALITY);document.documentElement.dataset.quality=QUALITY;
// ?q= is a developer/QA override for this session only: the auto-downgrade watchdog defers to it instead
// of fighting it (screenshots and layout-check force q=high and must stay there).
const qualityPinned=['low','medium','high'].includes(new URLSearchParams(location.search).get('q'));
const scene=new THREE.Scene();scene.background=new THREE.Color(PALETTE.bg);scene.fog=new THREE.Fog(PALETTE.fog,30,60);
const renderer=new THREE.WebGLRenderer({antialias:QS.antialias,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,QS.pixelRatio));renderer.shadowMap.enabled=QS.shadows;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
// v2.22.3 perf: checkShaderErrors makes three.js query compile/link status synchronously, which blocks the main
// thread until the driver has finished every shader (a visible hitch on phones). Keep it for ?debug only.
renderer.debug.checkShaderErrors=new URLSearchParams(location.search).has('debug');
$('#game').appendChild(renderer.domElement);
applyEnvironmentMap(renderer,location.search); // PBR fill for textured enemies, OP01 and BIT only (environment-look.js)
const camera=new THREE.OrthographicCamera(-RAID_CAMERA.halfHeight,RAID_CAMERA.halfHeight,RAID_CAMERA.halfHeight,-RAID_CAMERA.halfHeight,RAID_CAMERA.near,RAID_CAMERA.far);
const target=new THREE.Vector3(),cameraOffset=new THREE.Vector3(RAID_CAMERA.offset.x,RAID_CAMERA.offset.y,RAID_CAMERA.offset.z);
// v2.9.0 mood pass, v2.28.53 selective bloom: dust/grade/vignette stay High-only (weak-device Low/Medium
// defaults skip them entirely); bloom now also runs - cheaper, layer-isolated - on Medium (postfx.js
// BLOOM_TIERS). Prop density and context AA stay fixed for the session; moodOn/bloomTier
// are the live-togglable pieces, flipped from the Paused/Settings panel or by the auto-downgrade watchdog below.
function bloomTierFor(q){return q==='low'?'off':q==='medium'?'cheap':'full';}
let moodOn=QUALITY==='high',postFX=null,dust=null;
let autoDowngraded=false,fpsState=initialFpsMonitorState(),lastFrameAt=null,fpsGraceUntil=0;
const FPS_IDLE=initialFpsMonitorState(); // the watchdog's reset state, shared (fpsMonitorStep never mutates it)
function setGraphicsQuality(next){
  if(next===QUALITY)return;
  QUALITY=next;try{localStorage.setItem('nodeRaid.quality',next);}catch{}
  document.documentElement.dataset.quality=next;
  pixelFX.setQuality(next);
  world?.setVfxQuality(next);
  // v2.22.3 perf: pixel ratio and the shadow pass are the biggest per-frame GPU costs; apply them now instead of
  // only on next boot, so a Low switch (manual or the fps watchdog) actually makes the raid lighter.
  {const s=qualitySettings(next);renderer.setPixelRatio(Math.min(devicePixelRatio,s.pixelRatio));renderer.setSize(viewWidth,viewHeight);
    renderer.shadowMap.enabled=s.shadows;sun.castShadow=s.shadows;if(sun.shadow.mapSize.x!==s.shadowMap){sun.shadow.mapSize.set(s.shadowMap,s.shadowMap);sun.shadow.map?.dispose();sun.shadow.map=null;}}
  moodOn=next==='high';
  postFX?.dispose();
  postFX=next==='low'?null:createPostFX({renderer,scene,camera,width:viewWidth,height:viewHeight,area:AREA_SEL,bloomTier:bloomTierFor(next),gradeOn:moodOn});
  if(moodOn){dust=createDustField();scene.add(dust.points);}
  else if(dust){scene.remove(dust.points);dust.dispose();dust=null;}
  prewarmShaders();
  // A runtime Low downgrade must also replace the expensive vegetation instances.
  if(POLYFORK_ACTIVE&&round?.level?.archipelago)refreshArchipelagoDressing(round.level);
}
// v2.22.3 perf: compile every shader the level can need while it loads, instead of the first time an effect,
// pooled mesh or hidden object shows up mid-fight (each first-use compile is a 50-300 ms freeze on a phone).
// Hidden objects are made visible for the compile only; three.js compiles the visible set.
function prewarmShaders(){
  perfLog.note('shader prewarm','',performance.now());
  try{if(!world)return;}catch{return;} // may run before `world` is initialised during module start-up
  bakeEnvironmentNow();
  const hidden=[],extra=[new THREE.Mesh(bulletGeometry,bulletMaterial),new THREE.Mesh(bulletGeometry,enemyBulletMaterial)];
  scene.traverse(o=>{if(!o.visible&&!o.isLight){hidden.push(o);o.visible=true;}});for(const m of extra)scene.add(m);
  inShaderWarmUp=true;
  try{renderer.compile(scene,camera);}catch(e){console.warn('Shader prewarm skipped',e);}
  finally{inShaderWarmUp=false;for(const m of extra)scene.remove(m);for(const o of hidden)o.visible=false;}
  shaderWarmPending=true;
}
// Shader warm-up render (perf log 15 Dec 2026, iPhone: 9 hitches of 84-341 ms, each one new shader).
// renderer.compile() above only builds the on-screen variant. The real frame draws into the post-FX render
// target (no tone mapping, other colour space) and again through the bloom mask (its own fog-less
// materials), so those variants were compiled mid-raid, the first time each thing came into view.
// The warm-up renders one real frame with every object visible and unculled, right before the normal
// render of the same frame, which then draws over it, so nothing odd is ever shown. It runs after level
// builds and whenever new materials arrive (enemy GLBs, the deferred PBR environment bake).
// Debounced: several enemy GLBs land within moments of each other; warm them in one render, not one each.
addEventListener('pr:materials-changed',()=>{shaderWarmAt=performance.now()+250;});
function warmRender(){
  bakeEnvironmentNow(); // PBR materials get their env map before they compile, not after (environment-look.js)
  const shown=[],unculled=[],extra=[new THREE.Mesh(bulletGeometry,bulletMaterial),new THREE.Mesh(bulletGeometry,enemyBulletMaterial)];
  const started=performance.now(),programsBefore=renderer.info.programs?.length??0;
  // Lights keep their state: the light count is part of every shader's key, so switching a hidden light on
  // here would warm the wrong variants.
  scene.traverse(o=>{if(!o.visible&&!o.isLight){o.visible=true;shown.push(o);}if(o.frustumCulled){o.frustumCulled=false;unculled.push(o);}});
  for(const m of extra){m.frustumCulled=false;scene.add(m);}
  inShaderWarmUp=true;
  try{if(postFX)postFX.render();else renderer.render(scene,camera);}
  catch(e){console.warn('Shader warm-up skipped',e);}
  finally{
    inShaderWarmUp=false;
    for(const m of extra)scene.remove(m);for(const o of shown)o.visible=false;for(const o of unculled)o.frustumCulled=true;
    fpsGraceUntil=performance.now()+3000;
    // The game clock skips the warm-up: a multi-second frame must not run out timed things (FTUE hints,
    // cards, cooldowns) or hand the simulation a time jump. Co-op runs on the server's clock.
    {const spent=Math.round(performance.now()-started);if(round&&round.pauseAt==null&&!NET&&spent>0)round.pausedMs=(round.pausedMs??0)+spent;}
    // A warm-up while the level card is up (enemy GLBs landing) must not eat the card's time.
    if(levelIntroTimer!=null){const spent=performance.now()-started;clearTimeout(levelIntroTimer);levelIntroEndsAt+=spent;
      levelIntroTimer=setTimeout(levelIntroFinish,Math.max(0,levelIntroEndsAt-performance.now()));}
    perfLog.note('shader warm-up',`+${(renderer.info.programs?.length??0)-programsBefore} shaders in ${Math.round(performance.now()-started)} ms`,performance.now());
  }
}
const hemi=new THREE.HemisphereLight('#a9d4e6','#0d1a20',1.7);scene.add(hemi);
const sun=new THREE.DirectionalLight('#dff3ff',2.3);sun.castShadow=QS.shadows;sun.shadow.mapSize.set(QS.shadowMap,QS.shadowMap);
Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:50});sun.shadow.normalBias=.045;scene.add(sun,sun.target);
// Area: ?area=town|bunker (remembered in localStorage 'nr_area'); bunker is the default.
// ?mode=infiltrate always plays the bunker floor for this raid and does not write nr_area
// (a returning player who last played Archipelago must not have that choice overwritten).
const AREA_PARAM=new URLSearchParams(location.search).get('area');
const _infilQuery=decodeSearch(location.search);
const _infilArea=resolveInfiltrateArea({mode:_infilQuery.get('mode'),areaParam:AREA_PARAM,storedArea:(()=>{try{return localStorage.getItem('nr_area');}catch{return null;}})(),ftue:launch.ftue,intro:launch.intro});
let AREA_SEL=COOP_SESSION?(COOP_SESSION.area==='archipelago'?'archipelago':'bunker'):_infilArea.area;
if(_infilArea.persistArea){try{localStorage.setItem('nr_area',AREA_PARAM);}catch{}}
let TOWN=null,PINE=null;
const DEBUG=new URLSearchParams(location.search).has('debug');
// Magazine A/B for playtests: ?mag=6 sticks on this device until ?mag=0. Solo raids only.
const MAG_OVERRIDE=(()=>{try{const q=new URLSearchParams(location.search).get('mag');if(q!=null){if(+q>0)localStorage.setItem('pr.playtest.mag',q);else localStorage.removeItem('pr.playtest.mag');}return +(localStorage.getItem('pr.playtest.mag')||0);}catch{return 0;}})();
const raidProfiler=createRaidProfiler();
// Seed label is a dev-only overlay: needs ?debug=1&seed-label=1, never plain ?debug=1.
const SEED_LABEL=DEBUG&&new URLSearchParams(location.search).get('seed-label')==='1';
// FTUE debug overlay (?debug=1): local-only read of pr_ftue_v1, no network. A no-op panel when the
// profile isn't tracked (returning/legacy save, or metrics cleared).
if(DEBUG){
  const ftueDebugEl=document.createElement('div');ftueDebugEl.id='ftue-debug';
  Object.assign(ftueDebugEl.style,{position:'fixed',left:'6px',bottom:'6px',zIndex:'99999',background:'#000c',color:'#9fe',font:'10px/1.4 monospace',padding:'6px 8px',borderRadius:'4px',pointerEvents:'none',whiteSpace:'pre'});
  document.body.append(ftueDebugEl);
  setInterval(()=>{
    let raw;try{raw=localStorage.getItem(FTUE_KEY);}catch{raw=null;}
    if(raw===null){ftueDebugEl.textContent='FTUE: (no tracked profile)';return;}
    let ftue;try{ftue=JSON.parse(raw);}catch{return;}
    const t=ftue.t||{},base=t.play;
    const fmt=k=>t[k]===undefined?'-':(base?((t[k]-base)/1000).toFixed(1)+'s':'-');
    ftueDebugEl.textContent=`FTUE step:${ftue.step||'-'} attempts:${ftue.attempts||0}\nplay:${fmt('play')} raidStart:${fmt('raidStart')} firstShot:${fmt('firstShot')} firstKill:${fmt('firstKill')} firstExtract:${fmt('firstExtract')}`;
  },500);
}
// PR 0 run log debug hook (docs/run-log.md), ?debug=1 only: read or wipe the stored playtest raids
// from the console without needing the result-screen COPY RUN LOG button.
if(DEBUG)window.PR_RUNLOG={get:()=>loadRunLogs(globalThis.localStorage),clear:()=>clearRunLogs(globalThis.localStorage)};
function extractToastLane(){
  const move=document.getElementById('move-stick'),aim=document.getElementById('aim-stick'),gap=8;
  if(move&&aim){const mr=move.getBoundingClientRect(),al=aim.getBoundingClientRect();if(mr.width>2&&al.width>2&&al.left>mr.right)return Math.max(80,Math.floor(al.left-mr.right-gap*2));}
  const root=getComputedStyle(document.documentElement);
  const sl=parseFloat(root.getPropertyValue('--sl'))||0,sr=parseFloat(root.getPropertyValue('--sr'))||0;
  return Math.max(80,Math.floor(innerWidth-sl-sr-280));
}
function fitExtractToast(el){
  if(!el)return;
  el.style.maxWidth=extractToastLane()+'px';
  el.classList.add('one-line');
  if(el.scrollWidth>el.clientWidth)el.classList.remove('one-line');
}
function layoutBottomNotices(){
  const toast=document.getElementById('extract-toast');
  if(toast&&toast.isConnected&&!toast.hidden)fitExtractToast(toast);
  const list=[...document.querySelectorAll('.area-notice')].filter(el=>el.isConnected&&!el.hidden&&(el.id==='extract-toast'||el.classList.contains('room-clear')));
  list.sort((a,b)=>(a.id==='extract-toast'?0:1)-(b.id==='extract-toast'?0:1));
  const sb=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sb'))||0;
  let y=18+sb;
  for(const el of list){el.style.top='auto';el.style.bottom=`${y}px`;el.style.left='50%';el.style.transform='translateX(-50%)';y+=el.getBoundingClientRect().height+6;}
}
function areaNotice(text,ms=6000){setTimeout(()=>{const n=document.createElement('div');n.className=text==='ROOM CLEAR'?'area-notice room-clear':'area-notice';n.setAttribute('role','status');n.textContent=text;document.body.append(n);layoutBottomNotices();setTimeout(()=>{n.remove();layoutBottomNotices();},ms);},0);}
// Combat feel opt-out (docs/design-combat-feel-oct28.md §2.1.3/§2.2a point 6): one flag for camera shake + haptics.
const FX_KEY='nodspel.reducedFx';
const fxToggle=document.createElement('button');fxToggle.type='button';fxToggle.className='combat-fx-toggle';
function renderFxToggle(){fxToggle.textContent=`Shake / haptics: ${fxEnabled()?'on':'off'}`;fxToggle.setAttribute('aria-pressed',String(fxEnabled()));}
fxToggle.onclick=()=>{try{localStorage.setItem(FX_KEY,fxEnabled()?'0':'1');}catch{}shakes.length=0;haptics.stop();renderFxToggle();};
$('#inventory .pop-card').append(fxToggle);renderFxToggle();
function fxEnabled(){try{return localStorage.getItem(FX_KEY)!=='0';}catch{return true;}}
const haptics=createHaptics();
function hapticPulse(ms){if(fxEnabled())haptics.pulse(ms);}
let shakes=[];const shakeScratch={x:0,z:0};
// Always stamped with the frame clock that shakeOffset() reads. Callers pass no time: a gameClock() (epoch) stamp lies far
// in the frame clock's future, which threw the camera out of the world and left the raid black (2.52.0 to 2.54.1).
function addShake(distance,ms){if(fxEnabled()&&distance>0)shakes.push({at:lastFrameAt??0,distance,ms});}
function shakeOffset(now){
  if(!fxEnabled()){shakes.length=0;return null;}
  // v2.22.4 hot path: compact expired shakes in place and return a reused offset (callers read it immediately).
  // Game feel pass (Dec 2026): quadratic falloff (sharp punch, soft tail) and summed sines at unrelated
  // rates instead of a per-frame random offset, which read as static buzz.
  let mag=0,n=0;for(let i=0;i<shakes.length;i++){const s=shakes[i];if(now-s.at<s.ms){shakes[n++]=s;const k=1-(now-s.at)/s.ms;mag+=s.distance*k*k;}}shakes.length=n;
  if(!(mag>0))return null;const t=now*.001;shakeScratch.x=mag*(Math.sin(t*61)*.7+Math.sin(t*97+1.3)*.3);shakeScratch.z=mag*(Math.sin(t*73+2.1)*.7+Math.sin(t*113)*.3);return shakeScratch;
}
if(AREA_SEL==='town'){try{TOWN=await loadTownAssets(new URL('../assets/env/town/',import.meta.url));
    if(townLoad.failed.length){try{localStorage.setItem('nr_town_load',JSON.stringify({v:'2.0.0',at:gameClock(),...townLoad}));}catch{}if(DEBUG)areaNotice(`Town: stand-ins for ${townLoad.failed.map(f=>f.key).join(', ')} · ${townLoad.failed[0].error}`,12000);}}
  catch(e){console.warn('[town] assets failed, falling back to bunker',e);AREA_SEL='bunker';try{localStorage.setItem('nr_town_load',JSON.stringify({v:'2.0.0',at:gameClock(),fatal:String(e?.message??e),...townLoad}));}catch{}
    areaNotice(DEBUG?`Town failed: ${String(e?.message??e).slice(0,160)}`:'Town failed to load – playing Bunker',DEBUG?15000:6000);}}
let BUNKER=null;
if(AREA_SEL==='bunker'){try{BUNKER=await loadBunkerAssets(new URL('../assets/env/bunker/',import.meta.url));}catch(e){console.warn('[bunker] kit failed, procedural fallback',e);BUNKER=null;}}
if(AREA_SEL==='archipelago'){try{PINE=(await loadKit(new URL('../assets/env/town/',import.meta.url),[{key:'pine_tree',url:'pine_tree.glb?v=2.55.1',dims:[1.4,3,1.4]}],{report:{failed:[],retried:0,ms:0}})).pine_tree;if(PINE?.[0]?.standIn)PINE=null;}catch(e){PINE=null;}}
setLevelMode(_infilArea.infiltrate||_infilArea.deadAir?null:new URLSearchParams(location.search).get('levels'));
// PRB-17 (2.30.1): leaf-card Scots pines are the default Archipelago trees. Only Archipelago downloads the module; ?trees=painted keeps the painted trees, ?trees=test|lineup the blob test.
let CARD_TREES=null;
if(AREA_SEL==='archipelago'&&!['painted','test','lineup'].includes(new URLSearchParams(location.search).get('trees'))){try{CARD_TREES=await import('./archipelago-card-trees.mjs?v=2.55.1');}catch(e){console.warn('[trees] card pines failed, painted trees',e);}}
setArea(AREA_SEL);document.documentElement.dataset.area=AREA_SEL;setHard(new URLSearchParams(location.search).get('hard')==='1');if(isHard())document.documentElement.dataset.hard='1';
// Depth Raid (PRB-9 default mode, 28 Nov 2026): the default for a normal (non-FTUE, non-intro,
// non-big-level) Bunker raid. ?depth=0 forces the legacy Node Raid through for old debug links/
// tests; ?depth=1 still forces Depth Raid on elsewhere (never during FTUE/intro). See
// nodspel/depth-raid.js depthModeEnabled().
// PRB-14: ?mode=infiltrate -- one fixed stealth floor (bunker only, never FTUE/intro/BIG MAP). Rides on the
// Depth Raid flow (walk-in extract, result screen) with a single area.
const INFILTRATE=!COOP_SESSION&&_infilArea.infiltrate&&!isBigLevelMode();
// DEAD AIR (?mode=deadair): the authored vertical-slice raid (nodspel/dead-air-level.js). Solo only, never co-op.
const DEAD_AIR=!COOP_SESSION&&!!_infilArea.deadAir&&!isBigLevelMode();
const DEPTH_MODE=!!COOP_SESSION||INFILTRATE||DEAD_AIR||depthModeEnabled({area:AREA_SEL,ftue:launch.ftue,intro:launch.intro,big:isBigLevelMode(),depthParam:new URLSearchParams(location.search).get('depth')});
if(DEPTH_MODE){document.documentElement.dataset.depth='1';const eye=document.querySelector('#tutorial .eyebrow');if(eye)eye.textContent=INFILTRATE?'INFILTRATE':DEAD_AIR?'DEAD AIR':'DEPTH RAID';const mv=document.querySelector('#raid-settings .menu-ver');if(mv?.firstChild?.nodeType===3)mv.firstChild.textContent=INFILTRATE?'Infiltrate ':DEAD_AIR?'Dead Air ':'Depth Raid ';}
if(INFILTRATE)document.documentElement.dataset.infiltrate='1';
if(DEAD_AIR)document.documentElement.dataset.deadair='1';
// ?level=N picks the INFILTRATE floor (1 = K-4, 2 = Pressure Vessel, ...); unknown numbers fall back to 1.
const INFIL_LEVEL=INFILTRATE?infilLevelFromSearch(location.search,hasInfilLevel):1;
// ?style=combat|active (levels 2+; level 1 is always the passive baseline): combat = every door open, no cones/cameras/lasers/alarm lock, normal ammo
const INFIL_STYLE=INFILTRATE?infilStyleFromSearch(location.search,INFIL_LEVEL):'active';
let infilFx=null;
const INFIL_HACK_TEXT=Object.freeze(Array.from({length:11},(_,i)=>`HACKING ${i*10}% · LOUD`));
const INFIL_OPTIC_PARTS=Object.freeze(['optic','sensor_face']);
const infilFxOpts={solids:null,takedown:null};
if(AREA_SEL==='town'){scene.background.set('#4b6176');scene.fog.color.set('#4b6176');scene.fog.near=32;scene.fog.far=64;
  // Readable late-summer dusk. Lift the sky and fill so the red/yellow houses stay distinct from the bunker palette.
  const lowQ=QUALITY==='low';hemi.color.set('#b9d3df');hemi.groundColor.set('#344236');hemi.intensity=lowQ?1.65:1.35;sun.color.set('#ecd2a6');sun.intensity=lowQ?1.35:1.2;renderer.toneMappingExposure=lowQ?1.35:1.3;}
// Archipelago: cool dusk over open water, longer view distance (more open area)
const ARCH_VISUAL_V2=AREA_SEL==='archipelago'&&new URLSearchParams(location.search).get('archVisual')==='v2';
const PAINTED_ARCH=AREA_SEL==='archipelago'&&new URLSearchParams(location.search).get('archLook')!=='old'; // archipelago art direction (Dec 2026)
if(AREA_SEL==='archipelago'){
  const pink=ARCH_VISUAL_V2;
  scene.background.set(pink?'#706b84':'#3d5a6c');
  scene.fog.color.set(pink?'#706b84':'#3d5a6c');
  scene.fog.near=34;scene.fog.far=pink?87:72;
  hemi.color.set(pink?'#cbd0e2':'#cfe3ef');
  hemi.groundColor.set(pink?'#536153':'#1d3340');
  hemi.intensity=pink?1.65:QUALITY==='low'?1.4:1.1;
  sun.color.set(pink?'#efd0c2':'#ffe2c0');
  sun.intensity=pink?.85:1.2;
  // Stronger warm side light + cooler ambient separation, matching the approved summer-night target.
  // V2-only: avoid the previous even, grey-violet wash over terrain and granite.
  if(pink){hemi.color.set('#c8cddd');hemi.groundColor.set('#344940');hemi.intensity=1.8;
    sun.color.set('#f6c9b5');sun.intensity=1.35;renderer.toneMappingExposure=1.18;sun.shadow.radius=2.5;}
}
// v2.10.0 mood pass: cheap cold-grade equivalent for areas/tiers that don't get the colour-grade shader pass
// (Low never does; High's own ambient is nudged a touch too so the look doesn't jump when auto-downgrading).
// Keeps the sun warm (lamps/sunset accents still pop) and cools only the ambient fill + background/fog.
// Toned down from the v2.9.0 pass (.26/.1), which stacked with fog + the postFX grade into an overly washed look.
{
  const cool=new THREE.Color('#9fb6cc'),amount=QUALITY==='low'?.15:.06;
  hemi.color.lerp(cool,amount);hemi.groundColor.lerp(cool,amount*.7);
  scene.background.lerp(cool,amount*.5);scene.fog.color.lerp(cool,amount*.5);
}

if(AREA_SEL==='bunker')applyEnvironmentLight(bunkerSurfaces()?'bunkerPainted':AREA_SEL,{hemi,sun,renderer});

// Needs AREA_SEL (per-world grade preset) and the per-area scene/fog/light setup above to already be
// applied, so it's created here rather than at QUALITY's first read.
postFX=QUALITY==='low'?null:createPostFX({renderer,scene,camera,width:viewWidth,height:viewHeight,area:AREA_SEL,bloomTier:bloomTierFor(QUALITY),gradeOn:moodOn});
dust=moodOn?createDustField():null;if(dust)scene.add(dust.points);

const cube=new THREE.BoxGeometry(1,1,1),materials={};
function box(x,y,z,w,h,d,color,parent){
  const m=new THREE.Mesh(cube,materials[color] ||= new THREE.MeshStandardMaterial({color,roughness:.82,metalness:.12}));
  m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
const player=new THREE.Group();scene.add(player);
const robot=new THREE.Group();player.add(robot);
const robotBody=box(0,.5,0,.62,.7,.62,'#bac4c7',robot),robotHead=box(0,.98,0,.48,.29,.46,'#e0e7e5',robot);
const robotVisor=box(0,.97,.24,.32,.075,.025,'#2c4a54',robot);const robotGun=box(0,.65,.58,.16,.16,.67,'#242d34',robot);
const robotAntenna=box(0,.67,.88,.18,.18,.12,'#75cfcc',robot),robotLegL=box(-.23,.14,0,.19,.26,.42,'#27343d',robot),robotLegR=box(.23,.14,0,.19,.26,.42,'#27343d',robot);
// Procedural run/aim/dash/hit/death presentation for the box rig (M38 perceived-animation parity); see robot-operator.js.
const robotPresence=createRobotPresence({root:robot,body:robotBody,head:robotHead,visor:robotVisor,gun:robotGun,antenna:robotAntenna,legL:robotLegL,legR:robotLegR});
let op01LodFrame=0;
let human=null;const requestedSkin=selectSkin(location.search);
if(requestedSkin!=='robot'){
  try{
    human=requestedSkin==='op01'
      ?await loadOP01GameplayOperator({quality:QUALITY,dashDuration:RULES.dash.durationSeconds})
      :await loadHumanOperator({characterId:requestedSkin,dashDuration:RULES.dash.durationSeconds});
  }catch(error){
    console.warn('[operator] '+requestedSkin+' failed to load:',error);
    // A missing OP01 asset must not prevent a raid. Try the previous
    // hooded operator before falling back to the procedural robot.
    if(requestedSkin==='op01'){
      try{human=await loadHumanOperator({characterId:'operator',dashDuration:RULES.dash.durationSeconds});}
      catch(fallbackError){console.warn('[operator] Legacy fallback unavailable:',fallbackError);}
    }
  }
  if(human){player.add(human.root);robot.visible=false;}
}
const activeSkin=human?human.character.id:'robot';document.documentElement.dataset.skin=activeSkin;
const op01Facing=activeSkin==='op01'?createOP01FacingLatch():null;
// Visual-only OP01 presentation experiment. Default art is unchanged.
// ?operatorScale=135 and ?operatorRim=0.24 select independent presets;
// ?operatorScaleTest=1 (or ?operatorRimTest=1) shows both live controls.
// No save writes, physics, hitboxes, camera or gameplay changes.
if(activeSkin==='op01'){
  const params=new URLSearchParams(location.search);
  human.setVisualScalePercent(Number(params.get('operatorScale')??120)); // Robert, 10 Dec 2026: 120 % default, OP01 read too small
  human.setRimStrength(Number(params.get('operatorRim')??.32));
  if(params.get('operatorScaleTest')==='1'||params.get('operatorRimTest')==='1'){
    const panel=document.createElement('div');
    panel.id='operator-scale-test';
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','Operator visual test settings');
    Object.assign(panel.style,{
      position:'fixed',top:'max(10px, env(safe-area-inset-top))',
      left:'50%',transform:'translateX(-50%)',zIndex:'99997',
      display:'flex',flexDirection:'column',alignItems:'stretch',gap:'5px',
      padding:'6px 8px',background:'rgba(10,20,27,.92)',
      border:'1px solid #6a8a94',borderRadius:'9px',
      color:'#e7f2f3',font:'11px system-ui',
      pointerEvents:'auto',boxShadow:'0 3px 12px #0008'
    });
    const addRow=(label,values,current,apply,format)=>{
      const row=document.createElement('div');
      Object.assign(row.style,{display:'flex',alignItems:'center',gap:'5px'});
      const caption=document.createElement('span');
      caption.textContent=label;
      Object.assign(caption.style,{minWidth:'36px',fontWeight:'600',letterSpacing:'.04em'});
      row.append(caption);
      const refreshers=[];
      for(const value of values){
        const button=document.createElement('button');
        button.type='button';
        button.textContent=format(value);
        button.style.cssText='font:inherit;min-height:27px;padding:5px 7px;border-radius:5px;border:1px solid #719198;cursor:pointer;touch-action:manipulation';
        const refresh=()=>{
          const selected=current()===value;
          button.style.background=selected?'#75cfcc':'#253b43';
          button.style.color=selected?'#07151c':'#e7f2f3';
          button.setAttribute('aria-pressed',String(selected));
        };
        button.onclick=()=>{if(apply(value))refreshers.forEach(fn=>fn());};
        refreshers.push(refresh);
        row.append(button);
      }
      panel.append(row);
      refreshers.forEach(fn=>fn());
    };
    addRow('SIZE',[100,120,135,150],
      ()=>human.root.userData.operatorScalePercent,
      value=>human.setVisualScalePercent(value),value=>value+'%');
    addRow('RIM',[.16,.24,.32],
      ()=>human.root.userData.op01RimStrength,
      value=>human.setRimStrength(value),value=>value.toFixed(2));
    document.body.append(panel);
  }
}

// Explicit test-only inspection: never change gameplay, collision, input or
// saved state, and never expose the rig during ordinary player sessions.
if(activeSkin==='op01'&&new URLSearchParams(location.search).get('op01QA')==='1'){
  Object.defineProperty(window,'__OP01_QA',{configurable:true,
    value:Object.freeze({snapshot:()=>{
      const anchor=human.healthAnchor(new THREE.Vector3()).project(camera);
      const vp=viewport.getBoundingClientRect(),bar=$('#player-health').getBoundingClientRect();
      const anchorX=(anchor.x*.5+.5)*viewWidth,anchorY=(-anchor.y*.5+.5)*viewHeight;
      const barX=bar.left+bar.width*.5-vp.left,barY=bar.bottom-vp.top;
      return {
        ...human.poseDiagnostics(),skin:activeSkin,position:player.position.toArray(),
        rotation:player.rotation.y,faceLocked:op01Facing.locked,
        faceSteering:op01Facing.steering,
        movementYaw:Math.atan2(walkDirection.x,walkDirection.z),
        healthAnchorPx:[anchorX,anchorY],healthBarPx:[barX,barY],
        healthAnchorErrorPx:Math.hypot(anchorX-barX,anchorY-barY)
      };
    }})});
}
const playerOverheadY=overheadAnchorY(human?.character??CHARACTERS.robot);
const gun=human?human.weapon:robotGun;
const robotMuzzle=createRobotSocket(robotGun,CHARACTERS.robot);
const muzzle=human?human.muzzle:robotMuzzle;
// Player-only fog exemption; environment materials stay unchanged.
robot.traverse(n=>{if(n.isMesh)for(const mat of Array.isArray(n.material)?n.material:[n.material])mat.fog=false;});
const cssTokens=getComputedStyle(document.documentElement);
const OCCLUDED_TINT=cssTokens.getPropertyValue('--ad-cyan').trim(); // read once: asking the live style object every check forces a style pass
const operatorFX=createOperatorFX(scene,{sparkColor:cssTokens.getPropertyValue('--ad-loot').trim(),dustColor:cssTokens.getPropertyValue('--ad-bone').trim(),tracerColor:cssTokens.getPropertyValue('--ad-cyan').trim()});
const pixelFX=createPixelFX(scene,{quality:QUALITY});
const pixelDemo=new URLSearchParams(location.search).get('debug')==='1'&&new URLSearchParams(location.search).get('fxdemo')==='1';
const pixelFeedback=createPixelFeedback(pixelFX,haptics,{reducedFx:fxEnabled,demo:pixelDemo});
// A faint silhouette remains readable through foreground cover. Geometry and collisions stay unchanged.
const playerOutline=new THREE.Group(),outlineMaterial=new THREE.LineBasicMaterial({color:'#75cfcc',transparent:true,opacity:.7,depthTest:false,depthWrite:false,toneMapped:false});
for(const part of [...robot.children])if(part.isMesh){
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry),outlineMaterial);
  edge.position.copy(part.position);edge.rotation.copy(part.rotation);edge.scale.copy(part.scale);edge.renderOrder=7;playerOutline.add(edge);
}
player.add(playerOutline);
const visibilityRay=new THREE.Raycaster(),visibilityPoint=new THREE.Vector3();let visibilityCheckAt=0;
playerOutline.visible=false;
const playerRing=new THREE.Mesh(new THREE.RingGeometry(.48,.53,48),new THREE.MeshBasicMaterial({color:'#b4d8d0',transparent:true,opacity:.55,side:THREE.DoubleSide}));
playerRing.rotation.x=-Math.PI/2;scene.add(playerRing);
const bitModel=new THREE.Group();scene.add(bitModel);bitModel.rotation.y=Math.PI/4;bitModel.visible=bitAlong;
box(0,.7,0,.78,.62,.48,'#0d1a20',bitModel);box(0,.4,0,.42,.12,.32,'#596771',bitModel);
const bitScreen=new THREE.Mesh(cube,new THREE.MeshBasicMaterial({color:'#75cfcc'}));bitScreen.scale.set(.62,.44,.02);bitScreen.position.set(0,.72,.25);bitModel.add(bitScreen);
// M40: calm/bright are the same two hues already used for the heal-screen cue; expression brightness
// only lerps/dims between them, it never introduces a new colour or glow strip.
const bitCalmColor=new THREE.Color('#75cfcc'),bitBrightColor=new THREE.Color('#3FE0D0'),bitScreenColor=new THREE.Color();
const bitEyeL=box(-.14,.76,.268,.047,.09,.02,'#0d1a20',bitModel),bitEyeR=box(.14,.76,.268,.047,.09,.02,'#0d1a20',bitModel);
// M42: the mouth's position buffer is written in place every frame from bitExpressionFace's mouth kind
// (nodspel/bit-expression.js) -- no per-frame Vector3/array allocation. x/z are fixed; only y moves.
const bitMouthPositions=new Float32Array(17*3);
for(let i=0;i<=16;i++){const t=i/16;bitMouthPositions[i*3]=-.14+.28*t;bitMouthPositions[i*3+1]=.65-.065*Math.sin(t*Math.PI);bitMouthPositions[i*3+2]=.278;}
const bitMouthGeometry=new THREE.BufferGeometry();bitMouthGeometry.setAttribute('position',new THREE.BufferAttribute(bitMouthPositions,3));
const bitMouthLine=new THREE.Line(bitMouthGeometry,new THREE.LineBasicMaterial({color:'#0d1a20'}));bitModel.add(bitMouthLine);
const bitAntenna=new THREE.Group();bitAntenna.position.set(0,1.02,0);bitModel.add(bitAntenna);
const bitAntennaStick=box(0,.08,0,.035,.18,.035,'#596771',bitAntenna);
// BIT lamp: the one gameplay-cue bloom target on BIT itself (postfx.js BLOOM_LAYER).
const bitLamp=tagBloom(box(0,.18,0,.09,.09,.09,'#75cfcc',bitAntenna),{unlit:true});
// v2.28.68: the textured BIT (bit-model.js) replaces the boxes once its GLB loads; the boxes stay as the
// fallback. Its CRT glass shows the face as an emissive canvas texture; the cue lamp moves to its antenna tip.
let bitGLB=null;
attachBitModel(bitModel,{procedural:[...bitModel.children.filter(c=>c!==bitAntenna),bitAntennaStick]}).then(handle=>{
  bitGLB=handle;
  if(handle.antenna){
    bitModel.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(handle.antenna),center=bounds.getCenter(new THREE.Vector3());
    const top=bitModel.worldToLocal(new THREE.Vector3(center.x,bounds.max.y,center.z)); // bitModel only yaws, so y is kept
    bitAntenna.position.set(top.x,top.y-.15,top.z);bitLamp.scale.setScalar(.06);
  }
}).catch(e=>console.warn('BIT model skipped',e)); // presentation only: the procedural BIT keeps working
const healBeamGeometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
const healBeam=new THREE.Line(healBeamGeometry,new THREE.LineBasicMaterial({color:'#3FE0D0',transparent:true,opacity:.65,depthTest:false}));healBeam.visible=false;healBeam.frustumCulled=false;healBeam.renderOrder=4;scene.add(healBeam);
const healHalo=new THREE.Mesh(new THREE.RingGeometry(.55,.64,48),new THREE.MeshBasicMaterial({color:'#3FE0D0',transparent:true,opacity:.6,side:THREE.DoubleSide,depthWrite:false}));healHalo.rotation.x=-Math.PI/2;healHalo.visible=false;scene.add(healHalo);
const healCrosses=Array.from({length:6},(_,i)=>{
  const group=new THREE.Group(),material=new THREE.MeshBasicMaterial({color:'#3FE0D0',transparent:true,depthTest:false,depthWrite:false});
  for(const [w,h] of [[.25,.055],[.055,.25]]){const m=new THREE.Mesh(cube,material);m.scale.set(w,h,.025);m.renderOrder=6;group.add(m);}
  group.visible=false;scene.add(group);return {group,material,phase:i/6};
});
const coneGeometry=new THREE.BufferGeometry(),coneVertices=new Float32Array(4096*9);
coneGeometry.setAttribute('position',new THREE.BufferAttribute(coneVertices,3));coneGeometry.setDrawRange(0,0);
const aimCone=new THREE.Mesh(coneGeometry,new THREE.MeshBasicMaterial({color:'#75cfcc',transparent:true,opacity:.24,side:THREE.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false}));aimCone.renderOrder=3;aimCone.frustumCulled=false;aimCone.visible=false;scene.add(aimCone);
const rangeRing=new THREE.Mesh(new THREE.RingGeometry(RULES.weapon.range-.04,RULES.weapon.range,96),new THREE.MeshBasicMaterial({color:'#75cfcc',transparent:true,opacity:.35,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
rangeRing.renderOrder=2;rangeRing.rotation.x=-Math.PI/2;rangeRing.visible=false;scene.add(rangeRing);
const lockMarker=new THREE.Mesh(new THREE.RingGeometry(.64,.73,32),new THREE.MeshBasicMaterial({color:'#3FE0D0',transparent:true,opacity:.9,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));lockMarker.rotation.x=-Math.PI/2;lockMarker.renderOrder=4;lockMarker.visible=false;scene.add(lockMarker);
const bulletGeometry=new THREE.BoxGeometry(RULES.weapon.shotRadius*2,.12,.38),bulletMaterial=new THREE.MeshBasicMaterial({color:'#75cfcc'});
// Muzzle flash (docs/design-combat-feel-oct28.md §2.1.5): a 50 ms bright flash at the muzzle on every shot.
const muzzleFlash=new THREE.Mesh(new THREE.PlaneGeometry(.5,.5),new THREE.MeshBasicMaterial({color:getComputedStyle(document.documentElement).getPropertyValue('--ad-bone').trim(),transparent:true,opacity:0,depthWrite:false,depthTest:false,toneMapped:false,side:THREE.DoubleSide}));
muzzleFlash.rotation.x=-Math.PI/2;muzzleFlash.renderOrder=5;muzzleFlash.visible=false;scene.add(muzzleFlash);let muzzleFlashAt=-Infinity;
const aimLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineBasicMaterial({color:getComputedStyle(document.documentElement).getPropertyValue('--ad-cyan').trim(),depthTest:false}));aimLine.visible=false;scene.add(aimLine);
const bullets=[],movement={x:0,y:0},shooting={x:0,y:0};
const enemyBulletMaterial=new THREE.MeshBasicMaterial({color:'#E4705F'}),enemyMeshes=new Map();
setScouted(launch.scouted);
if(launch.quest?.type==='extract'&&launch.quest.prog<launch.quest.n)setQuestLoot({item:launch.quest.target,level:launch.quest.level||1});
setGuaranteeLoot(launch.vestGuarantee);
let hazardLabels=[];
const hazardLabelClock={};
let playerMoving=false,playerGroundSpeed=0,focusTone=0;
let round,world,combat,weapon,position,solids=[],playerSolids=[],aim={x:0,z:-1},elapsed=0,resetCount=0,hitUntil=0;
let dash=createDash(),walkDirection={x:0,z:-1};
let bit,bitLabel,bitExpr=createBitExpression(),bitDistract=createBitDistract();
// M42 (docs/design-decisions.md "M42"): playtest unlock bypasses the BIT Bay L1 grind; `?bayL1=0`
// forces it off so the real production gate can still be exercised ahead of time.
const bitDistractAvailable=bitAlong&&(INFILTRATE||RULES.bit.distract.playtestUnlocked&&new URLSearchParams(location.search).get('bayL1')!=='0');
const hotBitThreat={near:false,aggroCount:0,telegraphNear:false};
const BIT_THREAT_RANGE2=RULES.bit.threatRange*RULES.bit.threatRange;
// M40 event detection (presentation only -- never mutates enemy/round/loot state).
function computeBitThreat(enemies,px,pz,range2){
  hotBitThreat.near=false;hotBitThreat.aggroCount=0;hotBitThreat.telegraphNear=false;
  for(let i=0;i<enemies.length;i++){
    const e=enemies[i];if(e.health<=0)continue;
    const dx=e.x-px,dz=e.z-pz;if(dx*dx+dz*dz>range2)continue;
    if(e.aggro){hotBitThreat.aggroCount++;hotBitThreat.near=true;}
    else if(e.alertAt!=null)hotBitThreat.near=true;
    if(e.windupAt!=null||e.attackPhase==='warning'||e.attackPhase==='charge'||e.attackPhase==='burst')hotBitThreat.telegraphNear=true;
  }
}
function bitNearExtract(round,position,range){
  if(!exitIsOpen(round))return false;
  if(round.level.big){for(const e of round.level.extracts)if(Math.hypot(position.x-e.x,position.z-e.z)<=range)return true;return false;}
  return Math.hypot(position.x-round.level.exit.x,position.z-round.level.exit.z)<=range;
}
// M40 valuable-loot heuristic (playtest default, not a new design vote): rarity above common, a
// protocol-target item, or an item the active raid goal still needs. Scrap/cable stays silent.
function isValuableLoot(item){
  if(!item)return false;
  if(rarityOf(item)!=='common')return true;
  if(globalThis.DATA.items.find(i=>i.id===item)?.protocolTarget)return true;
  return neededItem(item);
}
// Determinism (docs/determinism.md): every wall-clock read that feeds the raid simulation goes through
// raidWall(), so a replay (PR 2) can drive the same code from a recorded clock. Integer milliseconds: the game
// clock (wall - pausedMs) stays an integer, which keeps recorded frames small and exact.
function raidWall(){return replayNow??Date.now();}
// Recording / replay (docs/determinism.md, PR 2). Solo raids record themselves (last 5 in localStorage);
// ?replay=<key|last|file.json> plays one back from the recorded clock, frame modes, sticks and actions.
const INSPECT=!!REPLAY||new URLSearchParams(location.search).has('debug');
let inputLog=null,inspectorHold=null;const shotRequests=[];
let recorder=null,replayer=null,replayNow=null,replayFrame=null,replayHeld=false,replayApplying=false,inFrame=false,actionDepth=0;
const replayStatus={mode:REPLAY?.rec?'replay':REPLAY?'error':'record',key:REPLAY?.key??null,error:REPLAY?.error??null,frame:0,frames:REPLAY?.rec?.frames.length??0,
  checked:0,divergedAt:null,expected:null,got:null,done:false,lastHash:null};
if(REPLAY?.error)console.warn(`Replay ${REPLAY.key}: ${REPLAY.error}`);
function gameClock(){if(typeof replayer!=='undefined'&&replayer)return replayNow;const wall=raidWall();
  // Co-op runs on the server's clock and a shared world never pauses for one player.
  if(NET&&round){round.pauseAt=null;round.hitstopUntil=null;round.pausedMs=NET.clock.offset();}
  advanceHitstop(round,wall);return gameTime(round,wall);}
// Replay: apply the actions recorded before this frame, then this frame's clock, mode, stick and aim.
// Returns false once the recording has run out (the replay then just holds the last state on screen).
function replayBeginFrame(){
  for(const a of replayer.actionsBefore()){
    const run=REPLAY_ACTIONS[a[1]];if(!run)continue;
    replayNow=a[2];aim.x=a[4];aim.z=a[5];walkDirection={x:a[6],z:a[7]};player.rotation.y=a[8];mouseKnown=!!a[9];
    round.pauseAt=a[10]?a[2]:null;round.hitstopUntil=a[10]===2?Infinity:null;
    replayApplying=true;try{run(a[3]);}finally{replayApplying=false;}
  }
  if(inspectorHold!=null&&replayer.frameIndex>=inspectorHold){replayHeld=true;return false;}
  const f=replayFrame=replayer.next();
  if(!f){if(!replayStatus.done){replayStatus.done=true;replayStatus.outcome=round?.reason??null;}replayHeld=true;return false;}
  replayStatus.frame=replayer.frameIndex;replayNow=f.clock;replayHeld=f.mode==='t'||f.mode==='u';
  if(f.mode==='p'){round.pauseAt=f.clock;round.hitstopUntil=null;}
  else if(f.mode==='h'||f.mode==='u'){round.pauseAt=f.clock;round.hitstopUntil=Infinity;}
  else{round.pauseAt=null;round.hitstopUntil=null;}
  return true;
}
// Every HASH_EVERY simulated frames: record the state hash, or compare it with the recording's.
function replayCheckpoint(){
  if(recorder){const n=recorder.frameIndex+1;if(n%HASH_EVERY===0)recorder.hash(stateHash(round,position));return;}
  if(!replayer)return;
  const want=replayer.expectedHash();if(want==null)return;
  const got=stateHash(round,position);replayStatus.checked++;replayStatus.lastHash=got;
  if(got!==want&&replayStatus.divergedAt==null){Object.assign(replayStatus,{divergedAt:replayer.frameIndex,expected:want,got});console.warn(`Replay diverged at frame ${replayer.frameIndex}: expected ${want}, got ${got}`);}
}
// reset(): an unfinished recording is kept as abandoned; a replay covers exactly one raid.
function replayRaidStart(){
  if(recorder)saveReplay('abandoned');
  if(REPLAY?.rec&&!replayer&&!replayStatus.done){replayer=createReplayer(REPLAY.rec);replayNow=REPLAY.rec.startWall;}
  else if(replayer){replayer=null;replayNow=null;replayStatus.done=true;}
  return raidWall();
}
function replayRecordStart(startWall){
  if(!NET&&!COOP_SESSION&&!REPLAY)recorder=createRecorder({version:CORE_VERSION,seed:round.seed,search:location.search,startWall,storage:storageSnapshot()});
}
function replayUnsupported(kind){recorder?.unsupported(kind);}
function replayFinished(){
  if(!round?.over)return;
  if(recorder)saveReplay(round.reason);
  if(replayer&&!replayStatus.done){replayStatus.done=true;replayStatus.outcome=round.reason;}
}
function saveReplay(outcome){
  const rec=recorder?.finish(outcome);recorder=null;if(!rec)return;
  // Keys the raid first read after it began: their value at that first read (writes are noted before they land).
  for(const [k,v] of Object.entries(storageFirstSeen()))if(!(k in rec.storage))rec.storage[k]=v;
  try{replayStatus.lastKey=saveRecording(localStorage,rec);}catch{}
}
// Player actions that change the raid between frames (fire, dash, heal, tool, BIT, swap) call replayGate first:
// recorded with the clock, aim and facing they used; ignored from live input during a replay; replayed at the
// same point by replayBeginFrame. Calls from inside a frame (buffered shots, hitstop flushes) or from inside
// another action (toolTap -> throwToolAt) are part of that step, not new input. Functions check
// `typeof replayGate` so the unit tests that run them in a sandbox need no replay state.
function replayGate(kind,args){
  if(inFrame||actionDepth>0)return false;
  if(replayer)return true;
  actionDepth++;queueMicrotask(()=>{actionDepth--;});inputLog?.consumed(kind);
  if(recorder&&round){const clock=gameClock(); // may end a hitstop: the pause state below is the one the action sees
    recorder.action(kind,args,{clock,aimX:aim.x,aimZ:aim.z,walkX:walkDirection.x,walkZ:walkDirection.z,facing:player.rotation.y,mouseKnown,
      pause:round.hitstopUntil!=null?2:round.pauseAt!=null?1:0});}
  return false;
}
// The move stick a dash reads (raw: the dash code uses it unquantized).
function dashStick(){
  return {x:movement.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
    y:movement.y+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'))};
}
const REPLAY_ACTIONS={
  dash:a=>{const m={x:movement.x,y:movement.y},held=[...keys];keys.clear();movement.x=a.x;movement.y=a.y;
    try{requestDash();}finally{movement.x=m.x;movement.y=m.y;for(const k of held)keys.add(k);}},
  bit:()=>requestBitDistract(),tool:a=>throwToolAt(a),toolTap:()=>toolTap(),fire:a=>fire(a),swap:()=>infilSwap(),heal:()=>useKit()};
function requestDash(){
  if(typeof replayGate==='function'&&replayGate('dash',dashStick()))return;
  if(!round||round.over||inputPaused(round)||resultPending||tutorialOpen||!$('#inventory').hidden)return;
  let sx=movement.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  let sy=movement.y+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  const direction=Math.hypot(sx,sy)>.12?screenToWorld(sx,sy):walkDirection;
  if(startDash(dash,direction,gameClock(),dashInterval(round,round.stats.dashCooldownMs))){if(NET)NET.queued.d=1;round.telemetry.dashes++;if(hasPerk(round,'roll'))logCombat(round,{kind:'perk',perk:'roll',at:gameClock(),text:`Rolling: dash used, ${dashInterval(round,round.stats.dashCooldownMs)/1000} s cooldown.`});}
}
const ability=createDashAbility(requestDash,()=>dash.cooldownMs??dashInterval(round,round.stats.dashCooldownMs));
mountAbility($('#dash'),ability);
$('#dash').addEventListener('pointerdown',e=>{e.preventDefault();ability.activate(round);});
$('#dash').addEventListener('click',e=>{if(e.detail===0)ability.activate(round);});

// M42: BIT picks the most immediate reachable threat itself (nodspel/bit-distract.js); the player only
// decides when to tap. Hidden/disabled entirely when the playtest unlock is off (see bitDistractAvailable).
function requestBitDistract(){
  if(typeof replayGate==='function'&&replayGate('bit',null))return;
  if(!bitDistractAvailable||!round||round.over||inputPaused(round)||resultPending||tutorialOpen||!$('#inventory').hidden)return;
  if(round.infiltrate&&round.gadgets){
    const r=tryJack(round,round.gadgets,position,gameClock());
    if(!r.ok){notice(r.reason==='cooldown'?`JACK · ${Math.ceil(r.remainingMs/1000)} s`:'BIT: NOTHING TO JACK IN RANGE',1800);return;}
    const t=r.target;
    let what=t.kind==='laser'?`${t.label} OFF ${GADGETS.laserJackMs/1000} s`:t.kind==='camera'?`${t.label} BLIND ${GADGETS.camBlindMs/1000} s`:t.kind==='door'?'VAULT DOOR':t.kind==='seal'?null:`GUARD REBOOTING ${GADGETS.guardStunMs/1000} s`;
    if(t.kind==='seal'){const a=round.stealth?.alarm,open=!a?.sealed;what=open?'HANGAR OPEN':`HANGAR OPENS IN ${Math.max(0,Math.ceil((a.reopenAt-gameClock())/1000))} s`;if(open)setCollisions();updateHUD();}
    notice(`BIT JACK · ${what}`,2200);recordEvent(runLog,'infil_jack',{kind:t.kind,id:t.id},gameClock()-raidStartClock);return;
  }
  const result=tryActivateBitDistract(bitDistract,round,bit,position,round.level.enemies,gameClock());
  if(result&&!result.reason)playStats.bitDistracts++;
  if(result?.reason==='no-target')notice('BIT: no target',1800);
  if(round.deadAir&&result&&result.reason!=='cooldown')recordEvent(runLog,'deadair_bit_distract',{ok:!result.reason},gameClock()-raidStartClock);
}
const bitDistractAbility=createBitDistractAbility(requestBitDistract,()=>bitDistract.cooldownDuration||RULES.bit.distract.cooldownMs);
// PRB-14: in INFILTRATE the same slot is BIT JACK (nodspel/infiltrate-gadgets.js).
if(INFILTRATE){bitDistractAbility.label='JACK';bitDistractAbility.cooldownMs=()=>GADGETS.jackCooldownMs;}
if(bitDistractAvailable){
  mountAbility($('#bit-distract'),bitDistractAbility);
  $('#bit-distract').hidden=false;
  $('#bit-distract').addEventListener('pointerdown',e=>{e.preventDefault();bitDistractAbility.activate(round);});
  $('#bit-distract').addEventListener('click',e=>{if(e.detail===0)bitDistractAbility.activate(round);});
}

// Input starts at touchdown; fixed thumbstick graphics stay relative to the ring center.
// Independent pointer capture lets both thumbs work at once.
function setupStick(selector,value,onShot){
  const el=$(selector),base=el.querySelector('.stick-base'),thumb=el.querySelector('.thumb');
  const state={pointer:null,gesture:null,origin:null,touchdown:null,downAt:0,dragged:false};
  sticks.push({el,state,value,thumb,base,onShot,cancel:()=>release({pointerId:state.pointer,type:'pointercancel'})});el.style.setProperty('--stick-radius',`${RULES.aimControls.stickRadiusPx}px`);
  const RADIUS=RULES.aimControls.stickRadiusPx;
  function update(e){
    const offset=stickOffset(state.touchdown,e.clientX,e.clientY);
    const knob=stickOffset(state.origin,e.clientX,e.clientY);
    if(offset.manual)state.dragged=true;
    value.x=offset.manual?offset.x/RADIUS:0;value.y=offset.manual?offset.y/RADIUS:0;
    thumb.style.transform=`translate(calc(-50% + ${knob.x}px),calc(-50% + ${knob.y}px))`;
    if(onShot&&state.gesture){dragAim(state.gesture,e.clientX,e.clientY);el.classList.toggle('aiming',!!state.gesture.target);if(state.gesture.target)aim=screenToWorld(state.gesture.target.x,state.gesture.target.y);}
  }
  function start(e){
    if(state.pointer!==null||round?.over||inputPaused(round)||tutorialOpen||!$('#inventory').hidden)return;
    if(e.button!=null&&e.button!==0)return;
    e.preventDefault();state.pointer=e.pointerId;state.downAt=performance.now();state.dragged=false;
    const r=el.getBoundingClientRect();
    state.origin={x:r.left+r.width/2,y:r.top+r.height/2};
    state.touchdown={x:e.clientX,y:e.clientY};
    state.gesture=onShot?beginAim(e.clientX,e.clientY):null;try{el.setPointerCapture(e.pointerId);}catch{}el.classList.add('active');update(e);
  }
  el.addEventListener('pointerdown',start);
  // Route touches from open playfield space; only real interactive controls (and dialogs) keep their
  // own events -- floating HUD labels like ammo/health/shield must never steal an aim-stick touch.
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'||el.contains(e.target)||e.target.closest('button,a,input,select,[role=dialog],.pop-card,.pop-backdrop,.stick'))return;
    const r=viewport.getBoundingClientRect(),split=RULES.aimControls.zoneFraction;
    const inZone=onShot?e.clientX>=r.left+r.width*(1-split):e.clientX<=r.left+r.width*split;
    const hud=$('.hud').getBoundingClientRect();
    if(!inZone||e.clientY<hud.bottom||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)return;
    const covered=[...document.querySelectorAll('.bag-panel,#dash,#bit-distract,#tool-btn,#use-kit,#raid-settings-open')].some(n=>{const b=n.getBoundingClientRect(),gap=n.id==='dash'||n.id==='bit-distract'?12:0;return !n.hidden&&e.clientX>=b.left-gap&&e.clientX<=b.right+gap&&e.clientY>=b.top-gap&&e.clientY<=b.bottom+gap;});
    if(!covered)start(e);
  });
  el.addEventListener('pointermove',e=>{if(e.pointerId===state.pointer){e.preventDefault();if(!inputPaused(round))update(e);}});
  function release(e){
    if(e.pointerId!==state.pointer)return;
    const cancelled=e.type!=='pointerup';
    // Brawl Stars: exactly one shot per gesture, fired here on release, never on pointerdown.
    // finishGesture already returns 'tap' for an undragged touch under tapMs, null for a cancel
    // or a drag released back inside the deadzone, and the aimed direction for a real drag.
    if(onShot&&!inputPaused(round)){
      const direction=finishGesture(state.gesture,e.clientX,e.clientY,performance.now()-state.downAt,state.dragged,cancelled);
      if(direction==='tap')onShot(true);
      else if(direction){aim=screenToWorld(direction.x,direction.y);onShot(false);}
    }
    state.pointer=null;state.gesture=null;state.origin=null;state.touchdown=null;value.x=value.y=0;thumb.style.transform='translate(-50%,-50%)';el.classList.remove('active','aiming');
  }
  // WebKit can revoke pointer capture spuriously -- observed specifically on the first touch after the
  // page regains focus/visibility (e.g. the phone was idle long enough to dim/lock) -- before the real
  // pointerup for that same finger ever arrives. Treating that as an immediate cancel (as a plain
  // `release` binding would) drops the gesture: state.pointer goes null while the finger is still down,
  // so the eventual real pointerup/pointermove for that pointerId no longer matches and silently no-ops,
  // and the whole touch is lost. Re-requesting capture keeps the gesture alive when the pointer is still
  // active; setPointerCapture only throws once the pointer has genuinely gone up, at which point falling
  // through to release() cancels it correctly.
  function onLostCapture(e){
    if(e.pointerId!==state.pointer)return;
    try{el.setPointerCapture(e.pointerId);}catch{release(e);}
  }
  el.addEventListener('pointerup',release);el.addEventListener('pointercancel',release);el.addEventListener('lostpointercapture',onLostCapture);
  // Safari may deliver pointerup to the original target rather than the stick
  // after touch capture is interrupted. Preserve the release-to-fire gesture
  // for the owning pointer, without changing mouse or keyboard fire behavior.
  // The element handler clears state first when pointerup reaches the stick,
  // so this document fallback cannot trigger a duplicate shot.
  document.addEventListener('pointerup',release);
  document.addEventListener('pointercancel',release);
}
setupStick('#move-stick',movement);setupStick('#aim-stick',shooting,fire);

// ---- Toolkit (nodspel/tools.js): round button beside the aim stick. Tap = auto-throw at the nearest enemy in range (else forward);
// hold + drag = arc preview with landing ring, release throws; cancel = pointercancel. Desktop: E. Cyan = system, coral = danger.
const toolBtn=$('#tool-btn'),TOOL_CORAL='#E4705F',TOOL_CYAN='#3FE0D0',toolDrag={pointer:null,x:0,y:0,active:false,dir:null,dist:0};
const toolColor=kind=>kind==='grenade'?TOOL_CORAL:TOOL_CYAN;
const toolRingGeometry=new THREE.RingGeometry(.94,1,64),toolFxPool=[];let toolFxUsed=0;
// Reuse a small number of bright, camera-readable artillery shells. Never
// instantiate per-frame objects, and never change the combat fuse/damage.
// Materials stay per-shell so concurrent lobs can animate color/opacity independently.
const artilleryCoreGeometry=new THREE.SphereGeometry(.21,10,8);
const artilleryGlowGeometry=new THREE.SphereGeometry(.38,10,8);
const artilleryShells=[];
let artilleryUsed=0;
function makeArtilleryShell(){
  const group=new THREE.Group(),core=new THREE.Mesh(artilleryCoreGeometry,
    new THREE.MeshBasicMaterial({color:'#fff1b7',depthTest:false,depthWrite:false,toneMapped:false,fog:false}));
  const glow=new THREE.Mesh(artilleryGlowGeometry,
    new THREE.MeshBasicMaterial({color:'#FF704F',transparent:true,opacity:.55,depthTest:false,depthWrite:false,toneMapped:false,fog:false}));
  group.add(glow,core);group.renderOrder=5;glow.renderOrder=5;core.renderOrder=6;
  group.visible=false;scene.add(group);
  const effect={group,core,glow};artilleryShells.push(effect);return effect;
}
function makeToolFxRing(){
  const m=new THREE.Mesh(toolRingGeometry,new THREE.MeshBasicMaterial({transparent:true,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.renderOrder=4;m.visible=false;scene.add(m);toolFxPool.push(m);return m;
}
// Pre-create one shell + two landing rings (outer/progress) while the level loads.
// prewarmShaders() compiles hidden scene objects, so the first live lob skips the
// iPhone shader/geometry hitch without extra draw cost (they stay invisible).
makeArtilleryShell();makeToolFxRing();makeToolFxRing();
function renderArtilleryShells(clock){
  artilleryUsed=0;
  if(combat&&!round.over)for(const blast of combat.blasts){
    if(blast.sleeping||clock<(blast.at??0)||clock>=(blast.detonateAt??0))continue;
    let effect=artilleryShells[artilleryUsed];
    if(!effect)effect=makeArtilleryShell();
    artilleryUsed++;
    const p=artilleryFlight(blast,clock);
    effect.group.visible=true;
    effect.group.position.set(p.x,p.y,p.z);
    effect.group.scale.setScalar(.8+p.size);
    effect.glow.material.opacity=.40+.25*Math.sin(clock/90)**2;
    effect.core.material.color.set(p.t>.77?'#ffffff':'#fff1b7');
  }
  for(let i=artilleryUsed;i<artilleryShells.length;i++)artilleryShells[i].group.visible=false;
}
const toolArcPoints=Array.from({length:25},()=>new THREE.Vector3());
const toolArc=new THREE.Line(new THREE.BufferGeometry().setFromPoints(toolArcPoints),new THREE.LineBasicMaterial({color:TOOL_CYAN,transparent:true,opacity:.85,depthTest:false}));toolArc.renderOrder=4;toolArc.frustumCulled=false;toolArc.visible=false;scene.add(toolArc);
function toolFxRing(x,z,radius,color,opacity){
  let m=toolFxPool[toolFxUsed];
  if(!m)m=makeToolFxRing();
  toolFxUsed++;m.visible=true;m.position.set(x,.07,z);m.scale.setScalar(Math.max(.01,radius));m.material.color.set(color);m.material.opacity=opacity;
}
function clearToolFx(){for(const m of toolFxPool)m.visible=false;for(const fx of artilleryShells)fx.group.visible=false;toolArc.visible=false;}
function toolBlocked(){return !!(typeof NET!=='undefined'&&NET)||!round||round.over||inputPaused(round)||resultPending||tutorialOpen||!$('#inventory').hidden||!(round.hitstopUntil!=null?toolCharges(round)>0:canUseTool(round));}
// One-time explanations (persisted): shown through the shared notice, never as a popup.
const FIRST_HINT_KEY='nodspel.firstHints.v1';
function firstHint(id,text){let seen=[];try{seen=JSON.parse(localStorage.getItem(FIRST_HINT_KEY)||'[]');}catch{}if(seen.includes(id))return;try{localStorage.setItem(FIRST_HINT_KEY,JSON.stringify([...seen,id]));}catch{}notice(text,6000);}
function throwToolAt(point){if(typeof replayGate==='function'&&replayGate('tool',{x:point.x,z:point.z}))return;if(round.hitstopUntil!=null){pendingTool={...point};return;}const t=round.tool;if(throwTool(round,position,point,gameClock(),playerSolids)){if(typeof playStats!=='undefined')playStats.tools++;renderToolHUD();if(t&&t.kind==='smoke'&&round.infiltrate){infilBit('smoke');recordEvent(runLog,'infil_smoke',{left:t.charges},gameClock()-raidStartClock);}if(t&&t.kind==='decoy')firstHint('decoy',`Decoy: enemies near it walk to the beacon and stop shooting for ${Math.round(toolDef(t.id).lureMs/1000)} s. Slip past or flank them.`);}}
function toolTap(){if(typeof replayGate==='function'&&replayGate('toolTap',null))return;
  if(toolBlocked())return;
  if(round.tool?.kind==='smoke'){throwToolAt({x:position.x,z:position.z});return;}
  throwToolAt(autoThrowPoint(round,position,mouseKnown?aim:walkDirection,playerSolids));
}
function toolDragPoint(){return {x:position.x+toolDrag.dir.x*toolDrag.dist,z:position.z+toolDrag.dir.z*toolDrag.dist};}
function cancelToolDrag(){if(toolDrag.pointer!==null&&toolBtn.hasPointerCapture?.(toolDrag.pointer))toolBtn.releasePointerCapture(toolDrag.pointer);toolDrag.pointer=null;toolDrag.active=false;toolBtn.classList.remove('dragging');}
toolBtn.addEventListener('pointerdown',e=>{if(toolBlocked()||toolDrag.pointer!==null)return;e.preventDefault();Object.assign(toolDrag,{pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false,dir:null,dist:0});(()=>{try{toolBtn.setPointerCapture(e.pointerId)}catch{}})();});
toolBtn.addEventListener('pointermove',e=>{
  if(e.pointerId!==toolDrag.pointer)return;e.preventDefault();
  const dx=e.clientX-toolDrag.x,dy=e.clientY-toolDrag.y,length=Math.hypot(dx,dy);
  if(length<RULES.aimControls.deadZonePx)return;
  const d=screenToWorld(dx/length,dy/length);
  toolDrag.active=true;toolDrag.dir=d;toolDrag.dist=Math.max(1,Math.min(1,length/RULES.tools.dragPx)*RULES.tools.throwRange);toolBtn.classList.add('dragging');
});
function releaseTool(e){
  if(e.pointerId!==toolDrag.pointer)return;
  const drag=toolDrag.active&&e.type==='pointerup',tap=!toolDrag.active&&e.type==='pointerup';
  const point=drag?toolDragPoint():null;cancelToolDrag();
  if(point&&!toolBlocked())throwToolAt(point);else if(tap)toolTap();
}
toolBtn.addEventListener('pointerup',releaseTool);toolBtn.addEventListener('pointercancel',releaseTool);
toolBtn.addEventListener('click',e=>{if(e.detail===0)toolTap();});
function renderToolHUD(){
  const t=round.tool;toolBtn.hidden=!t;if(!t)return;
  if(toolBtn._kind!==t.kind||toolBtn._charges!==t.charges||toolBtn._id!==t.id){toolBtn._kind=t.kind;toolBtn._charges=t.charges;toolBtn._id=t.id;
    const key=`${t.kind}|${t.charges}`; // hot-ok: only when the tool or its charges change
    toolBtn.dataset.key=key;toolBtn.dataset.kind=t.kind;
    const count=document.createElement('b'),hint=document.createElement('small');count.textContent=t.charges;hint.textContent='E';
    toolBtn.replaceChildren(svgIcon(`tool-${t.kind}`),count,hint); // hot-ok: on change only
    toolBtn.setAttribute('aria-label',`${toolDef(t.id).label} (E) · ${t.charges} left`); // hot-ok: on change only
  }
  toolBtn.disabled=toolBlocked();
}
// Decoy beacon: a small cyan pillar with a blinking cap, so the thrown decoy reads as an object in the world.
const beaconPool=[];let beaconUsed=0;
function placeDecoyBeacon(d,clock){let b=beaconPool[beaconUsed];
  if(!b){b=new THREE.Group();const m=new THREE.MeshBasicMaterial({color:TOOL_CYAN,toneMapped:false});const post=new THREE.Mesh(new THREE.BoxGeometry(.16,1.3,.16),m);post.position.y=.65;const cap=new THREE.Mesh(new THREE.BoxGeometry(.3,.12,.3),new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false}));cap.position.y=1.36;b.add(post,cap);b.userData.cap=cap;scene.add(b);beaconPool.push(b);}
  beaconUsed++;b.visible=true;b.position.set(d.x,0,d.z);b.userData.cap.visible=Math.floor(clock/250)%2===0;}
function renderToolFx(clock){
  toolFxUsed=0;beaconUsed=0;
  renderArtilleryShells(clock);
  const fx=round.toolFx;
  if(fx&&!round.over){
    for(const g of fx.fuses){const p=Math.min(1,(clock-g.at)/(g.detonateAt-g.at));toolFxRing(g.x,g.z,g.radius,TOOL_CORAL,.3+.2*Math.sin(clock/60));toolFxRing(g.x,g.z,g.radius*p,TOOL_CORAL,.7);}
    for(const d of fx.decoys){const k=((clock%900)/900);toolFxRing(d.x,d.z,d.radius,TOOL_CYAN,.18);toolFxRing(d.x,d.z,.5+.15*Math.sin(clock/120),TOOL_CYAN,.9);toolFxRing(d.x,d.z,.4+d.radius*k,TOOL_CYAN,.7*(1-k));placeDecoyBeacon(d,clock);}
    for(const p of fx.pulses){const k=Math.min(1,(clock-p.at)/(p.until-p.at));toolFxRing(p.x,p.z,p.radius*(.3+.7*k),toolColor(p.kind),.8*(1-k));}
  }
  // Grenade thrower: a faint ring at the aimed spot while it winds up, then the fuse ring closing in until the blast (coral = danger).
  if(combat&&!round.over){
    for(const e of round.level.enemies)if(e.type==='thrower'&&e.health>0&&e.active!==false&&e.windupAt!=null&&e.attackTarget){const R=RULES.encounters.grenadier;toolFxRing(e.attackTarget.x,e.attackTarget.z,R.radius,TOOL_CORAL,.22+.2*Math.sin(clock/70));}
    for(const b of combat.blasts){if(b.sleeping)continue;const p=Math.min(1,(clock-b.at)/(b.detonateAt-b.at));toolFxRing(b.x,b.z,b.radius,TOOL_CORAL,.55+.2*Math.sin(clock/70));toolFxRing(b.x,b.z,b.radius*p,TOOL_CORAL,.90);}
    if(combat.booms)for(const b of combat.booms){const k=Math.min(1,(clock-b.at)/600);toolFxRing(b.x,b.z,b.radius*(.3+.7*k),TOOL_CORAL,.8*(1-k));}
  }
  for(let i=toolFxUsed;i<toolFxPool.length;i++)toolFxPool[i].visible=false;
  for(let i=beaconUsed;i<beaconPool.length;i++)beaconPool[i].visible=false;
  // drag preview: arc from the thrower to the landing ring
  const pv=toolDrag.active&&!toolBlocked()?previewThrow(round,position,toolDragPoint(),playerSolids):null;
  toolArc.visible=!!pv;
  if(pv){
    const color=toolColor(pv.kind),pos=toolArc.geometry.attributes.position;
    for(let i=0;i<toolArcPoints.length;i++){const t=i/(toolArcPoints.length-1);pos.setXYZ(i,position.x+(pv.x-position.x)*t,.5+Math.sin(t*Math.PI)*1.6,position.z+(pv.z-position.z)*t);}
    pos.needsUpdate=true;toolArc.material.color.set(color);
    toolFxRing(pv.x,pv.z,pv.radius,color,.9);
  }
}
const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),-.65),intersection=new THREE.Vector3(),mouse=new THREE.Vector2();
mouseDown=false;let mouseKnown=false;
function updateMouse(e){const r=stage.getBoundingClientRect();mouse.set((e.clientX-r.left)/viewWidth*2-1,1-(e.clientY-r.top)/viewHeight*2);mouseKnown=true;}
renderer.domElement.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')updateMouse(e);});
renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){updateMouse(e);mouseDown=true;renderer.domElement.setPointerCapture(e.pointerId);}});
renderer.domElement.addEventListener('pointerup',e=>{if(mouseDown&&e.pointerType==='mouse'){updateMouse(e);updateMouseAim();fire();}mouseDown=false;});renderer.domElement.addEventListener('pointercancel',()=>{mouseDown=false;});
window.addEventListener('keydown',e=>{if(inputPaused(round))return;if(isTypingTarget(e.target))return;if(isGameKey(e.code)&&e.target?.closest?.('button')&&!e.target.closest('#inventory,#round-over,#tutorial'))e.preventDefault();if(tutorialOpen||!$('#inventory').hidden)return;if(e.code==='KeyQ'&&!e.repeat){e.preventDefault();useKit();}if(e.code==='KeyE'&&!e.repeat){e.preventDefault();toolTap();}if(e.code==='KeyC'&&!e.repeat){e.preventDefault();requestBitDistract();}if(e.code==='KeyX'&&!e.repeat&&round?.infilKit){e.preventDefault();infilSwap();}if(e.code==='ShiftLeft'||e.code==='ShiftRight'){e.preventDefault();if(!e.repeat)requestDash();}if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)){e.preventDefault();keys.add(e.code);}},{capture:true});
window.addEventListener('keyup',e=>{if(inputPaused(round))return;if(isGameKey(e.code)&&keys.has(e.code))e.preventDefault();if(e.code==='Space'&&keys.has('Space'))fire();keys.delete(e.code);},{capture:true});
document.addEventListener('click',e=>releaseButtonFocus(e,document),{capture:false});
// A real pause stops movement but retains an already-held aim finger until release.
// Reset, blur, inventory and visibility changes still cancel everything.
function clearInput(preserveAim=false){
  pendingShot=null;bufferedShot=null;pendingTool=null;pendingKit=false;keys.clear();mouseDown=false;
  for(const {el,state,value,thumb,base,onShot} of sticks){
    value.x=value.y=0;
    if(preserveAim===true&&onShot&&state.pointer!==null)continue;
    const pointer=state.pointer;state.pointer=null;state.gesture=null;state.origin=null;state.touchdown=null;
    if(pointer!==null&&el.hasPointerCapture(pointer))el.releasePointerCapture(pointer);
    thumb.style.transform='translate(-50%,-50%)';base.style.left=base.style.top='';el.classList.remove('active','aiming');
  }
}
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();if(round&&!tutorialOpen){tickRound(round,gameClock());if(round.over)finishRound();}});

const bulletPool=[];
function releaseBullet(mesh){mesh.visible=false;bulletPool.push(mesh);}
function clearBullets(){for(const b of bullets)releaseBullet(b.mesh);bullets.length=0;if(weapon)weapon.projectiles.length=0;for(const m of enemyMeshes.values())scene.remove(m);enemyMeshes.clear();}
let labels=[],routeLabels=[],encounterLabels=[];
const enemyName=e=>(e.type==='generator'?RULES.encounters.names.generator:!e.introGuard&&RULES.encounters.names[e.encounter])||(!e.type||e.type==='grunt'?'ENEMY':e.type.toUpperCase());
// Encounter state (guard / turret / patrol): the label says what is about to happen, in the same words as the hint.
const encounterState=e=>{const t=gameClock();
  if(e.alertAt!=null)return '! SPOTTED';
  if(isShieldTurret(e))return e.attackPhase==='warning'?'AIMING · FLANK IT':e.attackPhase==='burst'?'FIRING · FLANK IT':e.attackPhase==='recovery'?'RECOVERING · FLANK THE BACK':clockShieldFeedback(e,t);
  if(e.type==='rusher'&&!e.swarm)return e.attackPhase==='charge'?'CHARGING · SIDESTEP':e.windupAt!=null?'CHARGE LINE · SIDESTEP':null;
  if(e.type==='sentry'&&!e.encounter&&e.windupAt!=null)return t>=e.aimLockAt?'AIM LOCKED · DODGE':'AIMING · FIND COVER';
  if(e.aimTracks&&e.windupAt!=null&&t>=e.aimLockAt)return 'AIM LOCKED · DODGE';
  if(e.type==='thrower')return e.windupAt!=null?'! LOB INCOMING · LEAVE THE RING':null;
  if(e.encounter==='guard'||e.encounter==='turret')return e.attackPhase==='warning'?'AIMING · MOVE':e.attackPhase==='burst'?'FIRING · KEEP MOVING':e.attackPhase==='recovery'?'RECOVERING · GO':(e.blockedAt!=null&&t-e.blockedAt<700?'SHIELD BLOCKED':null);
  return null;};
const clockShieldFeedback=(e,t)=>t-(e.blockedAt??-Infinity)<700?'SHIELDED · FLANK THE BACK':'FLANK THE BACK';
const enemyStateText=e=>gameClock()<(e.stunnedUntil??0)?(e.type==='rusher'&&!e.swarm&&gameClock()<(e.wallStunUntil??0)?'STUNNED · HIT ITS BACK':`STUNNED · ${e.health}`):e.lureTarget&&gameClock()<(e.lureUntil??0)?`DISTRACTED · ${e.health}`:!e.introGuard&&encounterState(e)?`${enemyName(e)} · ${encounterState(e)} · ${e.health}`:`${e.introGuard?(e.windupAt!=null?'AIMING · MOVE':e.attackPhase==='burst'?'BURST · MOVE':e.attackPhase==='recovery'?'RECOVERING · MOVE / FIRE':'CACHE GUARD'):enemyName(e)} · ${e.health}`;
function makeLabel(text,point,kind,range=null,short=''){
  const el=document.createElement('div');el.className=`node-label ${kind}`;el.hidden=true; // unpositioned until renderLabels places it; visible ones would pile up at the origin
  const marker=document.createElement('span');marker.className='node-marker';el.append(marker);
  const caption=document.createElement('span');caption.className='full-text';caption.textContent=text;el.append(caption);
  const shortEl=document.createElement('span');shortEl.className='short-text';shortEl.textContent=short;el.append(shortEl);
  if(range==='loot'){const useEl=document.createElement('span');useEl.className='use-text';el.append(useEl);el._useEl=useEl;}
  $('#world-labels').append(el);
  const label={el,caption,shortEl,point,range,id:labels.length};labels.push(label);return label;
}
// Kill marker (docs/design-combat-feel-oct28.md §2.1.3): a brief bespoke-SVG mark at the kill, near the
// sight the shot locked onto. One reused label (not pooled per enemy) — concurrent kills are rare.
let killMarker=null,killMarkerAt=-Infinity,aimMagazine=null;
function spawnKillMarker(x,z){
  if(!killMarker){killMarker=makeLabel('',new THREE.Vector3(x,1.3,z),'kill-marker');killMarker.el.replaceChildren(svgIcon('kill-mark'));}
  killMarker.point.set(x,1.3,z);killMarkerAt=gameClock();killMarker.defeated=false;
}
// Multi-kill tag (pierce): "x2"/"x3" over the last enemy the shot dropped. One reused label, like the kill marker.
let multiKillLabel=null,multiKillAt=-Infinity,multiKillSeen=0;
const MULTI_KILL_TEXT=['','','×2','×3','×4','×5'];
function spawnMultiKill(x,z,count){
  if(!multiKillLabel)multiKillLabel=makeLabel('',new THREE.Vector3(x,1.6,z),'multi-kill');
  multiKillLabel.point.set(x,1.6,z);multiKillLabel.el.textContent=MULTI_KILL_TEXT[Math.min(count,5)];
  multiKillLabel.el.classList.remove('pop');void multiKillLabel.el.offsetWidth;multiKillLabel.el.classList.add('pop');
  multiKillAt=gameClock();multiKillLabel.defeated=false;
}
function renderKillMarker(clock){
  if(multiKillLabel){const age=clock-multiKillAt,life=RULES.feedback.killMarkerMs*2.2;multiKillLabel.defeated=age>=life;setOpacity(multiKillLabel.el,Math.max(0,1-age/life));}
  if(!killMarker)return;
  const age=clock-killMarkerAt;killMarker.defeated=age>=RULES.feedback.killMarkerMs;
  setOpacity(killMarker.el,Math.max(0,1-age/RULES.feedback.killMarkerMs));
}
function setCollisions(){
  solids=[...round.level.walls,...round.level.boxes,...houseSolids(round.level),...doorSolids(round.level),...(round.level.shelves??[]).map(s=>s.collider)];
  // Depth extract/exit pads are always walk-through, open or closed (v2.28.75: Robert 24 Nov 2026 --
  // the 2x0.22 closed-pad solid was still a walk-blocker). Only the non-Depth round exit gets a
  // closed-door solid.
  if(!round.depth&&!exitIsOpen(round))solids.push({x:round.level.exit.x,z:round.level.exit.z,w:2,d:.22});
  // Depth Raid clears round.level.nodes (retagPart in depth-level.js), so this is normally a
  // no-op there, but keep it explicit: old Node Raid node pads (and any other depth leftover)
  // must never grow a collider in Depth Areas -- flat pads are walk-through and bullets pass
  // over them (v2.28.66: Robert 22 Nov 2026, the CONTROL ROOM pad blocked movement/shots).
  playerSolids=[...solids,...(round.level.depth?[]:round.level.nodes.map(n=>({x:n.x,z:n.z,w:1.4,d:1.4}))),...(round.level.barrels??[]).filter(b=>!b.active).map(b=>({x:b.x,z:b.z,w:b.r*1.25,d:b.r*1.25,explosiveBarrel:true}))];
}
// A node with a live generator cannot be charged: the label says what breaks the shield.
const nodeCaption=(node,clock)=>node.active?'ACTIVE':node.shielded?(clock<(node.shieldDownUntil??0)?'SHIELD DOWN · STAND CLOSE':node.generatorId?'SHIELDED · BREAK THE GENERATOR':'SHIELDED · STAND CLOSE'):'STAND CLOSE';
// medkit button sits right of the bag panel, top-aligned: the panel grows with the NEED list, and below it the move stick needs the room
function placeKitButton(){const bp=$('.bag-panel'),k=$('#use-kit'),m=$('#heal-budget-meter');if(!(bp&&k&&bp.offsetHeight))return;const wasHidden=k.hidden;if(wasHidden)k.hidden=false;const r=bp.getBoundingClientRect(),v=viewport.getBoundingClientRect();const top=Math.round(r.top-v.top),left=Math.round(r.right-v.left+8);k.style.top=`${top}px`;k.style.left=`${left}px`;if(m){m.style.top=`${top+k.offsetHeight+4}px`;m.style.left=`${left}px`;}if(wasHidden)k.hidden=true;}
function renderQuestChip(){
  const el=$('#quest-chip'),c=questChip(launch.quest,round);if(!el)return;
  el.hidden=!c;if(!c)return;
  const key=`${c.item||c.type}:${c.prog}/${c.n}`;if(el.dataset.key===key)return;el.dataset.key=key;
  setIconText(el,c.item?MATERIALS[c.item]?.icon??'pickup':c.type==='kill'?'skull':'route',`${c.prog}/${c.n}`);el.classList.toggle('done',c.done);
}
// Top-right room box: three level pips + the gate-control count as an icon tile. The seed only shows with ?debug.
function renderRoomBox(level){
  const p=roomProgress(level),box=$('#level-corner'),pips=$('#room-pips'),obj=$('#room-obj');if(!box||!pips||!obj)return;
  pips.replaceChildren(...p.pips.map(c=>{const i=document.createElement('i');i.className=c;return i;}));
  const key=`${p.lit}/${p.total}`;if(obj.dataset.key!==key){obj.dataset.key=key;setIconText(obj,'gate-node',p.text);}
  obj.classList.toggle('done',p.done);box.setAttribute('aria-label',p.label);box.title=p.label;
}
// Depth Raid prototype (PR1): small, always-on zone pips + THIS zone's clock (not the global 8-minute
// one, hidden underneath) top-center; the window swaps the clock for OPEN and reveals GO DEEPER. Stays
// hidden until maybeIntroduceDepth()'s one-time BIT card reveals it (bit-introduces-systems-first).
function renderDepthHud(){
  const timerBox=$('#round-timer-box'),box=$('#depth-hud');
  if(!round.depth){if(box)box.hidden=true;if(timerBox)timerBox.hidden=false;return;}
  if(timerBox)timerBox.hidden=true;
  if(!box)return;
  box.hidden=false;
  const d=round.depth,pips=$('#depth-pips'),timerEl=$('#depth-timer'),zoneEl=$('#depth-zone-label'),timer=$('#depth-timer-box'),pipKey=`${d.zone}:${d.phase}`;
  if(round.infiltrate){renderInfiltrateHud(pips,zoneEl,timerEl,timer);return;}
  if(pips.dataset.key!==pipKey){
    pips.dataset.key=pipKey;
    pips.replaceChildren(...roomPips(d.zone,3).map(c=>{const i=document.createElement('i');i.className=c;return i;}));
    zoneEl.textContent=d.zone<3?`AREA ${d.zone}`:'FINAL AREA';
  }
  const seconds=Math.ceil(d.zoneRemainingMs/1000);
  const text=d.clearedZones.includes(d.zone)?'CLEAR':`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  if(timerEl.textContent!==text)timerEl.textContent=text;
  timer?.classList.toggle('warn',!d.clearedZones.includes(d.zone)&&seconds<=30&&seconds>10);
  timer?.classList.toggle('urgent',!d.clearedZones.includes(d.zone)&&seconds<=10);

}
// PRB-14 INFILTRATE: stealth step (nodspel/stealth.js), takedown hold, BIT one-liners and alarm side effects.
const INFIL_RUN_MAG=.78; // left stick pushed past this = running (makes footstep rings); below = sneaking, silent
let infilRespawnNoteAt=-Infinity,infilTakedown=null,infilTakedownView=null,infilWasDashing=false,infilBitQueue=[],infilHadKey=false,infilRoundRef=null;const infilKeysSeen=new Set(),infilBumpAt=new Map(),infilDoorOpts={jack:false};const infilBitShown=new Set();
function infilBit(key){
  const L=round.level?.infil?.lines??INFIL_LINES,id=L[`${key}Id`],text=L[key];
  if(!id||!text||!bitAlong||infilBitShown.has(id)||bitCardSeen(id))return;
  infilBitShown.add(id);(round.bitSeen??=[]).push(id);infilBitQueue.push({id,text,mood:'skeptical'});
}
// DEAD AIR: observations -> notices, BIT lines (once per profile, via the same queue as Infiltrate) and run-log events.
let deadAirTrack=createDeadAirTrack();
const DEAD_AIR_CLUE_LINE=Object.freeze({deadair_clue_bench:'bench',deadair_clue_log:'log'});
function stepDeadAirFrame(clock){
  const t=clock-raidStartClock;
  for(const ev of stepDeadAir(round,deadAirTrack,position,clock)){
    if(ev.type==='room-enter'){recordEvent(runLog,'deadair_room_enter',{room:ev.room,first:ev.first,hero:ev.hero},t);if(ev.first&&(ev.room==='ammo'||ev.room==='barracks'))infilBit(ev.room);}
    else if(ev.type==='room-exit')recordEvent(runLog,'deadair_room_exit',{room:ev.room,ms:Math.round(ev.ms),hero:ev.hero},t);
    else if(ev.type==='clue'){notice(ev.text,3800);infilBit(DEAD_AIR_CLUE_LINE[ev.id]);recordEvent(runLog,'deadair_clue',{id:ev.id,room:ev.room},t);}
    else if(ev.type==='tape-seen')recordEvent(runLog,'deadair_objective_seen',{},t);
    else if(ev.type==='tape-taken'){notice('RECORDING RECOVERED',3200);infilBit('tape');infilBit('extract');recordEvent(runLog,'deadair_objective_taken',{room:ev.room},t);updateHUD();}
    else if(ev.type==='turret-seen'){infilBit('turret');recordEvent(runLog,'deadair_turret_seen',{},t);}
    else if(ev.type==='generator-seen'){infilBit('generator');recordEvent(runLog,'deadair_generator_seen',{},t);}
    else if(ev.type==='power-cut'){notice('GENERATOR DOWN · TURRET SHIELD OFFLINE',3200);infilBit('powerCut');recordEvent(runLog,'deadair_power_cut',{turretAlive:ev.turretAlive},t);}
    else if(ev.type==='turret-emp')recordEvent(runLog,'deadair_turret_emp',{},t);
    else if(ev.type==='drum')recordEvent(runLog,'deadair_drum',{id:ev.id,patrolsLeft:ev.patrolsLeft},t);
    else if(ev.type==='turret-down')recordEvent(runLog,'deadair_turret_down',{how:ev.how},t);
    else if(ev.type==='turret-overload'){notice('TURRET OVERLOAD · LEAVE THE RING',3200);infilBit('overload');recordEvent(runLog,'deadair_turret_overload',{},t);}
    else if(ev.type==='turret-drop'){infilBit('turretDrop');recordEvent(runLog,'deadair_turret_drop',{item:ev.item},t);updateHUD();}
    else if(ev.type==='pickup')recordEvent(runLog,'deadair_pickup',{item:ev.item,room:ev.room},t);
    else if(ev.type==='barracks-wake'){if(ev.reason==='hit')notice('MOVEMENT · BARRACKS',2600);recordEvent(runLog,'deadair_barracks_wake',{reason:ev.reason},t);}
    else if(ev.type==='strongbox-released'){infilBit('barracksWake');recordEvent(runLog,'deadair_strongbox',{count:ev.count},t);updateHUD();}
  }
}
function stepInfiltrate(clock,dt,magnitude,dashing,positionBefore){
  const st=round.stealth;
  const moved=Math.hypot(position.x-positionBefore.x,position.z-positionBefore.z)>.002;
  const running=moved&&!dashing&&magnitude>=INFIL_RUN_MAG,dashStarted=dashing&&!infilWasDashing;infilWasDashing=dashing;
  const events=stepStealth(round,st,position,clock,dt,{moving:moved,running,dashStarted},solids);
  const gEvents=round.gadgets?stepGadgets(round,round.gadgets,st,position,clock,dt,{moving:moved,running}):[];
  for(const ev of gEvents){
    if(ev.type==='vault-open'){notice(ev.by==='jack'?'BIT JACK · VAULT DOOR OPEN':'VAULT DOOR HACKED OPEN',3000);setCollisions();recordEvent(runLog,'infil_vault',{by:ev.by},clock-raidStartClock);}
    if(ev.type==='camera-alarm'||ev.type==='laser-alarm')recordEvent(runLog,'infil_tripped',{kind:ev.type,id:ev.id},clock-raidStartClock);
  }

  // takedown: stay behind an unaware guard (or beside the powered-down sleeper) for STEALTH.takedownMs
  const cand=round.over?null:takedownCandidate(round,position);
  if(!cand)infilTakedown=null;else if(infilTakedown?.id!==cand.id)infilTakedown={id:cand.id,start:clock};
  infilTakedownView=null;
  if(cand){
    infilBit('takedown');
    const progress=Math.min(1,(clock-infilTakedown.start)/STEALTH.takedownMs),v=world.enemies.find(x=>x.enemy===cand);
    infilTakedownView={x:cand.x,z:cand.z,labelY:v?.labelY,progress};
    if(progress>=1){hitEnemy(round,cand.id,clock,99,position);infilTakedown=null;infilTakedownView=null;recordEvent(runLog,'infil_takedown',{id:cand.id},clock-raidStartClock);updateHUD();}
  }
  // first-sight BIT lines
  if(!round.over){
    const infilCombat=round.level.infil?.style==='combat';
    for(const e of round.level.enemies){const s=e.stealth;if(!s||!(e.health>0))continue;const d=Math.hypot(e.x-position.x,e.z-position.z);
      if(s.state==='patrol'&&d<9){if(!infilCombat)infilBit('cone');infilBit('kit');}if(e.infilSleeper&&s.state==='asleep'&&d<6.5)infilBit('sleeper');if(e.infilHeavy&&d<10)infilBit('warden');}
    const g=round.gadgets;
    if(g){for(const c of g.cameras)if(Math.hypot(c.x-position.x,c.z-position.z)<9){infilBit('camera');infilBit('jack');}
      for(const l of g.lasers)if(Math.hypot((l.a.x+l.b.x)/2-position.x,(l.a.z+l.b.z)/2-position.z)<6){infilBit('laser');infilBit('jack');}
      const vd=round.level.doors.find(d=>d.infilVaultDoor);if(vd?.locked&&Math.hypot(vd.x-position.x,vd.z-position.z)<5)infilBit('vault');}
  }
  if(infilRoundRef!==round){infilRoundRef=round;infilHadKey=false;infilKeysSeen.clear();infilBumpAt.clear();}
  // locked doors explain themselves when you walk into them without what they need
  if(!round.over)for(const d of round.level.doors){
    if(!d.locked)continue;
    const dx=Math.max(0,Math.abs(position.x-d.x)-d.w/2),dz=Math.max(0,Math.abs(position.z-d.z)-d.d/2);
    if(Math.hypot(dx,dz)>1.1)continue;
    const req=doorRequirement(round,d,(infilDoorOpts.jack=bitAlong,infilDoorOpts.now=clock,infilDoorOpts));
    if(!req||req.have||(infilBumpAt.get(d.id)??-Infinity)>clock)continue;
    infilBumpAt.set(d.id,clock+5000);notice(req.toast,3800);
    if(d.infilGate)infilBit('gate');else if(d.infilVaultDoor)infilBit('vault');
    recordEvent(runLog,'infil_door_bump',{door:d.id,needs:req.kind},clock-raidStartClock);
  }
  if(round.keys?.length)for(const k of round.keys){if(infilKeysSeen.has(k))continue;infilKeysSeen.add(k);infilHadKey=true;const inf=round.level.infil;infilBit(inf?.keyLine?.[k]??'card');notice(inf?.keyNotice?.[k]??'KEYCARD · NOW THE AIRLOCK GATE',3200);}
  for(const ev of events){
    if(ev.type==='alert')infilBit('radio');
    if(ev.type==='alarm'){infilBit('alarm');audioEvent('alarm');notice(round.level.infil?.lockdown===false?'ALARM · HUNTERS ON THE WAY · THE EXIT STAYS OPEN':'ALARM · THE HANGAR LOCKS DOWN IN 60 s',4500);recordEvent(runLog,'infil_alarm',{reason:ev.reason},clock-raidStartClock);}
    if(ev.type==='bulkheads')setCollisions();
    if(ev.type==='reinforcements'||ev.type==='hunters'||ev.type==='respawned')spawnEnemyVisuals(ev.enemies);
    if(ev.type==='respawn-warning'){infilBit('respawn');if((infilRespawnNoteAt)<clock){infilRespawnNoteAt=clock+4000;notice('A GUARD IS BEING REBUILT · '+Math.round((ev.spawnAt-clock)/1000)+' s',2600);}}
    if(ev.type==='hunt-warning'){infilBit('hunt');notice(`${ev.name} DEFENCE · ${ev.count} HUNTERS · ON YOU`,3600);recordEvent(runLog,'infil_hunt',{room:ev.room,count:ev.count},clock-raidStartClock);}
    if(ev.type==='rf-warning'){notice('REINFORCEMENTS · '+ev.count+' · FROM '+ev.name+' · '+Math.round(STEALTH.alarm.warnMs/1000)+' s',3400);recordEvent(runLog,'infil_reinforcements',{area:ev.area,count:ev.count},clock-raidStartClock);}
    if(ev.type==='sealed'){infilBit('sealed');notice('HANGAR SEALED · OPENS IN 0:30 · HIDE OR HOLD',4500);updateHUD();setCollisions();}
    if(ev.type==='reopened'){infilBit('reopened');notice('HANGAR OPEN · GET OUT',3500);updateHUD();setCollisions();}
    if(ev.type==='seal-cut'){notice(ev.left<=0?'HANGAR OPEN · GET OUT':`JACK · HANGAR OPENS IN ${Math.max(0,Math.ceil(ev.left/1000))} s`,3200);updateHUD();if(ev.left<=0)setCollisions();}
  }
}
// PRB-14 INFILTRATE: the depth HUD slot shows the objective (eyebrow) and the stealth status (big text).
function renderInfiltrateHud(pips,zoneEl,timerEl,timer){
  pips.hidden=true;
  const obj=infilObjective(round,position),st=round.stealth;
  const eyebrow=obj.total?`OBJECTIVE ${obj.step}/${obj.total}`:INFIL_EYEBROWS[obj.step-1]??'OBJECTIVE';
  let text=obj.label,mode='calm';
  if(st?.alarm){const seal=hangarPhase(round,gameClock());text=seal.phase==='reopened'?'HANGAR OPEN':seal.text||'ALARM';mode='alarm';}
  else if(st?.status==='alert'){text='SPOTTED';mode='alert';}
  else if(st?.status==='search'){text='SEARCHING';mode='search';}
  if(zoneEl.textContent!==eyebrow)zoneEl.textContent=eyebrow;
  if(timerEl.textContent!==text)timerEl.textContent=text;
  if(timer.dataset.infil!==mode)timer.dataset.infil=mode;
  timer.classList.toggle('warn',mode==='search'||mode==='alert');
  timer.classList.toggle('urgent',mode==='alarm');
}
// PRB-14 PR5: the always-visible objective line + on/off-screen markers (next doorway, incoming reinforcements).
const INFIL_EYEBROWS=Object.freeze(['OBJECTIVE 1/4','OBJECTIVE 2/4','OBJECTIVE 3/4','OBJECTIVE 4/4']);
const infilUi={root:null,step:null,opt:null,obj:null,inc:null,key:''};const infilMarkerPoint=new THREE.Vector3();
function infilMakeMarker(cls){const el=document.createElement('div');el.className='infil-marker '+cls;el.hidden=true;el.setAttribute('aria-hidden','true');const arrow=document.createElement('i'),lbl=document.createElement('b');el.append(arrow,lbl);viewport.append(el);return {el,arrow,lbl,text:''};}
function infilEnsureUi(){
  if(infilUi.root)return;
  const root=document.createElement('div');root.id='infil-objective';root.setAttribute('role','status');root.setAttribute('aria-live','polite');
  const step=document.createElement('span');step.className='infil-step';const opt=document.createElement('span');opt.className='infil-opt';root.append(step,opt);viewport.append(root);
  infilUi.root=root;infilUi.step=step;infilUi.opt=opt;infilUi.obj=infilMakeMarker('obj');infilUi.inc=infilMakeMarker('inc');
}
function infilPlaceMarker(mk,m,label){
  const el=mk.el;
  if(!m.on){if(!el.hidden)el.hidden=true;return;}
  infilMarkerPoint.set(m.x,.3,m.z).project(camera);
  const sx=(infilMarkerPoint.x*.5+.5)*viewWidth,sy=(-infilMarkerPoint.y*.5+.5)*viewHeight;
  const x0=34,x1=viewWidth-34,y0=96,y1=viewHeight-30,inside=sx>x0&&sx<x1&&sy>y0&&sy<y1;
  let px=sx,py=sy,rot=180;
  if(inside){py=sy-30;if(Math.hypot(m.x-position.x,m.z-position.z)<2.6){el.hidden=true;return;}}
  else{px=Math.max(x0,Math.min(x1,sx));py=Math.max(y0,Math.min(y1,sy));rot=Math.atan2(sy-py,sx-px)*180/Math.PI-90;}
  if(el.hidden)el.hidden=false;
  if(mk.text!==label){mk.text=label;mk.lbl.textContent=label;}
  el.style.left=px.toFixed(0)+'px';el.style.top=py.toFixed(0)+'px';mk.arrow.style.transform='rotate('+rot.toFixed(0)+'deg)';
}
function renderInfiltrateUi(){
  infilEnsureUi();
  const now=gameClock(),obj=infilObjective(round,position,now),over=round.over;
  if(infilUi.step.textContent!==obj.text)infilUi.step.textContent=obj.text;
  const opt=obj.optional?'OPTIONAL · '+obj.optional.short:'';
  if(infilUi.opt.textContent!==opt)infilUi.opt.textContent=opt;
  infilUi.opt.hidden=!obj.optional;infilUi.root.dataset.step=obj.id;infilUi.root.hidden=!!over;
  const mk=infilFx?.markers;
  if(!mk||over){infilUi.obj.el.hidden=true;infilUi.inc.el.hidden=true;return;}
  infilPlaceMarker(infilUi.obj,mk.obj,mk.obj.label);
  infilPlaceMarker(infilUi.inc,mk.inc,mk.inc.label);
}
// Pickup toasts: icon + name in rarity colour under the bag panel; stack of at most 3, each fades after TOAST_MS.
let pickupToasts=[];
function placePickupToasts(){const bp=$('.bag-panel'),c=$('#pickup-toasts');if(bp&&c&&bp.offsetHeight){c.style.top=`${bp.offsetTop+bp.offsetHeight+6}px`;c.style.left=`${bp.offsetLeft}px`;}}
function renderPickupToasts(){
  let c=$('#pickup-toasts');if(!c){c=document.createElement('div');c.id='pickup-toasts';c.setAttribute('role','status');c.setAttribute('aria-live','polite');viewport.append(c);}
  const now=gameClock();pickupToasts=liveToasts(pickupToasts,now);
  const keep=new Set(pickupToasts.map(t=>String(t.id)));
  for(const el of [...c.children])if(!keep.has(el.dataset.id))el.remove();
  for(const t of pickupToasts){
    let el=c.querySelector(`[data-id="${t.id}"]`);
    if(!el){
      el=document.createElement('div');el.className=t.quiet?'pickup-toast pt-quiet':'pickup-toast pt-find';el.dataset.id=t.id;el.dataset.item=t.item;el.style.setProperty('--rc',RARITY_COLORS[rarityOf(t.item)]);
      const head=document.createElement('div');head.className='pt-head';head.append(svgIcon(MATERIALS[t.item]?.icon??'pickup'),document.createElement('span'));
      const value=document.createElement('small');value.className='pt-value';
      const needed=document.createElement('b');needed.className='pt-needed';
      el.append(head,value,needed);c.append(el);
    }
    else{el.style.animation='none';void el.offsetWidth;el.style.animation='';}
    const [head,value,needed]=el.children;
    head.lastChild.textContent=`${ITEM_NAMES[t.item]??t.item}${t.n>1?` x${t.n}`:''}`;
    value.textContent=t.value||'';value.hidden=!t.value;
    needed.textContent=t.neededFor||'';needed.hidden=!t.neededFor;
  }
  placePickupToasts();
  clearTimeout(renderPickupToasts.timer);renderPickupToasts.timer=setTimeout(()=>{if(pickupToasts.some(t=>gameClock()-t.at>=TOAST_MS)||c.children.length)renderPickupToasts();},TOAST_MS+40);
}
function pickupToast(item){
  // Quiet finds (data: DATA.lootFeel.quietRarities): one line, no value. "Needed for" still shows: it is the reason to care.
  const quiet=globalThis.DATA?.lootFeel?.quietRarities?.includes(rarityOf(item))??false;
  const extra={value:quiet?'':sellValueText(item),neededFor:neededForText(launch.goal,round.bag,item),quiet};
  pickupToasts=pushPickup(pickupToasts,item,gameClock(),extra);renderPickupToasts();
  // PRB-151: first-ever pickup of a material speaks through the shared BIT card (ui/bit-card.js),
  // not a plain notice -- drop the leading "BIT: " from hintText since the card already shows BIT.
  const bitLine=bitAlong ? materialPickupBitLine(item,launch) : null;
  if(bitLine){skipNextCarryPulse=true;globalThis.PRBitCard?.show({id:'mat:'+item,text:bitLine.replace(/^BIT:\s*/,''),mood:'happy'});}
}
// v2.4: a shield-only hit (e.g. Scout Rig soaking 10 damage) can consume the spent armor and shrink
// bagCapacity without ever moving health, so the HUD refresh must watch all four, not just health.
function combatSnapshot(round){return {health:round.health,shield:round.shield,armor:round.equip?.armor??null,bagCapacity:round.bagCapacity};}
function combatSnapshotChanged(before,round){const after=combatSnapshot(round);return before.health!==after.health||before.shield!==after.shield||before.armor!==after.armor||before.bagCapacity!==after.bagCapacity;}
function updateHUD(){
  placeKitButton();placePickupToasts();renderQuestChip();
  renderGoalTracker();
  renderBackpackHUD();
  {const n=carriedCount(round),cap=bagCapacityOf(round),full=n>=cap;$('#bag-count').textContent=`${n}/${cap}`;$('#open-bag').classList.toggle('full',full);$('#open-bag').setAttribute('aria-label',`Open bag, ${n} of ${cap}, at risk until extract${round.levelsCleared?', carried':''}`);}
  renderInventory();
  const level=displayLevel(round,resultPending||round.reason==='extract'),lit=level.nodes.filter(n=>n.active).length,open=!round.over&&(round.depth?!!round.depth.extractOpen:level.big?exitIsOpen({...round,level:{...level,extracts:[level.exit]}}):level.nodes.every(n=>n.active));
  {const s=$('#shield-hud');if(s){s.hidden=!(round.maxShield>0);$('#shield-value').textContent=round.shield;s.classList.toggle('broken',round.shield<=0);}}
  viewport.classList.toggle('low-hp',round.health>0&&round.health<=25);
  // Depth Raid: node/gate progress is irrelevant -- #level-corner stays hidden for the whole raid
  // so the 2/3 node counter cannot leak (Robert's v2.28.57 live shot).
  if(round.depth)$('#level-corner').hidden=true;else renderRoomBox(level);
  renderDepthHud();
  for(const v of world.nodes){v.label.el.classList.toggle('done',v.node.active);v.label.caption.textContent=v.node.ftueBit?(v.node.active?"BIT FOUND":"SIGNAL"):nodeCaption(v.node,gameClock());if(round.depth)v.label.el.hidden=!v.node.depthTerminal||v.node.depthArea!==round.depth.zone;}
  const depthExit=round.depth?(round.level.depthExits?.[round.depth.zone-1]??round.level.exit):round.level.exit;
  if(world.exitLabel&&depthExit)world.exitLabel.point.set(depthExit.x,1.8,depthExit.z);
  // Depth Raid: keep the CURRENT area's hatch labelled (locked or open) so the last wing is findable.
  // Only hide it after the raid is fully cleared. Pre-v2.28.61 this hid the label until extractOpen,
  // and the 3D hatch itself stayed in area 1.
  const hideExit=!!(round.depth&&round.cleared);
  world.exitLabel.el.hidden=hideExit;
  world.exitLabel.el.classList.toggle('done',open);
  world.exitLabel.caption.textContent=round.cleared?(round.depth?'ALL AREAS CLEARED':'ALL LEVELS CLEARED'):open?(round.ftue?'EXTRACT - WALK IN':(level.number===3||round.depth)?'EXTRACT · WALK IN':'EXIT · OPEN'):(round.depth?'EXTRACT · CLEAR THE AREA':'EXIT · LOCKED');
  const justOpened=world.setExit(open);
  // The first exit update after a level is built only syncs the hatch: a Depth Raid's extract is open from the
  // start, and announcing it then played "extraction marked" on every raid start (owner, 15 Dec 2026).
  const firstSync=world.exitSynced!==true;world.exitSynced=true;
  if(open&&(level.number===3||round.depth)&&!level.extractToastShown){level.extractToastShown=true;if(!firstSync)showExtractToast();}
  else if(justOpened&&!firstSync)audioEvent('extract-revealed');
  if(!resultPending)setCollisions();
}
// Bag and NEED rows are icon tiles: item icon + count (bag) or have/need (goal). Names live in the tile title.
function itemTile(id,text,cls=''){const t=document.createElement('span');t.className=`item-tile ${cls}`.trim();t.title=ITEM_NAMES[id]??MATERIALS[id]?.name??id;t.dataset.item=id;
  const r=rarityOf(id);t.style.setProperty('--rc',RARITY_COLORS[r]);t.append(svgIcon(MATERIALS[id]?.icon??'pickup'));const b=document.createElement('b');b.textContent=text;t.append(b);return t;}
// v2.0 weapon backpack: tap a stashed weapon to compare before confirming; the one it replaces stays in the backpack.
function renderBackpackHUD(){
  const row=$('#backpack-row'),tiles=$('#backpack-tiles');if(!row||!tiles)return;
  const list=round.backpack??[],key=JSON.stringify(list);
  row.hidden=!list.length;
  if(tiles.dataset.tiles===key)return;tiles.dataset.tiles=key;tiles.replaceChildren();
  list.forEach((id,i)=>{
    const b=document.createElement('button');b.type='button';b.className='item-tile';
    b.title=`${ITEM_NAMES[id]??id} · tap to compare`;b.setAttribute('aria-label',`${ITEM_NAMES[id]??id} in backpack, tap to compare`);
    b.style.setProperty('--rc',RARITY_COLORS[rarityOf(id)]);b.append(svgIcon(MATERIALS[id]?.icon??'pickup'));
    b.onclick=()=>showBackpackWeapon(i);
    tiles.append(b);
  });
}
function renderGoalTracker(){
  // FTUE raid: the scripted intro room already carries one goal marker at a time (loot labels,
  // GATE CONTROL, EXIT) -- the crafting-goal HUD pill would be a second, meta-only goal on screen.
  if(!launch.goal||launch.ftue)return;
  // v1.59: lives inside the bag panel (it used to cover the bag panel and its Open bag button).
  let el=$('#raid-goal');if(!el){el=document.createElement('div');el.id='raid-goal';el.setAttribute('aria-label','Upgrade materials');($('.bag-panel')??viewport).append(el);}
  const extracted=round.over&&['extract','complete'].includes(round.reason);
  const p=goalProgress(launch.goal,extracted?round.extracted:round.bag),key=JSON.stringify([p,round.over,extracted]);
  if(el.dataset.state===key)return;el.dataset.state=key;el.replaceChildren();refreshNeededLabels();
  const title=document.createElement('b');title.textContent=`NEED · ${launch.goal.name} L${launch.goal.level}`;el.append(title);

  const row=document.createElement('div');row.className='need-tiles';
  for(const part of p.parts){const line=itemTile(part.id,`${Math.min(part.need,part.secured+part.carried)}/${part.need}`,part.remaining===0?'done':'');line.title=`${part.name}: home ${part.secured} + ${extracted?'secured':'bag'} ${part.carried}`;row.append(line);}
  el.append(row);
  const state=document.createElement('small');state.textContent=round.over?(extracted?(p.enoughCarried?'SECURED · ACTIVATE IN BASE':'Secured · keep collecting next raid'):'BAG LOST · HOME SUPPLIES KEPT'):p.secured?'Already secured at home':p.enoughCarried?'ENOUGH CARRIED · EXTRACT TO SECURE':'Collect supplies · bag is at risk';if(round.over||p.enoughCarried||p.secured)el.append(state);el.classList.toggle('enough',p.enoughCarried);
  placeKitButton();
  if(round.lastPickup&&gameClock()-round.lastPickup.at<3000){
    const part=p.parts.find(p=>p.id===round.lastPickup.item);if(part){let toast=$('#goal-pickup');if(!toast){toast=document.createElement('div');toast.id='goal-pickup';toast.setAttribute('role','status');viewport.append(toast);}setIconText(toast,part.icon,`${part.name} ${Math.min(part.need,part.secured+part.carried)}/${part.need}${p.enoughCarried?' · enough carried — extract':` · for ${launch.goal.name}`}`);toast.hidden=false;clearTimeout(toast.hideTimer);toast.hideTimer=setTimeout(()=>toast.hidden=true,2200);}
  }
}
// v1.59: loot the tracked upgrade still needs is marked on its label (owner: show what you actually need in raid).
function neededItem(item){if(!launch.goal||!round)return false;const p=goalProgress(launch.goal,round.bag);return p.parts.some(part=>part.remaining>0&&(part.id===item||(part.kind==='currency'&&globalThis.DATA.items.find(i=>i.id===item)?.grantsCurrency?.[part.id])));}
function refreshNeededLabels(){for(const v of world?.lootBoxes??[])if(v.label&&v.loot.revealed&&!v.loot.collected)setLootText(v);}
const lootIcon=item=>MATERIALS[item]?.icon??(item==='keycard'?'unlock':'pickup');
function labelLoot(v){v.label=makeLabel('?',new THREE.Vector3(v.loot.x,.7,v.loot.z),`${v.loot.marked?'loot-label marked-loot':'loot-label'}${v.loot.item==='keycard'?' keycard-loot':''}`,'loot','?');setLootText(v);}
function setLootText(v){const l=v.label,r=rarityOf(v.loot.item);l.el.dataset.rarity=v.loot.revealed?r:'unknown';
  if(l.el._useEl){const info=v.loot.revealed?globalThis.DATA?.itemInfo?.(v.loot.item):null;l.el._useEl.textContent=info?.line??'';l.size=null;}
  if(!v.loot.revealed){l.caption.textContent='SUPPLY CACHE · APPROACH TO IDENTIFY';l.shortEl.textContent='SUPPLY CACHE';return;}
  const n=(ITEM_NAMES[v.loot.item]??(v.loot.item==='keycard'?'Keycard':'Ammo'))+(v.loot.quantity>1?` x${v.loot.quantity}`:'')+(v.loot.contents?.length?` +${v.loot.contents.length} ITEMS`:''),a=lootAction(round,v.loot.item),need=neededItem(v.loot.item);l.el.classList.toggle('needed-loot',need);setIconText(l.caption,lootIcon(v.loot.item),`${need?'NEEDED · ':''}${v.loot.source==='Radio crate'?'Radio crate · ':''}${n} · ${a.text}${v.loot.optional?' · OPTIONAL':''}`);setIconText(l.shortEl,lootIcon(v.loot.item),`${need?'NEEDED · ':''}${n}`);l.el.classList.toggle('slot-full',a.full);if(v.loot.source)l.el.title=v.loot.source;}
// kit count changed: refresh health kit labels (COLLECT / SLOT FULL)
// perf 2.29.1: called every frame from renderKitHUD. The medkit labels only change with the kit count or when
// a medkit box is revealed, collected or added, so they are rewritten (and re-measured) only then.
function refreshKitLabels(){
  let sig=`${round?.seed}|${round?.kit?.medkit??0}|${round?.bag?.medkit??0}`;
  for(const v of world?.lootBoxes??[])if(v.label&&v.loot.item==='medkit'&&!v.loot.collected)sig+=`|${v.loot.id}${v.loot.revealed?'r':'h'}${v.loot.quantity??1}`; // hot-ok: a handful of medkit boxes
  if(sig===refreshKitLabels.sig)return;refreshKitLabels.sig=sig;
  for(const v of world?.lootBoxes??[])if(v.label&&v.loot.item==='medkit'&&!v.loot.collected)setLootText(v);
}
function renderInventory(){
  // Backpack gear/weapons share these slots (v2.4): the material rows only fill the capacity left over.
  const items=bagItems(round.bag),list=$('#inventory-slots'),materialSlots=Math.max(items.length,bagCapacityOf(round)-(round.backpack?.length??0));
  list.replaceChildren();
  $('#inventory-count').textContent=`${carriedCount(round)} / ${bagCapacityOf(round)} slots`;
  for(let i=0;i<materialSlots;i++){
    const row=document.createElement('div'),name=document.createElement('span'),item=items[i];row.className='inventory-slot';setIconText(name,item?MATERIALS[item]?.icon??'pickup':'',`${i+1} · ${item?ITEM_NAMES[item]:'Empty'}`);row.append(name);
    if(item){const rr=rarityOf(item);row.dataset.rarity=rr;row.style.setProperty('--rc',RARITY_COLORS[rr]);
      if(item==='medkit'){const use=document.createElement('button');use.textContent=`Use +${RULES.rewards.medkitHealth} HP`;use.disabled=round.health>=100;use.onclick=()=>{useHealthKit(round,gameClock());updateHUD();};row.append(use);}
      const drop=document.createElement('button');drop.textContent='Drop';drop.onclick=()=>{const box=dropItem(round,item,position,gameClock());if(box){box.revealed=true;labelLoot(world.addLoot(box));};updateHUD();};row.append(drop);
    }
    list.append(row);
  }
}
bindHUDTap($('#use-kit'),()=>useKit());
$('#open-bag').onclick=()=>{if(typeof replayUnsupported==='function')replayUnsupported('inventory');if(round.over||inputPaused(round)||resultPending)return;if(round.bagFull&&nearBlocked()){showSwap();return;}clearInput();renderInventory();$('#inventory').hidden=false;globalThis.PR_PLAYTEST?.ui('inventory');};
$('#close-bag').onclick=()=>{$('#inventory').hidden=true;clearInput();};
// shared popup: tap on the backdrop closes the bag too
$('#inventory').addEventListener('click',e=>{if(e.target===$('#inventory'))$('#close-bag').onclick();});
function renderEnemyFeedback(clock){
  for(const v of world.enemies){
    const alive=v.enemy.health>0&&v.enemy.active!==false;
    // Kill readability (docs/design-combat-feel-oct28.md §2.1.3): collapse + scale to 0 over deathAnimMs,
    // a particle burst in the enemy's colour (reusing world.burst, fired once from the hitFeel handler above),
    // and a white mesh flash (own material, not the shared body cache) on every hit, not just the DOM label.
    const diedAge=clock-(v.enemy.diedAt??Infinity),dying=diedAge>=0&&diedAge<RULES.feedback.deathAnimMs;
    v.group.visible=alive||dying;v.group.position.set(v.enemy.x,0,v.enemy.z);v.group.rotation.y=v.enemy.facing??Math.atan2(position.x-v.enemy.x,position.z-v.enemy.z);
    if(dying){const t=Math.min(1,diedAge/RULES.feedback.deathAnimMs);v.group.scale.setScalar(Math.max(0,1-t));v.group.rotation.x=t*1.2;}
    else{const base=v.enemy.infilHeavy?1.3:1,ha=clock-(v.enemy.lastHitAt??-Infinity),HIT_POP_MS=140;v.group.rotation.x=0;
      // Hit pop (visual only): squash-and-stretch plus a short knock away from the player, back to rest
      // in HIT_POP_MS. Collision and AI keep using enemy.x/z untouched.
      if(alive&&ha>=0&&ha<HIT_POP_MS){const e=1-ha/HIT_POP_MS,k=e*e,dx=v.enemy.x-position.x,dz=v.enemy.z-position.z,dl=Math.hypot(dx,dz)||1;
        v.group.scale.set(base*(1+.2*k),base*(1-.16*k),base*(1+.2*k));v.group.position.x+=dx/dl*.16*k;v.group.position.z+=dz/dl*.16*k;}
      else v.group.scale.setScalar(base);}
    animateEnemyModel(v,clock);
    // PRB-14: a powered-down sleeper sits on its charging dock with its optics dark.
    if(v.enemy.stealth){const dark=v.enemy.stealth.state==='asleep'&&alive;const parts=v.enemyModel?.parts;
      for(const name of INFIL_OPTIC_PARTS)if(parts?.[name])parts[name].visible=!dark;
      if(v.eye&&!v.enemyModel)v.eye.visible=!dark;if(dark){v.group.position.y=.08;v.group.rotation.x=.12;}}
    if(v.meshFlash){const fa=clock-(v.enemy.lastHitAt??-Infinity);v.meshFlash.material.opacity=fa<RULES.feedback.meshFlashMs?Math.max(0,.85*(1-fa/RULES.feedback.meshFlashMs)):0;}
    if(v.beam){const bn=nodeById(round.level.nodes,v.enemy.node);v.beam.visible=alive&&v.enemy.health>0&&!!bn?.shielded&&clock>=(bn?.shieldDownUntil??0);}
    if(v.shield)v.shield.visible=alive&&!v.enemy.introGuard&&(!isShieldTurret(v.enemy)||!v.enemyModel&&clock>=(v.enemy.shieldDownUntil??0));
    // distracted by a decoy: the visor turns cyan (system colour of the decoy) so the state reads without the label
    if(v.eye){const lured=!!v.enemy.lureTarget&&gameClock()<(v.enemy.lureUntil??0);v.eye.material.color.set(lured?TOOL_CYAN:'#E4705F');}
    // blocked shot: the plate flashes bright (spark) for a moment; first block explains the counter once
    if(v.shield){const ba=clock-(v.enemy.blockedAt??-Infinity);v.shield.material.opacity=ba<220?.95:.5;if(ba<220)firstHint('shield','Front shield blocks shots from the front. Flank to the side or back.');}
    if(v.cone){const e=v.enemy,s=e.sight||RULES.encounters.patrol.coneRange;v.cone.visible=alive&&!e.aggro;v.cone.scale.set(s,1,s);v.coneFill.material.opacity=e.alertAt!=null?.5:.2;}
    v.label.point.set(v.enemy.x,v.labelY??1.7,v.enemy.z);const winding=alive&&(v.enemy.windupAt!=null||v.enemy.alertAt!=null);v.label.el.classList.toggle('winding',winding);v.label.el.classList.toggle('stunned',alive&&clock<(v.enemy.stunnedUntil??0));{const text=enemyStateText(v.enemy);if(v.label.caption.textContent!==text)v.label.caption.textContent=text;}v.label.defeated=!alive;
    // perf 2.29.1: renderLabels owns an enemy label's visibility (it runs later this frame and never reads
    // `obscured` for enemies), so this no longer un-hides every label each frame only for renderLabels to hide the
    // off-screen ones again (two style invalidations per enemy per frame), nor ray-traces every enemy against the walls.
    v.label.obscured=false;if(!alive)v.label.el.hidden=true;
    // Floor geometry is local to the actor; committed aim cancels its rotation.
    const T=RULES.shooting.telegraphs,e=v.enemy;
    if(e.frontShield&&!e.introGuard){
      if(!v.shieldFloor){
        // hot-ok-begin: one-time lazy creation of the shield floor arc
        const points=[],half=e.frontShield*Math.PI/180;
        for(let i=0;i<=T.arcSegments;i++){const a=-half+2*half*i/T.arcSegments;points.push(new THREE.Vector3(Math.sin(a)*T.shieldRadius,T.floorHeight,Math.cos(a)*T.shieldRadius));}
        v.shieldFloor=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:e.encounter==='shield_turret'?ENEMY_COLORS.shield:TOOL_CORAL,transparent:true}));v.group.add(v.shieldFloor);
        // hot-ok-end
      }
      v.shieldFloor.visible=alive&&(e.encounter!=='shield_turret'||clock>=(e.shieldDownUntil??0));v.shieldFloor.material.opacity=e.attackPhase==='warning'?T.shieldBrightOpacity:T.shieldDimOpacity;
    }
    if(!e.introGuard&&e.encounter!=='guard'&&e.encounter!=='turret'&&e.encounter!=='shield_turret'&&e.type!=='generator'&&e.type!=='thrower'){
      // hot-ok: one-time lazy creation
      if(!v.aimFloor){v.aimFloor=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),new THREE.LineBasicMaterial({color:TOOL_CORAL,transparent:true,opacity:T.lineOpacity}));v.aimFloor.frustumCulled=false;v.group.add(v.aimFloor);}
      v.aimFloor.visible=alive&&e.windupAt!=null&&!!e.attackTarget;
      v.aimFloor.material.opacity=e.aimTracks&&clock<e.aimLockAt?T.lineTrackOpacity:T.lineOpacity; // faint while it follows you, solid once it is locked
      if(v.aimFloor.visible){
        const dir=hotEnemyDir;dir.x=e.attackTarget.x-e.x;dir.z=e.attackTarget.z-e.z;const range=e.type==='rusher'&&!e.swarm?T.chargerRange:RULES.combat.range*(e.rangeMul??1),end=aimEndpoint(e,dir,range,solids),pos=v.aimFloor.geometry.attributes.position;
        pos.setXYZ(0,0,T.floorHeight,0);pos.setXYZ(1,end.x-e.x,T.floorHeight,end.z-e.z);pos.needsUpdate=true;v.aimFloor.rotation.y=-v.group.rotation.y;
      }
    }
    if(v.enemy.introGuard||v.enemy.encounter==='guard'||v.enemy.encounter==='turret'||isShieldTurret(v.enemy)){
      if(!v.intent){ // hot-ok-begin: one-time lazy creation
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(18),3));
        v.intent=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:TOOL_CORAL,transparent:true,opacity:.85}));v.intent.renderOrder=4;v.intent.frustumCulled=false;v.group.add(v.intent);
      } // hot-ok-end
      const turretWarning=(v.enemy.encounter==='turret'||isShieldTurret(v.enemy))&&!v.enemy.introGuard&&v.enemy.attackPhase==='warning';
      const directions=guardShotDirections(v.enemy);v.intent.visible=alive&&directions.length>0&&(turretWarning||v.enemy.attackPhase==='warning'||v.enemy.attackPhase==='burst');
      if(turretWarning&&!v.turretWarning){v.turretWarning=createTurretWarning(TOOL_CORAL);v.group.add(v.turretWarning);}
      if(v.turretWarning){
        v.turretWarning.visible=turretWarning&&v.intent.visible;
        if(v.turretWarning.visible)updateTurretWarning(v.turretWarning,directions,RULES.combat.range*(v.enemy.rangeMul??1),v.group.rotation.y,clock,v.enemy.windupAt,RULES.encounters.turret.warningMs);
      }
      if(turretWarning)v.intent.visible=false;
      if(v.intent.visible){
        const pos=v.intent.geometry.attributes.position;
        for(let i=0;i<directions.length;i++){const end=aimEndpoint(v.enemy,directions[i],RULES.combat.range*(v.enemy.rangeMul??1),solids);pos.setXYZ(i*2,0,.12,0);pos.setXYZ(i*2+1,end.x-v.enemy.x,.12,end.z-v.enemy.z);}
        pos.needsUpdate=true;v.intent.geometry.setDrawRange(0,directions.length*2);v.intent.rotation.y=-v.group.rotation.y;
      }
    }
    if(v.healthBar._hp!==v.enemy.health){v.healthBar._hp=v.enemy.health;v.healthBar.setAttribute('aria-valuenow',v.enemy.health);}renderHealthSegments(v.healthSegments,v.enemy.health,v.maxHealth);
    const age=clock-(v.enemy.lastHitAt??-Infinity);v.flash.defeated=age>=RULES.feedback.hitFlashMs||v.enemy.active===false;
    v.flash.point.set(v.enemy.x,.65,v.enemy.z);setOpacity(v.flash.el,Math.max(0,1-age/RULES.feedback.hitFlashMs));
    v.flash.el.classList.toggle('flashing',!v.flash.defeated);
    // a shot stopped by the guard's front shield reads BLOCKED instead of a damage number
    const blocked=(v.enemy.blockedAt??-Infinity)>(v.enemy.lastHitAt??-Infinity),dage=blocked?clock-v.enemy.blockedAt:age;
    v.damage.defeated=dage>=RULES.feedback.damageNumberMs||v.enemy.active===false;
    const weak=clock-(v.enemy.weakMarkerAt??-Infinity)<RULES.shooting.weakSides.markerMs?v.enemy.weakMarker:null;
    {const text=blocked?(isShieldTurret(v.enemy)?'SHIELDED':'BLOCKED'):weak??damageText(v.enemy.lastDamage??0);if(v.damage.caption.textContent!==text)v.damage.caption.textContent=text;}
    if(isShieldTurret(v.enemy))v.damage.caption.style.color=blocked?ENEMY_COLORS.shield:ENEMY_COLORS.damage;
    v.damage.point.set(v.enemy.x,1+Math.min(1,dage/RULES.feedback.damageNumberMs)*.7,v.enemy.z);
    setOpacity(v.damage.el,Math.max(0,1-dage/RULES.feedback.damageNumberMs));
  }
}
// Encounter labels: the locked door says what it needs; the spawn point warns ("!") for 1 s before the swarm bursts out.
function renderEncounterLabels(clock){
  for(const e of encounterLabels){const l=e.label;
    if(e.door?.infilVaultDoor||e.door?.infilGate||e.door?.infilBulkhead||e.door?.infilHangarSeal||e.door?.infilColor){
      const d=e.door,hk=round.gadgets?.hack,req=doorRequirement(round,d,(infilDoorOpts.jack=bitAlong,infilDoorOpts.now=clock,infilDoorOpts));
      const txt=req?(d.infilVaultDoor&&hk?.active?INFIL_HACK_TEXT[Math.round(hk.progress*10)]:req.label):d.infilGate?'GATE · OPEN':'OPEN';
      setIconText(l.caption,req?'lock':'unlock',txt);setIconText(l.shortEl,req?'lock':'unlock',req?req.short:'');
      l.el.classList.toggle('done',!d.locked);l.defeated=!d.locked&&(d.infilBulkhead||!d.openedAt||clock-d.openedAt>2500);continue;}
    if(e.door){const d=e.door,icon=d.locked?'lock':'unlock';
      const depthLocked=d.depth&&d.locked,depthOpen=d.depth&&!d.locked;

      setIconText(l.caption,icon,depthOpen?'DOOR · OPEN':depthLocked?'SEALED: CLEAR THE AREA OR HACK THE TERMINAL':!d.locked?'DOOR · OPEN':round.keys?.includes(d.key)?'LOCKED · WALK UP TO USE THE KEYCARD':'LOCKED · KEYCARD NEEDED');
      setIconText(l.shortEl,icon,depthLocked?(round.keys?.includes(d.key)?'KEYCARD: WALK TO DOOR':'SEALED: CLEAR OR HACK'):d.locked?'DOOR':'');l.el.classList.toggle('done',!d.locked);l.defeated=!d.locked&&!!d.openedAt&&clock-d.openedAt>2500;}
    else{const warn=e.sp.state==='warning';
      setIconText(l.caption,warn?'warning':'threat',warn?'! SWARM INCOMING':'SPAWN POINT');setIconText(l.shortEl,'threat','');
      l.el.classList.toggle('winding',warn);l.defeated=e.sp.state==='spawned';}
  }
}

function depthJambAssist(level,pos,delta){
  if(!level?.depth)return delta;
  const m=Math.hypot(delta.x,delta.z);if(m<1e-6)return delta;
  const mouths=[];
  // Only true thin openings (door planes, room doorway gaps) get the centering pull -- a door's
  // short axis is its wall thickness, so a rectangle only qualifies when one side is thin. The
  // open corridor floors (level.corridors/deadEnds) are not openings: their "short" side is the
  // full 2.4 m clear width and their "long" side is the corridor's entire length, so the same
  // wide/thin math used for a real door instead read the whole corridor as one giant doorway and
  // fought the player's forward movement along its entire length (v2.28.66: Robert 22 Nov 2026,
  // stuck walking straight down the area-1/area-2 connector).
  for(const door of level.doors??[])if(door&&typeof door.x==='number'&&Math.min(door.w,door.d)<=1)mouths.push(door);
  for(const room of level.rooms??[]){
    for(const dir of room.doors??[]){
      if(!dir||typeof dir.x!=='number'||'w' in dir||'id' in dir)continue;
      if(Math.abs(dir.x)+Math.abs(dir.z??0)>1.01)continue;
      const alongX=dir.x!==0;
      mouths.push({x:room.x+dir.x*(room.w/2),z:room.z+dir.z*(room.d/2),w:alongX?0.4:3.2,d:alongX?3.2:0.4});
    }
  }
  for(const door of mouths){
    const alongX=door.w>=door.d,lat=alongX?pos.x-door.x:pos.z-door.z,dep=alongX?pos.z-door.z:pos.x-door.x;
    const half=Math.max(door.w,door.d)/2;
    if(Math.abs(dep)>1.6||Math.abs(lat)<.02||Math.abs(lat)>half+0.25)continue;
    // Center only an approach through the opening. A parallel step used to lose
    // up to 85% of its speed, and walking away still pulled toward the jamb.
    const normal=alongX?delta.z:delta.x,lateral=alongX?delta.x:delta.z;
    if(Math.abs(normal)<Math.abs(lateral)||dep*normal>0)continue;
    const pull=-Math.sign(lat)*Math.min(Math.abs(lat),m*.85);
    return alongX?{x:delta.x+pull,z:delta.z}:{x:delta.x,z:delta.z+pull};
  }
  return delta;
}
// ---- Encounter hints: one short notice per encounter type, ever (remembered in localStorage) ----
const ENC_HINT_KEY='nodspel.encounter-hints.v1';let seenHints=null,noticeUntil=0;
function loadSeenHints(){if(seenHints)return seenHints;seenHints={};try{Object.assign(seenHints,JSON.parse(localStorage.getItem(ENC_HINT_KEY)||'{}'));}catch{}return seenHints;}
function markHintSeen(type){const s=loadSeenHints();s[type]=1;try{localStorage.setItem(ENC_HINT_KEY,JSON.stringify(s));}catch{}}
function notice(text,ms=4200){let el=$('#encounter-hint');if(!el){el=document.createElement('div');el.id='encounter-hint';el.className='encounter-hint';el.setAttribute('role','status');$('#viewport').append(el);}
  // restart the fade (the element is reused; a finished `forwards` animation would leave it invisible)
  el.textContent=text;el.hidden=false;el.style.animation='none';void el.offsetWidth;el.style.animation='';el.style.animationDuration=`${ms}ms`;noticeUntil=gameClock()+ms;clearTimeout(notice.t);notice.t=setTimeout(()=>{el.hidden=true;},ms);}
function checkEncounterHints(clock){
  if(clock<noticeUntil)return;const seen=loadSeenHints();
  for(const enc of encountersOf(round.level)){
    if(seen[enc.type]||Math.hypot(position.x-enc.x,position.z-enc.z)>RULES.encounters.hintRange)continue;
    markHintSeen(enc.type);notice(hintFor(enc.type));return;}
}
// ---- Fuel drum BIT intro (docs/bit-narrator.md): first sight of a drum, once per profile ----
// Session-scoped (not reset on a FTUE in-place retry): a death mid-FTUE never hands off a RaidResult,
// so re-showing on every retry inside the same tab would be noisy even though it is harmless.
let drumIntroShownThisSession=false;
function drumIntroSeen(){
  try{return !!JSON.parse(localStorage.getItem('pr_meta_save'))?.bitCardsSeen?.fuel_drum_intro;}catch{return false;}
}
function checkDrumIntro(){
  if(!bitAlong)return;
  if(drumIntroShownThisSession)return;
  const line=fuelDrumBitLine(round,position,drumIntroSeen());
  if(!line)return;
  drumIntroShownThisSession=true;(round.bitSeen??=[]).push('fuel_drum_intro');
  globalThis.PRBitCard?.show({id:'fuel_drum_intro',text:line,mood:'skeptical'});
}
let padIntroShownThisSession=false;
const padIntroSeenAtLaunch=(()=>{try{return !!JSON.parse(localStorage.getItem('pr_meta_save'))?.bitCardsSeen?.power_pad_intro;}catch{return false;}})();
function checkPadIntro(clock){
  if(!bitAlong)return;
  if(padIntroShownThisSession||globalThis.PRBitCard?.isOpen())return;
  if(!round.level.hazards?.length)return;
  const line=powerPadBitLine(round,position,padIntroSeenAtLaunch,solids,clock);if(!line)return;
  padIntroShownThisSession=true;(round.bitSeen??=[]).push('power_pad_intro');
  globalThis.PRBitCard?.show({id:'power_pad_intro',text:line,mood:'skeptical'});
}
let shelfIntroShownThisSession=false;
const shelfIntroSeenAtLaunch=(()=>{try{return !!JSON.parse(localStorage.getItem('pr_meta_save'))?.bitCardsSeen?.shelf_intro;}catch{return false;}})();
function checkShelfIntro(){
  if(!bitAlong)return;
  if(shelfIntroShownThisSession||globalThis.PRBitCard?.isOpen()||!globalThis.PRBitCard)return;
  const line=shelfBitLine(round,position,shelfIntroSeenAtLaunch,solids);if(!line)return;
  shelfIntroShownThisSession=true;(round.bitSeen??=[]).push('shelf_intro');
  globalThis.PRBitCard.show({id:'shelf_intro',text:line,mood:'skeptical'});
}
// Depth Raid prototype (PR1, docs/bit-narrator.md, bug-lint bit-introduces-systems-first): BIT speaks
// BEFORE the zone timer/pips/beam ever appear, once per profile (same bitCardsSeen pattern as
// power_pad_intro/shelf_intro/fuel_drum_intro). A profile that already saw it (or has no BIT along)
// reveals the HUD immediately -- there is nothing to wait for.
const depthIntroSeenAtLaunch=(()=>{try{return !!JSON.parse(localStorage.getItem('pr_meta_save'))?.bitCardsSeen?.[AREA_SEL==='archipelago'?DEPTH.bitLines.archipelagoIntroId:DEPTH.bitLines.introId];}catch{return false;}})();
function maybeIntroduceDepth(){
  // Introduce the always-open beam at raid start without pausing combat.
  if(!round.depth)return;
  const introId=round.infiltrate?(round.level?.infil?.lines??INFIL_LINES).introId:round.level?.archipelago?DEPTH.bitLines.archipelagoIntroId:DEPTH.bitLines.introId;
  const intro=round.infiltrate?(round.level?.infil?.lines??INFIL_LINES).intro:round.level?.archipelago?DEPTH.bitLines.archipelagoIntro:DEPTH.bitLines.intro;
  depthHudRevealed=true;renderDepthHud();
  // A reset after the line already played this session (e.g. the first-run tutorial overlay's
  // start tap re-rolls the round) still owes the seen-id to this round's result, or the "once"
  // line would replay next raid. Never play it behind the tutorial overlay either.
  if(depthIntroShownThisSession){if(!(round.bitSeen??=[]).includes(introId))round.bitSeen.push(introId);return;}
  if(!tutorialOpen&&bitAlong&&!(round.infiltrate?bitCardSeen(introId):depthIntroSeenAtLaunch)&&globalThis.PRBitCard){
    depthIntroShownThisSession=true;(round.bitSeen??=[]).push(introId);
    globalThis.PRBitCard.show({id:introId,text:intro,mood:'skeptical'});
    if(round.infiltrate)infilBit('cones');
  }
}
let depthHackIntroduced=false;
function introduceDepthHack(){
  if(depthHackIntroduced||!bitAlong||!globalThis.PRBitCard||globalThis.PRBitCard.isOpen())return;
  const terminal=round.level.depthTerminals?.find(n=>n.depthArea===round.depth.zone);
  if(!terminal||Math.hypot(position.x-terminal.x,position.z-terminal.z)>DEPTH.hack.introRadius)return;
  depthHackIntroduced=true;
  if(!bitCardSeen(DEPTH.bitLines.hackId)){
    (round.bitSeen??=[]).push(DEPTH.bitLines.hackId);
    globalThis.PRBitCard.show({id:DEPTH.bitLines.hackId,text:DEPTH.bitLines.hack,mood:'skeptical'});
  }
}
function bitCardSeen(id){try{return !!JSON.parse(localStorage.getItem('pr_meta_save'))?.bitCardsSeen?.[id];}catch{return false;}}
// Depth Raid (PRB-9 default mode, 28 Nov 2026): #pause-map has no node/room graph to draw for Depth --
// it only needs to prove the current area's extraction beam is lit. One row per area, built once and
// refreshed whenever the pause panel opens (areas only ever move forward, so this never needs a
// per-frame update). Reuses the existing lock/unlock/check icon tokens -- no new art.
function renderDepthPauseMap(){
  if(!round?.depth)return;
  const host=$('#pause-map');
  if(round.level.archipelago){host.innerHTML=archipelagoDepthMapSVG(round.level,round.depth,position);return;}
  let strip=host.querySelector('.depth-pause-map');
  if(!strip){
    strip=document.createElement('div');strip.className='depth-pause-map';strip.setAttribute('aria-label','Area extraction status');
    strip.innerHTML=DEPTH.zoneTimerMs.map((_,i)=>i+1).map(n=>`<div class="depth-pause-area" data-area="${n}"><i aria-hidden="true"></i><b>AREA ${n}</b><small></small></div>`).join('');
    host.append(strip);
  }
  const d=round.depth;
  for(const el of strip.querySelectorAll('.depth-pause-area')){
    const n=Number(el.dataset.area),icon=el.querySelector('i'),small=el.querySelector('small');
    const current=n===d.zone&&d.extractOpen,cleared=d.clearedZones.includes(n);
    el.classList.toggle('done',current);
    el.classList.toggle('depth-pause-area-cleared',!current&&cleared);
    el.classList.toggle('depth-pause-area-pending',n>d.zone);
    icon.replaceChildren(svgIcon(current?'unlock':cleared?'check':n<d.zone?'unlock':'lock'));
    small.textContent=current?'EXTRACT LIT':cleared?'CLEARED':n<d.zone?'PASSED':'SEALED';
  }
}
function onDepthStep(dres){
  if(!dres)return;
  const ms=gameClock()-raidStartClock,d=round.depth;
  // Final stand (DEAD AIR): each wave arrives as one group; the first one comes with the call to hold.
  if(dres==='stand-started'||dres==='stand-wave'){
    recordEvent(runLog,'deadair_stand_wave',{wave:d.standWave,count:d.standWaveCount},ms);
    const last=d.standWave>=round.level.finalStand.waves.length;
    if(dres==='stand-started'){notice('THEY HEARD THE SIGNAL · HOLD THE ZONE',2600);infilBit('stand');recordEvent(runLog,'deadair_stand_start',{},ms);}
    else notice(last?'LAST PUSH · HOLD ON':'MORE INCOMING',1800);
    addShake(last?.22:.12,last?420:260);hapticPulse(last?60:30);
    updateHUD();return;
  }
  if(dres==='area-cleared'){
    recordAreaCleared(runLog,d.zone,d.zoneDurationMs-d.zoneRemainingMs,ms);
    if(d.lastClearCache)labelLoot(world.addLoot(d.lastClearCache));
    notice(d.zone<3?'DOOR OPEN · CLEAR CACHE AT BEAM':'AREA CLEAR · CACHE AT BEAM');
    setCollisions();updateHUD();
  }
  if(dres==='stand-finale'){
    // The payoff: every rusher still up drops in a burst, the screen kicks, then a beat before the result.
    for(const e of d.standFlare??[])world.burst(e.x,e.z,EXTRACT_COLOR,true,1.3);
    world.burst(round.level.exit.x,round.level.exit.z,'#ffffff',true,3);
    addShake(.35,700);hapticPulse(90);void audio.play('impact-wall');
    standDoneUntil=gameClock()+round.level.finalStand.finaleMs+400;
    notice(d.standFlare?.length?`SIGNAL LOCKED · SIGNAL TOOK ${d.standFlare.length}`:'SIGNAL LOCKED',1800);
    recordEvent(runLog,'deadair_stand_finale',{flared:d.standFlare?.length??0},ms);d.standFlare=null;updateHUD();
  }
  if(dres==='hack-start'){
    recordEvent(runLog,'hack_start',{zone:d.zone},ms);
    if(!d.hackSpoken){d.hackSpoken=true;globalThis.PRBitCard?.show({id:'depth_hack_noise',text:DEPTH.bitLines.hackStart,mood:'skeptical'});}
  }
  if(dres==='hack-done'){
    recordEvent(runLog,'hack_done',{zone:d.zone},ms);
    notice('DOOR OPEN');setCollisions();updateHUD();
  }
  if(dres==='area-entered'){
    const passed=d.lastDoorPassed;
    recordChoice(runLog,passed.zone,'deeper',ms);recordDoorPassed(runLog,passed.zone,passed.how,ms);
    recordAreaEntered(runLog,d.zone,ms);
    if(d.zone===2)globalThis.PRBitCard?.show({id:'depth_go_deeper_1',text:DEPTH.bitLines.goDeeper,mood:'skeptical'});
    updateHUD();
  }
  if(dres==='zone-extracted'||dres==='zone3-complete')recordChoice(runLog,d.zone,'extract',ms);
}
let houseLabels=[];
const CONTAINER_NAMES={wardrobe:'WARDROBE',loot_crate:'CRATE',medicine_cabinet:'MEDICINE'};
function renderHouseLabels(){for(const {ref,door,label} of houseLabels){const p=ref.progress??0,done=door?ref.open:ref.searched,busy=!done&&p>0;
  const text=door?(done?'DOOR · OPEN':busy?'OPENING…':'DOOR · STAND CLOSE'):(done?`${CONTAINER_NAMES[ref.kind]} · SEARCHED`:busy?`SEARCHING ${Math.round(p*100)}%`:`SEARCH ${CONTAINER_NAMES[ref.kind]} · STAND CLOSE`);
  if(label.caption.textContent!==text)label.caption.textContent=text;if(!door&&done)setIconText(label.shortEl,'check','');else setIconText(label.shortEl,'',door?(done?'':'DOOR'):'SEARCH');
  label.el.classList.toggle('done',done);label.el.classList.toggle('charging',busy);label.el.dataset.state=done?'done':busy?'busy':'idle';
  label.meter.hidden=!busy;label.meter.setAttribute('aria-valuenow',Math.round(p*100));label.fill.style.width=`${p*100}%`;label.defeated=door&&done&&ref.openedAt&&gameClock()-ref.openedAt>1500;}}
function showExtractToast(){audioEvent('extract-revealed');const t=document.createElement('div');t.id='extract-toast';t.className='area-notice';t.setAttribute('role','status');t.textContent=round.infiltrate?(round.level.infil?.extractText??'EXTRACT · HANGAR, BEHIND THE KEYCARD GATE'):round.depth?'EXTRACT OPEN · walk into the lit hatch':'EXTRACT OPEN · keep looting (bag at risk, timer running) · walk into the exit to extract';document.body.append(t);layoutBottomNotices();setTimeout(()=>{t.remove();layoutBottomNotices();},6000);}
// Shared by the level-load roster and v2.7.0 hunter waves (nodspel/stakes.js), which add enemies mid-raid.
function labelEnemyVisual(v){
  v.maxHealth=v.enemy.health;
  v.label=makeLabel(`${enemyName(v.enemy)} · ${v.enemy.health}`,new THREE.Vector3(v.enemy.x,1.7,v.enemy.z),'enemy-label','enemy');v.label.enemy=v.enemy;
  const bar=document.createElement('div');bar.className='enemy-health-bar';bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Enemy health');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',v.maxHealth);
  v.healthSegments=createHealthSegments(bar,v.maxHealth);v.label.el.append(bar);v.healthBar=bar;
  v.flash=makeLabel('',new THREE.Vector3(v.enemy.x,.65,v.enemy.z),'enemy-hit-flash');v.flash.el.replaceChildren();
  v.damage=makeLabel('',new THREE.Vector3(v.enemy.x,2,v.enemy.z),'enemy-damage');v.damage.defeated=true;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 80 80');svg.setAttribute('aria-hidden','true');
  for(const d of ['M15 8L29 22L20 27L34 41L23 48L34 69','M65 9L53 25L62 31L46 42L57 50L45 72','M4 42L19 35L23 43L36 38','M75 41L61 48L56 39L44 44']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);svg.append(path);}v.flash.el.append(svg);v.flash.defeated=true;
  return v;
}
// New enemies appearing after the level finished loading (hunter waves): give them a mesh + full label rig.
function spawnEnemyVisuals(enemies){for(const enemy of enemies)labelEnemyVisual(world.addEnemy(enemy));}
let bigRuntime=null;
// v2.28.0: Ground Pass 10 is on by default; ?ground=0 disables it.
// Profile follows graphics quality (LOW on mobile/low, HIGH on desktop) unless ?groundProfile= overrides.
const GROUND_V2_PARAMS=new URLSearchParams(location.search);
// The opt-in geological pass supplies its own quiet, vertex-colored surface.
const GROUND_V2=useTexturedGround(AREA_SEL,location.search);
const GROUND_V2_PROFILE=GROUND_V2_PARAMS.has('groundProfile')?(GROUND_V2_PARAMS.get('groundProfile')==='low'?'low':'high'):(QUALITY==='low'?'low':'high');
const GROUND_DEBUG=GROUND_V2 && GROUND_V2_PARAMS.has('groundDebug');
// Start fetching the preview module as soon as this module initializes. The
// same promise is reused to build each level and to preload terrain during boot.
const groundModulePromise=GROUND_V2?import('./ground-preview.js?v=ground-v12-painted'):null;
// Opt-in real-device diagnostics. Reports loading separately from GPU rendering;
// prevents confusing a missing preview with a design problem in the grass color.
function groundStatus(message){
  if(!GROUND_DEBUG)return;
  let box=document.querySelector('#ground-preview-status');
  if(!box){
    box=document.createElement('div');
    box.id='ground-preview-status';
    Object.assign(box.style,{
      position:'fixed',left:'50%',bottom:'8px',transform:'translateX(-50%)',
      padding:'4px 8px',font:'12px monospace',background:'rgba(0,0,0,.85)',
      color:'#3FE0D0',borderRadius:'4px',whiteSpace:'nowrap',
      zIndex:'99999',pointerEvents:'none'
    });
    document.body.append(box);
  }
  box.textContent=message;
}
const SHOCK_PADS=new URLSearchParams(location.search).get('pads')==='1';
const START_ENEMIES=new URLSearchParams(location.search).get('startEnemies')==='1';
let groundPreviewV2=null;
// Preview of asset PRs #184-#186: ?props=1 (archipelago only, visual-only, no colliders).
const PROPS_PREVIEW=GROUND_V2_PARAMS.get('props')==='1';
const propsModulePromise=PROPS_PREVIEW?import('./props-preview.js?v=2.55.1'):null;
let propsPreview=null;
// Default visual-only island identities and rare Coastal Life shoreline scenes.
// ?polyfork=0 disables the external-asset layer; other areas never load the module.
const POLYFORK_ACTIVE=archipelagoDressingConfig({area:AREA_SEL,search:location.search,quality:QUALITY}).enabled;
const MILITARY_STYLE=(POLYFORK_ACTIVE||ARCH_VISUAL_V2)&&archipelagoDressingConfig({area:AREA_SEL,search:location.search,quality:QUALITY}).mode==='military';
const polyforkModulePromise=POLYFORK_ACTIVE?import('./polyfork-dressing.mjs?v=polyfork-local-glbs-v1-military-v3-native-pines'):null;
let polyforkPreview=null,polyforkLoadToken=0;
function refreshArchipelagoDressing(level){
  const token=++polyforkLoadToken;
  polyforkPreview?.dispose();polyforkPreview=null;window.__polyforkPreview=null;
  if(!POLYFORK_ACTIVE||!level?.archipelago)return;
  const config=archipelagoDressingConfig({area:AREA_SEL,search:location.search,quality:QUALITY});
  polyforkModulePromise.then(module=>{
    // Ignore a slow CDN/import response after a new raid or graphics change.
    if(token!==polyforkLoadToken||round.level!==level)return;
    polyforkPreview=module.addPolyforkDressing(level,scene,{
      quality:config.quality,density:config.density,mode:config.mode,nativePines:ARCH_VISUAL_V2||PAINTED_ARCH, // painted archipelago brings its own trees
      paintedShrubs:PAINTED_ARCH&&!ARCH_VISUAL_V2?items=>buildPaintedShrubs(items,{low:config.quality!=='high'}):null});
    window.__polyforkPreview=polyforkPreview;
  }).catch(error=>console.warn('[archipelago-dressing] import failed; base environment retained',error));
}
function loadLevel(){
  bigRuntime?.dispose();bigRuntime=null;try{loadLevelInner();}catch(e){onFatal(e);}}
function loadLevelInner(){perfLog.note('level build',`${AREA_SEL} level ${round?.level?.number??'?'}`,performance.now());
  pixelFeedback.reset(round.level);round.feedback=pixelFeedback;
  void audio.unlock();
  hideSwap();
  applyEnemyDemo(round.level,location.search,AREA_SEL);
  applyEnemyDemoMixed(round.level,location.search,AREA_SEL);
  // Start every archetype this level (Depth: all stitched areas, not just the first) will need
  // fetching now, before buildWorld() below kicks off the env texture loads that used to win the
  // race against a 3.5s enemy-model timeout on a first raid (v2.28.76).
  loadEnemyModel.preload?.((round.level.enemies??[]).map(e=>visualFor(e)?.archetype).filter(Boolean));
  world?.dispose();clearBullets();clearInput();mouseKnown=false;weapon.scavenging=null;
  playerMoving=false;position=safeSpawn(round.level);aim={x:0,z:-1};target.set(position.x,0,position.z+RAID_CAMERA.targetOffsetZ);
  player.position.set(position.x,0,position.z);
  // Lazy, one-time-ever (per page load) so an in-place FTUE retry keeps whatever progress the state
  // machine already made -- same convention as ftueMoveMarked/ftueShotMarked above.
  ftueBitNode=launch.ftue?round.level.nodes.find(n=>n.ftueBit)??null:null;ftueGuard=launch.ftue?round.level.enemies.find(e=>e.id==='ftue-solo')??null:null;
  bitWakeShown=false;
  if(launch.ftue){ftuePopups=createFtuePopups({startX:position.x,startZ:position.z,startMs:raidMs()});ftuePopupShots=0;ftuePopupShown='-';renderFtuePopup();}
  if(ftueHintsActive&&!hintState)hintState=createFtueHintState({startX:position.x,startZ:position.z,replay:hintsPreviouslyDone(localStorage),startMs:raidMs()});
  // Debug-only: unlock the exit and stand the player next to it so a screenshot shows the lit active
  // extraction point (TASK 1). Gated on both params plus a small level; never runs in normal play.
  if(DEBUG&&new URLSearchParams(location.search).get('exitdemo')==='1'&&!round.level.big){
    for(const node of round.level.nodes)activateNode(round,node.id,gameClock());
    position={x:round.level.exit.x,z:round.level.exit.z-1.4};aim={x:0,z:-1};target.set(position.x,0,position.z+RAID_CAMERA.targetOffsetZ);
    player.position.set(position.x,0,position.z);
  }
  {const fog=fogTuning(AREA_SEL,round.level.number);scene.fog.color.set(ARCH_VISUAL_V2?'#706b84':fog.color);scene.fog.near=fog.near;scene.fog.far=ARCH_VISUAL_V2?Math.max(78,fog.far+15):fog.far;}
  killMarker=null;aimMagazine=null;
  groundPreviewV2?.dispose();groundPreviewV2=null;
  propsPreview?.dispose();propsPreview=null;
  // Shock pads + shoot-box junctions are cut for now (Robert, 8 Dec 2026). Level generation is untouched
  // (same seeds, same layouts); the hazards are only stripped before the level is built. ?pads=1 restores them.
  if(!SHOCK_PADS||NET){round.level.hazards=[];round.level.junctions=[];}
  // Exploration first (Graff playtest, 9 Dec 2026): never an enemy where you start. In a Depth Raid the
  // first wing is for walking and looting; combat starts behind the first door. ?startEnemies=1 restores.
  if(round.level.depth&&(!START_ENEMIES||NET))stripStartWing(round.level);
  world=buildWorld(round.level,scene,{quality:QUALITY,town:TOWN,pine:PINE,bunker:AREA_SEL==='bunker'?BUNKER:null,militaryStyle:MILITARY_STYLE,cardTrees:CARD_TREES});
  refreshArchipelagoDressing(round.level);
  if(GROUND_V2){
    const previewLevel=round.level;
    groundStatus('Ground '+GROUND_V2_PROFILE.toUpperCase()+': importing…');
    groundModulePromise.then(module=>{
      if(round.level!==previewLevel)return;
      const preview=module.addGroundPreview(previewLevel,scene,{area:AREA_SEL,profile:GROUND_V2_PROFILE});
      groundPreviewV2=preview;
      window.__groundPreview=preview;
      groundStatus('Ground '+GROUND_V2_PROFILE.toUpperCase()+': loading assets…');
      preview.ready.then(()=>{
        if(round.level!==previewLevel)return;
        if(preview.stats.error)groundStatus('Ground ERROR: '+preview.stats.error);
        else groundStatus('Ground '+GROUND_V2_PROFILE.toUpperCase()+': loaded '+(preview.stats.tiles4m+preview.stats.tiles8m)+' tiles, flat bases hidden '+preview.stats.backupsHidden);
      });
    }).catch(error=>{
      console.error('[ground-preview-v7] import failed:',error);
      groundStatus('Ground IMPORT ERROR: '+String(error));
    });
  }
  if(PROPS_PREVIEW&&round.level.archipelago){const lvl=round.level;propsModulePromise.then(m=>{if(round.level!==lvl)return;propsPreview=m.addPropsPreview(lvl,scene,{profile:GROUND_V2_PROFILE});window.__propsPreview=propsPreview;}).catch(e=>console.error('[props-preview] import failed',e));}
  $('#world-labels').replaceChildren();labels=[];routeLabels=[];encounterLabels=[];
  dash.remaining=0;
  const spawn=moveWithActors(position,{x:1.13,z:1.13},[],round.level.walls,round.level.floors,RULES.bit.radius);
  bit=createBIT(spawn);bit.lastPlayer={...position};bit.trail=[{...position}];bitExpr=createBitExpression();bitDistract=createBitDistract();
  bitLabel=makeLabel('BIT',new THREE.Vector3(bit.x,1.5,bit.z),'bit-label','bit','BIT');
  if(!bitAlong){bitLabel.el.hidden=true;}
  for(const v of world.nodes){
    v.label=makeLabel('',new THREE.Vector3(v.node.x,v.node.depthTerminal?DEPTH.hack.labelHeight:1.9,v.node.z),'objective-node','node',v.node.ftueBit?'SIGNAL':v.node.depthTerminal?'HACK: HOLD POSITION':'GATE CONTROL');if(v.node.shielded)setIconText(v.label.shortEl,'stat-shield','GATE CONTROL');
    const meter=document.createElement('div');meter.className='node-meter';meter.hidden=true;meter.setAttribute('role','progressbar');meter.setAttribute('aria-label',v.node.depthTerminal?'Door hack':'Node activation');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');
    const fill=document.createElement('i');meter.append(fill);v.label.el.append(meter);v.label.meter=meter;v.label.fill=fill;
  }
  hazardLabels=(round.level.hazards??[]).map(h=>({hazard:h,label:(()=>{const l=makeLabel('',new THREE.Vector3((round.level.junctions??[]).find(j=>j.padId===h.id)?.x??h.x,h.junctionId?1.8:.35,(round.level.junctions??[]).find(j=>j.padId===h.id)?.z??h.z),h.junctionId?'hazard-label junction-label':'hazard-label hazard-icon');setIconText(l.caption,'hazard','');return l;})()}));
  world.exitLabel=makeLabel('',new THREE.Vector3(round.level.exit.x,1.8,round.level.exit.z),'exit-label','exit','EXIT');
  for(const room of round.level.rooms)makeLabel(room.name.toUpperCase(),new THREE.Vector3(room.x,.1,room.z-room.d/2+1),'room-label','room',room.name.toUpperCase());
  for(const v of world.enemies)labelEnemyVisual(v);
  for(const door of round.level.doors??[])encounterLabels.push({door,label:makeLabel('',new THREE.Vector3(door.x,1.9,door.z),'door-label','node','DOOR')});
  for(const sp of round.level.spawners??[])encounterLabels.push({sp,label:makeLabel('',new THREE.Vector3(sp.x,1.5,sp.z),'spawn-label','node','SPAWN')});
  for(const v of world.lootBoxes)labelLoot(v);
  houseLabels=[];const H=round.level.house;
  if(H){const meter=l=>{const m=document.createElement('div');m.className='node-meter';m.hidden=true;m.setAttribute('role','progressbar');m.setAttribute('aria-valuemin','0');m.setAttribute('aria-valuemax','100');const f=document.createElement('i');m.append(f);l.el.append(m);l.meter=m;l.fill=f;return l;};
    houseLabels.push({ref:H.door,door:true,label:meter(makeLabel('',new THREE.Vector3(H.door.x,1.6,H.door.z),'house-label','node','DOOR'))});
    for(const c of H.containers)houseLabels.push({ref:c,label:meter(makeLabel('',new THREE.Vector3(c.x,1.3,c.z),'house-label','house','SEARCH'))});
    renderHouseLabels();}
  if(false)for(const choice of round.level.routeChoices){const label=makeLabel(`${choice.dir.x<0?'LEFT':'RIGHT'} · ${choice.kind==='loot'?'LOOT · SHORT ROUTE':'NODES · LONG ROUTE'}`,new THREE.Vector3(choice.sign.x,.6,choice.sign.z),choice.kind==='loot'?'choice-label loot-route':'choice-label node-route');routeLabels.push({choice,label,level:round.level});}
  combat=createCombat(round.level,gameClock());
  bigRuntime=createBigLevelRuntime(round.level,world,makeLabel);
  bigRuntime?.step(position,gameClock(),combat);
  if(bigRuntime&&new URLSearchParams(location.search).get('minimap')==='dump')bigRuntime.exportPNG().catch(console.error);
  { const sl=$('#seed-label'); sl.textContent=`SEED ${round.seed}`; sl.hidden=!SEED_LABEL; }
  // $('#intro-order').textContent=`ORDER: ${round.order.objective.join(' + ')} · ${round.order.loadout.weapon} · ${round.order.loadout.ammo} rounds · ${round.order.health} health`;
  updateHUD();
  $('#level-corner').hidden=!!round.depth;
  // Perf log 20 Dec 2026 (v2.43.0): the infiltrate overlay (route chevrons, rings) was created on the first frame,
  // after the warm-up, and compiled 11 materials as room 0 began. Built here, the warm-up covers it.
  if(round.infiltrate)infilFx??=createInfiltrateFx(THREE,scene,round.level.infil);
  prewarmShaders();
  showLevelIntro();
}
// Blocking title card ("BUNKER LEVEL N") before a freshly loaded bunker level is interactive; the
// raid clock is paused (pausePick, same mechanism as the perk picker) so it can't tick underneath it.
function showLevelIntro(){
  const title=levelIntroTitle(round.level);
  // Automated ?debug=1 harnesses (layout/viewport/smoke) drive input right after load; the card would swallow it.
  // They opt back in with &levelIntro=1 (layout-check does, to cover the card itself). Players never pass debug.
  const qs=new URLSearchParams(location.search);
  if(!title||(qs.has('debug')&&qs.get('levelIntro')!=='1'))return;
  if(levelIntroTimer!=null){clearTimeout(levelIntroTimer);levelIntroTimer=null;}
  const forRound=round;
  pausePick(forRound,raidWall());
  $('#level-intro-text').textContent=title;
  // A 'Ready to raid?' card still up keeps the title card hidden: drawn above it (z 60 over 25), it hid the
  // Start button and the raid looked stuck (owner, 17 Dec 2026). The card then shows when it is armed.
  $('#level-intro').hidden=typeof tutorialOpen!=='undefined'&&!!tutorialOpen;
  // The card's time starts once a frame has been drawn under it and no start gate is up: the first frame
  // of a level carries the shader warm-up (1.8 s on an iPhone), which used to eat the whole card.
  levelIntroArmed=()=>{
    $('#level-intro').hidden=false;
    levelIntroFinish=()=>{levelIntroTimer=null;$('#level-intro').hidden=true;resumePick(forRound,raidWall());};
    levelIntroEndsAt=performance.now()+LEVEL_INTRO_MS;levelIntroTimer=setTimeout(levelIntroFinish,LEVEL_INTRO_MS);};
}
// Per-player adaptive difficulty (docs/difficulty-bots.md §3). Loaded once; applied at raid
// generation only (never mid-fight) and never during FTUE/intro -- see ddaEligible() below.
let ddaState=loadDdaState(localStorage);
const ddaEligible=()=>!NET&&!launch.ftue&&!launch.intro&&!INFILTRATE&&!DEAD_AIR; // the infiltrate floor is hand-tuned, never DDA-reshaped
function reset(requestedSeed){
  if(!gameReady)return;
  if(NET?.began){leaveCoop();return;} // "play again" in co-op goes back to the squad lobby
  if(NET){NET.began=true;applyCoopLevelDefaults(AREA_SEL);if(NET.start)requestedSeed=NET.start.seed;}
  human?.reset();op01Facing?.reset();if(!human)robotPresence.reset();operatorFX.reset();
  const seed=typeof requestedSeed==='string'&&requestedSeed?requestedSeed.slice(0,64):`${crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0')}-${++resetCount}`;
  const url=new URL(location.href);url.searchParams.set('seed',seed);history.replaceState(null,'',url);
  resultPending=false;resultReturning=false;$('#inventory').hidden=true;
  dash=createDash();walkDirection={x:0,z:-1};lastCarryValue=0;alarmBannerUntil=0;
  // latestResult=null;
  // round=createRound(seed,gameClock(),raidOrder);weapon=createWeapon(round.order.loadout.ammo);
  audioEvent('start',{area:AREA_SEL});
  // One wall reading for the whole setup, so a replay rebuilds the raid from exactly the same start time.
  const raidWall0=typeof replayRaidStart==='function'?replayRaidStart():raidWall();previousGameClock=null;
  round=createRound(seed,raidWall0,{...launch.stats,bagCapacity:launch.bag},launch);initDepthRound(round,DEPTH_MODE,raidWall0,{area:AREA_SEL,deadAir:DEAD_AIR,infiltrate:INFILTRATE,infilLevel:INFIL_LEVEL,infilStyle:INFIL_STYLE});if(NET?.start)round=coopRound(seed);depthHudRevealed=true;
  raidStartClock=NET?0:raidWall0;
  if(typeof replayRecordStart==='function')replayRecordStart(raidWall0);
  runShotsFired=0;runShotsHit=0;runLootValue=0;playStats=createPlaytestStats();
  runLog=createRunLog({v:CORE_VERSION,raidId:round.seed,seed:round.seed,mode:round.deadAir?'deadair':round.infiltrate?'infiltrate':round.depth?'depth':'node',ftue:!!launch.ftue,area:AREA_SEL,session:{rid:newRunId(),...touchSession(Date.now(),localStorage,newRunId),start:nextRaidStart,startedAt:Date.now()},
    device:buildDeviceInfo({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,coarsePointer:(navigator.maxTouchPoints??0)>0,userAgent:navigator.userAgent})});
  nextRaidStart='voluntary';
  playtestPending=!!globalThis.PR_PLAYTEST&&!replayer;if(playtestPending)runLog._onEvent=globalThis.PR_PLAYTEST.raidEvent;
  // stepDepthRaid only emits 'area-entered' for zone 2+; zone 1 starts here.
  if(round.depth)recordAreaEntered(runLog,1,0);
  deadAirTrack=createDeadAirTrack();
  if(ddaEligible()){ddaState=checkDdaLapse(ddaState,raidWall0,localStorage);applyDifficulty(round.level,ddaState.knobs);if(round.depth)scaleDepthRules(round.level,ddaState.knobs);round.lootMul=ddaLootMultiplier(ddaState);}if(!round.level.big&&launch.intro&&AREA_SEL==='bunker')applyIntroEncounter(round.level,launch.goal);if(!round.level.big&&!launch.intro&&AREA_SEL==='bunker')applyFirstPayoff(round.level,launch.payoff,launch.bag);initFtueRound(round,launch,localStorage);initEquip(round,{weapon:launch.weapon?.id,gear:launch.gear,armorShield:launch.armorShield});weapon=createWeapon(RULES.loadout.ammo,launch.weapon);if(MAG_OVERRIDE&&!COOP_SESSION)applyMagOverride(weapon,MAG_OVERRIDE);if(INFILTRATE){round.infilKit=createInfilKit(INFIL_STYLE==='combat');weapon=activeWeapon(round.infilKit);}round.weaponState=weapon;round.kit={...launch.kit};initTool(round,INFILTRATE?infilSmokeLaunch():launch.tool);cancelToolDrag();clearToolFx();setupWeaponHUD();viewport.classList.remove('round-ended','damaged','low-hp');hitUntil=0;shakes.length=0;pendingShot=null;bufferedShot=null;previousGameClock=null;$('#round-over').hidden=true;$('#time-left').textContent=`${Math.floor(round.durationMs/60000)}:${String(Math.round(round.durationMs/1000)%60).padStart(2,'0')}`;$('.timer').classList.remove('urgent','warn');loadLevel();
  // Behind the 'Ready to raid?' card these wait for its Start (they would expire unseen under it).
  if(!tutorialOpen)showRaidStartNotices();
  if(typeof requestedSeed==='string')resetCount=round.level.choiceSide<0?1:0;
}
// A raid that is acted on while still held behind the Ready card (debug extract, scripted smokes) is let go,
// as if Start had been pressed, so it never stays paused under a result.
function releaseHeldRound(){if(tutorialHeldRound===round){tutorialHeldRound=null;resumePick(round,raidWall());}}
function showRaidStartNotices(){
  if(launch.intro&&!launch.ftue)notice(RULES.intro.tip,6000);
  if(launch.ftue){ftueMark('raidStart');if(round.ftue.line){notice(round.ftue.line);if(bitAlong)void audio.voice('hunters-inbound');}}
  if(launch.payoff&&!launch.intro&&(launch.payoff!=='free_tool'||round.tool))notice(RULES.payoff[launch.payoff].notice,5000);
  maybeIntroduceDepth();
  if(INFIL_STYLE==='combat')notice('COMBAT STYLE · DOORS OPEN · NO CONES · FULL AMMO',4200);
}
let resultReturning=false;
function finishRound(outcome=round.reason){
  if(typeof replayFinished==='function')replayFinished();
  if(resultReturning)return;
  if(!$('#round-over').hidden&&!resultPending)return;
  resultPending=outcome==='extraction'&&!round.over;
  if(round.over)world?.disposeVfx();
  if(round.over)audioEvent('result',{success:['extract','complete'].includes(round.reason)});
  // DDA signal (docs/difficulty-bots.md §3): recorded once per finished raid, never for FTUE/intro.
  // enemiesDefeated/elapsed time stands in for the sim's per-kill TTK -- the real raid has no
  // per-kill timestamp instrumentation, so this is a coarse average, not the sim's precise figure.
  if(round.over&&!round.ddaRecorded&&ddaEligible()){
    round.ddaRecorded=true;
    const extracted=['extract','complete'].includes(round.reason),elapsedMs=round.durationMs-round.remainingMs;
    ddaState=recordDdaRaid(ddaState,{
      depth:Math.max(1,round.levelsCleared||round.level.number||1),
      outcome:extracted?1:0,death:round.reason==='death',
      damagePct:Math.min(100,round.telemetry.damageTaken/round.maxHealth*100),
      ttkSec:round.enemiesDefeated>0?elapsedMs/round.enemiesDefeated/1000:undefined,
      timeToExtractSec:extracted?elapsedMs/1000:undefined,
      medkitsUsed:round.telemetry.medkitsUsed??0,
      clutch:extracted&&round.health/round.maxHealth<.15,
    },Date.now());
    saveDdaState(ddaState,localStorage);
  }
  // Run log (docs/run-log.md): finalized exactly once per raid, right when it is actually over --
  // a Node Raid checkpoint (resultPending, round.over still false) does not finish it. death/timeout/
  // extract/complete all reach here; abandon only sets round.over+reason elsewhere and also lands here.
  if(round.over&&runLog&&!runLog.totals){
    const ms=gameClock()-raidStartClock,zone=round.depth?.zone??round.level.number;let cause=round.reason==='timeout'?'Timeout':null;
    if(round.reason==='death'){
      const hit=round.lastDamageEvent;cause=hit?`${hit.source} ${hit.attack}`:'Unknown';
      recordDeath(runLog,cause,zone,ms);
    }
    if(round.reason==='timeout')recordTimeout(runLog,ms);
    if(['extract','complete'].includes(round.reason))recordExtract(runLog,zone,round.depth?round.depth.extractCleared:true,ms);
    const runOutcome=round.reason==='death'?'died':round.reason==='timeout'?'timeout':round.reason==='abandon'?'abandoned':'extracted';
    finishRunLog(runLog,{outcome:runOutcome,durationMs:ms,zonesReached:round.depth?.zone??round.levelsCleared,enemiesKilled:round.enemiesDefeated,
      shotsFired:runShotsFired,shotsHit:runShotsHit,damageTaken:round.telemetry.damageTaken,lootValue:runLootValue,endedAt:Date.now()});
    if(runLog.session)touchSession(Date.now(),localStorage,newRunId);
    saveRunLog(runLog,localStorage);
    endPlaytestRaid(cause);
  }
  // FTUE raid (docs/ftue-design.md): a death/timeout/abandon retries straight into the FTUE raid in
  // place -- no base detour, no round-over screen. Only the attempt counter is bumped; assist ramps
  // land in a later release. The retry keeps launch.seed (not a fresh random one): handoffRaidResult
  // only returns to base when launch.seed matches round.seed, so a later successful extraction --
  // after any number of retries -- still gets recognised and handed off.
  if(round.over&&launch.ftue){
    if(['extract','complete'].includes(round.reason))ftueMark('firstExtract');
    else{ftueBumpAttempt();nextRaidStart='auto_retry';reset(launch.seed);return;}
  }
  // Terminal base raids return before invoking the standalone presenter -- but only for a safe
  // extract/complete. Death/timeout/abandon fall through to the in-raid presenter below so the
  // player sees what they lost before Return to base writes the ledger and navigates (v2.28.24).
  if(round.over&&['extract','complete'].includes(round.reason)&&handoffRaidResult(round,{launch,beforeReturn:()=>{clearInput();if(runLog?.session){const now=Date.now();markRunSession({resultSeenAt:now,returnedAt:now});}}})){
    resultReturning=true;return;
  }
  $('#return-base').hidden=!(launch.returnUrl&&round.over);
  $('#inventory').hidden=true;hideSwap();
  $('#continue-raid').hidden=!resultPending||launch.intro;$('#extract-raid').hidden=!resultPending;
  $('#new-round').hidden=!!launch.returnUrl||resultPending;
  let home=null;try{const saved=JSON.parse(localStorage.getItem('pr_meta_save'));if(saved?.v===7)home=saved;}catch{}
  const view=resultView(round,{launch,home,pending:resultPending});renderResult($('#round-over'),view);
  const observed=round.reason==='death'?lastCombatFeedback(round):'',tip=observed?{text:observed}:deathTip(round);for(const tipEl of [$('#death-tip'),$('#result-detail-tip')]){tipEl.hidden=!tip;if(tip)setIconText(tipEl,'info',bitAlong?`BIT: ${tip.text}`:tip.text);}
  $('#result-close').setAttribute('aria-label',resultPending?(launch.intro?'Extract and secure':'Continue raid'):launch.returnUrl?'Return to base':'New raid');
  weapon.scavenging=null;clearInput();clearBullets();viewport.classList.add('round-ended');$('#round-over').hidden=false;
  if(round.over&&runLog?.session)markRunSession({resultSeenAt:Date.now()});
  updateHUD();
  const primary=resultPending?$('#extract-raid'):launch.returnUrl?$('#return-base'):$('#new-round');primary.focus({preventScroll:true});
}
$('#result-details-toggle').addEventListener('click',()=>toggleResultDetails($('#round-over')));
// PR 0 run log (docs/run-log.md): copies every stored raid (not just this one) so Robert can pull a
// whole playtest session's worth of data off a device in one paste. Same clipboard/execCommand
// fallback pattern as app.js's devExport/profile export (no DOM dependency inside run-log.js itself).
$('#result-copy-log').addEventListener('click',async()=>{
  const btn=$('#result-copy-log'),json=JSON.stringify(loadRunLogs(globalThis.localStorage));
  const showCopied=()=>{btn.textContent='COPIED';btn.classList.add('copied');clearTimeout(btn.copyResetTimer);
    btn.copyResetTimer=setTimeout(()=>{btn.textContent='COPY RUN LOG';btn.classList.remove('copied');},2000);};
  try{await navigator.clipboard.writeText(json);showCopied();}
  catch{
    const ta=document.createElement('textarea');ta.value=json;ta.style.position='fixed';ta.style.opacity='0';
    document.body.append(ta);ta.focus();ta.select();
    try{document.execCommand('copy');showCopied();}catch{btn.textContent='COPY FAILED';}
    ta.remove();
  }
});
$('#result-close').addEventListener('click',()=>{const action=resultPending?(launch.intro?'#extract-raid':'#continue-raid'):launch.returnUrl?'#return-base':'#new-round';$(action).click();});
// acknowledged:true marks that the player already saw this outcome's in-raid result screen,
// so the base can ingest a death/timeout/abandon silently instead of showing it a second time.
$('#return-base').addEventListener('click',()=>{if(!round?.over||!launch.returnUrl)return;writeRaidResult(globalThis.localStorage,buildRaidResult(round,{launch,acknowledged:true}));markRunSession({returnedAt:Date.now()});location.assign(launch.returnUrl);});
$('#reset').hidden=!!launch.returnUrl;$('#abandon').hidden=!launch.returnUrl;
$('#abandon').addEventListener('click',()=>{if(!round||round.over)return;if(!confirm('Abandon the raid? Your bag and equipment count as lost.'))return;if(NET){NET.conn.send({t:'quit'});return;}if(abandonRound(round,gameClock()))finishRound();});
$('#extract-raid').addEventListener('click',()=>{if(!resultPending)return;if(extractRound(round,gameClock()))$('#round-over').hidden=true;finishRound();});
$('#reset').addEventListener('click',()=>{audioSettings.close();reset();});$('#new-round').addEventListener('click',reset);
$('#continue-raid').addEventListener('click',()=>{tickRound(round,gameClock());if(round.over){finishRound();return;}resultPending=false;$('#round-over').hidden=true;viewport.classList.remove('round-ended');loadLevel();});
let pendingShot=null,pendingTool=null,pendingKit=false,bufferedShot=null;
// Shooting test 1, Focus cone (aim-mode.js, data DATA.raidCombat.focus). focusLevel 0..1 while the aim is held.
let aimMode=readAimMode(),focusLevel=0,focusFull=false,focusTapHinted=false;
const FOCUS=RULES.shooting.focus;
// The focus a shot fired now would have: null in Classic.
function focusShot(tap){
  if(aimMode!=='focus')return null;
  const level=tap?0:focusLevel;
  return {halfDeg:focusHalfDeg(level,FOCUS),crit:!tap&&focusCrit(level,FOCUS),critMul:FOCUS.critDamageMul};
}
function flushHitstopActions(){
  if(!round||round.pauseAt!=null)return;
  const tool=pendingTool,kit=pendingKit;pendingTool=null;pendingKit=false;
  if(tool&&!toolBlocked())throwToolAt(tool);
  if(kit)useKit();
}
// Shooting test 2, Auto (data: DATA.raidCombat.autoFire): standing still fires at the nearest awake enemy.
let autoStillSince=null;
function autoFireStep(clock){
  if(round.over||NET){autoStillSince=null;return;}
  if(playerMoving){autoStillSince=null;return;}
  autoStillSince??=clock;
  if(clock-autoStillSince<RULES.shooting.autoFire.settleMs||shotReadyIn(weapon,clock,round)>0||weapon.ammo<=0)return;
  const obstacles=playerShotObstacles(position,playerSolids);
  const t=pickAutoTarget(position,round.level.enemies,weapon.rule.range,e=>traceTargets(position,e,obstacles,[e])?.kind!=='wall');
  if(!t)return;
  aim={x:t.x-position.x,z:t.z-position.z};fire(false,null,true);
}
// Shooting test 4, Echo (data: DATA.raidCombat.echo): fire at whatever is in the facing cone, walking or not.
let echoLocked=false;
const echoFacing={x:0,z:1};
function echoFireStep(clock){
  echoLocked=false;if(round.over||NET)return;
  echoFacing.x=Math.sin(player.rotation.y);echoFacing.z=Math.cos(player.rotation.y);
  const obstacles=playerShotObstacles(position,playerSolids);
  const t=pickConeTarget(position,echoFacing,RULES.shooting.echo.coneHalfDeg*Math.PI/180,round.level.enemies,weapon.rule.range,e=>traceTargets(position,e,obstacles,[e])?.kind!=='wall');
  echoLocked=!!t;
  if(!t||shotReadyIn(weapon,clock,round)>0||weapon.ammo<=0)return;
  aim={x:t.x-position.x,z:t.z-position.z};fire(false,null,true);
}
function fire(tap=false,focus=typeof focusShot==='function'?focusShot(tap):null,auto=false){ // typeof: tests run fire() standalone
  // Robert, 20 Dec 2026: "skip tap to shoot, it hits too well". In Focus mode a tap does not fire: every shot is
  // aimed by a drag. Classic keeps tap-to-auto-aim as the baseline to compare against.
  if(tap&&typeof aimMode!=='undefined'&&aimMode==='focus'){if(!focusTapHinted){focusTapHinted=true;notice('DRAG TO AIM · HOLD TO FOCUS',1600);}return;}
  if(!auto&&typeof aimMode!=='undefined'&&(aimMode==='auto'||aimMode==='echo')){if(!focusTapHinted){focusTapHinted=true;notice(aimMode==='auto'?'AUTO: STAND STILL TO FIRE':'ECHO: TURN TO PUT THEM IN THE CONE',1600);}return;}
  if(typeof replayGate==='function'&&replayGate('fire',!!tap))return;
  if(typeof NET!=='undefined'&&NET){coopFire(tap);return;} // co-op: the server fires (typeof keeps this function usable standalone in tests)
  if(round?.hitstopUntil!=null&&!tutorialOpen&&!round.over&&!resultPending&&$('#inventory').hidden){pendingShot={direction:{...aim},tap,focus,auto};return;}
  if(!round||round.over||inputPaused(round)||resultPending||tutorialOpen||!$('#inventory').hidden)return;
  tickRound(round,gameClock());if(round.over){finishRound();return;}
  if(round.infilKit&&infilFireFallback(gameClock()))return;
  const clock=gameClock();round.shooter=position;const direction=tap?{x:Math.sin(player.rotation.y),z:Math.cos(player.rotation.y)}:aim;const shot=fireAimedWeapon(weapon,round,position,direction,clock,playerSolids,playerMoving,tap,focus);round.shooter=null;
  if(!shot){
    // Shot buffer: a release that lands just before the weapon is ready fires as soon as it is, not never.
    const wait=shotReadyIn(weapon,clock,round);
    if(wait>0&&wait<=RULES.shooting.shotBufferMs){bufferedShot={direction:{...aim},tap,focus,auto,until:clock+RULES.shooting.shotBufferMs};return;}
    bufferedShot=null;$('#ammo-hud').classList.add('empty');return;
  }
  bufferedShot=null;
  if(round.stealth){queueAlert(round.stealth,position,clock,'shot',round.infilKit?shotAlertRadius(round.infilKit):undefined);if(round.infilKit?.active==='mp')infilBit('mp');}
  noteShotFired(clock-raidStartClock,auto?'auto':tap?'tap':'aimed');noteActivity(runLog,clock-raidStartClock);
  ftuePopupShots++;
  if(hintState){
    for(const ev of noteFtueHintShot(hintState,clock-raidStartClock))handleFtueHintEvent(ev);
    maybeFtueKeepShootingNotice();
    renderFtueHints();
  }
  // Lock the actual projectile heading, not the last walking heading.
  // This is visual-only and never changes the shot that was already fired.
  op01Facing?.record(shot.dx,shot.dz);
  if(launch.ftue&&!ftueShotMarked){ftueShotMarked=true;ftueMark('firstShot');fadeStickLabel(ftueAimLabel);}
  if(shot.resolved){updateHUD();renderEnemyFeedback(clock);renderLabels();}
  addBulletVisual(shot);human?.shoot();if(!human)robotPresence.shoot();operatorFX.shot(position.x,position.z,shot.dx,shot.dz,QUALITY==='low');
  muzzle.getWorldPosition(muzzleFlash.position);
  muzzleFlashAt=clock;muzzleFlash.visible=true;
  hapticPulse(RULES.feedback.hapticShotMs);
  if(shot.focusCrit)notice('FOCUSED',600);
  const stick=$('#aim-stick');stick.classList.add('fired');setTimeout(()=>stick.classList.remove('fired'),RULES.feedback.firePulseMs);
}
const focusDir={x:0,z:1},echoConeDir={x:0,z:1};
function focusAimDir(a){const l=Math.hypot(a.x,a.z)||1;focusDir.x=a.x/l;focusDir.z=a.z/l;return focusDir;}
function addBulletVisual(shot){
  const mesh=bulletPool.pop()??new THREE.Mesh(bulletGeometry,bulletMaterial);mesh.visible=true;mesh.position.set(shot.x,.65,shot.z);mesh.rotation.y=Math.atan2(shot.dx,shot.dz);scene.add(mesh);bullets.push({shot,mesh});
}
function updateMouseAim(){
  raycaster.setFromCamera(mouse,camera);
  if(raycaster.ray.intersectPlane(ground,intersection)){const dx=intersection.x-position.x,dz=intersection.z-position.z,l=Math.hypot(dx,dz);if(l>.1)aim={x:dx/l,z:dz/l};}
}
// Weapon from base (?w=) sets magazine size; HUD shows its name and the medkits you brought (Q / tap to use).
function setupWeaponHUD(){
  const bars=document.querySelector('.ammo-bars');if(bars){bars.replaceChildren();for(let i=0;i<weapon.rule.capacity;i++){const s=document.createElement('i');s.className='ammo-slot loaded';bars.append(s);}}
  const name=$('#weapon-name');if(name){name.textContent=weapon.label??ITEM_NAMES[weapon.id]??'Basic Carbine';if(!round.infilKit)weaponToast();}
  renderInfilSwap();
  renderKitHUD();
}
// PRB-14 PR7 INFILTRATE kit: one-tap pistol/MP swap pill above the aim stick, knife when both guns are dry.
let infilSwapBtn=null;
function setInfilWeapon(){const next=activeWeapon(round.infilKit);if(next===weapon)return;weapon.projectiles.length=0;weapon=next;round.weaponState=weapon;setupWeaponHUD();updateHUD();}
function infilSwap(){if(typeof replayGate==='function'&&replayGate('swap',null))return;if(!round?.infilKit||round.over||inputPaused(round)||resultPending)return;if(!swapWeapon(round.infilKit)){notice(kitDry(round.infilKit)?'NO ROUNDS LEFT · KNIFE (FIRE) OR JACK':'OTHER GUN IS EMPTY',2200);return;}setInfilWeapon();recordEvent(runLog,'infil_swap',{to:round.infilKit.active},gameClock()-raidStartClock);}
function renderInfilSwap(){
  const kit=round?.infilKit;
  if(!kit){if(infilSwapBtn)infilSwapBtn.hidden=true;return;}
  if(!infilSwapBtn){infilSwapBtn=document.createElement('button');infilSwapBtn.type='button';infilSwapBtn.id='infil-swap';infilSwapBtn.className='infil-swap';infilSwapBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();infilSwap();});document.querySelector('.aim-wrap')?.append(infilSwapBtn);}
  const dry=kitDry(kit),other=kit.active==='pistol'?'mp':'pistol',left=ammoLeft(kit.weapons[other]);
  const key=`${kit.active}|${dry}|${left}`;if(infilSwapBtn.dataset.k===key)return;infilSwapBtn.dataset.k=key; // hot-ok: on change only
  infilSwapBtn.hidden=false;infilSwapBtn.dataset.mode=dry?'knife':kit.active;
  const b=document.createElement('b'),sm=document.createElement('small'); // hot-ok: on change only
  b.textContent=dry?'KNIFE':INFIL_KIT[kit.active].short+(kit.active==='pistol'?' · SILENT':' · LOUD');sm.textContent=dry?'+ JACK':`TAP · ${INFIL_KIT[other].short} ${left===Infinity?'FULL':left}`;
  infilSwapBtn.replaceChildren(svgIcon('swap'),b,sm);infilSwapBtn.setAttribute('aria-label',dry?'Out of ammo: knife with fire, or JACK':`Weapon: ${INFIL_KIT[kit.active].label}. Tap to swap to ${INFIL_KIT[other].label} (${left===Infinity?'unlimited':left} rounds) · X`);
}
// Fire with nothing left in this gun: hop to the other gun, or knife when both are dry. True = handled (no shot).
function infilFireFallback(clock){
  const kit=round.infilKit;
  if(ammoLeft(weapon)>0)return false;
  if(autoSwapIfDry(kit)){setInfilWeapon();notice(`${INFIL_KIT[kit.active].short} · ${kit.active==='mp'?'LOUD':'SILENT'}`,1600);return false;}
  if(!kitDry(kit))return false;
  infilBit('dry');renderInfilSwap();
  const r=knifeStrike(round,kit,position,clock);
  if(r.ok){queueAlert(round.stealth,position,clock,'knife',INFIL_KIT.knife.alertRadius);human?.shoot();if(!human)robotPresence.shoot();hapticPulse(RULES.feedback.hapticShotMs);recordEvent(runLog,'infil_knife',{id:r.target.id,killed:r.killed},clock-raidStartClock);updateHUD();renderEnemyFeedback(clock);renderLabels();}
  else if(r.reason==='none'&&(infilFireFallback.noteAt??-Infinity)<clock){infilFireFallback.noteAt=clock+2500;notice('OUT OF ROUNDS · GET CLOSE FOR THE KNIFE · OR JACK',2400);}
  return true;
}
// Weapon name is a brief toast (switch / raid start), not a permanent label.
function weaponToast(){const name=$('#weapon-name');if(!name)return;name.hidden=false;clearTimeout(weaponToast.t);weaponToast.t=setTimeout(()=>{name.hidden=true;},2000);}
function useKit(){if(typeof replayGate==='function'&&replayGate('heal',null))return;if(!round||round.over||inputPaused(round)||resultPending)return;if(typeof NET!=='undefined'&&NET){const reason=healthKitBlock(round);if(reason)notice(reason);else NET.queued.h=1;return;}if(round.hitstopUntil!=null){pendingKit=true;return;}const reason=healthKitBlock(round);if(reason){notice(reason);return;}const before=round.health;if(useHealthKit(round,gameClock())){updateHUD();notice(`Medkit: +${Math.round(round.health-before)} HP`,1600);}}
function renderKitHUD(){refreshKitLabels();const b=$('#use-kit');if(!b)return;const n=(round.kit?.medkit??0)+(round.bag.medkit??0),block=healthKitBlock(round),sig=`${block||''}|${n}`;b.disabled=round.over;if(b._kitSig!==sig){b._kitSig=sig;b.querySelector('b').textContent=n;b.setAttribute('aria-disabled',String(!!block));b.title=block||'Use medkit';b.setAttribute('aria-label',`Use medkit (Q) · ${n} left`);}const show=n>0&&round.health<round.maxHealth;b.hidden=!show;b.classList.toggle('pulse',show&&round.health<40);const m=$('#heal-budget-meter');if(m)m.hidden=!show;}
function renderWeaponHUD(clock){
  renderKitHUD();if(round.infilKit)renderInfilSwap();
  const reloading=weapon.reloadAt!==null&&!round.over;
  const remaining=reloading?Math.max(0,weapon.reloadAt-clock):0;
  const W=weapon.rule,fraction=reloading?Math.max(0,1-remaining/reloadInterval(round,W.reloadMs)):0;
  $('#ammo-hud').classList.toggle('empty',weapon.ammo===0);$('#aim-stick').classList.toggle('empty',weapon.ammo===0);{const as=$('#aim-stick');if(as._turn!==fraction){as._turn=fraction;as.style.setProperty('--reload-turn',fraction+'turn');}}
  {const ah=$('#ammo-hud');if(ah._ammo!==weapon.ammo||ah._cap!==W.capacity||ah._res!==weapon.reserve){ah._ammo=weapon.ammo;ah._cap=W.capacity;ah._res=weapon.reserve;
    ah.setAttribute('aria-label',`Magazine: ${weapon.ammo} of ${W.capacity} · Reserve: ${weapon.reserve===Infinity?'Unlimited':weapon.reserve}`);}} // hot-ok: on change only
  // perf 2.29.1: the slots are rebuilt only with the magazine, so they are looked up then, not every frame.
  if(renderWeaponHUD.slotsFor!==W.capacity||!renderWeaponHUD.slots?.[0]?.isConnected){renderWeaponHUD.slots=document.querySelectorAll('.ammo-slot');renderWeaponHUD.slotsFor=W.capacity;}
  const ammoSlots=renderWeaponHUD.slots;for(let i=0;i<ammoSlots.length;i++){const el=ammoSlots[i];
    el.classList.toggle('loaded',i<weapon.ammo);el.classList.toggle('refilling',i===weapon.ammo&&reloading);
    {const f=i<weapon.ammo?100:i===weapon.ammo?fraction*100:0;if(el._fill!==f){el._fill=f;el.style.setProperty('--fill',f+'%');}}
  }
  // hot-ok: string key; the DOM is only rewritten when it changes
  {const rt=$('#reload-time'),inf=weapon.reserve===Infinity,tail=reloading?` · +1 ${(remaining/1000).toFixed(1)} s`:'',k=`${weapon.ammo}/${W.capacity}|${inf?'inf':weapon.reserve}|${tail}`;
   if(rt.dataset.k!==k){ // hot-ok: on change only
rt.dataset.k=k;if(inf)rt.replaceChildren(`${weapon.ammo}/${W.capacity} · `,svgIcon('infinity'),tail);else rt.textContent=`${weapon.ammo}/${W.capacity} · ${weapon.reserve}${tail}`;}}
  // Scavenging is paused while reserve ammunition is unlimited.
  $('#player-health').setAttribute('aria-valuenow',round.health);
  renderHealthSegments(playerHealthSegments,round.health,round.maxHealth,10);$('#player-health').hidden=round.health<=0;
  $('#player-health').classList.toggle('urgent',round.health<=25);
  if(activeSkin==='op01'&&human?.healthAnchor)human.healthAnchor(labelPoint);
  else labelPoint.set(position.x,playerOverheadY,position.z);
  labelPoint.project(camera);
  setPx($('#player-health'),'left',(labelPoint.x*.5+.5)*viewWidth);
  setPx($('#player-health'),'top',(-labelPoint.y*.5+.5)*viewHeight);
  {const sh=$('#player-shield'),max=round.maxShield||0;if(sh){sh.hidden=!max||round.health<=0;if(max){setPx(sh,'left',(labelPoint.x*.5+.5)*viewWidth);setPx(sh,'top',(-labelPoint.y*.5+.5)*viewHeight-12);{const sf=$('#player-shield-fill'),w=Math.round(100*round.shield/max);if(sf._w!==w){sf._w=w;sf.style.width=w+'%';}}sh.classList.toggle('broken',round.shield<=0);sh.setAttribute('aria-valuenow',round.shield);}}}
}
// v2.7.0 stakes HUD: heal budget meter, carried-value pulse, bag-weight gauge, alarm/wave banner + edge arrow.
let lastCarryValue=0,alarmBannerUntil=0,skipNextCarryPulse=false;
function renderHealBudgetHUD(){
  const m=$('#heal-budget-meter'),fill=$('#heal-budget-fill');if(!m||!fill)return;
  const budget=healBudget(round),remaining=healRemaining(round),pct=budget>0?Math.round(100*remaining/budget):0;
  fill.style.width=`${pct}%`;m.classList.toggle('empty',remaining<=0);m.setAttribute('aria-valuenow',pct);
}
// Carried value shows only as a brief toast on increase, not a permanent line in the bag chip. Skipped once
// when the pickup that raised it also opened the first-seen BIT line (same #encounter-hint/.bag-toast top
// slot; the BIT line already states the item's sell value, so the generic pulse would only duplicate it).
function renderCarryValueHUD(clock){
  const value=Math.round(carriedValue(round));
  if(value===lastCarryValue)return;
  if(carryValuePulsed(lastCarryValue,value)&&!skipNextCarryPulse){
    let el=$('#carry-toast');if(!el){el=document.createElement('div');el.id='carry-toast';el.className='bag-toast carry-value';el.setAttribute('role','status');$('#viewport').append(el);}
    el.textContent=`Carrying ~${value} Scrap`;el.hidden=false;el.style.animation='none';void el.offsetWidth;el.style.animation='';
    clearTimeout(renderCarryValueHUD.t);renderCarryValueHUD.t=setTimeout(()=>{el.hidden=true;},1800);
  }
  skipNextCarryPulse=false;lastCarryValue=value;
}
// HUD diet (v2.28.79): the bag panel collapsed to just the icon + count button, so the weight
// gauge bar is gone -- the icon itself tints amber past half capacity (see .bag-panel #open-bag.heavy).
function renderBagWeightHUD(){
  $('#open-bag')?.classList.toggle('heavy',carriedWeight(round)>=.5);
}
function renderAlarmBanner(clock){
  const title=$('#alarm-banner-title'),sub=$('#alarm-banner-sub'),el=$('#alarm-banner');if(!el)return;
  if(round.alarmTriggered&&round.alarmTriggered.at===clock)alarmBannerUntil=clock+STAKES.alarmBannerMs;
  const countdown=waveCountdownMs(round);
  if(clock<alarmBannerUntil){el.hidden=false;title.textContent='ALARM';sub.textContent='HUNTERS INBOUND';}
  else if(countdown!=null){const seconds=Math.ceil(countdown/1000);el.hidden=false;title.textContent='HUNTERS INBOUND';sub.textContent=`Hunters in 0:${String(seconds).padStart(2,'0')}`;}
  else el.hidden=true;
}
function renderHunterArrow(){
  const el=$('#hunter-arrow');if(!el)return;
  const dir=round.stakes?.hunterDirection,countdown=waveCountdownMs(round);
  if(round.over||!dir||countdown==null){el.hidden=true;return;}
  const {x,y,angleDeg}=hunterArrowScreenPoint(dir,viewWidth,viewHeight);
  el.style.left=`${x}px`;el.style.top=`${y}px`;el.style.transform=`translate(-50%,-50%) rotate(${angleDeg.toFixed(1)}deg)`;el.hidden=false;
}
function renderDepthExtractGuide(){
  const el=$('#depth-extract-guide');if(!el)return;
  const d=round?.depth,exit=round?.level?.exit;
  if(!round||round.over||!d?.extractOpen||!exit){el.hidden=true;return;}
  const dx=exit.x-position.x,dz=exit.z-position.z,dist=Math.hypot(dx,dz);
  if(dist<=2.4){el.hidden=true;return;}
  // perf 2.29.1: safe-area insets and the clock's box change with the viewport, not per frame; they are read
  // every 250 ms and when the viewport changes instead of forcing a style + layout pass each frame.
  {const t=performance.now();if(!(t<hudInsets.at)||hudInsets.w!==viewWidth||hudInsets.h!==viewHeight){hudInsets.at=t+250;hudInsets.w=viewWidth;hudInsets.h=viewHeight;const cs=getComputedStyle(document.documentElement);hudInsets.sl=parseFloat(cs.getPropertyValue('--sl'))||0;hudInsets.sr=parseFloat(cs.getPropertyValue('--sr'))||0;hudInsets.sb=parseFloat(cs.getPropertyValue('--sb'))||0;hudInsets.timer=$('.round-hud').getBoundingClientRect();}}
  const {sl,sr,sb,timer}=hudInsets;
  const margin=Math.max(36,sl+18,sr+18,sb+18);
  const guide=hunterArrowScreenPoint({x:dx,z:dz},viewWidth,viewHeight,margin);
  const x=guide.x,angleDeg=guide.angleDeg;
  let y=guide.y;
  if(x+DEPTH.guideHudGap>timer.left&&x-DEPTH.guideHudGap<timer.right&&y-DEPTH.guideHudGap<timer.bottom&&y+DEPTH.guideHudGap>timer.top)y=timer.bottom+DEPTH.guideHudGap;
  el.style.left=`${x}px`;el.style.top=`${y}px`;el.style.transform=`translate(-50%,-50%) rotate(${angleDeg.toFixed(1)}deg)`;el.hidden=false;
}
function renderStakesHUD(clock){
  if(!round)return;
  // Both notices are already one-shot at the source (stakes.js sets budgetLowNotified/budgetEmptyNotified
  // before ever assigning these), so showing them on presence - not on an exact clock match - is still
  // exactly once per raid. A clock match would miss medkit heals (useKit runs off a render frame) and perk
  // heals (applied while rendering is paused), whose timestamp almost never equals the next rendered frame.
  if(bitAlong&&round.healBudgetLow&&!round.healBudgetLow.shown){round.healBudgetLow.shown=true;notice('BIT: healing budget is running low this raid.');}
  if(bitAlong&&round.healBudgetEmpty&&!round.healBudgetEmpty.shown){round.healBudgetEmpty.shown=true;notice('BIT: healing budget spent for this raid.');}
  if(round.depth&&world.exitLabel){
    const p=depthExtractProgress(round,clock);
    if(p>0)setText(world.exitLabel.caption,(round.level.finalStand?standTexts:depthExtractTexts)[Math.round(p*100)]);
  }
  if(round.level?.finalStand)renderStandHUD(clock);
  renderHealBudgetHUD();renderCarryValueHUD(clock);renderBagWeightHUD();renderAlarmBanner(clock);renderHunterArrow();renderDepthExtractGuide();
}
const depthExtractTexts=Array.from({length:101},(_,percent)=>`EXTRACTING ${percent}%`);
const standTexts=Array.from({length:101},(_,percent)=>`HOLD THE ZONE ${percent}%`);
// Final stand strip: seconds left at the current rate and a fill bar, on one row at the top edge. It takes the place of
// the EXTRACT box and the objective pill (html[data-stand]), since the waves come from the top of the screen.
// Outside the zone it blinks red and says where to go. After the finish it holds "SIGNAL LOCKED" briefly.
const standSeconds=Array.from({length:61},(_,s)=>`EXTRACTING · ${s} s`);
let standHudState='',standDoneUntil=0,standLastPct=-1;
function renderStandHUD(clock){
  const el=$('#stand-hud');if(!el)return;
  const x=round.depth?.extracting,stand=round.level.finalStand;
  let state=x?(x.inside===false?'out':'in'):clock<standDoneUntil?'done':'';
  if(state!==standHudState){standHudState=state;el.hidden=!state;document.documentElement.toggleAttribute('data-stand',!!state);el.classList.toggle('out',state==='out');el.classList.toggle('done',state==='done');
    setText($('#stand-hud-sub'),state==='out'?'BACK INTO THE ZONE':'');
    if(state==='done'){setText($('#stand-hud-time'),'SIGNAL LOCKED');$('#stand-hud-fill').style.transform='scaleX(1)';}}
  if(!x)return;
  const left=Math.max(0,Math.ceil((1-x.progress)*stand.holdMs/1000));
  setText($('#stand-hud-time'),standSeconds[Math.min(60,left)]);
  const pct=Math.round(x.progress*100);if(pct!==standLastPct){standLastPct=pct;$('#stand-hud-fill').style.transform=`scaleX(${pct/100})`;}
}
// v2.22.4 hot-path DOM helpers: write (and build the string) only when the number changed.
function setOpacity(el,v){if(el._op!==v){el._op=v;el.style.opacity=v;}}
function setPx(el,prop,v){const k='_px'+prop;if(el[k]!==v){el[k]=v;el.style[prop]=v+'px';}}
function nodeById(nodes,id){for(let i=0;i<nodes.length;i++)if(nodes[i].id===id)return nodes[i];return undefined;}
const damageTexts=new Map();function damageText(n){let t=damageTexts.get(n);if(t===undefined){t=`−${n}`;if(damageTexts.size<512)damageTexts.set(n,t);}return t;}
const bitHealTexts=new Map();function bitHealText(rate){let t=bitHealTexts.get(rate);if(t===undefined){t=`BIT · +${rate} HP/s`;bitHealTexts.set(rate,t);}return t;}
// v2.22.3 perf: skip identical text/attribute writes; each one re-invalidates style for the next layout read.
const setText=(el,t)=>{if(el.textContent!==t)el.textContent=t;},setAttr=(el,k,v)=>{v=String(v);if(el.getAttribute(k)!==v)el.setAttribute(k,v);};
// A visualViewport/window resize (Safari/Chrome chrome show-hide, orientation change) only reflows the
// renderer/camera -- it must never clearInput(), which would drop a stick gesture mid-drag for a finger
// that is still down (Robert, live v2.28.91: first aim drag after an idle walk was eaten this way).
function resize(){renderLabels.hudAt=0;viewWidth=stage.clientWidth;viewHeight=stage.clientHeight;renderer.setSize(viewWidth,viewHeight);postFX?.setSize(viewWidth,viewHeight);const h=RAID_CAMERA.halfHeight,aspect=viewWidth/viewHeight;camera.left=-h*aspect;camera.right=h*aspect;camera.top=h;camera.bottom=-h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);new ResizeObserver(resize).observe(stage);resize();
const invRoot2=1/Math.sqrt(2),labelPoint=new THREE.Vector3();
function screenToWorld(x,y){return {x:(x+y)*invRoot2,z:(y-x)*invRoot2};}
const HUD_SELECTORS='#infil-objective,#raid-settings-open,.round-hud,#quest-chip,#level-corner,#depth-hud,.bag-panel,#dash,#bit-distract,#tool-btn,#abandon,#reset,#use-kit,#ammo-hud,#weapon-name,#player-health,#player-shield,.area-notice,#encounter-hint,.stick,.pickup-toast,.bit-card';
let hudRects=[];const hudInsets={at:0,w:0,h:0,sl:0,sr:0,sb:0,timer:null};
function refreshHudRects(){
  const box=$('#game').getBoundingClientRect();renderLabels.origin=box; // state on the function, like hudAt
  hudRects=[...document.querySelectorAll(HUD_SELECTORS)].filter(e=>!e.hidden&&e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return {left:r.left-box.left,right:r.right-box.left,top:r.top-box.top,bottom:r.bottom-box.top};}).filter(r=>r.right>r.left);}
// Degrade an enemy label to its compact health-bar-only mode (CSS hides the caption/name/marker) instead
// of hiding the element outright — used wherever a visible enemy would otherwise lose its bar entirely.
function barOnly(l){if(l.el.dataset.mode!=='bar'){l.el.dataset.mode='bar';l.size=null;}}
// v2.22.3 perf: HUD rects are measured at most every 120 ms (and after a resize) instead of every frame; each
// measurement right after the frame's DOM writes forced a full synchronous layout.
function renderLabels(){
  // hot-ok-begin: label planning/declutter passes item/box/rect objects through labels.js (planLabels, resolveLabels,
  // placeEnemyLabel); pooling them changes that API and the layout-check hysteresis, so it stays allocating for now
  // (~7 MB per 20 s raid in the v2.22.4 bench, far below the three.js two-pass churn fixed in renderFrame). TODO.
  {const t=performance.now();if(!(t<renderLabels.hudAt)){refreshHudRects();renderLabels.hudAt=t+120;}} // state on the function: tests run it in isolation
  const origin=renderLabels.origin??$('#game').getBoundingClientRect();
  const items=labels.filter(l=>l.range&&!l.defeated).map(l=>({id:l.id,kind:l.range,x:l.point.x,z:l.point.z,
    force:l.range==='enemy'?(l.el.classList.contains('locked')||l.el.classList.contains('winding')||l.el.classList.contains('stunned')||(l.enemy?.introGuard||l.enemy?.encounter)&&l.enemy.attackPhase?'full':undefined):l===bitLabel?(bit?.healing&&!(round.depth?.extractOpen&&inDepthExtract(round,position))?'full':'hidden'):(l===world.exitLabel&&!exitIsOpen(round)&&Math.hypot(l.point.x-position.x,l.point.z-position.z)>3.4?'dot':undefined)}));
  const plan=planLabels(items,position);
  for(const l of labels){
    labelPoint.copy(l.point).project(camera);
    const sx=(labelPoint.x*.5+.5)*viewWidth,sy=(-labelPoint.y*.5+.5)*viewHeight;
    // Visibility follows the model centre; its raised label anchor may be offscreen.
    // Keep visible enemies in the placement pass so their bars can move inside the viewport.
    if(l.range==='enemy'){labelPoint.copy(l.point);labelPoint.y=.5;labelPoint.project(camera);}
    const offscreen=Math.abs(labelPoint.x)>(l.range==='enemy'?1:.95)||Math.abs(labelPoint.y)>(l.range==='enemy'?1:.9);
    const plannedMode=l.range?plan.get(l.id)??'hidden':'full';
    const mode=l.range==='enemy'?(l.placement?.mode??plannedMode):plannedMode;
    if(l.el.dataset.mode!==mode){l.el.dataset.mode=mode;l.size=null;}
    if(l.range!=='enemy'&&!l.size&&!l.el.hidden&&l.el.offsetWidth){l.size=[l.el.offsetWidth,l.el.offsetHeight];const m=new DOMMatrixReadOnly(getComputedStyle(l.el).transform);l.anchorDy=l.el.offsetHeight+(m.f||0);}
    const [lw,lh]=l.size??[mode==='dot'?10:80,mode==='dot'?10:24];
    l.el.hidden=l.defeated||(l.obscured&&l.range!=='enemy')||mode==='hidden'||offscreen||(!l.range&&overHUD(sx,sy,hudRects,8,lw,lh)); // enemy visibility follows the on-screen model, not a centre-point ray
    l.sx=sx;l.sy=sy;
    if(!l.el.hidden){l.el.style.left=`${sx}px`;l.el.style.top=`${sy}px`;
      if(l.range)l.el.style.opacity=labelOpacity(l.range,Math.hypot(l.point.x-position.x,l.point.z-position.z)).toFixed(2);}
  }
  const boxes=[];
  // real screen boxes — fixed 40x40 hazard approx missed pad-vs-enemy overlaps on 667x375 CI
  // perf 2.29.1: a label's box relative to its anchor only depends on its mode, classes, text and the viewport
  // (plus its position near the right edge, where the auto width can shrink), so it is measured when one of those
  // changes instead of every frame. Each per-frame measurement came right after this frame's position writes and
  // forced a synchronous layout. Same signature idea as the enemy-label probe cache below (v2.22.3).
  for(const l of labels)if(l.range&&l.range!=='enemy'&&!l.el.hidden){
    const sig=`${l.el.className}|${l.el.textContent}|${l.el.dataset.mode}|${viewWidth}x${viewHeight}|${l.sx>viewWidth-180?Math.round(l.sx/6):'in'}`;
    if(l.box?.sig!==sig){
      l.box=null;
      if(l.el.offsetWidth){l.size=[l.el.offsetWidth,l.el.offsetHeight];const r=l.el.getBoundingClientRect();if(r.width&&r.height)l.box={sig,w:r.width,h:r.height,dx:r.left-origin.left+r.width/2-l.sx,dy:r.bottom-origin.top-l.sy};}
    }
  }
  for(const {label} of hazardLabels)if(!label.el.hidden){
    const r=label.el.getBoundingClientRect(),w=Math.max(r.width,28)+8,h=Math.max(r.height,28)+8;
    boxes.push({id:label.id,x:r.width?r.left-origin.left+r.width/2:label.sx,y:r.height?r.bottom-origin.top:label.sy+18,w,h,priority:labelPriority({kind:'hazard'})});
  }
  for(const l of labels)if(l.range&&l.range!=='enemy'&&!l.el.hidden){
    const b=l.box;
    const w=b?b.w:(l.size?l.size[0]:60),h=b?b.h:(l.size?l.size[1]:14);
    const priority=labelPriority({kind:l.range,needed:l.el.classList.contains('needed-loot'),attacking:l.el.classList.contains('winding')||l.el.classList.contains('locked'),dist:Math.hypot(l.point.x-position.x,l.point.z-position.z)});
    boxes.push({id:l.id,kind:l.range,x:b?l.sx+b.dx:l.sx,y:b?l.sy+b.dy:l.sy+(l.anchorDy??0),w,h,priority});
  }
  const shown=resolveLabels(boxes,{hud:hudRects,now:performance.now(),state:labelState});
  const bounds={left:2,right:viewWidth-2,top:2,bottom:viewHeight-2};
  for(const {label} of hazardLabels)if(!label.el.hidden&&shown.get(label.id)===false)label.el.hidden=true;
  const shownBoxRects=boxes.filter(b=>shown.get(b.id)!==false).map(b=>({left:b.x-b.w/2,right:b.x+b.w/2,top:b.y-b.h,bottom:b.y}));
  const obstacles=[...hudRects,...shownBoxRects];
  const labelRects=boxes.filter(b=>b.kind&&shown.get(b.id)!==false).map(b=>({left:b.x-b.w/2,right:b.x+b.w/2,top:b.y-b.h,bottom:b.y}));
  // v2.8.0: fixedRects/objectiveRects are the live declutter result for this frame (invariant across
  // the loop below) — objective-kind boxes (node/exit/room/house) get a small bar lift, everything
  // else (HUD + every other label) only ever causes a hide, never a push.
  const fixedRects=obstacles;
  const objectiveRects=boxes.filter(b=>shown.get(b.id)!==false&&FIXED_LABEL_KINDS.has(b.kind)).map(b=>({left:b.x-b.w/2,right:b.x+b.w/2,top:b.y-b.h,bottom:b.y}));
  const nowPlacement=performance.now();
  // Sticky hysteresis: `bad` must hold continuously for onMs before the gate flips true, and `!bad`
  // continuously for offMs before it flips back — so a per-frame geometry wobble (labels/HUD rects
  // that themselves move) can't flip a decision 3x inside a second. Shared by the collapse-to-bar
  // request below and the final hide decision, per the layout-check regressions (PRB-141).
  const gate=(l,key,bad,now,onMs,offMs)=>{
    l[key+'Bad']=bad?(l[key+'Bad']??now):undefined;
    l[key+'Ok']=!bad?(l[key+'Ok']??now):undefined;
    if(!l[key]&&bad&&now-l[key+'Bad']>=onMs)l[key]=true;
    if(l[key]&&!bad&&now-l[key+'Ok']>=offMs)l[key]=false;
    return !!l[key];
  };
  for(const l of labels){
    if(!l.range||l.el.hidden)continue;
    if(l.range!=='enemy'){if(shown.get(l.id)===false)l.el.hidden=true;continue;}
    // A sustained real collision from last frame (set at the bottom of this loop) requests the bar
    // for this frame too — fed through placeEnemyLabel's own request/dwell below, instead of forcing
    // the DOM into bar mode after the fact at a stale, unrelated position.
    const desired=hazardLabels.some(({hazard})=>Math.hypot(l.point.x-hazard.x,l.point.z-hazard.z)<1.4)||l.forceBar?'bar':plan.get(l.id)??'bar';
    const sizes={};
    // Measure each mode at the projected anchor; transforms differ between label
    // variants. Persist only the final mode/offset, never these temporary probes.
    // v2.22.3 perf: each probe below is two forced layouts, for every visible enemy and every frame. The result only
    // depends on the label's mode, classes, text and the viewport (plus position near the right edge, where the
    // auto width can shrink), so it is cached on that signature and re-measured only when one of them changes.
    const sig=`${l.el.className}|${l.el.textContent}|${viewWidth}x${viewHeight}|${l.sx>viewWidth-180?Math.round(l.sx/6):'in'}`;
    const cache=l.sizeCache??=new Map();if(cache.size>48)cache.clear();
    for(const mode of new Set(['bar',desired,l.placement?.mode??desired])){
      {const hit=cache.get(mode+'|'+sig);if(hit){sizes[mode]=hit;continue;}}
      l.el.dataset.mode=mode;
      l.el.style.width='';
      // Pin to the ceiling of the auto (fractional) LAYOUT width, not the rounded offsetWidth or a
      // getBoundingClientRect read: a floored/rounded-down width can be narrower than the content
      // actually needs, wrapping it onto an extra line once that width is applied for real — which
      // changes the height out from under this measurement. getComputedStyle's width is untransformed
      // (a winding label's scale(1.12) must not inflate the width we pin to); box-sizing is border-box
      // everywhere (global reset), so the ceiled value is exactly what style.width needs. Re-measure
      // AFTER pinning so h/dy reflect the box that actually renders.
      const auto=parseFloat(getComputedStyle(l.el).width)||l.el.getBoundingClientRect().width;
      const cssWidth=Math.ceil(auto)||(mode==='bar'?44:80);
      l.el.style.width=`${cssWidth}px`;
      const r=l.el.getBoundingClientRect();
      sizes[mode]={w:r.width||(mode==='bar'?44:80),h:r.height||(mode==='bar'?5:24),dy:r.height?r.bottom-origin.top-l.sy:0,cssWidth};
      if(r.height)cache.set(mode+'|'+sig,sizes[mode]);
    }
    // v2.12.1: other visible enemies' bars (never moved) count as obstacles for this caption's stack/collapse.
    const otherBars=labels.filter(o=>o!==l&&o.range==='enemy'&&!o.el.hidden&&Number.isFinite(o.sx)).map(o=>({left:o.sx-22,right:o.sx+22,top:o.sy-11,bottom:o.sy-6}));
    const placed=placeEnemyLabel(l.placement,{x:l.sx,y:l.sy,mode:desired,sizes,rects:obstacles.concat(otherBars),bounds,now:nowPlacement});
    l.placement=placed.state;
    let mode=placed.mode;const x=placed.x;let y=placed.y;
    const overlapsAt=(yy,s,rects)=>rects.some(r=>x+s.w/2>r.left&&x-s.w/2<r.right&&yy>r.top&&yy-s.h<r.bottom);
    // A caption never draws over a fixed label or HUD, not even for one frame: drop to the bar at once.
    // v2.12.1 (PR #152 layout RUSHER overlap): bars are never moved or hidden for each other, so a caption
    // (e.g. a winding hunter-wave rusher) must not draw over ANY other visible enemy's bar either — it yields.
    if(mode!=='bar'&&overlapsAt(y,sizes[mode],otherBars)){mode='bar';y=Math.min(bounds.bottom,Math.max(bounds.top+sizes.bar.h,l.sy-6+sizes.bar.dy));l.forceBar=true;l.forceBarOk=undefined;if(l.placement){l.placement.mode='bar';l.placement.modeSince=nowPlacement;}}
    if(mode!=='bar'&&overlapsAt(y,sizes[mode],fixedRects)){l.forceBar=true;l.forceBarOk=undefined;l.el.hidden=true;continue;}
    // v2.8.0: vs an objective label specifically, the bar may lift up to 24px to clear it (a caption
    // may already have stacked to dodge the same box; the bar itself never got the chance). HUD and
    // every other label never get this — they only ever fall through to the hide gate below. Engaging
    // (and releasing) the lift is itself gated: right at the overlap boundary the raw test can flip
    // every frame, which would otherwise yank the bar up/down by up to 24px each time.
    const wantsLift=mode==='bar'&&overlapsAt(y,sizes.bar,objectiveRects);
    if(gate(l,'lift',wantsLift,nowPlacement,0,250))
      for(let shift=4;shift<=24&&overlapsAt(y,sizes.bar,objectiveRects);shift+=4)
        y=Math.max(bounds.top+sizes.bar.h,placed.y-shift);
    // v2.8.0: a caption<->bar mode flip (or the lift engaging/releasing) changes the box height, and the
    // box is bottom-pinned to the anchor — so its *centre* can still jump tens of px in one step even
    // though the bottom never moves off the anchor. settleLabelY follows genuine anchor movement exactly
    // (never stale) and caps only the EXTRA centre shift the mode/lift change itself adds, at <=8px per
    // frame (time-based, so a slow device/CI frame rate can't turn the cap into a jump).
    const settled=settleLabelY(l.ySettle,{y,h:sizes[mode].h,sy:l.sy,bounds,now:nowPlacement});
    y=settled.y;l.ySettle=settled.state;
    const size=sizes[mode],box={left:x-size.w/2,right:x+size.w/2,top:y-size.h,bottom:y};
    if(mode==='bar')barOnly(l);else l.el.dataset.mode=mode;
    l.size=null;
    // Fixed-position auto widths depend on the available space to the right.
    // Keep the layout width untransformed; placement reserves the scaled bounds.
    l.el.style.width=`${size.cssWidth}px`;
    // placeEnemyLabel's y (and the box above) is the rendered BOTTOM; the CSS top that actually produces
    // that rendered bottom is offset by this mode's dy (bottom minus CSS top, measured above) — a plain
    // caption/bar has dy 0, but a scaled state (e.g. the winding pulse) does not, and writing y straight
    // to style.top would double-apply that offset once the transform renders.
    l.el.style.left=`${x}px`;l.el.style.top=`${y-size.dy}px`;
    // Collapse request for NEXT frame: a caption that still lands on a fixed label/HUD after
    // placement asks for the bar, but only once that has been true for a sustained stretch.
    l.forceBar=gate(l,'forceBar',mode!=='bar'&&overlapsAt(y,size,fixedRects),nowPlacement,250,400);
    // Hide collisions immediately; require sustained clearance before showing again.
    // HUD overlap never moves the bar; an objective overlap the lift couldn't clear hides it too.
    const blocked=overlapsAt(y,size,hudRects)||(mode==='bar'&&overlapsAt(y,sizes.bar,objectiveRects))||overlapsAt(y,size,labelRects);
    if(gate(l,'hudHidden',blocked,nowPlacement,0,1300)){l.el.hidden=true;continue;}
    obstacles.push(box);
  }
  // show-debounce: a label that was hidden comes back only after LABEL_SHOW_HOLD_MS, so threshold crossings can't blink
  const now=performance.now();
  for(const l of new Set([...labels,...hazardLabels.map(h=>h.label)])){if(!l.range&&!hazardLabels.some(h=>h.label===l))continue;
    if(l.el.hidden){l.wantSince=undefined;l.wasShown=false;continue;}
    if(l.range==='enemy'){l.wasShown=l.everShown=true;continue;}
    if(l.wasShown)continue;
    l.wantSince??=now;
    if(l.everShown&&now-l.wantSince<LABEL_SHOW_HOLD_MS){l.el.hidden=true;continue;}
    l.wasShown=l.everShown=true;}
  // hot-ok-end
}
const LABEL_SHOW_HOLD_MS=1200;
const audioSettings=createAudioSettings({document,audio,
  canOpen:()=>!!round&&!round.over&&round.pauseAt==null&&!resultPending&&!tutorialOpen&&$('#inventory').hidden,
  onPause:()=>{globalThis.PR_PLAYTEST?.ui('pause');clearInput(true);cancelToolDrag();hideSwap();pausePick(round,raidWall());if(typeof renderDepthPauseMap==='function')renderDepthPauseMap();},
  onResume:()=>{resumePick(round,raidWall());clearInput(true);}
});
createQualityUI({document,container:$('#raid-settings .audio-menu-body'),quality:QUALITY,onChange:setGraphicsQuality});
createVibrationUI({document,container:$('#raid-settings .audio-menu-body'),haptics});
createAimModeUI({document,container:$('#raid-settings .audio-menu-body'),get:()=>aimMode,set:m=>{aimMode=m;writeAimMode(m);focusLevel=0;focusFull=false;focusTone=0;aimCone.material.color.set('#75cfcc');$('#aim-stick')?.classList.remove('focused');}});
createPerfLogUI({document,container:$('#raid-settings .audio-menu-body'),log:perfLog,onNotice:t=>notice(t,3500),
  getMeta:()=>({version:$('#core-version')?.textContent??'',area:AREA_SEL,quality:QUALITY,pixelRatio:renderer.getPixelRatio(),viewport:`${viewWidth}x${viewHeight}`,device:navigator.userAgent}),
  // The raid in progress (up to the last finished frame) or, between raids, the last one recorded.
  getReplay:exportReplay});
function exportReplay(){
  if(!recorder)return loadRecording(localStorage,'last');recorder.endFrame();const r=recorder.rec,storage={...storageFirstSeen(),...r.storage};
  return {...r,storage,frames:[...r.frames],actions:[...r.actions],hashes:[...r.hashes],partial:[...r.partial],outcome:'in-progress',finalHash:round?stateHash(round,position):null};
}
$('#resume').addEventListener('click',()=>audioSettings.close());
window.__NR={...window.__NR,openSettings:audioSettings.open,closeSettings:audioSettings.close};
// Agent inspector (docs/determinism.md, PR 4), only with ?debug=1 or in a replay: window.__pr.inspect(),
// __pr.screenshotAt(frame), __pr.inputs(); the input log notes "input eaten by <layer>".
if(INSPECT){
  inputLog=createInputLog({gamePaused:()=>!!round&&inputPaused(round),
    inPlayArea:(x,y)=>{const r=viewport.getBoundingClientRect(),hud=$('.hud')?.getBoundingClientRect();return x>=r.left&&x<=r.right&&y<=r.bottom&&y>=(hud?hud.bottom:r.top);}});
  installInputLog(window,inputLog);
  window.__pr={inspect,screenshotAt,resume(){inspectorHold=null;replayHeld=false;},inputs:()=>inputLog.recent()};
}
function inspect(){
  const clock=round?gameClock():null,visible=sel=>{const el=document.querySelector(sel);return !!el&&!el.hidden&&!el.closest('[hidden]');};
  return {
    frame:replayer?replayer.frameIndex:recorder?recorder.frameIndex:null,clock,raidMs:clock==null?null:clock-raidStartClock,mode:replayStatus.mode,
    player:round?{x:position.x,z:position.z,health:round.health,maxHealth:round.maxHealth,shield:round.shield??0,aim:{...aim},walk:{...walkDirection},moving:!!playerMoving,
      dash:{remaining:dash.remaining,readyAt:dash.readyAt??null},weapon:{id:weapon?.id??null,ammo:weapon?.ammo??null,reserve:weapon?.reserve??null,reloading:weapon?.reloadAt!=null},
      bag:Object.fromEntries(Object.entries(round.bag).filter(([,n])=>n)),kit:{...(round.kit??{})},carried:round.missionItems?[...round.missionItems]:[]}:null,
    enemies:round?round.level.enemies.map(e=>({id:e.id,type:e.type,encounter:e.encounter??null,x:e.x,z:e.z,hp:e.health,
      state:e.health<=0?'dead':e.active===false?'inactive':e.sleeping?'asleep':e.stunnedUntil>clock?'stunned':e.aggro?'aggro':'idle',
      target:e.health>0&&e.aggro?'player':null,distance:Math.hypot(e.x-position.x,e.z-position.z)})):[],
    round:round?{seed:round.seed,over:!!round.over,reason:round.reason??null,paused:inputPaused(round),hitstop:round.hitstopUntil!=null,remainingMs:round.remainingMs??null,
      zone:round.depth?.zone??null,objective:round.infiltrate?(infilObjective(round,position)?.text??null):null}:null,
    ui:{overlays:['#raid-settings','#inventory','#round-over','#tutorial','#level-intro','#boot-loader','.raid-tap-gate','#swap-row','#bit-card'].filter(visible),
      tutorialOpen,resultPending,inputPaused:!!round&&inputPaused(round)},
    inputs:inputLog?.recent()??[],
    replay:{...replayStatus},
  };
}
// Resolves with a PNG data URL once the replay (or live raid) reaches `frame`; {hold:true} stops a replay there
// until __pr.resume(). Without a frame: the next frame.
function screenshotAt(frame=null,{hold=false}={}){
  return new Promise(resolve=>{shotRequests.push({frame,hold,resolve});});
}
function serviceShots(){
  const now=replayer?replayer.frameIndex:recorder?recorder.frameIndex:null;
  for(let i=shotRequests.length-1;i>=0;i--){
    const req=shotRequests[i];if(req.frame!=null&&now!=null&&now<req.frame)continue;
    shotRequests.splice(i,1);
    if(req.hold&&replayer){inspectorHold=replayer.frameIndex;replayHeld=true;}
    let url=null;try{url=renderer.domElement.toDataURL('image/png');}catch{}
    req.resolve({frame:now,image:url});
  }
}
// Replay status / recordings for agents and the replay check script (docs/determinism.md).
if(REPLAY||new URLSearchParams(location.search).has('debug'))Object.assign(window.__NR,{replay:()=>({...replayStatus}),replays:()=>listRecordings(localStorage),recording:()=>recorder?.rec??null,replayExport:exportReplay,stateHash:()=>round?stateHash(round,position):null});
for(const type of ['pointerdown','pointerup','pointercancel','click','keydown','keyup'])document.addEventListener(type,e=>{
  const modal=inputPaused(round),owned=audioSettings.contains(e.target)||!!e.target.closest?.('.bit-card,.bit-wake,.raid-tap-gate,#tutorial');
  const blocked=type.startsWith('pointer')?fireInputGate.handle(e,modal):modal;
  if(modal)clearInput(true);
  // A release during the pause cancels only its own gesture; never replay it on resume.
  if(blocked&&(type==='pointerup'||type==='pointercancel'))
    for(const stick of sticks)if(stick.state.pointer===e.pointerId)stick.cancel();
  if(blocked&&!owned){e.preventDefault();e.stopImmediatePropagation();}
},true);
const labelState=new Map();
let previousGameClock=null;
// Debug fixtures can inspect gameplay layouts without manufacturing room-clear rewards.
let debugRoomClearsEnabled=true;
// Debug teleports are instantaneous for the camera too; otherwise returning from a distant
// exit leaves every world label sweeping across the screen while the camera catches up.
function teleportPlayer(x,z){
  position={x,z};target.set(x,0,z+RAID_CAMERA.targetOffsetZ);
  camera.position.copy(target).add(cameraOffset);camera.lookAt(target);camera.updateMatrixWorld();
}
// Screenshot/debug hook (only with ?debug): teleport, open the exit, jump to a level.
if(new URLSearchParams(location.search).has('debug'))Object.assign(window.__NR,{
  getCamera:()=>camera,
  getScene:()=>scene,
  operator:()=>human,
  capturePerformance(options={}){return raidProfiler.start({...options,metadata:{area:AREA_SEL,quality:QUALITY,userAgent:navigator.userAgent,viewport:{width:viewWidth,height:viewHeight,pixelRatio:renderer.getPixelRatio()},renderMode:'whole frame including postprocessing',deviceLabel:options.deviceLabel||'unspecified',physicalPhoneVerified:options.physicalPhoneVerified===true}});},
  setRoomClearsEnabled(enabled){debugRoomClearsEnabled=enabled;},
  areaNotice,layoutBottomNotices,
  // Headless/software-rendered test runs can sustain <40 fps for reasons that have nothing to do with the
  // mood pass itself; let fixtures opt out of the auto-downgrade watchdog so screenshots stay deterministic.
  setMoodAutoDowngradeEnabled(enabled){autoDowngraded=!enabled;},
  setQuality:setGraphicsQuality,
  quality:()=>QUALITY,
  // PRB-17: tree cost report (painted trees = one Mesh per part; generated test trees = one InstancedMesh per variant).
  treeInfo(){const out={painted:{trees:0,drawCalls:0,triangles:0},generated:world?.genTrees?.stats?.()??null,cards:world?.cardTrees?.stats?.()??null};
    world?.group?.traverse(o=>{if(o.name==='arch-gen-tree'||o.name==='arch-card-tree')(out.positions??=[]).push({x:o.position.x,z:o.position.z});if(o.name==='arch-v2-coastal-pine'){out.painted.trees++;(out.positions??=[]).push({x:o.position.x,z:o.position.z});for(const m of o.pineMeshes){const g=m.geometry;out.painted.drawCalls++;out.painted.triangles+=(g.index?g.index.count:g.attributes.position.count)/3;}}});return out;},
  pixelFXInfo:()=>({enabled:pixelFX.enabled,capacity:pixelFX.slots.length,active:pixelFX.slots.filter(s=>s.active).map(s=>({effect:s.clip.def.mod.meta.name,width:s.texture.image.width,height:s.texture.image.height}))}),
  // v2.28.24: seeds a representative bag + non-free gear when the caller hasn't already set one up,
  // so the new in-raid death-loss screen has real tiles to show (layout-check, screenshots).
  deathDemo(){resumePick(round,raidWall());resetPerks(round);round.lastHit={source:'Sentry',enemyId:'demo-sentry',attack:'projectile'};round.playerMoving=true;
    const known=new Set(globalThis.DATA.items.map(i=>i.id));
    if(!Object.values(round.bag).some(n=>n>0))for(const id of ['cable','power_cell','servo','ai_fragment','fuse','optical_sensor','data_core','scrap_alloy','gear_box'])if(known.has(id))round.bag[id]=(round.bag[id]||0)+1;
    if(!round.equip.armor&&!round.backpack.length)round.equip.armor='scout_rig';
    takeDamage(round,round.health+(round.shield||0),gameClock());finishRound();},
  // PRB-14 infiltrate debug: make a noise ring, raise the alarm, read the stealth state.
  infilNoise(x,z,kind='shot'){if(round.stealth)queueAlert(round.stealth,{x,z},gameClock(),kind);},
  infilJack(){requestBitDistract();return round.gadgets?.lastJack??null;},
  infilAlarm(){if(round.stealth)triggerAlarm(round,round.stealth,'debug',gameClock(),position);},
  infilState:()=>round.stealth?{status:round.stealth.status,alarm:round.stealth.alarm,guards:round.level.enemies.filter(e=>e.stealth).map(e=>({id:e.id,state:e.stealth.state,sus:e.stealth.sus,x:e.x,z:e.z}))}:null,
  teleport:teleportPlayer,house:()=>({house:round.level.house,inside:world.house?.inside,roof:world.house?.roofOpacity,labels:houseLabels.map(h=>h.label.caption.textContent)}),state:()=>({position,level:round.level}),round:()=>round,project:(x,z)=>{const q=new THREE.Vector3(x,.5,z).project(camera);return {x:(q.x+1)/2*innerWidth,y:(1-q.y)/2*innerHeight};},projectAt(x,y,z){const q=new THREE.Vector3(x,y,z).project(camera);return {x:(q.x+1)/2*innerWidth,y:(1-q.y)/2*innerHeight};},
  openExit(){for(const n of round.level.nodes)n.active=true;updateHUD();},bagFull:()=>{round.bagFull=round.bagFull||{boxId:round.level.lootBoxes.find(b=>!b.collected)?.id,item:round.level.lootBoxes.find(b=>!b.collected)?.item};showSwap();},crash:()=>onFatal(new Error('debug crash')),info:()=>({geo:renderer.info.memory.geometries,tex:renderer.info.memory.textures,calls:renderer.info.render.calls,children:scene.children.length,labels:document.querySelectorAll('#world-labels > *').length,level:round.level.number,over:round.over}),hz:()=>hazardLabels.map(h=>h.label.el.dataset.state),
  // v2.0 screenshot hooks: weapon-found compare (ground box moved next to the player) and backpack compare.
  weaponOfferDemo(item='shotgun_breach'){const b=round.level.lootBoxes.find(x=>!x.collected);if(!b)return false;b.item=item;b.gearNotified=true;b.x=position.x;b.z=position.z;round.weaponOffer={boxId:b.id,item,at:0};showWeaponOffer();return true;},
  backpackDemo(items=['shotgun_breach','smg_vector']){round.backpack=[...items];renderBackpackHUD();showBackpackWeapon(0);return true;},
  bagDemo(items=['cable','power_cell','servo','ai_fragment','fuse','optical_sensor']){const known=new Set(globalThis.DATA.items.map(i=>i.id));for(const id of items)if(known.has(id))round.bag[id]=(round.bag[id]||0)+1;updateHUD();},
  pickup(item){pickupToast(item);},pickupDemo(items=['cable','power_cell','servo','ai_fragment']){items.forEach((id,i)=>setTimeout(()=>pickupToast(id),i*350));},
  // Playtest 2026-11-08 QA: light every node and step into the exit through the real enterExit path, so the
  // mid-raid result (Continue raid / Extract) opens deterministically without fighting. Debug-only hook.
  pendingResultDemo(){if(round.level.big)return null;for(const n of round.level.nodes)activateNode(round,n.id,gameClock());const r=enterExit(round,{x:round.level.exit.x,z:round.level.exit.z},gameClock());if(r)finishRound('extraction');return r;},
  extractDemo(ids=['cable','power_cell','servo','ai_fragment','fuse','optical_sensor','data_core','scrap_alloy','gear_box']){const known=new Set(globalThis.DATA.items.map(i=>i.id));round.levelsCleared=Math.max(1,round.levelsCleared);for(const id of ids)if(known.has(id))round.bag[id]=(round.bag[id]||0)+1;if(extractRound(round,gameClock()))finishRound('extract');},
  async goLevel(n){const {generateLevel}=await import('./levels.js?v=2.55.1');round.level=generateLevel(n,round.seed);loadLevel();},
  // M40 QA: force a BIT expression state (or 'idle') for 844x390 screenshots without playing a full raid.
  bitExpress(id){return forceBitExpression(bitExpr,id,gameClock());},
  bitExpression(){const clock=gameClock();return {state:currentBitExpression(bitExpr,clock),...bitExpressionPresentation(bitExpr,clock),...bitExpressionFace(currentBitExpression(bitExpr,clock))};},
  // M42 QA: force an activation attempt and inspect the distract's live state without playing a full raid.
  bitPos(){return {x:bit.x,z:bit.z};},
  bitDistract(){return tryActivateBitDistract(bitDistract,round,bit,position,round.level.enemies,gameClock());},
  bitDistractState(){const clock=gameClock();return {ready:bitDistractCooldownMs(bitDistract,clock)<=0,remainingMs:bitDistractCooldownMs(bitDistract,clock),active:bitDistract.active,targetId:bitDistract.enemyId,lastResult:bitDistract.lastResult};},
  // Fuel drum screenshot hooks: force a mid-chain frame (one drum detonated, its nearest neighbor
  // cooking) and a player-damage frame (an ordinary drum's blast reaching the player), without
  // waiting on real combat to line them up.
  drumDemo(){
    const drums=(round.level.barrels??[]).filter(b=>!b.active);if(!drums.length)return null;
    let a=drums[0],b=drums[0],best=Infinity;
    for(const x of drums)for(const y of drums)if(x!==y){const d=Math.hypot(x.x-y.x,x.z-y.z);if(d<best){best=d;a=x;b=y;}}
    teleportPlayer((a.x+b.x)/2,(a.z+b.z)/2+2.5);
    a.active=true;a.explodedAt=gameClock();if(b!==a)b.cookingAt=gameClock();
    setCollisions();return {a:a.id,b:b.id,count:drums.length,distance:best};
  },
  // Deterministic captures use actual activation/damage, with no camera or art changes.
  padDemo(mode='room'){
    const j=round.level.junctions?.[0];if(!j)return null;
    const p=round.level.hazards.find(h=>h.id===j.padId),now=gameClock();
    teleportPlayer(j.vantage.x,j.vantage.z);
    for(const e of round.level.enemies){e.aggro=false;e.sleeping=true;}
    p.phaseMs=-now;p.forcedUntil=0;p.deadUntil=0;p.overloadUntil=0;
    let enemy=null;
    if(mode==='live'||mode==='overload'){
      enemy=round.level.enemies.find(e=>e.id===j.patrolId);enemy.x=p.x;enemy.z=p.z;enemy.health=20;enemy.sleeping=false;enemy.aggro=false;
      shootJunction(round,j.id,now);
      if(mode==='overload')shootJunction(round,j.id,now+1);
      else stepHazards(round,position,now,.5,dash);
    }
    return {pad:p.id,junction:j.id,mode,enemyHealth:enemy?.health,state:hazardState(p,now+2)};
  },
  shelfCaptureState(){return {hudRects,enemyLabels:labels.filter(l=>l.range==='enemy').map(l=>({point:l.point,defeated:l.defeated,sx:l.sx,sy:l.sy,enemy:l.enemy.id,placement:l.placement,forceBar:l.forceBar,size:l.size})),hud:[...document.querySelectorAll(HUD_SELECTORS)].filter(e=>!e.hidden&&e.getClientRects().length).map(e=>({id:e.id,cls:e.className,rect:e.getBoundingClientRect().toJSON()}))};},
  shelfDemo(mode='room'){
    if(round.level.number===1){for(const n of round.level.nodes)n.active=true;enterExit(round,round.level.exit,gameClock());loadLevel();}
    const shelf=round.level.shelves?.[0];if(!shelf)return null;
    teleportPlayer(shelf.vantage.x,shelf.vantage.z);
    for(const e of round.level.enemies){e.aggro=false;e.sleeping=true;}
    const now=gameClock();let enemy=null;
    if(mode==='telegraph'||mode==='fallen'||mode==='cover'){
      if(mode==='fallen'){
        enemy=round.level.enemies.find(e=>e.id===shelf.guardId);enemy.x=shelf.footprint.x;enemy.z=shelf.footprint.z;enemy.health=20;enemy.active=true;enemy.sleeping=false;enemy.speed=0;
      }
      for(let i=0;i<RULES.shelf.hitsToTip;i++)shootShelf(round,shelf.id,now);
      if(mode!=='telegraph'){
        shelf.tipAt=now-RULES.shelf.telegraphMs-RULES.shelf.fallMs;
        stepShelves(round,position,now);
      }
    }
    return {id:shelf.id,mode,enemyHealth:enemy?.health,stunnedUntil:enemy?.stunnedUntil,footprint:shelf.footprint};
  },
  playerKnockDemo(){
    const drum=(round.level.barrels??[]).find(b=>!b.active);if(!drum)return null;
    teleportPlayer(drum.x+1.1,drum.z);
    round.shooter=position;const applied=detonateDrum(round,drum.id,gameClock(),solids);round.shooter=null;
    setCollisions();return {applied,health:round.health,id:drum.id};
  },
  // Depth Raid screenshot/debug hooks drive the walking state machine.
  depthState(){return round.depth?{...round.depth}:null;},
  depthDismissIntro(){globalThis.PRBitCard?.dismiss();depthHudRevealed=true;renderDepthHud();},
  depthClearArea(){
    if(!round.depth)return null;
    globalThis.PRBitCard?.dismiss();
    for(const e of round.level.enemies)if(e.depthArea===round.depth.zone)e.health=0;
    const dres=stepDepthRaid(round,gameClock(),position);
    onDepthStep(dres);
    updateHUD();return {event:dres,...round.depth};
  },
  depthHackHold(ms=0){
    if(!round.depth)return null;
    const terminal=round.level.depthTerminals.find(n=>n.depthArea===round.depth.zone);
    if(!terminal)return null;
    teleportPlayer(terminal.x,terminal.z);
    const clock=gameClock();
    onDepthStep(stepDepthRaid(round,clock,position));
    round.depth.lastStepAt=clock-Math.max(0,ms);
    const event=stepDepthRaid(round,clock,position);
    onDepthStep(event);updateHUD();
    return {event,progress:terminal.progress};
  },
  depthEnterNext(){
    if(!round.depth||round.level.doors.find(d=>d.depth&&d.depthAreaFrom===round.depth.zone)?.locked)return null;
    const next=round.level.depthStarts?.find(s=>s.depthArea===round.depth.zone+1);
    if(!next)return null;
    teleportPlayer(next.x,next.z);
    const dres=stepDepthRaid(round,gameClock(),position);
    onDepthStep(dres);
    updateHUD();return {event:dres,...round.depth};
  }});

// ---- Full bag: flash + toast + compact swap row (only at the moment it happens) ----
let bitHintUntil=0;const HINT_KEY='nr_bagfull_hint';
function showSwap(){{const t=document.getElementById('bag-toast');if(t)t.hidden=true;}
  const info=round.bagFull;if(!info)return;
  const panel=$('.bag-panel');panel?.classList.remove('bag-full-flash');void panel?.offsetWidth;panel?.classList.add('bag-full-flash');
  const box=round.level.lootBoxes.find(b=>b.id===info.boxId);if(box&&!box.revealed){box.revealed=true;const v=world.lootBoxes.find(x=>x.loot===box);if(v){world.applyReveal(v);setLootText(v);}}
  let el=$('#swap-row');if(!el){el=document.createElement('section');el.id='swap-row';el.className='swap-row pop-card';el.setAttribute('role','dialog');el.setAttribute('aria-label','Bag full – swap');$('#viewport').append(el);}
  el.dataset.kind='bag';el.replaceChildren();
  const head=document.createElement('div');head.className='swap-head';head.innerHTML='<b>Bag full – swap?</b><span>Tap an item to swap it</span>';
  const close=document.createElement('button');close.className='pop-x swap-close';close.type='button';close.append(svgIcon('close'));close.setAttribute('aria-label','Keep bag');close.onclick=hideSwap;head.classList.add('pop-head');el.append(close,head);
  const row=document.createElement('div');row.className='swap-items';
  const suggested=suggestSwap(launch.goal,round.bag,info.item);let suggestionShown=false;
  const chip=(id,isNew)=>{
    const b=document.createElement(isNew?'div':'button'),r=rarityOf(id);b.className='swap-item'+(isNew?' swap-new':'');b.dataset.rarity=r;b.style.setProperty('--rc',RARITY_COLORS[r]);
    const name=document.createElement('span');name.textContent=ITEM_NAMES[id]??id;b.append(name);
    const status=swapItemStatus(launch.goal,round.bag,id,isNew);
    if(status){const hint=document.createElement('small');hint.className='swap-purpose';hint.textContent=status;b.append(hint);b.classList.toggle('swap-needed',status==='NEEDED NOW');}
    if(!isNew&&!suggestionShown&&id===suggested){suggestionShown=true;b.classList.add('swap-suggested');const hint=document.createElement('small');hint.className='swap-suggestion';hint.textContent='SUGGESTED';b.append(hint);}
    return b;
  };
  if(launch.goal){const goal=document.createElement('div');goal.className='swap-goal';goal.textContent=`For ${launch.goal.name} LVL ${launch.goal.level} · extract to secure supplies`;el.append(goal);}
  const carried=document.createElement('div');carried.className='swap-carried';
  for(const id of bagItems(round.bag)){const b=chip(id,false);b.type='button';b.onclick=()=>{if(typeof replayUnsupported==='function')replayUnsupported('swap-loot');const d=swapLoot(round,info.boxId,id,gameClock());if(d){labelLoot(world.addLoot(d));for(const v of world.lootBoxes)if(v.loot.id===info.boxId)v.loot.collected=round.level.lootBoxes.find(b=>b.id===info.boxId).collected;}clearBagFull();updateHUD();};carried.append(b);}
  const arrow=document.createElement('span');arrow.className='swap-arrow';arrow.append(svgIcon('swap'));row.append(carried,arrow,chip(info.item,true));el.append(row);el.hidden=false;
  const suggestedChip=carried.querySelector('.swap-suggested');if(suggestedChip)carried.scrollLeft=Math.max(0,suggestedChip.offsetLeft-carried.offsetLeft);
  clearTimeout(showSwap.t);showSwap.t=setTimeout(hideSwap,4000);
  try{const n=+(localStorage.getItem(HINT_KEY)||0);if(n<2){localStorage.setItem(HINT_KEY,String(n+1));bitHintUntil=gameClock()+3500;}}catch{}
}
// Kit slot full: short, non-blocking notice; the kit stays on the ground.
function notifyKitFull(){let t=$('#kit-toast');if(!t){t=document.createElement('div');t.id='kit-toast';t.className='kit-toast';t.setAttribute('role','status');$('#viewport').append(t);}
  t.textContent=`Health kits full (${RULES.kitMax.medkit}/${RULES.kitMax.medkit}) · left on the ground`;t.hidden=false;clearTimeout(notifyKitFull.t);notifyKitFull.t=setTimeout(()=>{t.hidden=true;},1600);}
function hideSwap(){const el=document.getElementById('swap-row');if(el)el.hidden=true;}
// Non-intrusive full bag (owner feedback v1.40.5): walking over loot only flashes the bag + a short toast.
// The swap row opens only when the player taps the bag or the blocked loot label, and closes when they walk away.
function nearBlocked(){const b=round?.bagFull&&round.level.lootBoxes.find(x=>x.id===round.bagFull.boxId);return !!b&&!b.collected&&Math.hypot(position.x-b.x,position.z-b.z)<=RULES.loot.pickupRadius*1.6;}
function blockedLabel(){const id=round?.bagFull?.boxId;return world?.lootBoxes.find(v=>v.loot.id===id)?.label;}
function notifyBagFull(){
  const panel=$('.bag-panel');panel?.classList.remove('bag-full-flash');void panel?.offsetWidth;panel?.classList.add('bag-full-flash');
  const box=round.level.lootBoxes.find(b=>b.id===round.bagFull.boxId);if(box&&!box.revealed){box.revealed=true;const v=world.lootBoxes.find(x=>x.loot===box);if(v){world.applyReveal(v);setLootText(v);}}
  const lab=blockedLabel();if(lab){lab.el.classList.add('swap-tap');lab.el.onclick=e=>{e.stopPropagation();showSwap();};}
  let t=$('#bag-toast');if(!t){t=document.createElement('div');t.id='bag-toast';t.className='bag-toast';t.setAttribute('role','status');$('#viewport').append(t);}
  t.textContent='Bag full · tap BAG to swap';t.hidden=false;clearTimeout(notifyBagFull.t);notifyBagFull.t=setTimeout(()=>{t.hidden=true;},1800);
}
function clearBagFull(){hideSwap();const lab=blockedLabel();if(lab){lab.el.classList.remove('swap-tap');lab.el.onclick=null;}const t=$('#bag-toast');if(t)t.hidden=true;if(round)round.bagFull=null;}
// ---- v1.59 equipment: pickups go to the character slots (never the bag) ----
function weaponStatsOf(id){const w=gearItem(id)?.weapon;return w?readWeapon(`id:${id},`+Object.entries(w).map(([k,v])=>`${k}:${v}`).join(',')):null;}
function gearToast(text,onTap=null){let t=$('#gear-toast');if(!t){t=document.createElement('button');t.type='button';t.id='gear-toast';t.className='bag-toast gear-toast';$('#viewport').append(t);}
  t.replaceChildren();t.append(document.createTextNode(text));t.onclick=onTap?e=>{e.stopPropagation();onTap();}:null;t.classList.toggle('tappable',!!onTap);t.setAttribute('role','status');t.hidden=false;clearTimeout(gearToast.t);gearToast.t=setTimeout(()=>{t.hidden=true;},onTap?2600:1800);}
function refreshGearLabels(){for(const v of world?.lootBoxes??[])if(v.label&&gearItem(v.loot.item)&&!v.loot.collected&&v.loot.revealed)setLootText(v);}
function onEquip(){const e=round.lastEquip;if(!e)return;round.lastEquip=null;
  // Discard outgoing tracers as before; ammo and absolute reload/cooldown deadlines stay with the instance.
  if(e.slot==='weapon'&&!round.infilKit){weapon.projectiles.length=0;weapon=round.weaponState??=createWeapon(RULES.loadout.ammo,weaponStatsOf(e.item));setupWeaponHUD();}
  updateHUD();refreshGearLabels();
  gearToast(`${ITEM_NAMES[e.item]} equipped${e.old?` · ${ITEM_NAMES[e.old]} ${e.toBackpack?'in backpack':'dropped'}`:''}`);}
function nearOffer(){const b=round?.gearOffer&&round.level.lootBoxes.find(x=>x.id===round.gearOffer.boxId);return !!b&&!b.collected&&Math.hypot(position.x-b.x,position.z-b.z)<=RULES.loot.pickupRadius*1.6;}
function offerLabel(){const id=round?.gearOffer?.boxId;return world?.lootBoxes.find(v=>v.loot.id===id)?.label;}
function notifyGearOffer(){const o=round.gearOffer;const lab=offerLabel();if(lab){lab.el.classList.add('swap-tap');lab.el.onclick=e=>{e.stopPropagation();showGearOffer();};}
  gearToast(`${ITEM_NAMES[o.item]??o.item} · tap to choose`,showGearOffer);}
function clearGearOffer(){const lab=offerLabel();if(lab){lab.el.classList.remove('swap-tap');lab.el.onclick=null;}const el=$('#swap-row');if(el?.dataset.kind==='gear')el.hidden=true;if(round)round.gearOffer=null;}
// v2.4: a found gear piece (e.g. Scout Rig) offers SWAP (equip now) as well as PICK UP (carry unequipped —
// counts as bag loot: lost on death, kept on extract), not only a forced swap. Bag full -> only SWAP/leave.
function showGearOffer(){{const gt=$('#gear-toast');if(gt)gt.hidden=true;}
  const o=round?.gearOffer;if(!o||round.over||!nearOffer())return;
  let el=$('#swap-row');if(!el){el=document.createElement('section');el.id='swap-row';el.className='swap-row pop-card';el.setAttribute('role','dialog');$('#viewport').append(el);}
  el.dataset.kind='gear';el.setAttribute('aria-label','Gear found');el.replaceChildren();
  const head=document.createElement('div');head.className='swap-head pop-head';
  const title=document.createElement('b');title.textContent=ITEM_NAMES[o.item]??o.item;const sub=document.createElement('span');sub.textContent='Swap now, or pick it up for later';head.append(title,sub);
  const close=document.createElement('button');close.className='pop-x swap-close';close.type='button';close.append(svgIcon('close'));close.setAttribute('aria-label','Leave it');close.onclick=()=>{el.hidden=true;};el.append(close,head);
  const actions=document.createElement('div');actions.className='weapon-offer-actions';
  const swapBtn=document.createElement('button');swapBtn.type='button';swapBtn.textContent='SWAP';
  swapBtn.onclick=()=>{clearGearOffer();if(typeof replayUnsupported==='function')replayUnsupported('gear-offer');const d=swapGear(round,o.boxId,gameClock());if(d)labelLoot(world.addLoot(d));onEquip();};
  actions.append(swapBtn);
  appendPickupButton(actions,o,clearGearOffer,showGearOffer);
  el.append(actions);el.hidden=false;
}
// Shared PICK UP action for the weapon/gear offer popups: carries the item unequipped instead of swapping it
// in. Hidden entirely once the shared bag capacity is full — materials plus anything already carried in the
// backpack (bag full -> only SWAP/leave); otherwise opens the backpack-full drop choice if the backpack
// itself has no room (a smaller cap that still applies on top of the shared bag capacity).
function appendPickupButton(actions,offer,clearFn,reopen){
  if(carriedCount(round)>=bagCapacityOf(round))return;
  const full=(round.backpack?.length??0)>=backpackCapacityOf(round);
  const btn=document.createElement('button');btn.type='button';btn.textContent=full?'PICK UP FULL':'PICK UP';btn.dataset.full=String(full);
  btn.onclick=()=>{
    if(full){showBackpackFullChoice(offer,clearFn,reopen);return;}
    if(!stashWeapon(round,offer.boxId,gameClock()))return;
    clearFn();gearToast(`${ITEM_NAMES[offer.item]??offer.item} picked up`);updateHUD();
  };
  actions.append(btn);
}
// ---- v2.0 weapon pickup: swap now or bring it home in the backpack (docs/design-playtest-oct25.md §c) ----
function nearWeaponOffer(){const b=round?.weaponOffer&&round.level.lootBoxes.find(x=>x.id===round.weaponOffer.boxId);return !!b&&!b.collected&&Math.hypot(position.x-b.x,position.z-b.z)<=RULES.loot.pickupRadius*1.6;}
function weaponOfferLabel(){const id=round?.weaponOffer?.boxId;return world?.lootBoxes.find(v=>v.loot.id===id)?.label;}
function notifyWeaponOffer(){const o=round.weaponOffer;const lab=weaponOfferLabel();if(lab){lab.el.classList.add('swap-tap');lab.el.onclick=e=>{e.stopPropagation();showWeaponOffer();};}
  gearToast(`${ITEM_NAMES[o.item]??o.item} · Weapon slot taken · tap to choose`,showWeaponOffer);}
function clearWeaponOffer(){const lab=weaponOfferLabel();if(lab){lab.el.classList.remove('swap-tap');lab.el.onclick=null;}const el=$('#swap-row');if(el?.dataset.kind==='weapon')el.hidden=true;if(round)round.weaponOffer=null;}
// Compact compare row: current vs ground weapon for one stat, arrow colored by whether the new value is an improvement.
function weaponCompareRow(stat){
  const row=document.createElement('div');row.className='weapon-compare-row';if(stat.improved!=null)row.dataset.improved=String(stat.improved);
  const label=document.createElement('span');label.className='wc-label';label.textContent=stat.label;
  const from=document.createElement('span');from.className='wc-from';from.textContent=stat.from;
  const arrow=document.createElement('span');arrow.className='wc-arrow';if(stat.improved!=null)arrow.append(svgIcon(stat.improved?'chevron-up':'chevron-down'));
  const to=document.createElement('span');to.className='wc-to';to.textContent=stat.to;
  row.append(label,from,arrow,to);return row;
}
function showBackpackWeapon(index){{const gt=$('#gear-toast');if(gt)gt.hidden=true;}
  if(!round||round.over||inputPaused(round)||resultPending)return;
  const item=round.backpack?.[index];if(!item)return;
  const slot=gearSlotOf(item);if(!slot)return;
  const current=round.equip[slot];
  let el=$('#swap-row');if(!el){el=document.createElement('section');el.id='swap-row';el.className='swap-row pop-card';el.setAttribute('role','dialog');$('#viewport').append(el);}
  el.dataset.kind='backpack';el.setAttribute('aria-label','Carried gear');el.replaceChildren();
  const head=document.createElement('div');head.className='swap-head pop-head';
  const title=document.createElement('b');title.textContent=ITEM_NAMES[item]??item;head.append(title);
  const close=document.createElement('button');close.type='button';close.className='pop-x swap-close';close.append(svgIcon('close'));close.setAttribute('aria-label',`Keep current ${slot}`);close.onclick=hideSwap;
  // Weapons get a stat compare; armor has no equivalent runtime stat table here, so it's name + EQUIP only.
  const compare=document.createElement('div');compare.className='weapon-compare';
  if(slot==='weapon')for(const stat of compareWeapons(current,item,round.weaponState,round.backpackWeaponStates?.[index]))compare.append(weaponCompareRow(stat));
  const actions=document.createElement('div');actions.className='weapon-offer-actions';
  const confirm=document.createElement('button');confirm.type='button';confirm.textContent='EQUIP';
  confirm.onclick=()=>{
    if(round.over||resultPending||round.backpack?.[index]!==item||round.equip[slot]!==current){hideSwap();return;}
    if(typeof replayUnsupported==='function')replayUnsupported('equip');hideSwap();equipFromBackpack(round,index,gameClock());onEquip();
  };
  actions.append(confirm);el.append(close,head,compare,actions);el.hidden=false;
}
function showWeaponOffer(){{const gt=$('#gear-toast');if(gt)gt.hidden=true;} // v2.0: the slot-taken toast must not cover the compare title
  const o=round?.weaponOffer;if(!o||round.over||!nearWeaponOffer())return;
  let el=$('#swap-row');if(!el){el=document.createElement('section');el.id='swap-row';el.className='swap-row pop-card';el.setAttribute('role','dialog');el.setAttribute('aria-label','Weapon found');$('#viewport').append(el);}
  el.dataset.kind='weapon';el.setAttribute('aria-label','Weapon found');el.replaceChildren();
  const head=document.createElement('div');head.className='swap-head pop-head';
  const title=document.createElement('b');title.textContent=ITEM_NAMES[o.item]??o.item;const sub=document.createElement('span');sub.textContent='Swap now, or pick it up for later';head.append(title,sub);
  const close=document.createElement('button');close.className='pop-x swap-close';close.type='button';close.append(svgIcon('close'));close.setAttribute('aria-label','Leave it');close.onclick=()=>{el.hidden=true;};el.append(close,head);
  const ground=round.level.lootBoxes.find(b=>b.id===o.boxId);
  const compare=document.createElement('div');compare.className='weapon-compare';for(const stat of compareWeapons(round.equip.weapon,o.item,round.weaponState,ground?.weaponState))compare.append(weaponCompareRow(stat));el.append(compare);
  const actions=document.createElement('div');actions.className='weapon-offer-actions';
  const swapBtn=document.createElement('button');swapBtn.type='button';swapBtn.textContent='SWAP';
  swapBtn.onclick=()=>{clearWeaponOffer();if(typeof replayUnsupported==='function')replayUnsupported('weapon-offer');const d=swapGear(round,o.boxId,gameClock());if(d)labelLoot(world.addLoot(d));onEquip();};
  actions.append(swapBtn);
  appendPickupButton(actions,o,clearWeaponOffer,showWeaponOffer);
  el.append(actions);el.hidden=false;
}
// Backpack already at capacity: pick one to drop (revealed, left on the ground) to make room for the new pickup.
function showBackpackFullChoice(o,clearFn,reopen){
  const el=$('#swap-row');if(!el)return;el.replaceChildren();
  const head=document.createElement('div');head.className='swap-head pop-head';
  const title=document.createElement('b');title.textContent='Carry slot full';const sub=document.createElement('span');sub.textContent='Tap one to drop and make room';head.append(title,sub);
  const close=document.createElement('button');close.className='pop-x swap-close';close.type='button';close.append(svgIcon('close'));close.setAttribute('aria-label','Back');close.onclick=reopen;el.append(close,head);
  const row=document.createElement('div');row.className='swap-items';
  round.backpack.forEach((id,i)=>{
    const b=document.createElement('button');b.type='button';b.className='swap-item';b.dataset.rarity=rarityOf(id);b.style.setProperty('--rc',RARITY_COLORS[rarityOf(id)]);
    const name=document.createElement('span');name.textContent=ITEM_NAMES[id]??id;b.append(name);
    b.onclick=()=>{
      const r=stashWeapon(round,o.boxId,gameClock(),i);if(!r)return;
      clearFn();if(r.dropped)labelLoot(world.addLoot(r.dropped));
      gearToast(`${ITEM_NAMES[o.item]??o.item} picked up · ${ITEM_NAMES[id]??id} dropped`);updateHUD();
    };
    row.append(b);
  });
  el.append(row);
}
// ---- Visible fallback instead of a white page ----
let fatal=false;
function showFatal(title,msg,{retry=null,keep=false}={}){
  let el=document.getElementById('fatal');if(!el){el=document.createElement('section');el.id='fatal';el.className='fatal';el.setAttribute('role','alertdialog');document.body.append(el);}
  el.replaceChildren();const card=document.createElement('div');card.className='fatal-card';
  const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=msg;card.append(h,p);
  const btns=document.createElement('div');btns.className='fatal-btns';
  const mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=f;btns.append(b);};
  if(retry)mk('Try again',()=>{el.hidden=true;retry();});
  mk('Reload',()=>location.reload());
  if(launch?.returnUrl)mk('Back to base',()=>{try{if(NET)NET.conn.send({t:'quit'});if(round&&!round.over)abandonRound(round,gameClock());writeRaidResult(globalThis.localStorage,buildRaidResult(round,{launch}));}catch{}location.assign(launch.returnUrl);});
  card.append(btns);el.append(card);el.hidden=false;
}
function onFatal(e){console.error('[node-raid] fatal',e);if(fatal)return;fatal=true;globalThis.PR_PLAYTEST?.error(e);
  showFatal('Something went wrong','The raid view stopped. Your raid is still here – try again, or go back to base.',{retry:()=>{fatal=false;try{loadLevelInner();}catch(err){onFatal(err);return;}requestAnimationFrame(frame);}});}
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();showFatal('Graphics paused','The browser reset the 3D view. Restoring…');});
renderer.domElement.addEventListener('webglcontextrestored',()=>{const el=document.getElementById('fatal');if(el&&!fatal)el.hidden=true;});
window.addEventListener('error',e=>{if(e.error)onFatal(e.error);});
window.addEventListener('unhandledrejection',e=>onFatal(e.reason??new Error('unhandled rejection')));
// v2.22.4 hot-path scratch objects (reused every frame; never stored by callees).
const hotPosBefore={x:0,z:0},hotPosDash={x:0,z:0},hotPosCombat={x:0,z:0},hotCountdown={remainingMs:0};
const hotRenderedShots=new Set(),hotActiveShots=new Set(),hotVisibleProjectiles=[],hotAliveProjectiles=new Set(),hotAimTargets=[],hotNoAssist={target:null,direction:null};
const hotHumanOpts={moving:false,groundSpeed:0,dashing:false,dead:false,aiming:false,interacting:false,keepFacing:false,walkYaw:0,aimYaw:0},hotFxOpts={dashing:false,x:0,z:0,low:false};
const hotBossLead={x:0,z:0,boss:null},hotCamGoal=new THREE.Vector3(),hotRayDir=new THREE.Vector3(),SUN_OFFSET=new THREE.Vector3(-8,18,10);
const hotOne=[null];function one(x){hotOne[0]=x;return hotOne;} // single-target list for traceTargets (not kept)
function copyXZ(out,p){out.x=p.x;out.z=p.z;return out;}
const hotFps={fps:0,now:0},hotMoveDelta={x:0,z:0},hotEnemyDir={x:0,z:0};
// ---- Co-op client (docs/multiplayer-plan.md) --------------------------------------------------
// The server runs the raid (nodspel/raid-sim.mjs). This client predicts only its own movement,
// sends input, and writes each snapshot into the same round/combat/weapon objects the renderer
// already reads, so everything below the simulation is shared with single player.
function coopBanner(text,fatal=false){
  let el=$('#coop-banner');
  if(!el){el=document.createElement('div');el.id='coop-banner';el.className='area-notice coop-banner';el.setAttribute('role','status');document.body.append(el);}
  el.hidden=!text;el.textContent=text||'';el.classList.toggle('fatal',fatal);
}
// A co-op raid lives on the server's clock, which starts at 0: same level, same time base as the server.
function coopRound(seed){
  const r=createRound(seed,0,{...launch.stats,bagCapacity:launch.bag},launch);
  initDepthRound(r,true,0,{area:AREA_SEL});scaleEnemiesForSquad(r.level,NET.start.players.length);
  return r;
}
function leaveCoop(){NET?.conn.close();clearCoopSession();location.assign(new URL('coop.html',location.href));}
function coopFatal(text){coopBanner(text+' Tap to go back.',true);$('#coop-banner').onclick=leaveCoop;if(NET)NET.failed=true;}
function coopJoin(){
  return new Promise(resolve=>{
    NET={session:COOP_SESSION,clock:createServerClock(),queued:{f:0,tap:0,d:0,h:0},seq:0,sentAt:0,history:new Map(),snapshots:[],start:null,running:false,began:false,failed:false,
      me:null,names:new Map(),avatars:null,extracting:false};
    const fail=setTimeout(()=>{if(!NET.start){coopFatal('Could not reach the squad server.');resolve();}},45000);
    NET.conn=coopConnect({url:COOP_SESSION.url,
      hello:()=>({t:'join',code:COOP_SESSION.code,token:COOP_SESSION.token,v:CORE_VERSION.replace(/^v/,'')}),
      onStatus:status=>{if(NET.failed)return;if(status==='reconnecting')coopBanner('RECONNECTING TO SQUAD');else if(status==='open'&&NET.running)coopBanner('');},
      onMessage:message=>{
        if(message.t==='error'){clearTimeout(fail);coopFatal(message.message);if(!NET.start)resolve();}
        else if(message.t==='room')NET.me=message.you;
        else if(message.t==='start'){const first=!NET.start;NET.start=message;NET.me=message.you;for(const p of message.players)NET.names.set(p.id,p);if(first){clearTimeout(fail);resolve();}else if(NET.began)NET.conn.send({t:'loaded',fingerprint:levelFingerprint(round.level)});}
        else if(message.t==='go'){NET.clock.sync(0,Date.now());NET.running=true;coopBanner('');}
        else if(message.t==='s')NET.snapshots.push(message);
      }});
  });
}
// Called right after the level is built: confirm we generated the same level as the server.
function coopLoaded(){
  if(NET.failed||!NET.start)return;
  if(levelFingerprint(round.level)!==NET.start.fingerprint){coopFatal('Your game version does not match the squad.');return;}
  NET.avatars=createCoopAvatars({THREE,scene,smoothingPerSecond:COOP_RULES.smoothingPerSecond,
    loadOperator:()=>loadOP01GameplayOperator({quality:QUALITY,dashDuration:RULES.dash.durationSeconds}),
    onOperator:op=>{op.setVisualScalePercent?.(120);op.setRimStrength?.(.32);}});
  document.documentElement.dataset.coop='1';
  coopBanner('WAITING FOR SQUAD');
  NET.conn.send({t:'loaded',fingerprint:NET.start.fingerprint});
}
function coopFire(tap){
  if(!round||round.over||resultPending||!NET.running||!$('#inventory').hidden)return;
  if(tap)NET.queued.tap=1;else NET.queued.f=1;
  const clock=gameClock();
  // Instant local feedback; the shot itself comes back from the server.
  if(weapon.ammo>0&&clock>=(weapon.nextShotAt??0)&&weapon.reloadAt==null){
    human?.shoot();if(!human)robotPresence.shoot();muzzle.getWorldPosition(muzzleFlash.position);muzzleFlashAt=clock;muzzleFlash.visible=true;hapticPulse(RULES.feedback.hapticShotMs);
  }else $('#ammo-hud').classList.add('empty');
}
const coopName=id=>NET.names.get(id)?.name??'Operator';
function coopEvent(e,clock,now){
  const mine=e.player===NET.me;
  if(e.type==='audio')audioEvent(e.name,e.detail??{});
  else if(e.type==='shot'){if(!mine){NET.avatars.shoot(e.player);operatorFX.shot(e.x,e.z,e.dx,e.dz,QUALITY==='low');}else op01Facing?.record(e.dx,e.dz);}
  else if(e.type==='feel'){
    const isKill=e.kind!=='hit';operatorFX.sparks(e.x,e.z,QUALITY==='low');
    const shake=isKill?RULES.feedback.cameraShake.kill:RULES.feedback.cameraShake.hit;
    if(Math.hypot(e.x-position.x,e.z-position.z)<12)addShake(shake.distance,shake.ms);
    if(isKill){spawnKillMarker(e.x,e.z);world.burst(e.x,e.z,RULES.enemyTypes[e.enemy]?.color??PALETTE.warm,true);}
  }
  else if(e.type==='damage'){
    if(!mine){NET.avatars.hit(e.player);return;}
    hitUntil=clock+200;human?.hit();if(!human)robotPresence.hit();operatorFX.sparks(position.x,position.z,QUALITY==='low');pixelFeedback.playerHit(position.x,position.z);
    const s=RULES.feedback.cameraShake.playerDamage;addShake(s.distance,s.ms);
  }
  else if(e.type==='pickup'&&mine)pickupToast(e.item);
  else if(e.type==='door')notice('DOOR UNLOCKED · KEYCARD USED');
  else if(e.type==='player-over'&&!mine)notice(`${coopName(e.player).toUpperCase()} ${e.reason==='death'?'IS DOWN':e.reason==='abandon'?'LEFT THE RAID':e.reason==='timeout'?'RAN OUT OF TIME':'EXTRACTED'}`,5000);
  else if(e.type==='depth'){
    if(e.result==='area-cleared')notice(round.depth.zone<3?'DOOR OPEN · CLEAR CACHE AT BEAM':'AREA CLEAR · CACHE AT BEAM');
    else if(e.result==='hack-done')notice('DOOR OPEN');
    else if(e.result==='area-entered'&&!mine)notice(`${coopName(e.player).toUpperCase()} WENT DEEPER · AREA ${e.zone}`,5000);
  }
}
function coopApply(snap,clock,now){
  NET.clock.sync(snap.now,Date.now());
  // Enemies ease toward the server position instead of jumping 15 times a second.
  const moved=snap.w.enemies;
  if(moved&&!snap.full)for(const id of Object.keys(moved)){const patch=moved[id];if(patch.$new)continue;if('x' in patch){patch.netX=patch.x;delete patch.x;}if('z' in patch){patch.netZ=patch.z;delete patch.z;}}
  const solidsChanged=applyWorld(round,snap.w,(list,item)=>{if(list==='enemies')spawnEnemyVisuals([item]);});
  if(snap.full)for(const e of round.level.enemies){e.netX=null;e.netZ=null;}
  const you=snap.you;
  if(you.own){Object.assign(round,you.own);if(round.depth){round.depth.earlyExtract=round.earlyExtract;round.depth.extractCleared=round.extractCleared;round.depth.z3ClearBonus=round.z3ClearBonus??0;}}
  if(you.weapon)Object.assign(weapon,you.weapon);
  dash.readyAt=you.dash.readyAt;if(you.dash.cooldownMs!=null)dash.cooldownMs=you.dash.cooldownMs;
  // Own position: compare the server with what we predicted for the same input, and correct the drift.
  const predicted=NET.history.get(you.seq);
  if(predicted||snap.full){
    const ex=you.x-(predicted?.x??position.x),ez=you.z-(predicted?.z??position.z),error=Math.hypot(ex,ez);
    const limit=playerMoving||dash.remaining>0?COOP_RULES.reconcileDistance:COOP_RULES.idleReconcileDistance;
    const k=error>COOP_RULES.snapDistance||snap.full?1:error>limit?COOP_RULES.reconcileRate:0;
    if(k){position={x:position.x+ex*k,z:position.z+ez*k};for(const h of NET.history.values()){h.x+=ex*k;h.z+=ez*k;}}
    for(const seq of NET.history.keys())if(seq<=you.seq)NET.history.delete(seq);
  }
  for(const row of snap.pl){
    if(row[0]===NET.me){
      const extracting=!!row[9];
      if(extracting!==NET.extracting){NET.extracting=extracting;if(round.depth)round.depth.extracting=extracting?{startedAt:clock}:null;}
    }else NET.avatars.set(NET.names.get(row[0])??{id:row[0],name:'Operator',color:COOP_RULES.playerColors[0]},row);
  }
  applyProjectiles(combat.projectiles,snap.ep,1.5);
  for(const shot of applyProjectiles(weapon.projectiles,snap.sh,1.5))addBulletVisual(shot);
  combat.blasts=snap.bl;combat.booms=snap.bo;
  if(solidsChanged||snap.w.depth||snap.w.exit)setCollisions();
  for(const e of snap.ev)coopEvent(e,clock,now);
  // Distance walked changes every snapshot and is not on the HUD; everything else is.
  let hud=!!(you.weapon||snap.w.round||snap.w.depth||snap.w.nodes);
  if(you.own)for(const key in you.own)if(key!=='telemetry'){hud=true;break;}
  if(hud)updateHUD();
}
function coopFrame(clock,dt,now){
  // Predict own movement exactly like single player (same stick, same collision code). The server
  // moves in real time, so a slow frame is caught up in several short steps instead of being capped.
  const positionBefore=copyXZ(hotPosBefore,position);
  let sx=movement.x,sy=movement.y,wx=0,wz=0;
  sx+=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  sy+=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  const magnitude=Math.hypot(sx,sy);
  let left=Math.min(COOP_RULES.maxCatchUpSeconds,NET.lastFrameAt==null?dt:(now-NET.lastFrameAt)/1000);NET.lastFrameAt=now;
  while(left>1e-4){
    const step=Math.min(left,1/30);left-=step;
    if(magnitude>.12){
      const scale=Math.min(1,magnitude)/magnitude,delta=depthJambAssist(round.level,position,screenToWorld(sx*scale,sy*scale));
      walkDirection=screenToWorld(sx/magnitude,sy/magnitude);wx=delta.x;wz=delta.z;
      if(dash.remaining===0){const speed=round.stats.speed*speedMultiplier(round);hotMoveDelta.x=delta.x*speed*step;hotMoveDelta.z=delta.z*speed*step;position=moveWithActors(position,hotMoveDelta,round.level.enemies,playerSolids,round.level.floors,RULES.playerRadius);}
    }
    position=stepDash(dash,position,step,round.level.enemies,playerSolids,round.level.floors);
  }
  playerMoving=playerDisplaced(positionBefore,position);
  playerGroundSpeed=dt>0?Math.hypot(position.x-positionBefore.x,position.z-positionBefore.z)/dt:0;
  const currentRoom=roomAt(round.level,position);if(currentRoom>=0){if(perfLog.enabled&&currentRoom!==round.currentRoom)perfLog.note('room',currentRoom,performance.now());round.currentRoom=currentRoom;}
  const stickDirection=sticks[1].state.gesture?.target;
  if(stickDirection)aim=screenToWorld(stickDirection.x,stickDirection.y);
  else if(mouseKnown)updateMouseAim();
  // Send input at a fixed rate; one-shot actions ride along until sent.
  if(now-NET.sentAt>=1000/COOP_RULES.inputHz){
    const q=NET.queued,message={t:'in',seq:++NET.seq,m:[wx,wz],a:[aim.x,aim.z]};
    if(q.f)message.f=1;if(q.tap)message.tap=1;if(q.d)message.d=1;if(q.h)message.h=1;
    if(NET.conn.send(message)){NET.sentAt=now;q.f=q.tap=q.d=q.h=0;NET.history.set(NET.seq,{x:position.x,z:position.z});if(NET.history.size>120)NET.history.delete(NET.history.keys().next().value);}
  }
  // World from the server.
  if(NET.snapshots.length){const pending=NET.snapshots;NET.snapshots=[];for(const snap of pending)coopApply(snap,clock,now);}
  const k=1-Math.exp(-dt*COOP_RULES.smoothingPerSecond);
  for(const e of round.level.enemies){if(e.netX!=null)e.x+=(e.netX-e.x)*k;if(e.netZ!=null)e.z+=(e.netZ-e.z)*k;}
  // Shots fly on their own between snapshots.
  const enemySpeed=RULES.combat.bulletSpeed*dt;
  for(const b of combat.projectiles)if(clock>=(b.releaseAt??0)){b.x+=b.dx*enemySpeed;b.z+=b.dz*enemySpeed;}
  const shotSpeed=weapon.rule.bulletSpeed*dt;
  for(const b of weapon.projectiles){b.x+=b.dx*shotSpeed;b.z+=b.dz*shotSpeed;}
  const activeShots=hotActiveShots;activeShots.clear();for(let i=0;i<weapon.projectiles.length;i++)activeShots.add(weapon.projectiles[i].id);
  for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];if(!activeShots.has(b.shot.id)){releaseBullet(b.mesh);bullets.splice(i,1);}else b.mesh.position.set(b.shot.x,.65,b.shot.z);}
  NET.avatars.update(dt);
  if(round.depth){round.depth.zoneRemainingMs=Math.max(0,round.depth.zoneDeadline-clock);renderDepthHud();}
  if(round.over)finishRound();
}
function frame(now){if(fatal)return;inFrame=true;try{frameInner(now);if(shotRequests.length)serviceShots();}catch(e){onFatal(e);}finally{inFrame=false;}}
// Mood FX (bloom/vignette) replace the plain render call; dust drifts with the player whenever it's on.
// v2.22.4 GC: three renders transparent+DoubleSide materials in two passes and flips material.side, which bumps
// material.version and rebuilds program parameters/cache keys every frame (the biggest per-frame allocator on a
// raid). Flat rings/planes/circles look identical in a single pass, so they are switched over once (swept every
// 64 frames to catch lazily pooled meshes). Volumes (beams, shield arcs) keep the two-pass path.
const FLAT_GEOMETRIES=new Set(['RingGeometry','PlaneGeometry','CircleGeometry']);let flatSweep=0;
function singlePassFlat(o){const m=o.material;if(m&&!Array.isArray(m)&&m.transparent&&m.side===THREE.DoubleSide&&!m.forceSinglePass&&FLAT_GEOMETRIES.has(o.geometry?.type))m.forceSinglePass=true;}
function renderFrame(dtForDust){
  if(bootHoldsRender(performance.now())){checkBootLoader(performance.now());return;}
  if((flatSweep++&63)===0)scene.traverse(singlePassFlat);
  if(dust){dust.points.position.set(position.x,0,position.z);dust.update(dtForDust,elapsed);}
  const measuring=DEBUG&&raidProfiler.active,autoReset=renderer.info.autoReset;
  if(measuring){renderer.info.autoReset=false;renderer.info.reset();}
  if(shaderWarmPending||(shaderWarmAt>0&&performance.now()>=shaderWarmAt)){shaderWarmPending=false;shaderWarmAt=0;warmRender();}
  try{if(postFX)postFX.render();else renderer.render(scene,camera);}
  finally{if(measuring){raidProfiler.frame(performance.now(),renderer.info.render.calls);renderer.info.autoReset=autoReset;}}
  if(bootLoaderWaiting)checkBootLoader(performance.now());
  if(levelIntroArmed!==null&&!raidGateOpen&&!tutorialOpen&&!bootLoaderWaiting){const arm=levelIntroArmed;levelIntroArmed=null;arm();}
}
function frameInner(now){
  // Real render cadence (not game time, which can be paused/hitstopped): feeds the auto-downgrade watchdog.
  const realDt=lastFrameAt==null?0:(now-lastFrameAt)/1000;lastFrameAt=now;
  if(perfLog.enabled){const mem=renderer.info.memory;perfLog.frame(now,realDt*1000,renderer.info.programs?.length??0,mem.geometries,mem.textures,round?.level?.number,round?.currentRoom);}
  // The watchdog only judges live play: not while the round is paused (start gate, level card, menus) and not
  // in the few seconds after a shader warm-up, when GLBs are still streaming in. Owner's log 15 Dec 2026:
  // the start-up frames tripped it, which switched to Low and saved Low for every later raid.
  if(round?.pauseAt!=null||now<fpsGraceUntil)fpsState=FPS_IDLE;
  else if(moodOn&&!qualityPinned&&!autoDowngraded&&realDt>0){
    hotFps.fps=1/realDt;hotFps.now=now;fpsState=fpsMonitorStep(fpsState,hotFps);
    if(fpsState.triggered){autoDowngraded=true;setGraphicsQuality('low');notice('Graphics: switched to Low for smoother performance',5000);}
  }
  if(replayer&&!replayBeginFrame()){renderFrame(0);requestAnimationFrame(frame);return;}
  const clock=gameClock(),frozen=round.pauseAt!=null;
  if(recorder&&!round.over)recorder.beginFrame(clock,inputPaused(round)?'p':(tutorialOpen||(NET&&!NET.running))?(frozen?'u':'t'):frozen?'h':'r');
  const dt=frozen?0:Math.min(Math.max(0,(clock-(previousGameClock??clock))/1000),.04);previousGameClock=clock;
  playerGroundSpeed=0;
  if(inputPaused(round)){renderFrame(dt);requestAnimationFrame(frame);return;}
  flushHitstopActions();
  if(!frozen&&pendingShot){const queued=pendingShot;aim=queued.direction;pendingShot=null;fire(queued.tap,queued.focus,queued.auto);}
  if(!frozen&&!NET&&bufferedShot&&round.hitstopUntil==null){
    const queued=bufferedShot;
    if(clock>queued.until){bufferedShot=null;$('#ammo-hud').classList.add('empty');}
    else if(shotReadyIn(weapon,clock,round)<=0){bufferedShot=null;aim=queued.direction;fire(queued.tap,queued.focus,queued.auto);}
  }
  if(tutorialOpen||replayHeld||(NET&&!NET.running)){renderFrame(dt);requestAnimationFrame(frame);return;}
  if(playtestPending&&!frozen)startPlaytestRaid();
  if(!round.over)noteFrame(playStats,realDt*1000,round.health);
  elapsed+=dt;
  tickRound(round,clock);
  if(launch.ftue&&!ftueKillMarked&&round.enemiesDefeated>0){ftueKillMarked=true;ftueMark('firstKill');}
  const seconds=renderRoundClock(round,resultPending,$('#time-left'),$('#summary-time'));
  if(resultPending)$('#result-clock').textContent=$('#summary-time').textContent;
  $('.timer').classList.toggle('warn',seconds<=120&&seconds>60);$('.timer').classList.toggle('urgent',seconds<=60);
  if(round.depth)renderDepthHud();
  if(round.over)finishRound();
  // Timeout flips round.over above (tickRound); death flips it inside the block below (stepCombat) and
  // is caught there instead. Extract/complete flips it at the bottom of the block (enterExit), so this
  // is the first point afterwards (next frame) where it's visible -- a harmless one-frame lag.
  if(round.over&&(round.reason==='death'||round.reason==='timeout'))triggerBitFailure(bitExpr,clock);
  if(round.over&&(round.reason==='extract'||round.reason==='complete'))triggerBitExtract(bitExpr,clock,false);
  if(NET){if(!round.over&&!resultPending)coopFrame(clock,dt,now);}
  else if(!frozen&&!round.over&&!resultPending){
    const positionBefore=copyXZ(hotPosBefore,position),dashing=dash.remaining>0;
    let sx=movement.x,sy=movement.y;
    sx+=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
    sy+=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
    // Recorded at 1/1000 (the simulation consumes exactly what a replay can reproduce).
    if(replayFrame){sx=replayFrame.sx;sy=replayFrame.sy;}else{sx=qStick(sx);sy=qStick(sy);recorder?.stick(sx,sy);}
    const magnitude=Math.hypot(sx,sy);
    if(magnitude>.12){const scale=Math.min(1,magnitude)/magnitude,delta=depthJambAssist(round.level,position,doorAssist(round.level.house,position,screenToWorld(sx*scale,sy*scale)));walkDirection=screenToWorld(sx/magnitude,sy/magnitude);if(dash.remaining===0){const speed=round.stats.speed*speedMultiplier(round);hotMoveDelta.x=delta.x*speed*dt;hotMoveDelta.z=delta.z*speed*dt;position=moveWithActors(position,hotMoveDelta,round.level.enemies,playerSolids,round.level.floors,RULES.playerRadius);}
      if(launch.ftue&&!ftueMoveMarked){ftueMoveMarked=true;fadeStickLabel(ftueMoveLabel);}}
    if(!round.over&&!resultPending)round.telemetry.distanceM+=Math.hypot(position.x-positionBefore.x,position.z-positionBefore.z);
    if(round.telemetry.distanceM>.5)recordFirst(runLog,'first_move',clock-raidStartClock);
    if(hintState){
      const hintActivity=magnitude>.12||!!sticks[1].state.gesture;
      hintTickIn.x=position.x;hintTickIn.z=position.z;hintTickIn.active=hintActivity;hintTickIn.clockMs=raidMs();
      for(const ev of tickFtueHints(hintState,hintTickIn))handleFtueHintEvent(ev);
      renderFtueHints();
    }
    tickFtuePopupState();
    playerMoving=playerDisplaced(positionBefore,position);
    const beforeDash=copyXZ(hotPosDash,position);
    position=stepDash(dash,position,dt,round.level.enemies,playerSolids,round.level.floors);
    playerMoving=playerMoving||playerDisplaced(beforeDash,position);
    playerGroundSpeed=dt>0?Math.hypot(position.x-positionBefore.x,position.z-positionBefore.z)/dt:0;
    if(aimMode==='auto')autoFireStep(clock);
    else if(aimMode==='echo')echoFireStep(clock);
    bigRuntime?.step(position,clock,combat);
    const currentRoom=roomAt(round.level,position);if(currentRoom>=0){if(perfLog.enabled&&currentRoom!==round.currentRoom)perfLog.note('room',currentRoom,performance.now());round.currentRoom=currentRoom;}
    const stickDirection=sticks[1].state.gesture?.target;
    if(stickDirection)aim=screenToWorld(stickDirection.x,stickDirection.y);
    else if(mouseKnown)updateMouseAim();
    if(replayFrame){aim.x=replayFrame.ax;aim.z=replayFrame.az;}else{aim.x=qAim(aim.x);aim.z=qAim(aim.z);recorder?.aim(aim.x,aim.z);}
    // the guard's front shield needs to know where the shot comes from; grenades (stepTools) have no origin and ignore it
    round.shooter=position;const weaponChanged=stepWeapon(weapon,round,clock,dt,playerSolids);round.shooter=null;if(weaponChanged)updateHUD();
    if(round.drumExplosion&&!round.drumExplosion.presented){
      const blast=round.drumExplosion;blast.presented=true;
      world.burst(blast.x,blast.z,PALETTE.warm,true,2.4);
      operatorFX.sparks(blast.x,blast.z,QUALITY==='low');
      pixelFeedback.impact(blast.x,blast.z,true);
      const shake=RULES.feedback.cameraShake.kill;
      addShake(shake.distance*2,shake.ms*2);
      hapticPulse(RULES.feedback.hapticKillMs);
      // Layer already-preloaded low impact sounds; no new iOS decode path.
      void audio.play('impact-wall');void audio.play('death-tank');
      setCollisions(); // Remove the physical drum once its blast has finished.
    }
    // Ricochets are born during simulation, after the primary fire handler.
    const renderedShots=hotRenderedShots;renderedShots.clear();for(let i=0;i<bullets.length;i++)renderedShots.add(bullets[i].shot.id);
    for(const shot of weapon.projectiles)if(shot.ricochet&&!renderedShots.has(shot.id))addBulletVisual(shot);
    const activeShots=hotActiveShots;activeShots.clear();for(let i=0;i<weapon.projectiles.length;i++)activeShots.add(weapon.projectiles[i].id);
    for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];if(!activeShots.has(b.shot.id)){releaseBullet(b.mesh);bullets.splice(i,1);}else b.mesh.position.set(b.shot.x,.65,b.shot.z);}
    computeBitThreat(round.level.enemies,position.x,position.z,BIT_THREAT_RANGE2);
    const bitQuiet=combatIsHot(hotBitThreat.aggroCount,hotBitThreat.telegraphNear);
    if(collectLoot(round,position,clock,weapon)){updateHUD();if(round.lastBagPickup?.at===clock){pickupToast(round.lastBagPickup.item);noteLootCollected(round.lastBagPickup.item,clock-raidStartClock);}{const h=nextPickupHint(round.bag);const t=h&&hintText(h);if(t)notice(t,6000);}renderKitHUD();if(round.bagFull&&round.bagFull.at===clock)notifyBagFull();if(round.kitFull&&round.kitFull.at===clock)notifyKitFull();if(round.lastEquip&&round.lastEquip.at===clock)onEquip();if(round.gearOffer&&round.gearOffer.at===clock)notifyGearOffer();if(round.weaponOffer&&round.weaponOffer.at===clock)notifyWeaponOffer();if(round.lastPickup?.item==='keycard'&&round.lastPickup.at===clock)notice('KEYCARD · WALK UP TO THE LOCKED DOOR');}
    if(round.lastPickup&&round.lastPickup.at===clock&&isValuableLoot(round.lastPickup.item))triggerBitLoot(bitExpr,clock,bitQuiet);
    if(stepDoors(round,position,clock)){setCollisions();updateHUD();notice('DOOR UNLOCKED · KEYCARD USED');}
    checkEncounterHints(clock);
    checkDrumIntro();checkPadIntro(clock);checkShelfIntro();
    if(round.gearOffer&&!nearOffer())clearGearOffer();
    if(round.weaponOffer&&!nearWeaponOffer())clearWeaponOffer();
    if(round.bagFull&&!nearBlocked())clearBagFull();
    if(!round.depth&&stepNodeInteraction(round,weapon,position,clock,solids))updateHUD();
    {const hs=stepHouse(round.level,position,clock,round.stats.searchMult);if(hs.loot.length)round.telemetry.searches=(round.telemetry.searches||0)+hs.loot.length;if(hs.changed){for(const b of hs.loot)labelLoot(world.addLoot(b));setCollisions();}renderHouseLabels();}
    const combatBefore=combatSnapshot(round);
    const ftueHitBefore=round.ftueHitSerial;
    round.playerMoving=playerMoving;
    const beforeCombat=copyXZ(hotPosCombat,position);
    stepCombat(round,combat,position,clock,dt,playerSolids,dash);
    if(round.stealth)stepInfiltrate(clock,dt,magnitude,dashing,positionBefore);
    if(round.deadAir)stepDeadAirFrame(clock);
    if(round.level.shelves)for(const shelf of round.level.shelves){
      if(shelf.active&&!shelf.presented){shelf.presented=true;world.burst(shelf.footprint.x,shelf.footprint.z,PALETTE.box,false,.7);void audio.play('impact-wall');}
    }
    playerMoving=playerMoving||playerDisplaced(beforeCombat,position);
    if(stepTools(round,clock).length)updateHUD();
    stepHazards(round,position,clock,dt,dash);world.animateHazards?.(clock);
    for(const {hazard,label} of hazardLabels){const t=hazardTiming(hazard,clock,hazardLabelClock);label.el.dataset.state=t.state;
      const paired=!!hazard.junctionId;
      const text=t.state==='dead'?'PAD COOLING':t.state==='overload'?'PAD OVERLOAD':t.state==='on'?(paired?'SHOOT BOX: OVERLOAD':'Shock pad active'):(paired?'SHOOT BOX: POWER ON':t.state==='warn'?'Shock pad charging':'Shock pad');
      setAttr(label.el,'aria-label',text);if(paired)setText(label.caption,text);}
    // if(stepScavenging(weapon,round,position,clock,[...solids,...round.level.nodes.map(n=>({x:n.x,z:n.z,w:1.4,d:1.4}))],{moving:magnitude>.12,hit:round.health<combatBefore.health}))updateHUD();
    setCollisions();
    if(combatSnapshotChanged(combatBefore,round)||round.ftueHitSerial!==ftueHitBefore){
      hitUntil=clock+200;updateHUD();
      if(round.health+(round.shield??0)<combatBefore.health+(combatBefore.shield??0)||round.ftueHitSerial!==ftueHitBefore){
        human?.hit();if(!human)robotPresence.hit();operatorFX.sparks(position.x,position.z,QUALITY==='low');
        pixelFeedback.playerHit(position.x,position.z);
        triggerBitDamage(bitExpr,clock);
        const s=RULES.feedback.cameraShake.playerDamage;addShake(s.distance,s.ms);
      }
    }
    // Kill readability (docs/design-combat-feel-oct28.md §2.1.2/2.1.3): one event per hit/kill, however it
    // happened (weapon or tool damage), consumed here so hitstop/shake/haptics/marker/particles fire exactly once.
    if(round.hitFeels?.length)for(const feel of round.hitFeels){
      const isKill=feel.kind!=='hit';operatorFX.sparks(feel.x,feel.z,QUALITY==='low');
      hitstop(round,feel.kind==='lastKill'?RULES.hitstop.lastKillMs:feel.focus?Math.max(FOCUS.hitstopMs,isKill?RULES.hitstop.killMs:0):isKill?RULES.hitstop.killMs:RULES.hitstop.hitMs,raidWall());
      const shake=feel.focus?FOCUS.shake:isKill?RULES.feedback.cameraShake.kill:RULES.feedback.cameraShake.hit;addShake(shake.distance,shake.ms);
      if(feel.focus){hapticPulse(RULES.feedback.hapticKillMs);if(!isKill)world.burst(feel.x,feel.z,'#F2E6C8',false);}
      if(isKill){hapticPulse(RULES.feedback.hapticKillMs);spawnKillMarker(feel.x,feel.z);world.burst(feel.x,feel.z,RULES.enemyTypes[feel.type]?.color??PALETTE.warm,true);}
      noteHitFeel(feel.kind,clock-raidStartClock);
      if(hintState)noteFtueHintHit(hintState);
    }
    if(round.hitFeels?.length)round.hitFeels=[]; // hot-ok: only on frames with hits; consumers may hold the old array
    // Pierce multi-kill (RULES.shooting.pierce): one shot, two or more kills.
    if(round.multiKill&&round.multiKill.serial!==multiKillSeen){const m=round.multiKill,P=RULES.shooting.pierce;multiKillSeen=m.serial;
      hitstop(round,P.multiKillHitstopMs,raidWall());addShake(P.multiKillShake.distance,P.multiKillShake.ms);hapticPulse(RULES.feedback.hapticKillMs*2);
      // hot-ok: only on a multi-kill
      spawnMultiKill(m.x,m.z,m.count);recordEvent(runLog,'multi_kill',{count:m.count},clock-raidStartClock);}
    const moving=magnitude>.12||dashing||Math.hypot(position.x-positionBefore.x,position.z-positionBefore.z)>.001;
    if(moving)noteActivity(runLog,clock-raidStartClock);
    hotCountdown.remainingMs=round.remainingMs;audioEvent('countdown',hotCountdown);
    // M42: while a distract is flying/holding, BIT's position comes from stepBitDistract, not its
    // ordinary follow trail; stepBIT resumes the instant the distraction ends.
    if(bitAlong&&!bitDistract.active&&stepBIT(bit,round,position,dt,moving,playerSolids,round.level.floors))updateHUD();
    {const zap=stepBitDistract(bitDistract,round,bit,position,round.level.enemies,clock,dt);
    if(zap){operatorFX.sparks(zap.x,zap.z,QUALITY==='low',.45);pixelFeedback.impact(zap.x,zap.z,false);}}
    if(hotBitThreat.near||hotBitThreat.telegraphNear)triggerBitThreat(bitExpr,clock);
    if(bitNearExtract(round,position,RULES.bit.extractRange))triggerBitExtract(bitExpr,clock,bitQuiet);
    if(round.over&&round.reason==='death')triggerBitFailure(bitExpr,clock);
    if(round.over)finishRound();
    if(debugRoomClearsEnabled&&!round.infiltrate)for(const _ of updateClears(round,position))areaNotice('ROOM CLEAR',RULES.feedback.roomClearMs);
    {const {spawned}=stepStakes(round,clock,position,round.currentRoom,target);if(spawned.length)spawnEnemyVisuals(spawned);}
    // Depth Raid: clear opens the door; walking holds extraction or enters the next wing.
    // enterExit / the mid-raid checkpoint never run in this mode.
    if(round.depth){
      const dres=stepDepthRaid(round,clock,position);
      onDepthStep(dres);
      introduceDepthHack();
      if(round.over)finishRound();
    }else{
      const result=enterExit(round,position,clock);
      if(result==='next'&&ddaEligible())applyDifficulty(round.level,ddaState.knobs);
      if(result)finishRound('extraction');
    }
    replayCheckpoint();
  }
  viewport.classList.toggle('damaged',clock<hitUntil);
  const shieldIcon=document.querySelector('.perk-hud [data-perk=shield]');if(shieldIcon){const active=clock<(round.perks?.shieldUntil??0);shieldIcon.classList.toggle('perk-shield-active',active);{const t=active?'Emergency Shield active: 50% damage reduction':'Emergency Shield';if(shieldIcon.title!==t)shieldIcon.title=t;}}
  if(!bitAlong||round.over||resultPending||!$('#inventory').hidden||bitDistract.active)bit.healing=false;
  // M42 presentation (docs/design-decisions.md "M42" Q4): BIT's hover is always the single pre-M40 bob --
  // no grow, recoil, hop, scale or tilt. Reactions are a well-drawn face (two pill eyes + a line mouth)
  // built from bitExpressionFace's absolute recipe; only screen brightness still varies by state.
  const bitExpress=bitExpressionPresentation(bitExpr,clock);
  const bitFace=bitExpressionFace(currentBitExpression(bitExpr,clock));
  // FTUE room 3: BIT lies dormant (dim screen, no bob) where the pick-up hold is, until carried off.
  const dormantBit=!bitAlong?ftueBitNode:null;
  if(dormantBit){bitModel.visible=!dormantBit.active;bitModel.position.set(dormantBit.x,0,dormantBit.z);}
  else bitModel.position.set(bit.x,Math.sin(elapsed*3)*.06,bit.z);
  bitEyeL.position.set(-bitFace.eyeX,bitFace.eyeY,.268);bitEyeL.scale.set(bitFace.eyeW,bitFace.eyeH,.02);
  bitEyeR.position.set(bitFace.eyeX,bitFace.eyeY,.268);bitEyeR.scale.set(bitFace.eyeW,bitFace.eyeH,.02);
  {const depth=mouthDepth(bitFace.mouth),pos=bitMouthPositions;
  for(let i=0;i<=16;i++)pos[i*3+1]=.65-depth*Math.sin(i/16*Math.PI);
  bitMouthLine.geometry.attributes.position.needsUpdate=true;}
  if(bit.healing){bitScreenColor.set('#3FE0D0');}
  else if(bitExpress.brightness>=.5){bitScreenColor.copy(bitCalmColor).lerp(bitBrightColor,(bitExpress.brightness-.5)*2);}
  else{bitScreenColor.copy(bitCalmColor).multiplyScalar(.4+bitExpress.brightness*1.2);}
  if(dormantBit)bitScreenColor.copy(bitCalmColor).multiplyScalar(.08); // switched off: he only wakes in the cutscene
  bitScreen.material.color.copy(bitScreenColor);
  // Textured BIT: same colour logic on the face's emissive tint; the canvas only redraws on a state change.
  if(bitGLB){bitGLB.screenMaterial.emissive.copy(bitScreenColor);bitGLB.face.set(currentBitExpression(bitExpr,clock));}
  bitLabel.point.set(bit.x,1.5,bit.z);setText(bitLabel.caption,gameClock()<bitHintUntil?'BIT · Drop junk for better loot':bit.healing?bitHealText(hasPerk(round,'medic')?PERKS.medicRate:RULES.bit.healPerSecond):'BIT');bitLabel.el.classList.toggle('healing',bit.healing);
  healBeam.visible=healHalo.visible=bit.healing;
  if(bit.healing){const vertices=healBeamGeometry.attributes.position;vertices.setXYZ(0,bit.x,.8,bit.z);vertices.setXYZ(1,position.x,.65,position.z);vertices.needsUpdate=true;healHalo.position.set(position.x,.04,position.z);healHalo.scale.setScalar(1+Math.sin(elapsed*7)*.14);}
  const dashRemaining=Math.max(0,dash.readyAt-clock),abilityUnavailable=round.over||inputPaused(round)||resultPending||tutorialOpen||!$('#inventory').hidden;
  const charge=dashCharge(dash,clock);
  renderAbilitySlot($('#dash'),ability,charge,dashRemaining,abilityUnavailable,round);
  if(bitDistractAvailable){
    const bitDistractRemaining=round.gadgets?Math.max(0,round.gadgets.jackReadyAt-clock):bitDistractCooldownMs(bitDistract,clock);
    renderAbilitySlot($('#bit-distract'),bitDistractAbility,bitDistractRemaining<=0?1:0,bitDistractRemaining,abilityUnavailable,round);
  }
  renderToolHUD();renderToolFx(clock);
  if(round.infiltrate){infilFx??=createInfiltrateFx(THREE,scene,round.level.infil);infilFxOpts.solids=solids;infilFxOpts.takedown=infilTakedownView;infilFx.update(round,position,clock,infilFxOpts);renderInfiltrateUi();if(infilBitQueue.length&&!globalThis.PRBitCard?.isOpen())globalThis.PRBitCard?.show(infilBitQueue.shift());}else{if(infilFx)infilFx.group.visible=false;if(infilUi.root){infilUi.root.hidden=true;infilUi.obj.el.hidden=true;infilUi.inc.el.hidden=true;}}
  playerRing.material.color.set(dash.remaining>0?'#3FE0D0':'#b4d8d0');
  playerRing.scale.setScalar(dash.remaining>0?1.35:1);
  const visibleProjectiles=hotVisibleProjectiles,aliveProjectiles=hotAliveProjectiles;visibleProjectiles.length=0;aliveProjectiles.clear();
  if(!round.over)for(const b of combat.projectiles)if(!b.sleeping&&clock>=(b.releaseAt??0)){visibleProjectiles.push(b);aliveProjectiles.add(b.id);}
  for(const [id,m] of enemyMeshes)if(!aliveProjectiles.has(id)){scene.remove(m);enemyMeshes.delete(id);}
  for(const b of visibleProjectiles){let m=enemyMeshes.get(b.id);if(!m){m=new THREE.Mesh(bulletGeometry,enemyBulletMaterial); // hot-ok: once per new enemy projectile
scene.add(m);enemyMeshes.set(b.id,m);}m.position.set(b.x,.65,b.z);m.rotation.y=Math.atan2(b.dx,b.dz);}
  {const age=clock-muzzleFlashAt;muzzleFlash.visible=age<RULES.feedback.muzzleFlashMs;if(muzzleFlash.visible)muzzleFlash.material.opacity=1-age/RULES.feedback.muzzleFlashMs;}
  if(!human)gun.position.z=.58-Math.max(0,1-(clock-muzzleFlashAt)/RULES.feedback.recoilMs)*RULES.feedback.recoilDistance;
  renderEnemyFeedback(clock);renderKillMarker(clock);
  for(const v of world.nodes){const visible=v.node.active||traceTargets(position,v.node,round.level.walls,one(v.node))?.kind==='node';v.group.visible=visible&&!v.node.ftueBit;v.label.obscured=!visible;
    const hold=round.nodeInteraction?.id===v.node.id?round.nodeInteraction:null;
    setNodeHold(v,hold?.progress??0);
    v.label.el.classList.toggle('charging',!!hold);
    v.label.meter.hidden=!hold;setAttr(v.label.meter,'aria-valuenow',Math.round((hold?.progress??0)*100));{const pct=(hold?.progress??0)*100;if(v.label.fillPct!==pct){v.label.fillPct=pct;v.label.fill.style.width=pct+'%';}}
    setText(v.label.caption,v.node.ftueBit?(v.node.active?'BIT FOUND':'SIGNAL'):v.node.depthTerminal?(v.node.active?'TERMINAL · DOOR OPEN':'HACK · HOLD POSITION'):nodeCaption(v.node,clock));
  }

  for(const v of world.routes)for(const marker of v.markers)marker.visible=!v.hidden&&!routeComplete(v.level,v.choice);
  // Loot the rules added mid-raid without a visual (an enemy's drop): build it and pop it in.
  // hot-ok-begin: cold branch, runs only on the frame a drop appears
  if(round.level.lootBoxes.length>world.lootBoxes.length){const have=new Set(world.lootBoxes.map(v=>v.loot));
    for(const box of round.level.lootBoxes)if(!have.has(box)){labelLoot(world.addLoot(box));world.spawnLootBurst?.(box.x,.5,box.z,0xffd36b);}}
  // hot-ok-end
  // hot-ok: logCombat payload only on the one-time recon reveal
  for(const v of world.lootBoxes){if(v.label&&(v.labelQuantity!==v.loot.quantity||v.labelItem!==v.loot.item||v.labelContents!==v.loot.contents?.length)){v.tier=rarityOf(v.loot.item);if(v.loot.revealed)world.applyReveal(v,false);setLootText(v);v.labelQuantity=v.loot.quantity;v.labelItem=v.loot.item;v.labelContents=v.loot.contents?.length;}if(reconLootVisible(round,v.loot)){if(!v.loot.revealed){v.loot.revealed=true;world.applyReveal(v);setLootText(v);logCombat(round,{kind:'perk',perk:'recon',at:clock,text:`Recon: marked remaining loot (${v.loot.id}).`});}v.label.el.classList.add('perk-recon');}if(!v.loot.collected&&updateReveal(v.loot,position)){world.applyReveal(v);setLootText(v);}if(v.loot.collected&&v.group.visible)world.spawnLootBurst?.(v.loot.x,.5,v.loot.z,v.color);v.group.visible=!v.loot.collected;
    // v2.28.63: an open extract hatch outranks nearby loot/equip labels (Robert stood in the beam under
    // "Dampener Cloak · EQUIP" and did not extract). Hide those labels so the hatch stays readable;
    // stepDepthRaid still runs and extract is not paused by the offer.
    const hideForExtract=!!(round.depth?.extractOpen&&round.level.exit&&Math.hypot(v.loot.x-round.level.exit.x,v.loot.z-round.level.exit.z)<=extractRadiusOf(round)+1.2);
    v.label.defeated=v.loot.collected||hideForExtract;}
  const holding=!!sticks[1].state.gesture?.direction||mouseDown||keys.has('Space');
  // Desktop: a faint preview follows the mouse; holding strengthens it.
  const aiming=!round.over&&(holding||mouseKnown);
  aimCone.material.opacity=holding?.45:.15;rangeRing.material.opacity=holding?.35:.12;
  const focusMode=aimMode==='focus',echoMode=aimMode==='echo';
  if(focusMode){
    const moveFrac=playerMoving?Math.min(1,playerGroundSpeed/FOCUS.fullMoveSpeed):0,before=focusLevel;
    focusLevel=frozen?focusLevel:stepFocus(focusLevel,dt*1000,holding&&!round.over,moveFrac,FOCUS);
    const full=focusCrit(focusLevel,FOCUS),spreading=holding&&focusLevel<before;
    if(full&&!focusFull)hapticPulse(RULES.feedback.hapticShotMs); // the "now" cue: you can feel full focus
    // Cone colour: bone at full focus, warm while moving spreads it, teal otherwise.
    const tone=full?2:spreading?1:0;
    if(full!==focusFull)$('#aim-stick')?.classList.toggle('focused',full);
    if(full!==focusFull||tone!==focusTone){focusFull=full;focusTone=tone;aimCone.material.color.set(tone===2?'#F2E6C8':tone===1?FOCUS.spreadColor:'#75cfcc');}
  }
  if(aiming&&!focusMode){hotAimTargets.length=0;for(const e of round.level.enemies)hotAimTargets.push(e);for(const n of round.level.nodes)hotAimTargets.push(n);}else{hotNoAssist.direction=aim;}
  if(focusMode)hotNoAssist.direction=aim;
  const assisted=aiming&&!focusMode?assistAim(position,aim,hotAimTargets,playerSolids,weapon.rule,playerMoving):hotNoAssist,displayAim=assisted.direction;
  lockMarker.visible=!!assisted.target;if(assisted.target)lockMarker.position.set(assisted.target.x,.08,assisted.target.z);
  for(const v of world.nodes)v.label.el.classList.toggle('locked',v.node===assisted.target);
  // hot-ok: logCombat payload only once per recon-marked windup
  for(const v of world.enemies){const warning=hasPerk(round,'recon')&&v.enemy.health>0&&(v.enemy.windupAt!=null||v.enemy.attackPhase==='warning');v.label.el.classList.toggle('perk-recon',warning);if(warning&&v.enemy.reconAt!==v.enemy.windupAt){v.enemy.reconAt=v.enemy.windupAt;logCombat(round,{kind:'perk',perk:'recon',at:clock,sourceId:v.enemy.id,direction:v.enemy.attackTarget??{x:Math.sin(v.enemy.facing??0),z:Math.cos(v.enemy.facing??0)},text:`Recon: ${enemyName(v.enemy)} warning marked (${v.enemy.id}).`});}v.label.el.classList.toggle('locked',v.enemy===assisted.target);if(v.enemy===assisted.target)setIconText(v.label.caption,'aim',enemyStateText(v.enemy));}
  const manual=sticks[1].state.gesture?.target;
  aimLine.visible=!!manual&&!round.over;
  if(aimMagazine)aimMagazine.defeated=!manual||round.over;
  if(manual){const end=aimEndpoint(position,aim,weapon.rule.range,playerShotObstacles(position,playerSolids)),points=aimLine.geometry.attributes.position;points.setXYZ(0,position.x,.07,position.z);points.setXYZ(1,end.x,.07,end.z);points.needsUpdate=true;
    // hot-ok: one-time lazy creation
    if(!aimMagazine)aimMagazine=makeLabel('',new THREE.Vector3(end.x,.2,end.z),'aim-magazine');
    aimMagazine.point.set(end.x,.2,end.z);aimMagazine.defeated=false;
    if(aimMagazine._ammo!==weapon.ammo||aimMagazine._cap!==weapon.rule.capacity){aimMagazine._ammo=weapon.ammo;aimMagazine._cap=weapon.rule.capacity;
    // hot-ok-begin: magazine pips are rebuilt only when ammo/capacity changes
    const key=`${weapon.ammo}/${weapon.rule.capacity}`;
    if(aimMagazine.el.dataset.magazine!==key){aimMagazine.el.dataset.magazine=key;aimMagazine.el.replaceChildren(...Array.from({length:weapon.rule.capacity},(_,i)=>{const pip=document.createElement('i');pip.className=i<weapon.ammo?'loaded':'';return pip;}));aimMagazine.el.setAttribute('aria-label',`Magazine ${key}`);}
    } // hot-ok-end
  }
  const smoothAim=stepAim(sticks[1].state.gesture,dt);
  const selectedFacing=manual&&smoothAim?screenToWorld(smoothAim.x,smoothAim.y):displayAim;
  // Character turning uses real frame time, independently of game pauses.
  const facing=op01Facing?op01Facing.resolve(
    holding,walkDirection,selectedFacing,frozen?0:realDt,playerMoving&&!round.over):
    facingDirection(holding,walkDirection,selectedFacing);
  if(round.over){playerOutline.visible=false;human?.setOccluded(false);}
  player.position.set(position.x,0,position.z);player.rotation.y=Math.atan2(facing.x,facing.z);playerRing.position.set(position.x,.025,position.z);
  const aimYaw=Math.atan2(facing.x,facing.z);
  {const o=hotHumanOpts;o.moving=playerMoving&&!round.over;o.groundSpeed=playerGroundSpeed;o.dashing=dash.remaining>0&&!round.over;o.dead=round.health<=0;o.aiming=holding;o.interacting=!!round.nodeInteraction;o.keepFacing=!!op01Facing?.steering;o.walkYaw=Math.atan2(walkDirection.x,walkDirection.z);o.aimYaw=aimYaw;if(human){human.update(dt,o);
    // Robert, 10 Dec 2026: LOD1/LOD2 are broken decimations (holes in the arms, stretched polys) and caused the
    // light speckle at phone size. Always render LOD0 (22k tris, one character) until clean LODs exist.
    // if(++op01LodFrame%12===0)human.updateLOD?.(camera,renderer.domElement.clientHeight||window.innerHeight);
  }else robotPresence.update(dt,o);}
  if(muzzleFlash.visible)muzzle.getWorldPosition(muzzleFlash.position);
  {const o=hotFxOpts;o.dashing=dash.remaining>0&&!round.over;o.x=position.x;o.z=position.z;o.low=QUALITY==='low';operatorFX.update(dt,o);}
  pixelFeedback.sync(round,world,position,clock,pixelDemo?Math.min(realDt,.1):dt);
  rangeRing.visible=aiming;rangeRing.position.set(position.x,.06,position.z);rangeRing.scale.setScalar(weapon.rule.range/RULES.weapon.range);aimCone.visible=echoMode?!round.over:aiming&&(holding||!playerMoving); // Robert, 9 Dec 2026: the cone vanished while walking + aiming (two thumbs); show it whenever the aim stick is held
  if(echoMode){aimCone.material.opacity=echoLocked?.42:.16;echoConeDir.x=Math.sin(player.rotation.y);echoConeDir.z=Math.cos(player.rotation.y);}
  if(aiming||echoMode){
    // Focus mode draws the player's own cone (no assist window): wide when the thumb lands, narrow when held.
    // Echo mode draws its fire cone on the facing direction, always.
    const footprint=echoMode?aimConePoints(position,echoConeDir,weapon.rule.range,RULES.shooting.echo.coneHalfDeg*Math.PI/180,playerShotObstacles(position,playerSolids)):focusMode?aimConePoints(position,focusAimDir(aim),weapon.rule.range,focusHalfDeg(focusLevel,FOCUS)*Math.PI/180,playerShotObstacles(position,playerSolids)):assistPreview(position,aim,playerSolids,weapon.rule,playerMoving);
    let count=0;const f0=footprint[0];for(let i=1;i<footprint.length-1;i++){const a=footprint[i],b=footprint[i+1];
      coneVertices[count++]=f0.x;coneVertices[count++]=.065;coneVertices[count++]=f0.z;
      coneVertices[count++]=a.x;coneVertices[count++]=.065;coneVertices[count++]=a.z;
      coneVertices[count++]=b.x;coneVertices[count++]=.065;coneVertices[count++]=b.z;
    }
    coneGeometry.attributes.position.needsUpdate=true;coneGeometry.setDrawRange(0,count/3);
  }
  bossCameraLead(position,round.level.enemies,RAID_CAMERA.bossLead,hotBossLead);
  target.lerp(hotCamGoal.set(position.x+hotBossLead.x,0,position.z+RAID_CAMERA.targetOffsetZ+hotBossLead.z),1-Math.exp(-dt*RAID_CAMERA.followRate));camera.position.copy(target).add(cameraOffset);
  const shake=shakeOffset(now);if(shake){camera.position.x+=shake.x;camera.position.z+=shake.z;}
  camera.lookAt(target);camera.updateMatrixWorld();
  world.updatePineOcclusion?.(camera,position,dt);
  if(!round.over&&clock>=visibilityCheckAt){
    visibilityCheckAt=clock+100;visibilityPoint.set(position.x,.65,position.z).sub(camera.position);
    visibilityRay.set(camera.position,hotRayDir.copy(visibilityPoint).normalize());visibilityRay.far=visibilityPoint.length()-.08;
    const occluded=visibilityRay.intersectObject(world.group,true).some( // hot-ok: throttled to 10 Hz; raycast result array is three-owned
hit=>hit.object.isMesh&&(Array.isArray(hit.object.material)?hit.object.material:[hit.object.material]).some(m=>m.depthWrite&&m.visible));
    playerOutline.visible=!human&&occluded;human?.setOccluded(occluded,OCCLUDED_TINT);
  }
  for(const cross of healCrosses){
    cross.group.visible=bit.healing&&round.health<100&&!round.over&&!resultPending;
    if(cross.group.visible){const life=(elapsed/ .65+cross.phase)%1,angle=cross.phase*Math.PI*2;cross.group.position.set(position.x+Math.cos(angle)*.9,.45+life*1.25,position.z+Math.sin(angle)*.9);cross.group.quaternion.copy(camera.quaternion);cross.material.opacity=Math.sin(life*Math.PI);cross.group.scale.setScalar(.8+life*.25);}
  }
  sun.position.copy(target).add(SUN_OFFSET);sun.target.position.copy(target);
  world.house?.update(position,dt);world.animate(elapsed,position,round);renderEncounterLabels(clock);renderLabels();renderWeaponHUD(clock);renderStakesHUD(clock);bigRuntime?.render(round,position,labels);renderFrame(dt);requestAnimationFrame(frame);
}
// Do not reveal the ordinary green fallback and switch to textured ground a
// second later. Keep the existing boot loader over the scene until the selected
// HIGH/LOW ground resources have finished downloading and decoding. Game
// rendering starts only afterwards. An explicit timeout permits recovery when
// an asset server or connection fails.
if(GROUND_V2){
  groundStatus('Ground '+GROUND_V2_PROFILE.toUpperCase()+': preparing assets…');
  let bootTimeout;
  try{
    await Promise.race([
      groundModulePromise.then(module=>module.preloadGroundAssets(AREA_SEL,GROUND_V2_PROFILE)),
      new Promise((_,reject)=>{
        bootTimeout=setTimeout(()=>reject(new Error('terrain asset preload timed out')),10000);
      }),
    ]);
  }catch(error){
    console.error('[ground-preview] preload failed; allowing fallback:',error);
    groundStatus('Ground PRELOAD ERROR: '+String(error));
  }finally{clearTimeout(bootTimeout);}
}
// Keep the existing full-screen boot loader until combat audio is decoded (bounded at 5s).
const audioLoadingLabel=document.createElement('p');
audioLoadingLabel.textContent='BIT is calibrating audio...';
document.getElementById('boot-loader')?.append(audioLoadingLabel);
// Tempo (Robert 20 Dec 2026, compared with Magnus' prototype: ~17 s from RAID to control). When the Ready card
// will hold the raid paused anyway, the raid is built now, so its models download and its shaders warm while the
// audio decodes, instead of after it. The boot loader still waits for the audio (raidAudioSettled, capped 5 s).
const earlyRaid=tutorialOpen&&!COOP_SESSION&&!launch.ftue&&!REPLAY?.rec;
if(earlyRaid){raidAudioSettled=false;perfLog.note('boot','raid built while audio decodes',performance.now());
  void waitForRaidAudio().then(()=>{raidAudioSettled=true;audioLoadingLabel.remove();perfLog.note('boot','audio ready',performance.now());});}
else{
await waitForRaidAudio();
}
// Long-standing "no sound at first" bug: iOS WebKit only unlocks Web Audio from a touchend/click
// (touchstart and touch pointerdown are not user activation), and a raid usually starts with no
// tap on this page (FTUE, or a deploy started from the base page, which is another document). The
// first gesture is then a joystick hold, so nothing sounds until the thumb lifts. On touch devices
// with a still-locked context, hold the raid behind one TAP TO START on the boot loader; that tap
// unlocks audio before the round and its clock begin. Automation (navigator.webdriver) skips it.
const audioNeedsTap=()=>!!(audio.context&&audio.context.state!=='running'&&!navigator.webdriver&&
  globalThis.matchMedia?.('(pointer:coarse)').matches);
function beginRaid(){
  gameReady=true;clearInput();
  reset(new URLSearchParams(location.search).get('seed'));camera.position.copy(target).add(cameraOffset);camera.lookAt(target);camera.updateMatrixWorld();$('#loading').hidden=true;requestAnimationFrame(frame);
  if(NET)coopLoaded(); // reset() used the squad's seed
  // The 'Ready to raid?' card is up: hold the freshly built raid paused until its Start (see #tutorial-start).
  if(tutorialOpen&&!NET&&round){pausePick(round,raidWall());tutorialHeldRound=round;}
  // Boot loader stays up until the first frame has been rendered and painted, then fades out.
  // (2.38.0) ...and until the raid's loads have settled and been shader-warmed: see checkBootLoader().
  bootLoaderSince=performance.now();bootLoaderWaiting=true;showBootProgress();
}
// Owner, 15 Dec 2026: from the base this read as a second START, after a laggy wait. iOS still needs a tap in
// this document before Web Audio can sound, so the tap stays, but the raid is now built, warmed and drawn
// behind it (round paused), and the tap starts the raid at once. FTUE and co-op keep the loader gate.
// Debug *Demo fixtures act on the raid directly; a raid still held behind the Ready card is let go first.
if(new URLSearchParams(location.search).has('debug'))for(const key of Object.keys(window.__NR))if(key.endsWith('Demo')&&typeof window.__NR[key]==='function'){
  const demo=window.__NR[key];window.__NR[key]=(...args)=>{releaseHeldRound();return demo(...args);};
}
if(audioNeedsTap()&&!tutorialOpen&&!launch.ftue&&!COOP_SESSION){
  audioLoadingLabel.remove();
  raidGateOpen=true;beginRaid();pausePick(round,raidWall());
  const gate=document.createElement('div');gate.className='raid-tap-gate';
  const tap=document.createElement('button');tap.type='button';tap.className='boot-tap';tap.textContent='TAP TO START';
  gate.append(tap);document.body.append(gate);
  if(REPLAY?.rec)setTimeout(()=>gate.click(),0); // a replay starts itself; the recorded frames hold the pause
  await new Promise(resolve=>gate.addEventListener('click',()=>{audio.unlockSync?.();void audio.unlock();gate.remove();raidGateOpen=false;
    // A level card still to come keeps the pause; its own timer resumes the round.
    if(levelIntroArmed===null&&levelIntroTimer==null)resumePick(round,raidWall());clearInput(true);resolve();},{once:true}));
}else{
if(audioNeedsTap()&&!tutorialOpen){
  const bl=document.getElementById('boot-loader');
  audioLoadingLabel.remove();
  const tap=document.createElement('button');tap.type='button';tap.className='boot-tap';tap.textContent='TAP TO START';
  (bl??document.body).append(tap);
  if(REPLAY?.rec)setTimeout(()=>tap.click(),0);
  await new Promise(resolve=>tap.addEventListener('click',()=>{audio.unlockSync?.();void audio.unlock();tap.remove();resolve();},{once:true}));
}
if(COOP_SESSION)await coopJoin();
beginRaid();
}
// Landscape only: on the first tap go fullscreen and lock orientation where supported (Android). iOS shows the .rotate screen.
{const once=()=>{document.removeEventListener('pointerdown',once,true);try{const el=document.documentElement,fs=el.requestFullscreen||el.webkitRequestFullscreen,lock=()=>{try{screen.orientation?.lock?.('landscape')?.catch?.(()=>{});}catch{}};if(fs&&!document.fullscreenElement){const p=fs.call(el,{navigationUI:'hide'});p?.then?p.then(lock,lock):lock();}else lock();}catch{}};document.addEventListener('pointerdown',once,true);}
gameReady=true;if(queuedStart){const q=queuedStart;queuedStart=null;q();}
