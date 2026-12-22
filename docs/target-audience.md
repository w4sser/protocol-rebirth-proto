# Protocol Rebirth — Target Audience Decision Guide (2027)

| Field | Value |
| --- | --- |
| Status | **APPROVED** (Robert Wasser, 22 December 2026) |
| Framework | Ranked player archetypes (why they play, what brings them back, and who the game is not for) |
| Scope | Product, design, art/world, marketing, community, and monetization decisions |
| Platform stance | Mobile quick-session extraction remains the primary documented direction; a first-person Unreal Engine prototype is being explored in parallel (FUTURE EXPLORATION). |

This document is a **decision filter**, not a demographic "store shelf" description. When two good ideas compete, the higher-ranked archetype wins.

---

## 1. The Three Ranked Archetypes

### #1 — The Tension Raider *(drives the core product in 2027)*
- **Core feeling they chase:** Pulse in the stomach during a raid, and the relief of making it out alive with something they almost lost.
- **Typical session:** 3–5 minutes. Drop in, read the room, sneak or fight, make one sharp call (*push for one more room/key or extract now?*), return to the bunker.
- **What brings them back:** Clear risk/reward, varied threats that reward smart decisions rather than "walk forward and shoot", and a home bunker worth risking gear for.
- **Dealbreakers (quit immediately):** Slow tutorials, unclear goals, heavy text/puzzles that stall momentum, or unfair deaths without readable warning.
- **Reference games they already enjoy:** *Arena Breakout / Escape from Tarkov* (the tension, not the 40-minute raid length), *Hades / Archero* (short, replayable runs), *Zero Sievert*, *Into the Radius* (for first-person Unreal exploration).

### #2 — The Lore Detective *(drives world, tone, and organic viral growth)*
- **Core feeling they chase:** Eerie curiosity — *"wait, what actually happened here?"*
- **Typical session:** Discovers a viral clip (*Transmission 017*), tries a browser teaser or short playtest, listens to BIT, spots a detail that feels off, and joins Discord to compare theories.
- **What brings them back:** Environmental storytelling (rusted Nordic archipelago bunkers, blinking signals, short radio/voice logs) and BIT feeling genuinely alive.
- **Dealbreakers:** Generic sci-fi aesthetics, over-explained lore (walls of text), or an in-game world whose tone breaks away from the uncanny feel of the clips.
- **Games & media they already enjoy:** *Signalis*, *Oxenfree*, *Control*, *STALKER*, *Tales from the Loop*, analog horror / SCP clips on TikTok and YouTube Shorts.

### #3 — The Loadout Tinkerer *(Phase 3 / long-term retention)*
- **Core feeling they chase:** *"That setup was smart."*
- **Typical session:** Adjusts loadout (silenced pistol vs. loud MP, EMP, smoke), compares stats, plans routes through keycard chains, and pushes into harder bunkers.
- **What brings them back:** Visible base progression, meaningful gear trade-offs (no pocket-lint junk loot), and higher-difficulty raids with clearly better rewards.
- **Dealbreakers:** One dominant tactic, flat weapon feel, or pay-to-win / paid loss-recovery mechanics that hollow out the stakes.

---

## 2. Explicitly Not For in 2027

Writing down who we are **not** building for lets the team say no to good-sounding ideas without a meeting:

- **Hardcore *Tarkov*-style mil-sim players** expecting 40-minute raids, heavy inventory micromanagement, complex ballistics/medical simulation, or PvP esports balance from day one.
- **Pure low-pressure story or puzzle players** who want to explore or solve riddles without combat, stealth pressure, or the risk of losing carried loot.

---

## 3. Tradeoff Rules (When Archetypes Collide)

- **Pacing (#1) vs. Storytelling (#2):** #1 always wins inside a raid. Lore must never pause player control or require long reading — deliver it on the move through BIT radio lines, environmental clues, and bunker moments between raids.
- **Stealth/Tension (#1) vs. System Depth (#3):** Only add a new weapon, gadget, or mechanic if it creates a sharper decision inside a 3–5 minute raid (e.g., silenced pistol vs. loud MP). Deep crafting trees and complex inventory systems wait for Phase 3.
- **Mobile (Three.js/Unity) vs. First-Person (Unreal):** The archetypes hold across both. First-person amplifies #1 (pulse) and #2 (Nordic atmosphere), which makes it even more important to protect short session length so the game does not drift into slow mil-sim territory.
- **Monetization:** Sell expression and home ownership (bunker rooms, operator look, BIT cosmetics — appealing to #2 and #3). Never sell combat power, extra secure slots, or paid recovery after death (that breaks #1's core tension immediately).

---

## 4. Five-Question Feature Gate

Run every proposed feature or change through these five questions before building:

1. **Which archetype is this for?** *(If nobody can answer clearly, do not build it.)*
2. **Does it make a 3–5 minute raid more tense for #1 (The Tension Raider)?**
3. **Does it require a long explanation to work?** *(If yes, simplify or cut it.)*
4. **Does it lower friction for #2 (The Lore Detective) arriving from TikTok/Discord without slowing down #1?**
5. **Are we accidentally building for the "Not for 2027" group** (heavy mil-sim or slow pure puzzle)?

---

## 5. Open Assumptions to Validate Early

These are hypotheses, not proven facts, and should be tested directly in playtests and Discord:

- **#2 → #1 conversion overlap:** What share of players pulled in via *Transmission 017* and Discord actually stick with a high-tension extraction loop once they play? *(Highest-priority validation question for early community playtests.)*
- **Platform expectations (Unreal first-person test):** If tested as a first-person PC/Unreal prototype, do those players still want tight 5-minute tension loops, or do they expect longer raids and deeper #3 loadout systems earlier?
