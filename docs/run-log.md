# Raid run log (PR 0)

Why this exists: Robert runs external playtests of the Depth Raid (`nodspel/depth-raid.js`) and the
FTUE on real devices, with no backend yet and no paid analytics tool. This is the smallest thing that
gets measurable data out of a playtest session: every raid writes one compact JSON record to the
device's `localStorage`, and the raid result screen has a quiet button to copy all of it out.

The run log itself makes no network call of any kind -- storage only, same device, same browser. See
`nodspel/run-log.js` (the pure module) and `scripts/bug-lint.mjs`'s `run-log-no-network` rule, which
fails the build if `fetch(`/`XMLHttpRequest`/`sendBeacon(`/`WebSocket` ever creep into that file.

Since 2.54.0 a separate, opt-in-by-configuration logger can send a session summary automatically. It listens to this
log's events in memory and is off until an ingest URL is set: see [playtest-log.md](playtest-log.md).

## How to get the data off a device

1. Play one or more raids (Depth Raid or Node Raid, either mode is logged).
2. On the raid result screen, open **Raid details** (bottom-right link), then tap **COPY RUN LOG**.
   The button reads **COPIED** for two seconds once the clipboard write succeeds.
3. Paste the clipboard contents (a JSON array of every stored raid, oldest first, up to the last 20)
   into a message/doc/file to send back.

If clipboard access is blocked (older browser, no secure context), the button falls back to
selecting a hidden textarea and running the browser's copy command -- same two-second confirmation.

Debug-only, `?debug=1`: `window.PR_RUNLOG.get()` returns the same array in the console, and
`window.PR_RUNLOG.clear()` wipes it (useful for starting a clean session before a playtest).

## What's recorded, per raid

```
{
  "v": "2.28.77",            // app version at the time of the raid
  "raidId": "<seed>",         // also used as the raid identifier
  "seed": "<seed>",
  "mode": "depth" | "node",
  "ftue": false,               // true only for the guided first-ever raid
  "area": "bunker",
  "device": {"w":932,"h":430,"dpr":2,"touch":true,"ua":"ios"|"android"|"desktop"},
  "events": [ ... ],           // timeline, capped at 200 entries
  "idleGaps": 3,                // internal running count; also copied into totals below
  "totals": {
    "outcome": "extracted" | "died" | "timeout" | "abandoned",
    "durationMs": 182340,
    "zonesReached": 2,
    "enemiesKilled": 11,
    "shotsFired": 48,
    "shotsHit": 21,
    "damageTaken": 76,
    "lootValue": 120,
    "idleGaps": 3
  },
  "session": {                 // 2.41.3+ only; older records have no session block
    "rid": "<random uuid>",    // unique per raid (raidId is the seed, which FTUE retries reuse)
    "sid": "<random uuid>",    // local play session, see "Sessions" below
    "prevSid": "<uuid>" | null,// the session this device had before, if any
    "start": "voluntary" | "auto_retry",
    "startedAt": 1766160000000, // wall-clock ms (Date.now), unlike the event `t` game clock
    "endedAt": 1766160182340,
    "resultSeenAt": 1766160182400 | null, // result screen shown (or base handoff after an extract)
    "returnedAt": 1766160190000 | null    // player went back to base
  }
}
```

`device.ua` is a coarse bucket (ios/android/desktop), never the raw `navigator.userAgent` string.

### Timeline events

Every event has `t` (milliseconds since the raid started, on the game clock -- paused time, like the
pause menu, is excluded) and a `type`. At most 200 events are kept per
raid; once a raid hits that cap, later events in that raid are silently dropped (the totals at the end
are unaffected -- they come from separate counters, not from counting events).

