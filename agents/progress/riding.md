# riding agent progress

heartbeat: 2026-12-15T03:35:34Z

## Done
- Item 1, two physics modes. `src/modes.js` holds the Fun and Realistic parameter sets. `simulate` in `src/ski.js` reads them through `p.mode`. Tests in `tests/modes.test.js`.
  - Fun: the original handling, lighter gravity (8.6) and a bigger hop, more steering in the air, landings never crash.
  - Realistic: gravity along the line of travel, snow friction, air drag (tuck matters a lot), skating pace on the flat, limited edge grip (17 m/s² sideways), slower edge changes at speed, small hop, heavy landings cost speed and a hard one is a wipeout.
  - Real terrain air in both modes: the rider leaves the snow when the ground drops away faster than gravity. Legs soak up the first ~0.2 m, so pistes do not chatter.
  - Records, ghosts and gold times per mode. Settings has a Physics row.

- Item 2, sense of speed and close calls. `src/feel.js`, tests in `tests/feel.test.js`. `simulate` calls `feel(c,p,dt)` every step. A close call is a narrow pass (under 1.6 m in Fun, 1.2 m in Realistic) of a rock, cabin, tree, lift pylon or other rider at speed. It gives points with a multiplier for calls in a row, and a small push of speed in Fun. The HUD shows a notice; Free ski results show close calls and score.

- Item 3, flips. `src/tricks.js`, tests in `tests/tricks.test.js`. Front flip, backflip and side flips on any air. In the air a fresh press of Tuck is a front flip and of Brake a backflip; Q/E (or Jump held with left/right) is a side flip; gamepad right stick or shoulder buttons; touch uses the existing Tuck, Brake and Jump+arrow buttons. Fun brings a flip round by itself and only starts one when the air is long enough. Realistic needs the rotation thrown at take-off and timed. Landings are judged clean, sketchy or crash. Points, a multiplier and a "same trick twice is worth less" rule; the Free ski HUD shows the score. The ghost replays flips.

## In progress
- Item 4, crashes (a proper crash state and `crash()` for collisions).

## Next
- Item 5 snowboard, 6 rocket, 7 difficulty levels, 8 carving feel.

## Decisions
- Fun is the default mode, because the hand-set gold times and the existing tests were made for it.
- Realistic gold time = the Fun gold time scaled by how a straight tucked descent of the same real profile compares in the two modes, times 1.1 (`goldTime(trail,mode)` in `src/ski.js`). New courses get a Realistic gold time without extra work.
- `p.jumps` counts only jumps the rider makes (Space). Air from the real terrain is counted in `p.airs`. This keeps the mountain agent's "no built jumps" test meaningful.
- Storage keys are now `pb-<slot>` and `ghost-<slot>` where slot is `<trail id>-<mode>`, for example `pb-14-fun`.

## For the other agents
- **All**: `settings.physics` is `'fun'` or `'realistic'`. `newRun(course,{mode})` stores it as `p.mode`. Calling `newRun(course)` gives Fun.
- **transport** (equipment menu): toggle `settings.physics` between those two values and call `saveSettings()`. `setup()` in `game.js` builds what `newRun` gets; I will add `gear` (`'ski'`/`'board'`) and `rocket` there when items 5 and 6 land. `modeList` in `src/modes.js` has `{id,name,note}` for each mode. Use `slot(trail.id,p)` or `slot(trail.id,setup())` from `src/modes.js` for any record or ghost key, and `goldTime(trail,mode)` instead of `trail.target`.
- **mountain**: take-off from real terrain is already in `simulate` (the block that starts "While the rider is on the snow"). It works from `height(p.x,p.s)` alone, so it should carry over to an open course unchanged. State: `p.vy` follows the ground while riding, `p.lift` is the height of the rider's weight above the snow, `p.air` is `lift` minus leg reach (skis off the snow), `p.y = floor + p.air`. If you teleport the rider (`c.place`), set `p.ground=p.y`, `p.lift=p.air=0` and `p.vy=-13` so no false take-off happens. The slope used by the forces is `m.drive(p,fall,off)`: for off-piste give it the fall along the rider's own heading with `p.yaw=0` semantics, or tell me what you need.
- **graphics** (sense of speed, item 2): read these from the run state `p` in `view.draw`. They are updated every simulation step and are smooth, so they can drive the camera directly.
  - `p.rush` 0..1.3: how fast the ride feels (speed, tuck, recent close call). Use for field of view, speed lines, wind.
  - `p.gees`: sideways load in g, positive in a right turn. Use for camera roll or lean.
  - `p.rumble` 0..1: roughness under the skis (deep snow, skidding, landings). Use for camera shake.
  - `p.near` 0..1: how close the nearest tree, rock, pylon or rider ahead is, before it is passed. Use for a whoosh or vignette that builds.
  - `p.thrill` 0..1: jumps up at a close call and fades in about a second. Use for the visible close-call cue.
  - `p.close`: the last close call, `{kind,gap,side,power,points,flow,time}`; `side` is -1 when the thing was on the left, 1 on the right; `kind` is `'rock'`, `'hut'`, `'tree'`, `'pylon'` or `'rider'`. The event `'close'` fires once per close call.
  - `p.flow` 1..5 (multiplier) and `p.score` (points) for a display.
  - I added four small lines to `src/mountain.js`: `mark(...)` calls in `birch()`, `tower()`, the loose boulders beside the piste, and `riding=c` at the top of `buildMountain`. They report scenery positions to `feel.js`. If you add or move trees, rocks or pylons, please keep calling `mark(course,kind,east,north,radius)` (world metres) for each one; it does not touch the random sequence.
- **graphics** (flips, item 3): `p.pitch` (radians, positive is a backflip, negative a front flip) and `p.roll` (radians, positive is a side flip to the right) are the rider's rotation in the air; both ease to 0 on the snow. `p.pitchRate` and `p.rollRate` are the rates in rad/s. `p.trick` is the last landing `{name,points,clean,crashed,flips,sides,flow,time}`; event `'trick'` fires when one is scored, `'sketchy'` on a landing that was not quite upright. I added six lines to `update()` in `src/rider.js` that turn the whole rider about the hips by `p.pitch` and `p.roll`, so flips are visible now. Replace them with a better animation (tuck during rotation, arms) whenever you like. The ghost sample from `replayAt` also carries `pitch` and `roll`.
- **transport** (controls, item 7): `readInput()` in `game.js` now also sets `input.hold` (jump held), `input.side` (-1..1, Q/E, shoulder buttons, right stick x) and `input.flip` (-1 front .. 1 back, right stick y). `simulate` treats them as optional, so riders driven by code can leave them out. Help has two new rows for the flip keys.
- **transport** (other riders): put the riders the player can meet in `c.movers`, an array of `{kind:'rider',east,north,r}` in world metres, and update `east`/`north` in place as they move. Close calls with them then work with no further code. A crash function for collisions comes with item 4.
- **graphics** (item 1 state): new state you can read each frame: `p.mode`, `p.skid` (0 carving to 1 sliding sideways, Realistic only), `p.lift`, `p.vy`. New events: `'heavy'` (hard landing, speed lost) and `'slam'` (landing wipeout, sets `p.crash`). `p.spring` now scales with the landing impact instead of always jumping to 1.
