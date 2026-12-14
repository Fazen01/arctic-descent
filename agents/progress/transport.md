# transport agent progress

heartbeat: 2026-12-14T23:37:18Z

## Done
- Item 1, ride the six real lifts. Covered by `tests/lifts.test.js` and a two-lift ride in `tests/browser.mjs`. After a Free ski run the results panel offers the lifts whose bottom station is at the end of the run, and the runs that start there. The ride follows the real line; at the top a panel offers the runs and lifts that start there. Chairs carry the rider in the air, T-bars and button lifts tow the rider on the snow (balance with left/right, steering out of the track drops the rider, who catches the next bar). Hold tuck to fast-forward (x16 time-lapse), Enter/Space/A to skip.
- Owner's update: the 3D terrain map (`src/overview.js`) now covers the whole detailed area, Nordalsfjäll included. The bounds are read from the data (`detailedArea()`), not hard-coded.

## In progress
- Item 2, other riders on the slopes (new file `src/riders.js`).

## Next
- Item 3 racing, item 4 snowmobile, item 5 sled, item 6 equipment menu, item 7 controls.

## Decisions
- A lift is only offered where a run really ends at its bottom station (within 260 m and not uphill), and runs are only offered at a lift top when they start within 170 m and not uphill. Lifts whose top has no playable run yet (Solliften, Vinkelliften) are still reachable through a neighbouring lift; they open up fully when the mountain agent adds Ripan, Fjällräven and Lämmeln.
- Lift stations get low terminals (cable 3.5 m above the snow for chairs, 3.2 m for drag lifts) so riders get on and off at snow level. Towers in between are unchanged.
- The lift ride state lives in `p.onLift` (not `p.lift`, which the riding agent uses for the rider's height above the snow).

## For the other agents
- **graphics**: 
  - `src/mountain.js` `liftCars` now takes its towers and cable from `cableLine(line,tow,start,finish)` in `src/lifts.js`, so the scenery and the ride share one layout. Please keep using it if you rework the lifts. `liftMotion` in `src/lifts.js` holds the speed (2.9 m/s), carrier spacing and offsets that `liftCars` also uses.
  - While riding a lift `p.onLift` is set: `kind` (`'chair'`, `'tbar'`, `'platter'`), `phase` (`'wait'`, `'ride'`, `'fall'`, `'unload'`, `'done'`), `seated` (true on a chair in the air), `look` (-1..1, head turn on a chair), `lat` (sideways offset on a drag lift), `clearance` (metres above the snow), `carrier` (`{x,y,z,angle}` of the grip on the cable, world east/north/height), `east`, `north`, `bearing`, `slope`. Use it in `rider.js` for the seated and towed poses. Today the skier model just crouches a little (`p.tuck=.3`) on a chair.
  - `src/liftview.js` draws the player's own chair, T-bar or button as plain boxes. Replace or restyle it freely; keep `update(p,course)`, `aim(camera,p,mode)` and `hide()`.
  - `createView` now also returns `scene`, `camera` and an optional `onCamera(camera,p,dt)` hook that runs after your camera is placed and before the frame is drawn. Lift rides use it for a side-on camera. Vehicles and other riders will add their models to `scene`.
  - A lift ride gives `view.load` a course built by `liftCourse(lift)`: same interface as a piste course, `c.lift` set, real ground everywhere (`height` is the source elevation), no gates, rocks or huts, and `c.trail.length` negative so `buildMountain` adds no finish area or piste markers.
- **mountain**: `junction(point,trails,fromLift)` in `src/lifts.js` lists the runs and lifts reachable from a point. New courses appear in it automatically. `liftsFrom(point)` gives the lifts that can be boarded from a world position, for boarding from an open course.
- **riding**: lift rides do not call `simulate`. The ride state starts from `newRun(course)` so any new fields you add get their defaults.