| type | fields | fires when |
|---|---|---|
| `first_move` | - | the player has moved more than 0.5 m total, the first time |
| `first_shot` | - | the first shot is fired |
| `first_hit` | - | the first shot (or thrown tool) actually lands on an enemy |
| `first_kill` | - | the first enemy dies |
| `area_entered` | `zone` | the player enters a Depth Raid zone (including zone 1, at `t:0`) |
| `area_cleared` | `zone`, `ms` | a zone's enemies are all down, opening its door and spawning the clear cache; `ms` is how long that zone took to clear, not the raid-wide timestamp (that's `t`) |
| `door_passed` | `zone`, `how` | the player leaves a zone through its door -- `how:"clear"`, `how:"hack"`, or `how:"key"` records what opened it. Walking through is the choice; combat never pauses. |
| `choice` | `zone`, `kind` | the player completes the beam hold (`"extract"`) or walks through the open door (`"deeper"`) |
| `hack_start` | `zone` | the player steps onto the terminal pad; nearby enemies are alerted |
| `hack_done` | `zone` | the hold reaches its configured duration and opens the door |
| `extract` | `zone`, `cleared` | the player successfully extracts; `cleared:false` means early extraction with the bag kept and no clear bonuses |
| `death` | `cause`, `zone` | the raid ends in death; `cause` is the last hit's source and attack type |
| `timeout` | - | the area clock (Depth) or raid clock (Node) runs out |
| `loot_collected` | `item`, `rarity`, `value` | an item is added to the bag (not gear/weapon offers, which are a separate choice, not an automatic pickup) |
| `pause_open` | - | the settings/pause menu opens (an actual pause of the raid clock) |
| `hint_shown` | `step` | the non-blocking FTUE move/shoot hint (`move` or `aim`) first fades in over its stick (docs/ftue-design.md "PR 3") |
| `hint_done` | `step`, `ms` | that hint's step completed (`move`: >= 3 m real displacement; `aim`: first shot fired); `ms` is how long that step took, not the raid-wide timestamp (that's `t`) |
| `hint_reshow` | `step` | the hint faded back in after 8 s of idle, up to 3 times per raid |

### Totals, and the questions they answer

- **Time to first move/shot/kill** -- the `first_*` event timestamps. A new player who takes a long
  time to make their first move is a tutorial/clarity problem, not a difficulty one.
- **Area clear times** -- `area_cleared`'s `ms` field, zone by zone.
- **Extract vs. deeper** -- the `choice` events: do players push on, or bank what they have?
- **Death causes** -- the `death` event's `cause` (e.g. `"Sentry projectile"`), and which `zone`.
- **Accuracy** -- `shotsHit / shotsFired` from totals (`shotsHit` also counts thrown-tool hits that
  land, e.g. grenades, since both go through the same on-hit feedback path game.mjs already has).
- **Idle/confusion** -- `idleGaps`: how many times the player went more than 8 seconds without moving
  or shooting, including a trailing gap if the raid ends on one. High idle counts in the FTUE usually
  mean the player got stuck or didn't understand what to do next.

## Sessions (One More Raid Rate, 2.41.3)

The question: after a raid ends and the player has seen the result, do they choose to start another
one soon? To answer it locally, each raid record carries a `session` block (above). No network is
involved and nothing new leaves the device; the data travels only when Robert copies the run log.

- **Session id:** a random id kept under `pr_session_v1` in `localStorage` with the time of the last raid
  activity (raid start, raid end, result seen, return to base). After 30 minutes without activity the
  next raid gets a new id; `prevSid` links it to the previous one on the same device. Ids come from
  `crypto.randomUUID()`, never from the seeded game RNG, so gameplay, determinism and replays are
  unchanged.
- **Voluntary start:** every raid start is `voluntary` except the FTUE's automatic retry after a failed
  first raid, which is `auto_retry`.
- **Result seen / returned:** `resultSeenAt` is set when the round-over screen opens, or at the base
  handoff after a successful extract (the base presents that result). `returnedAt` is set by Return to
  base and by the handoff. They are written into the saved record by `markRunLogSession`, which never
  overwrites a value already set.

The insights tool (`tools/insights/`) computes, per device chain: **One More Raid Rate** = finished raids
whose result was seen and whose next raid on the device started voluntarily within 10 minutes of the
end / finished raids whose result was seen and that have a next raid in the log. The device's latest raid
is excluded (censored: we cannot yet know if another follows), as are records without a session block.
**Next Raid Start Rate** counts any next start within 10 minutes, voluntary or not.

## Persistence

Stored under the `pr_runlog_v1` `localStorage` key, as an array of raids, oldest first, capped to the
last 20 -- old raids roll off automatically. All storage access is wrapped in `try`/`catch`, so a full
quota or a browser in private-mode storage never breaks the raid (it just silently fails to persist that
one raid). This key is independent of the game's save (`SAVE_VERSION`/`pr_meta_save`) and is never read
by gameplay -- it's write-mostly, for Robert to pull later.
