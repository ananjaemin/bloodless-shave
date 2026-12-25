# Bloodless Shave

A 3D shaving game written in [Blood](https://github.com/anomalyco/blood) `0.0.22` and compiled to a zero-import WebAssembly module. Shave a caricature of DAX without spilling a drop of blood.

- **Play (English):** https://ananjaemin.github.io/bloodless-shave/
- **플레이 (한국어):** https://ananjaemin.github.io/bloodless-shave/ko/

![Bloodless Shave gameplay highlights](shots/video.jpg)

![Lathering foam, shaving, and nicking](shots/foam.jpg)

## Controls

| Action | Input |
|---|---|
| Shave / Lather / Rinse | Press and drag across the face (mouse or touch) |
| Shake blade clean | Release |
| Turn head | Drag outside the face, Arrow keys / `WASD`, `1`–`4`, or bottom buttons |
| Stick tissue on a cut | Click or tap a bleeding spot |
| Foam brush | `F` or bottom-left button |
| Rinse (wet towel) | `R` or bottom-left button |
| Mute / Unmute | `M` or bottom-right button |

## Mechanics

- **Tactile drag & strain:** The razor trails behind the cursor through dense hair. As tension climbs, the tether turns red; hit `1.0` and you nick him. Yanking, jerking, rushing around sharp contours (like the chin), or sliding sideways across the blade will cut.
- **Grain:** Shaving with the grain is safer but leaves stubble; a second pass or going against the grain cleans it up.
- **Thin skin:** The forehead and scalp have no beard cushion—go slow or draw blood.
- **Shaving foam & rinse:** Optional, but lathering cuts nick risk by about a quarter and leaves a slick film for a follow-up pass. Rinse wipes away leftover foam and blood smears.
- **Expressions:** Driven by `game/mood.blood`. Bring the blade near an eyebrow and it dodges; shave it off and he gasps, then glares at you. He winces on nicks and relaxes for foam and towel.

## Architecture

Everything except rendering and browser I/O lives in Blood (`game/*.blood`, compiled to `dist/game.wasm` with no host imports):

- `game/*.blood`: SDF head & tool geometry, surface-nets mesh builder, 15,000 beard/eyebrow strands, shaving physics, bleeding & tissue patches, shaving foam, falling hair clippings, 11-muscle facial expressions, and procedural sound synthesis.
- `web/`: Thin WebGL2 renderer (`render.js`, `shaders.js`), input/audio shell (`shell.js`), layout (`index.html`, `style.css`), and bilingual copy (`text.json`).
- `dist/`: Standalone single-file builds (`en.html`, `index.html`) and `game.wasm`. No server required.
- `tools/`: Build scripts, Blood rule tests, and automated barber bots (`bot.mjs`) for tuning difficulty.
- `video/`: Deterministic 60fps capture & offline Web Audio renderer (`make.mjs`).

## Build & Test

Requires [Blood 0.0.22](https://github.com/anomalyco/blood) (`~/.blood`), LLVM/LLD (`llvm@20`, `lld@20` on macOS for `wasm32-unknown-unknown`), Node.js, and `uvx` (for font subsetting via `fonttools`). Fonts are Do Hyeon, IBM Plex Sans KR, and IBM Plex Mono (OFL).

```sh
sh tools/build-wasm.sh && python3 tools/build.py   # builds dist/index.html (ko) and dist/en.html (en)
sh tools/test.sh                                   # runs Blood rule tests
node tools/bot.mjs 6                               # runs careful / average / hasty bots
```

## Notes

- Fan-made caricature inspired by DAX and the Blood language launch video; no external video assets or third-party models are included.
- Licensed under the [MIT License](LICENSE).
