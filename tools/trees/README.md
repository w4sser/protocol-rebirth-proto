# Generated Archipelago test trees (PRB-17)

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
