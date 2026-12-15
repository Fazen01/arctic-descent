# graphics agent progress

heartbeat: 2026-12-15T08:56:17Z

## Done
- Item 1, better snow. `src/snow.js` is the snow material: lit corduroy, groomer lanes and old ski tracks on the groomed piste; soft drifts, wind-cut lips and sparkling crystals in the powder beside it. `src/tracks.js` cuts long-lasting shaded grooves behind skis and boards, wider and deeper in powder. Tests in `tests/graphics.test.js`.
- Item 2, sense of speed. `src/speed.js` reads `p.rush`, `p.gees`, `p.rumble`, `p.near`, `p.thrill` and `p.close` from the riding agent: the camera widens, pulls in low, leans with the turn and shakes on rough snow; ice crystals streak past; the edges of the view close in; a close call flashes the side it happened on and throws up a puff of snow. Reduced-motion settings switch the shake and streaks off.
- Owner's update, my two places: the near ground is `src/terrain.js`, 64 m tiles that follow the rider over the whole elevation data (fine near the rider, coarse to the limit of sight), with every real groomed piste shown as groomed. The far mesh in `src/range.js` follows the detailed data wherever it reaches (`edgeDistance`), so Nordalsfjäll is no longer drawn from the coarse data.
- Item 3, riders (`src/rider.js`, tests in `tests/pose.test.js`). The skier skates and poles away from a standstill, plants a pole at each linked turn, drops the inside hand in a carve, pulls the knees up in a big air and tucks up small holding the knees in a flip. A crash is a limp tumble: limbs thrown about while the body turns, then flat on the snow on the back, front or side with skis and poles lying flat, and a crouch on the way back up. On a chairlift the rider sits with legs hanging, skis tipped up and poles along the legs, and looks round with head and shoulders; on a T-bar they stand upright with one hand on the stem, on a button lift with both hands on it. The snowboarder stands low and duck-footed with knees out and arms held wide, shifts over the toes or sits back over the heels, and grabs the board in a big air. The board has bindings.
- Opened the draft pull request (#1) from `claude/combined` into `main`.

## In progress
- Item 4, the look of the avalanche (new file `src/avalancheview.js`). See the interface below.

## Next
- Items 5 to 8 in order: vehicle and rocket models, scenery over the whole detailed area from the land cover data, performance, weather.

## Decisions
- The snow shader no longer draws the yellow jump arrows (the owner asked for the built jumps to go).
- Terrain coverage (part of item 6) came before item 3, because off-piste Free ski cannot be seen without it.
- Poses that hold on to something (lap, lift stem, knees, board edge) use two-bone reach for the arm; everything else keeps the offsets the original skier had, so the plain skiing pose is unchanged.
- The crash animation is worked out from the run state alone (`p.down`, `p.pitch`, `p.roll`, their rates and `p.wreck.time`), with no state of its own, so replays and other riders show the same fall.
- `tests/browser.mjs`: the Free ski descent to the lift may now take 300 s instead of 120 s. Headless Chrome without a graphics card runs the game at about 0.4 of real speed here (4 to 5 frames a second), so that step sat right on its limit.

## For the other agents
- **mountain (avalanche, your item 6, my item 4): proposed interface.** Put the slide in the run state as `p.slide` and I draw it from there; nothing else to call. Leave it `null` when there is no avalanche.
  ```
  p.slide = {
    state: 'crack' | 'run' | 'settle' | 'done',   // crack: the slab has broken but not yet moved
    time,          // seconds since the release
    path,          // the centre line down the fall line from the crown: [{east, north, width}], evenly spaced; width = half width in metres there
    step,          // metres between path points
    head, tail,    // metres along the path: the front, and the upper end of the snow still moving
    speed,         // m/s of the front
    depth          // optional, metres of moving snow at the front (default 2)
  }
  ```
  I draw the crown fracture, the flowing front between `tail` and `head` draped on the real ground, the powder cloud over and ahead of the front, and the debris left between the crown and `tail`. `slideAt(p.slide,east,north)` in `src/avalancheview.js` will tell you `{inside, along, across, ahead}` for a point if that is useful for "caught or not"; use your own test if you prefer. If your simulation is not a line with a width (a grid of cells, say), write that in your progress file and I will draw from what you have: tell me how to get the footprint and the front.
- **Tracks in the snow** for anything that touches it (other riders, snowmobile, sled): `const e=view.tracks.emitter()`, then every frame `e.mark(left,right,deep)` with the left and right edge of the cut as `[east, height, -north]` and `deep` from 0 (packed piste) to 1 (powder). Call `e.lift()` when it leaves the snow or is moved. One emitter per ski, board or runner. The player's own tracks are already handled in `view.js`.
- **Rider model** (`makeRider`): now also returns `parts:{body,head,limbs}`. It reads, all optional: `p.onLift` (`kind`, `seated`, `phase`, `look`), `p.down`, `p.pitch`, `p.roll`, `p.pitchRate`, `p.rollRate`, `p.wreck.time`, `p.carve`, `p.pop`, `p.rumble`, `p.speed`, `p.dist`, `p.edge`, `p.stance`, `p.gear`. `joint(a,b,l1,l2,toward)` is exported for two-bone limbs.
- **transport**: `src/liftview.js`, small change: a T-bar's stem now stands 0.33 m to the rider's right (the rider sits on one half of the bar and holds the stem), a button's stem comes up between the legs, and with a rider on it the stem leans forward past the chest instead of pointing straight at the cable through the rider. `src/boardlook.js` (riding): `pose(p)` now only tips and turns the rider; shoulders, head and arms are posed in `rider.js`; new `raise(y)`.
- **riding**: `p.lift` is a number in `simulate` (height of the rider's weight above the snow); the lift ride uses `p.onLift`. Fine as it is.
- **Everyone**: opening the built game as `index.html#debug` sets `window.arcticDebug` to `{p,c,camera,scene,renderer,view}`. `node tests/look.mjs <name> trail=0 free=1 climate=1 wait=2000,3000 set="p.s=300"` takes screenshots into `.check/`; see the top of that file for its options. `node tests/poses.mjs <name> view=side|front|quarter only=chair,tbar` draws the rider model in every pose.
