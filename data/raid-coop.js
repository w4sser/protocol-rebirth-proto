// Co-op raids (docs/multiplayer-plan.md). All tuning for playing a raid with 2-4 players lives here.
var RAID_COOP_ROOT = typeof window !== 'undefined' ? window : globalThis;
RAID_COOP_ROOT.DATA = RAID_COOP_ROOT.DATA || {};
RAID_COOP_ROOT.DATA.raidCoop = Object.freeze({
  // Co-op server (server/, deployed on Render). ?server=wss://... overrides it for local testing.
  serverUrl: 'wss://protocol-rebirth-coop.onrender.com',
  maxPlayers: 4,
  // Areas a squad can raid together; the base shows a CO-OP button on the location screen for these.
  areas: ['bunker', 'archipelago'],
  // Enemy health grows per extra player so a full squad does not melt a solo-tuned room.
  enemyHealthPerExtraPlayer: 0.6,
  // An enemy keeps its current target until another player is this much closer (ratio of distances).
  retargetRatio: 1.25,
  // Medkits each player starts a co-op raid with (capped by the normal kit limit).
  startMedkits: 1,
  // Players spawn in a small ring around the level start, metres from its centre.
  spawnRingRadius: 0.9,
  // Server sends world snapshots every N simulation ticks (30 Hz sim, 2 = 15 snapshots per second).
  snapshotEveryTicks: 2,
  // Client: own position is corrected only when prediction drifts further than this from the server (m);
  // beyond snapDistance it teleports instead of easing.
  reconcileDistance: 0.6,
  idleReconcileDistance: 0.1,
  reconcileRate: 0.2,
  snapDistance: 3,
  // Client: longest stretch of own movement predicted in one slow frame (seconds).
  maxCatchUpSeconds: 0.25,
  // Client sends its input this many times per second.
  inputHz: 30,
  // Client easing of other players and enemies toward their latest server position (per second).
  smoothingPerSecond: 14,
  // A room with nobody connected is closed after this long; an unstarted lobby after lobbyIdleMs.
  emptyRoomMs: 90000,
  lobbyIdleMs: 600000,
  // Operator tints for players 1-4 (palette tokens: primary, BIT cyan, loot amber, danger coral).
  playerColors: ['#FF9D4D', '#75CFCC', '#E8C547', '#E4705F'],
});
