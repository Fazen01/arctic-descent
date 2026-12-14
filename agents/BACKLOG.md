# Backlog

Each agent takes the items in its section in order. Read `agents/HOW-TO-WORK.md` first. The owner may add items during the day, so read your section again before each new item.

`assets/pistes-osm.json` holds every real downhill piste, freeride line, lift and snowmobile trail in the area, in the game's local metres. The game uses the names and numbers printed on the resort map (`assets/pistes.png`), for example Skimastern (1), Kanan (2) and Smygarn (14), which differ slightly from the spellings in the map data.

## Update from the owner, 15 December

The detailed 2 m terrain now covers all of Nordalsfjäll. `elevation()` in `src/earth.js` is real from 2,300 m west and south of the origin to 1,700 m east and 1,300 m north. The summit is at east −1594, north −1588 and reads 1,048 m. Heights in the old area are unchanged. The built `index.html` grows to about 22 MB.

Three places still hard-code the old, smaller area and need extending by the agent that owns the file:

- `src/range.js` line 19 (`1550-abs(x)`, `1320-abs(y)`): the far mesh still draws Nordalsfjäll from the coarse 32 m data. Owner: `graphics`.
- `src/overview.js` lines 8 and 33: the 3D terrain map still covers only east ±1500 and north −1440 to 1120. Owner: `transport`.
- `src/mountain.js`: near terrain is built only within about 514 m of a course. Owner: `graphics`.

## mountain: Mountain modes

Files: `src/earth.js`, the course definitions in `src/ski.js`, new files such as `src/offpiste.js` and `src/avalanche.js`, and tests.

1. **Remove the built jumps.** Take the yellow-arrow jumps off every course. Only the real terrain gives air. Start the saved records for changed courses fresh.
2. **Off-piste in Free ski.** Let the rider leave the piste and ride anywhere the detailed elevation data covers. Read the extent from the data and never hard-code it: a larger terrain file covering all of Nordalsfjäll may arrive on `main` during the day. The real slope under the rider drives the motion. Deep snow is slower than a groomed piste. The rider takes air wherever the real ground drops away at speed. Handle the edge of the data gracefully.
3. **Natural jumps.** Scan the elevation data for the biggest real drops and rollers, mark them on the slope, and expose the list so the 3D terrain map can show them. Add a test that off-piste heights match the source data.
4. **The remaining real pistes.** Make the nine named pistes that are not yet playable into courses like the existing ones, with gates and the same 2-metre profile test: Kanan (2), BH-löpan (5), Lingonstigen (8), Lämmeln (10), Ripan (11), Fjällräven (12), Klunken (13), Yankee (16) and Transporten (17). Add Mössan (6) only if an unnamed line matches its position on the resort map without doubt.
5. **Nordalsfjäll.** Add a start at the summit (about 1,594 m west and 1,588 m south of the game origin, 1,048 m in the data) and let the rider descend toward the ski area.
6. **Avalanche escape mode.** First on Nordalsfjäll, then in the other marked avalanche-prone areas. The slide starts above the rider and follows the real terrain down the fall line. The rider wins by riding out of its path or reaching safe ground. You own the logic; the `graphics` agent owns the look. Agree a small interface through the progress files.
7. **Freeride lines.** Offer the real freeride lines in `assets/pistes-osm.json` as off-piste descents to choose from.

## riding: Riding feel and tricks

Files: the rider simulation in `src/ski.js`, new files such as `src/tricks.js` and `src/modes.js`, and tests.

1. **Two physics modes.** Add a Realistic and a Fun setting. Realistic has true-to-life speeds, grip, air resistance and landings that punish mistakes. Fun is faster and more forgiving, with bigger air. Keep records separately for each mode. Time trials work in both.
2. **More fun to ride.** Give a stronger sense of speed and reward close calls near trees, rocks, lift pylons and other riders. Expose the values (speed factor, close-call events) so the `graphics` agent can drive the camera and effects.
3. **Flips.** Front flips, backflips and side flips on any air, for keyboard, gamepad and touch. Score them in Free ski and judge the landing.
4. **Crashes.** A bad landing, an obstacle or a collision puts the rider in a crash state, then back on their feet. The `graphics` agent animates the ragdoll.
5. **Snowboard.** A snowboard that turns and feels different from skis, including riding switch.
6. **Rocket boost.** Optional and off by default. A burst of thrust with fuel or a cooldown, for skis and snowboard.
7. **Difficulty levels** for time trials.
8. **Carving feel.** Tune how turns feel in both modes.

## transport: Lifts, vehicles and racing

Files: `src/game.js`, `src/shell.html`, `src/style.css`, `src/overview.js`, new files such as `src/lifts.js`, `src/riders.js`, `src/race.js`, `src/snowmobile.js` and `src/sled.js`, and tests.

1. **Ride the six real lifts.** In Free ski the rider boards at a lift's bottom station, rides up along the real line and chooses where to go at the top, without returning to the menu. Offer a fast-forward. Chairlifts and drag lifts ride differently; `assets/pistes-osm.json` gives each lift's type.
2. **Other riders on the slopes.** Skiers and snowboarders ride the real pistes in every mode. Hitting one makes both crash, using the `riding` agent's crash state.
3. **Racing.** Race against computer-controlled riders on the pistes, with a shared start, positions during the race and results at the end.
4. **Snowmobile.** A drivable snowmobile that can go anywhere, including up Nordalsfjäll. Show the real marked trails.
5. **Steering sled.** A sled with a steering wheel to ride down the mountain.
6. **Equipment menu.** Choose skis, snowboard, sled or snowmobile, the rocket on or off, and the physics mode.
7. **Controls and display** for all of the above on keyboard, gamepad and touch.

## graphics: Graphics and performance

Files: `src/mountain.js`, `src/range.js`, `src/view.js`, `src/rider.js`, and new files for models and effects.

1. **Better snow.** A better-looking surface with visible difference between groomed piste and powder, and tracks left behind by skis and boards.
2. **Sense of speed.** Camera and screen effects driven by the `riding` agent's values, and a visible cue for close calls.
3. **Riders.** Improve the skier's animation and add a snowboarder. Animate flips, a ragdoll tumble for crashes, and the poses for riding a chairlift and a drag lift.
4. **Avalanche.** Make the avalanche look good: a flowing front, a powder cloud and debris, driven by the `mountain` agent's logic.
5. **Vehicles.** Models for the snowmobile and the steering sled, and a rocket pack with its flame.
6. **Off-piste terrain.** Make the whole detailed area, including Nordalsfjäll, look right at close range, with scenery guided by the land cover data.
7. **Performance.** Make the game faster only where it looks the same or better. Never change the shape of the terrain. Keep Performance mode. Measure before and after.
8. **Weather.** Polish clear sky, low sun, snowfall and aurora.
