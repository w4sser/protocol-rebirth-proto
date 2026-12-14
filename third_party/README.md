# Third-party notices

## ProcThreeTree (TreeGen Studio) - MIT

- Source: https://github.com/SamG-Coder/ProcThreeTree (commit 33bc436d0e555c9f73a86585f663b07fb98b8978, v2.13.0)
- License: [ProcThreeTree-LICENSE](ProcThreeTree-LICENSE) (MIT, Copyright (c) 2026 SamG-Coder and contributors)
- Used by: build-time scripts `tools/trees/gen-archipelago-trees.mjs` and `tools/trees/gen-card-trees.mjs`. They read the generator's trunk/branch skeleton and
  leaf-cluster positions and bake our own meshes into `nodspel/archipelago-generated-trees-data.mjs` and `nodspel/archipelago-card-trees-data.mjs`.
  The generator itself is not bundled and not shipped to players; only the baked vertex data is.
