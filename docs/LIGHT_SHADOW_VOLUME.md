# Solane block light shadow volume

This file describes the optional volume that gives block light a shadow factor. A solid block then shadows the side that faces away from a single nearby light. The in-game tooltip calls it an unfinished test feature.

## Goal

Without this feature, block light goes around every obstacle at full strength for its path length. With it, the far side of a pillar next to a torch is darker. The feature has three rules:

- A surface stays unchanged where a second light that it can see is almost as strong.
- The angle between a surface and its light has no effect. Block light has no direction.
- A surface is darkened only when a solid block stands on the straight line to its light.

The cost is bounded, because the feature works on a voxel volume. It does not trace rays for each pixel.

## Files

| File | Role |
|---|---|
| `shaders/include/lighting/lightshadow.glsl` | The constants (`LS_*`), `LS_ACTIVE`, `LS_SAMPLE`, the sampler `lightvisTex` and `ls_shadow(rel, n)`. |
| `shaders/program/shadowcomp_lightshadow.glsl` | The compute pass that fills `lightvis`. The thin file is `shaders/world0/shadowcomp2.csh`. It runs after the flood fill. |
| `shaders/include/lighting/blocklight.glsl` | Calls `ls_shadow` for non LOD pixels with vanilla block light. |
| `shaders/shaders.properties` | `image.lightvis` and the program switch of `shadowcomp2`. |

The option is `LIGHT_SHADOWS`. It needs `COLORED_LIGHT_ENABLE` and the Overworld (`LF_ACTIVE`). [tools/options.mjs](../tools/options.mjs) shows which presets turn it on. When the option is off, `shaders.properties` disables `shadowcomp2`, and the compiler sees no fragment code and no sampler.

## Design

`lightvis` is an RGBA8 image with the same size and torus addressing as `lightfield` (see [ARCHITECTURE.md](ARCHITECTURE.md#lightfield-window-size)). The pack never clears it.

- rgb: the light source of the voxel, as the offset to the source block (5 bits for each axis, 0 means no source) and the length of the air path to it (4 bits).
- a: the shadow factor. `a = 0` marks an opaque voxel. An air voxel stores at least `1 - LS_SHADOW_DEPTH`, so `a > 0.001` identifies air.

### Compute

The pass uses the same red-black update as the flood fill. Every voxel refreshes every second frame. The six neighbors of a voxel have the other parity, so the pass reads their sources from `lightvis` without a race. A source travels one block for each frame.

1. An opaque voxel stores `a = 0`.
2. A voxel that no light reaches stores factor 1 and no source. This skips most of the window.
3. Candidates: the voxel itself when it is an emitter, and the sources of the six neighbors, each with one more step of path. The path ends at 15 blocks.
4. A candidate counts only when its block is still an emitter. Its strength is the level of that emitter minus the path length, which is the level that the flood fill gives. A removed source therefore drops out at once, and no loop of neighbors can keep it.
5. Line of sight: a walk through every voxel on the straight line to the source. An opaque voxel hides the source. A source with `LS_EMBEDDED` or more non air neighbors sits flush in a surface. For it, a line to the open neighbor cell toward the voxel also counts.
6. Shadow: compare the strongest hidden source with the strongest visible one. The shadow starts when the hidden source is `LS_GAP_LO` levels stronger and is full at `LS_GAP_HI` levels. It is full when no source is visible. It fades out between `LS_FADE_START` and `LS_FADE_END` blocks of path to the hidden source. A full shadow removes `LS_SHADOW_DEPTH` of the block light.
7. Store the factor and one source to pass on: a visible source, unless a hidden source is stronger by `LS_GAP_HI` levels.

### Consumption (`ls_shadow`)

`ls_shadow` samples the air voxel in front of the surface with 8 manual trilinear fetches. Opaque and empty cells have no weight. The trilinear blend gives the soft edge, about one block wide. The effect fades out at the window border.

The result multiplies only the placed block light. It does not multiply the handheld light. LOD pixels (all Voxy pixels) and areas without data are not changed.

[tools/test/light_shadows.test.mjs](../tools/test/light_shadows.test.mjs) runs the same method on the CPU for a lamp lit room and for a torch beside a pillar.

## Limits

- Each voxel passes on one source. Where a weak source and a strong source meet, a voxel can miss the second one.
- A shadow edge follows whole voxels. Only full cube faces block light, so slabs, stairs and glass cast no shadow.
- Emitters that are not in the light table cast no shadow.
- The shadow depends on the voxels of the current frame. When the shadow pass skips a chunk, its shadows can drop for those frames.
- A voxel that enters the window can show the old value of the wrapped cell for a short time. It is in the fade zone.
