# Performance

Measured frame times of the five presets. Use them to compare the presets with each other. Your numbers depend on your graphics card, your drivers and your mods.

> **Needs maintenance.** Both tables and the paragraph below them are measurements. Update all of them, with the date, after a new measurement run. Current numbers: 2026-12-09.

## 2560x1440

| Preset | Frame time | Average FPS | 1% low FPS |
|---|---|---|---|
| Low-end PC | 2.99 ms | 335 | 255 |
| Fast | 3.22 ms | 310 | 239 |
| Balanced (recommended) | 4.29 ms | 233 | 191 |
| Quality | 5.28 ms | 189 | 156 |
| Ultra | 6.38 ms | 157 | 132 |

## 1920x1080

| Preset | Frame time | Average FPS | 1% low FPS |
|---|---|---|---|
| Low-end PC | 2.20 ms | 454 | 323 |
| Fast | 2.43 ms | 411 | 292 |
| Balanced (recommended) | 3.30 ms | 303 | 231 |
| Quality | 4.06 ms | 246 | 198 |
| Ultra | 5.08 ms | 197 | 159 |

On this card, Low-end PC is about 0.2 ms faster than Fast. Ultra is a maximum quality preset for strong graphics cards. Its finest clouds cost most of the difference to Quality.

## Method

> **Needs maintenance.** Update the card, the game and mod versions and the scene when the measurement setup changes.

- Graphics card: AMD RX 9060 XT. Windows 11, Minecraft 26.3, Iris 1.11.7, Sodium and Voxy, with a minimal set of performance mods.
- Scene: a hilltop in the Overworld at day, with clouds, trees, water and far terrain from Voxy. The camera stands still.
- Each run waits 60 seconds after the world is ready, so the clouds and the shadow maps are settled, and then measures 60 seconds. Each number is the mean of two or more runs. A run whose 1% low collapses (another program disturbed the machine) is not counted.
- Repeated runs of one preset agree within 0.2 ms. Smaller differences are not real.
- The 1080p runs use a normal window with a 1920x1080 game area.
- The benchmark sets the Iris Max Shadow Render Distance to the shadow distance of the preset. At the Iris default of 32 chunks, Balanced takes about 0.2 ms more. The other presets are not measured at 32 chunks.
- The benchmark scene has no sand or snow. In a desert view, Drifting Snow and Sand takes about 0.2 ms more at Balanced.
- The first seconds after you join a world can be slower than these numbers.
- Frame time is the mean over the measured minute. The 1% low is the average FPS of the slowest 1% of the frames.

## What the presets change

The [player guide](PLAYER_GUIDE.md#step-1-pick-a-preset) says who each preset is for. The exact option values of each preset are in [tools/options.mjs](../tools/options.mjs).
