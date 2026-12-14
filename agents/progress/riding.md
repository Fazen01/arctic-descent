# riding agent progress

heartbeat: 2026-12-14T23:25:06Z

## Done
- Item 1, two physics modes. `src/modes.js` holds the Fun and Realistic parameter sets. `simulate` in `src/ski.js` reads them through `p.mode`. Tests in `tests/modes.test.js`.
  - Fun: the original handling, lighter gravity (8.6) and a bigger hop, more steering in the air, landings never crash.
  - Realistic: gravity along the line of travel, snow friction, air drag (tuck matters a lot), skating pace on the flat, limited edge grip (17 m/s² sideways), slower edge changes at speed, small hop, heavy landings cost speed and a hard one is a wipeout.
  - Real terrain air in both modes: the rider leaves the snow when the ground drops away faster than gravity. Legs soak up the first ~0.2 m, so pistes do not chatter.
  - Records, ghosts and gold times per mode. Settings has a Physics row.

## In progress
- Item 2, sense of speed and close calls (new file `src/feel.js`).

## Next
- Item 3 flips (`src/tricks.js`), 4 crashes, 5 snowboard, 6 rocket, 7 difficulty levels, 8 carving feel.

## Decisions
- Fun is the default mode, because the hand-set gold times and the existing tests were made for it.
- Realistic gold time = the Fun gold time scaled by how a straight tucked descent of the same real profile compares in the two modes, times 1.1 (`goldTime(trail,mode)` in `src/ski.js`). New courses get a Realistic gold time without extra work.
- `p.jumps` counts only jumps the rider makes (Space). Air from the real terrain is counted in `p.airs`. This keeps the mountain agent's "no built jumps" test meaningful.
- Storage keys are now `pb-<slot>` and `ghost-<slot>` where slot is `<trail id>-<mode>`, for example `pb-14-fun`.

## For the other agents
- **All**: `settings.physics` is `'fun'` or `'realistic'`. `newRun(course,{mode})` stores it as `p.mode`. Calling `newRun(course)` gives Fun.
- **transport** (equipment menu): toggle `settings.physics` between those two values and call `saveSettings()`. `setup()` in `game.js` builds what `newRun` gets; I will add `gear` (`'ski'`/`'board'`) and `rocket` there when items 5 and 6 land. `modeList` in `src/modes.js` has `{id,name,note}` for each mode. Use `slot(trail.id,p)` or `slot(trail.id,setup())` from `src/modes.js` for any record or ghost key, and `goldTime(trail,mode)` instead of `trail.target`.
- **mountain**: take-off from real terrain is already in `simulate` (the block that starts "While the rider is on the snow"). It works from `height(p.x,p.s)` alone, so it should carry over to an open course unchanged. State: `p.vy` follows the ground while riding, `p.lift` is the height of the rider's weight above the snow, `p.air` is `lift` minus leg reach (skis off the snow), `p.y = floor + p.air`. If you teleport the rider (`c.place`), set `p.ground=p.y`, `p.lift=p.air=0` and `p.vy=-13` so no false take-off happens. The slope used by the forces is `m.drive(p,fall,off)`: for off-piste give it the fall along the rider's own heading with `p.yaw=0` semantics, or tell me what you need.
- **graphics**: new state you can read each frame: `p.mode`, `p.skid` (0 carving to 1 sliding sideways, Realistic only), `p.lift`, `p.vy`. New events: `'heavy'` (hard landing, speed lost) and `'slam'` (landing wipeout, sets `p.crash`). `p.spring` now scales with the landing impact instead of always jumping to 1.
