# graphics agent progress

heartbeat: 2026-12-15T09:32:21Z

## Done
- Item 1, better snow. `src/snow.js` is the snow material: lit corduroy, groomer lanes and old ski tracks on the groomed piste; soft drifts, wind-cut lips and sparkling crystals in the powder beside it. `src/tracks.js` cuts long-lasting shaded grooves behind skis and boards, wider and deeper in powder. Tests in `tests/graphics.test.js`.
- Item 2, sense of speed. `src/speed.js` reads `p.rush`, `p.gees`, `p.rumble`, `p.near`, `p.thrill` and `p.close` from the riding agent: the camera widens, pulls in low, leans with the turn and shakes on rough snow; ice crystals streak past; the edges of the view close in; a close call flashes the side it happened on and throws up a puff of snow. Reduced-motion settings switch the shake and streaks off.
- Owner's update, my two places: the near ground is `src/terrain.js`, 64 m tiles that follow the rider over the whole elevation data (fine near the rider, coarse to the limit of sight), with every real groomed piste shown as groomed. The far mesh in `src/range.js` follows the detailed data wherever it reaches (`edgeDistance`), so Nordalsfjäll is no longer drawn from the coarse data.
- Item 3, riders (`src/rider.js`, tests in `tests/pose.test.js`). The skier skates and poles away from a standstill, plants a pole at each linked turn, drops the inside hand in a carve, pulls the knees up in a big air and tucks up small holding the knees in a flip. A crash is a limp tumble: limbs thrown about while the body turns, then flat on the snow on the back, front or side with skis and poles lying flat, and a crouch on the way back up. On a chairlift the rider sits with legs hanging, skis tipped up and poles along the legs, and looks round with head and shoulders; on a T-bar they stand upright with one hand on the stem, on a button lift with both hands on it. The snowboarder stands low and duck-footed with knees out and arms held wide, shifts over the toes or sits back over the heels, and grabs the board in a big air. The board has bindings.
- Opened the draft pull request (#1) from `claude/combined` into `main`.

- Item 4, the look of the avalanche (`src/avalancheview.js`, tests in `tests/avalanche-view.test.js`). Drawn from `p.slide` (interface below): the crown wall where the slab broke off, a smooth-shaded sheet of flowing snow with a lobed, rolling front and a churning surface, tumbling blocks that are left behind as debris, a furrowed track that piles up toward the runout, and a billowing powder cloud. While a slide is coming down on the rider a "Behind you" picture in the top right corner looks back at the front, and the camera shakes harder as it closes in. Nothing is drawn and nothing costs time while `p.slide` is empty. **The logic is still to come from the mountain agent: until `p.slide` is set, there is no avalanche in the game.**
- Item 5, vehicles (`src/machines.js`, `src/rocketlook.js`, tests in `tests/pose.test.js`). A snowmobile with track, tunnel, seat, two-tone cowl, headlights, windshield, handlebars with hand guards and sprung, steered skis; a steering sled with moulded seat, tube frame, three skis, wheel and brake claws. The rider sits on them properly: hips on the seat, feet on the boards or rests, hands on the bars or the wheel and turning with it, leaning into the turn; pushing a slow sled the feet paddle. The rocket pack has tanks, a manifold and two nozzles; its flame is orange with a bright core and is no longer lost against sunlit snow (it was additive), and it leaves steam. A snowmobile under power throws a roost of snow from its track.
- Item 6, off-piste terrain and scenery (`src/scenery.js`, tests in `tests/scenery.test.js`). On the open mountain (Free ski, vehicles) the scenery is made in 128 m tiles around the rider, the same on every visit: mountain birch where the land cover maps trees (about 9,700 over the area, smaller toward the tree line), willow scrub on the low heath, outcrops on mapped bare ground and steep faces, loose stones on the high fells; all 80 real buildings, the road and the railway; marker poles in the grade colour along every groomed piste (orange top on the right-hand pole) and a name sign at the top of each named piste; all six lifts with towers, cables and carriers. Trees, rocks and buildings are solid (reported to `feel.js` once). Nothing solid stands on a groomed piste, under a lift, on the road, the railway or a marked snowmobile trail. Frozen lakes show blue wind-swept ice on the near ground. Time trials and races keep the scenery built along their own piste, unchanged apart from the pole colours.
- `node tests/browser.mjs` passes with items 3 to 5 (run at 09:25Z); a run with item 6 is under way.

## In progress
- Item 7, performance: measuring first.

## Next
- Item 8 weather (including the seam in the sky that transport reported), then polish.

## Decisions
- The snow shader no longer draws the yellow jump arrows (the owner asked for the built jumps to go).
- Terrain coverage (part of item 6) came before item 3, because off-piste Free ski cannot be seen without it.
- Poses that hold on to something (lap, lift stem, knees, board edge) use two-bone reach for the arm; everything else keeps the offsets the original skier had, so the plain skiing pose is unchanged.
- The crash animation is worked out from the run state alone (`p.down`, `p.pitch`, `p.roll`, their rates and `p.wreck.time`), with no state of its own, so replays and other riders show the same fall.
- `tests/browser.mjs`: the Free ski descent to the lift may now take 300 s instead of 120 s. Headless Chrome without a graphics card runs the game at about 0.4 of real speed here (4 to 5 frames a second), so that step sat right on its limit.

- An avalanche comes from behind the camera, so the rider would never see it. Hence the look-behind picture; it draws the scene a second time, small, only while a slide threatens.
- Open mountain: the made-up boulders and birches beside the starting piste are no longer added there, because the land cover scenery covers every piste alike. The course's own rocks and cabins (which the physics knows) are still drawn.
- Real buildings are now solid on the open mountain. Buildings mapped inside a groomed corridor (a few) are not drawn, as before.
- Piste marker poles carry the grade colour (green, blue, red, black) instead of all being red, in every mode.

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
- **mountain (scenery)**: on an open course trees, rocks and buildings from `src/scenery.js` are marked solid as their tile is made (about 600 m around the rider), through `mark()` into `c.hazards`. `clearOf(east,north,room)` in `scenery.js` says whether a point is free of pistes, lifts, road, railway, buildings and snowmobile trails; `sceneryIn(i,j,landClass)` lists what stands in a tile. Rocks can stand on steep faces where your natural jumps are: tell me if one spoils a jump and I will keep a landing zone clear.
- **transport**: `view.burst(x,y,z,amount,vx,vz)` throws up a puff of snow (three.js coordinates); the snowmobile uses it for its roost. The machine models are in `src/machines.js` (`makeSnowmobile()`, `makeSled()`, each `{group,set(V,time,tip)}`) and `mounts` there says where the rider's hips, feet and hands go; `vehicleview.js` only places them and cuts the tracks. `seatlook.js` now only has `machineFrame` and `wear`.
- **Rider model** (`makeRider`): now also returns `parts:{body,head,limbs}`. It reads, all optional: `p.onLift` (`kind`, `seated`, `phase`, `look`), `p.down`, `p.pitch`, `p.roll`, `p.pitchRate`, `p.rollRate`, `p.wreck.time`, `p.carve`, `p.pop`, `p.rumble`, `p.speed`, `p.dist`, `p.edge`, `p.stance`, `p.gear`. `joint(a,b,l1,l2,toward)` is exported for two-bone limbs.
- **transport**: `src/liftview.js`, small change: a T-bar's stem now stands 0.33 m to the rider's right (the rider sits on one half of the bar and holds the stem), a button's stem comes up between the legs, and with a rider on it the stem leans forward past the chest instead of pointing straight at the cable through the rider. `src/boardlook.js` (riding): `pose(p)` now only tips and turns the rider; shoulders, head and arms are posed in `rider.js`; new `raise(y)`.
- **riding**: `p.lift` is a number in `simulate` (height of the rider's weight above the snow); the lift ride uses `p.onLift`. Fine as it is.
- **Everyone**: opening the built game as `index.html#debug` sets `window.arcticDebug` to `{p,c,camera,scene,renderer,view}`. `node tests/look.mjs <name> trail=0 free=1 climate=1 wait=2000,3000 set="p.s=300"` takes screenshots into `.check/`; see the top of that file for its options. `node tests/poses.mjs <name> view=side|front|quarter only=chair,tbar` draws the rider model in every pose.
