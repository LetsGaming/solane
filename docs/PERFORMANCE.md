# Performance

Measured frame times of the five presets. Use them to compare the presets with each other. Your numbers depend on your graphics card, your drivers and your mods.

> **Needs maintenance.** Both tables and the paragraph below them are measurements. Update all of them, with the date, after a new measurement run. Current numbers: 2026-12-24.

## 2560x1440

| Preset | Frame time | Average FPS | 1% low FPS |
|---|---|---|---|
| Low-end PC | 2.80 ms | 357 | 328 |
| Fast | 3.01 ms | 332 | 309 |
| Balanced (recommended) | 3.97 ms | 252 | 239 |
| Quality | 4.68 ms | 214 | 202 |
| Ultra | 5.28 ms | 189 | 179 |

## 1920x1080

| Preset | Frame time | Average FPS | 1% low FPS |
|---|---|---|---|
| Low-end PC | 2.10 ms | 476 | 396 |
| Fast | 2.32 ms | 431 | 364 |
| Balanced (recommended) | 3.16 ms | 316 | 281 |
| Quality | 3.68 ms | 272 | 242 |
| Ultra | 4.27 ms | 234 | 210 |

On this card, Low-end PC is about 0.2 ms faster than Fast. Ultra is a maximum quality preset for strong graphics cards. Its finest clouds cost most of the difference to Quality.

The tables were measured before Quality and Ultra got block light shadows back. In paired runs these cost 0.05 ms on open terrain and 0.11 ms in a place full of lights at Quality, so expect Quality and Ultra to be 1 to 2 percent slower than the tables say.

## Method

> **Needs maintenance.** Update the card, the game and mod versions and the scene when the measurement setup changes.

- Graphics card: AMD RX 9060 XT. Windows 11, Minecraft 26.3, Iris 1.11.7, Sodium and Voxy, with a minimal set of performance mods.
- Scene: a hilltop in the Overworld at day, with clouds, trees, water and far terrain from Voxy. The camera stands still.
- Each run waits 60 seconds after the world is ready, so the clouds and the shadow maps are settled, and then measures 60 seconds. Each number is the mean of two or more runs. A run whose 1% low collapses (another program disturbed the machine) is not counted.
- Runs of one preset in one session agree within 0.02 ms. Between sessions, the same pack has differed by up to 0.35 ms, so compare only numbers of one session.
- The 1080p runs use a normal window with a 1920x1080 game area.
- The benchmark sets the Iris Max Shadow Render Distance to the shadow distance of the preset. At the Iris default of 32 chunks, Balanced takes about 0.2 ms more. The other presets are not measured at 32 chunks.
- The benchmark scene has no sand or snow. In a desert view, Drifting Snow and Sand takes about 0.2 ms more at Balanced.
- The first seconds after you join a world can be slower than these numbers.
- Frame time is the mean over the measured minute. The 1% low is the average FPS of the slowest 1% of the frames.

## What the presets change

The [player guide](PLAYER_GUIDE.md#step-1-pick-a-preset) says who each preset is for. The exact option values of each preset are in [tools/options.mjs](../tools/options.mjs).
