# Generated Archipelago test trees (PRB-17)

> **Tracking note (21 Dec 2026):** the "PRB-17" label on this tree work does not match Linear. PRB-17 there is
> "Create first-boot BIT onboarding" (status Duplicate). No Linear issue for the tree work could be found, so the
> label is left unchanged until the owner names the right issue ([design-decisions.md T1](../../docs/design-decisions.md#t1--tracking-prb-17-on-the-scots-pine-trees-21-december-2026)).

Proposal / test only: `?trees=test` swaps the painted Archipelago forest for ten low-poly trees whose structure comes from
[ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) (MIT, see `third_party/`). `?trees=lineup` also puts one of each in a row at the raid start.
Default gameplay (no flag) downloads and runs nothing new.

- Variants: Scots pine A/B, Norway spruce A/B, silver birch, windswept island pine, dead pine, burnt spruce, juniper, hazel.
- Regenerate: `PROC_THREE_TREE=/path/to/ProcThreeTree node tools/trees/gen-archipelago-trees.mjs` (needs `npm ci` in that clone). Deterministic.
  Writes `nodspel/archipelago-generated-trees-data.mjs` (runtime) and `tools/trees/archipelago-trees-test.glb` (review only, open in any glTF viewer).
- Runtime: `nodspel/archipelago-generated-trees.mjs`. One `InstancedMesh` per variant (max 10 draw calls for the whole forest), flat shaded vertex colours,
  no textures, no wind. Camera occlusion fades a tree with a per-instance dither (same 0.22 floor and easing as the painted pines).
- `tools/trees/preview.html`: clean lineup through the raid camera angle (serve the repo root; lighting is approximate).
- Debug: with `?debug=1`, `__NR.treeInfo()` reports tree draw calls / triangles for the painted and the generated trees.

## Leaf-card trees (follow-up, `?trees=cards` / `?trees=cards-only`)

The flat-blob crowns read as broccoli, so this is the standard stylised-foliage recipe on two trees (Scots pine, silver birch):
many small intersecting alpha-cutout quads at ProcThreeTree's leaf clusters, a procedural canvas leaf-cluster atlas (no external
assets), **spherized normals** baked per vertex (pointing out of the crown blob so the lighting reads as a soft volume), a dark-inside to
sunlit-tips colour ramp, a cheap back-light term and a gentle vertex-shader sway. Alpha TEST only, one wood + one foliage InstancedMesh per species.

- `?trees=cards`: a card tree beside every painted tree (pine next to pines, birch next to spruces), same view. `?trees=cards-only`: instead of them.
- Regenerate: `PROC_THREE_TREE=/path/to/ProcThreeTree node tools/trees/gen-card-trees.mjs` (shared helpers in `lib.mjs`).
- Runtime: `nodspel/archipelago-card-trees.mjs`; baked data `nodspel/archipelago-card-trees-data.mjs`.
- `tools/trees/preview-cards.html`: clean lineup (painted pine, 2 card pines, 2 card birches, painted spruce) at the raid-camera angle with the Archipelago light rig.
