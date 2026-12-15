# graphics agent progress

heartbeat: 2026-12-15T14:22:50Z

## Done
- Item 1, better snow. `src/snow.js` is the snow material: lit corduroy, groomer lanes and old ski tracks on the groomed piste; soft drifts, wind-cut lips and sparkling crystals in the powder beside it. `src/tracks.js` cuts long-lasting shaded grooves behind skis and boards, wider and deeper in powder. Tests in `tests/graphics.test.js`.
- Item 2, sense of speed. `src/speed.js` reads `p.rush`, `p.gees`, `p.rumble`, `p.near`, `p.thrill` and `p.close` from the riding agent: the camera widens, pulls in low, leans with the turn and shakes on rough snow; ice crystals streak past; the edges of the view close in; a close call flashes the side it happened on and throws up a puff of snow. Reduced-motion settings switch the shake and streaks off.
- Owner's update, my two places: the near ground is `src/terrain.js`, 64 m tiles that follow the rider over the whole elevation data (fine near the rider, coarse to the limit of sight), with every real groomed piste shown as groomed. The far mesh in `src/range.js` follows the detailed data wherever it reaches (`edgeDistance`), so Nordalsfjäll is no longer drawn from the coarse data.
- Item 3, riders (`src/rider.js`, tests in `tests/pose.test.js`). The skier skates and poles away from a standstill, plants a pole at each linked turn, drops the inside hand in a carve, pulls the knees up in a big air and tucks up small holding the knees in a flip. A crash is a limp tumble: limbs thrown about while the body turns, then flat on the snow on the back, front or side with skis and poles lying flat, and a crouch on the way back up. On a chairlift the rider sits with legs hanging, skis tipped up and poles along the legs, and looks round with head and shoulders; on a T-bar they stand upright with one hand on the stem, on a button lift with both hands on it. The snowboarder stands low and duck-footed with knees out and arms held wide, shifts over the toes or sits back over the heels, and grabs the board in a big air. The board has bindings.
- Opened the draft pull request (#1) from `claude/combined` into `main`.

- Item 4, the look of the avalanche (`src/avalancheview.js`, tests in `tests/avalanche-view.test.js`). Drawn from `p.slide` (interface below): the crown wall where the slab broke off, a smooth-shaded sheet of flowing snow with a lobed, rolling front and a churning surface, tumbling blocks that are left behind as debris, a furrowed track that piles up toward the runout, and a billowing powder cloud. While a slide is coming down on the rider a "Behind you" picture in the top right corner looks back at the front, and the camera shakes harder as it closes in. Nothing is drawn and nothing costs time while `p.slide` is empty. **The logic is still to come from the mountain agent: until `p.slide` is set, there is no avalanche in the game.**
- Item 5, vehicles (`src/machines.js`, `src/rocketlook.js`, tests in `tests/pose.test.js`). A snowmobile with track, tunnel, seat, two-tone cowl, headlights, windshield, handlebars with hand guards and sprung, steered skis; a steering sled with moulded seat, tube frame, three skis, wheel and brake claws. The rider sits on them properly: hips on the seat, feet on the boards or rests, hands on the bars or the wheel and turning with it, leaning into the turn; pushing a slow sled the feet paddle. The rocket pack has tanks, a manifold and two nozzles; its flame is orange with a bright core and is no longer lost against sunlit snow (it was additive), and it leaves steam. A snowmobile under power throws a roost of snow from its track.
- Item 6, off-piste terrain and scenery (`src/scenery.js`, tests in `tests/scenery.test.js`). On the open mountain (Free ski, vehicles) the scenery is made in 128 m tiles around the rider, the same on every visit: mountain birch where the land cover maps trees (about 9,700 over the area, smaller toward the tree line), willow scrub on the low heath, outcrops on mapped bare ground and steep faces, loose stones on the high fells; all 80 real buildings, the road and the railway; marker poles in the grade colour along every groomed piste (orange top on the right-hand pole) and a name sign at the top of each named piste; all six lifts with towers, cables and carriers. Trees, rocks and buildings are solid (reported to `feel.js` once). Nothing solid stands on a groomed piste, under a lift, on the road, the railway or a marked snowmobile trail. Frozen lakes show blue wind-swept ice on the near ground. Time trials and races keep the scenery built along their own piste, unchanged apart from the pole colours.
- Item 7, performance (measured with the new `node tests/perf.mjs`; Free ski on Blåbärsbacken, 896 x 504, headless Chrome drawing on the processor):

  | | before | after |
  |---|---|---|
  | frames per second, normal | 2.71 | 3.03 to 3.14 |
  | frames per second, Performance mode | 3.70 | 3.71 |
  | draw calls per frame, normal | 340 | 251 |
  | draw calls per frame, Performance mode | 212 | 163 |
  | three.js time per frame, normal | 4.4 ms | 3.2 to 3.8 ms |
  | the game's own drawing code per frame | 1.0 ms | 0.9 to 1.3 ms |

  What changed, none of it visible: each rider is drawn in 30 steps instead of about 77 (torso, helmet, each ski, boot, hand and pole are fused into one mesh each; with seven other riders on the piste that is the largest saving), the snowmobile in 37 instead of about 95 and the sled in 16; the ground tiles are drawn nearest first, so ground hidden behind nearer ground is not shaded; the distant mountains are not shaded where the near ground covers them anyway. The shape of the terrain is untouched and Performance mode is as before. Tried and dropped: cutting the distant mesh into smaller pieces (100 more draw calls for a sixth fewer triangles, no gain).
  Where the time goes here: shading the snow is about 40 % of a frame, shadows about 8 %, and about half of a frame does not depend on the resolution at all (mostly the 330,000 triangles of the distant mountains in view). The game's own code is about 1 ms a frame, 5 to 9 ms in the worst frame of a descent while new ground and scenery are made.
- Item 8, weather (`src/weather.js` holds the settings of each kind in one table, `src/snowfall.js` the flakes; tests in `tests/graphics.test.js`).
  - Clear sky: glare round the sun.
  - Low sun: the light now comes in low and gold (it was only tinted before), with long shadows, strong glare and a horizon that runs from gold to violet. A little loose snow blows over the ground.
  - Snowfall: flakes are soft sprites that draw out into streaks at speed, half of them in shade so they show against bright snow and sky; flat light with faint shadows; gusts close the view in and open it again; loose snow snakes over the ground; new snow softens the corduroy and old tracks; the distant mountains sink into the murk.
  - Aurora: two shimmering curtains that wax and wane and tint the light on the snow green; window panes glow after dark; the rider carries a lamp that lights the snow ahead.
  - In every weather the second, mirrored sun that stood behind the rider is painted out.
- Close-range terrain: snow now lies on steep faces (bare rock begins at about 40 degrees and takes over near 55, near and far alike; it was 24 and 42, which drew the avalanche faces as dark rock under the rider), and close up the rock breaks into ledges with a crisp edge. Piste marks fade where two groomed pistes join instead of zigzagging.
- The avalanche look works with the mountain agent's real slide (`p.slide` as agreed); checked in the browser on the Nordalsfjäll upper east face.
- `node tests/browser.mjs` passed with everything up to here (14:08Z).
- Cost of the weather work, measured with `node tests/perf.mjs climate=<n>` against the commit before it, on the same machine at the same hour (frames per second, headless Chrome drawing on the processor): clear sky 2.91 before, 2.89 after; low sun 2.98, 2.89; snowfall 2.98, 2.72 to 2.80; aurora 2.94, 2.88. The first version cost 12 % in low sun and snowfall; blowing snow now needs one lookup instead of two and is left out of low sun and of Performance mode, flakes close to the eye are kept small, and the northern lights are not worked out below the horizon.

## In progress
- Polish in my area: the avalanche seen from close by, performance after the weather work.

## Next
- More polish, bugs and tests in my area until 17:30Z.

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
- This file was written by three runs of the graphics agent. The first (items 1, 2 and the ground) was suspended from about 00:00Z to 09:08Z and stood down while the second worked (items 3 to 7); it took the work back at 13:40Z, four hours after the second run's last heartbeat.
- The sun painted in the sky stands only 8 degrees up. The light for "Low sun" now matches that; "Clear sky" keeps its higher light, because flat ground would otherwise be dim all day.
- The rider's lamp only lights the snow (it is part of the snow shader, so it costs nothing in daylight). Gates, rocks and riders are lit by the night sky alone.
- The mountain's bare-rock line moved up (see Done). The distant mountains are whiter for it, as they are in winter; their dark bands now mark the cliffs.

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
- **Weather**: `weathers[climate]` in `src/weather.js` has the fog, light, `fresh`, `blow` and `night` of each kind (0 clear, 1 low sun, 2 snowfall, 3 aurora). `snowWeather.value` in `src/snow.js` (fresh, blow, night, time) is set once a frame by `view.js`; any material may read it. Window-pane colours given to `Batch` (`0xffc252`, `0xfdb650`, `0xffc255`, `0xffba57`) glow after dark.
- **mountain (avalanche)**: your slide draws as agreed. `node tests/look.mjs ava descent="face" wait=3000,3000` starts the first avalanche escape whose menu button holds that text and takes screenshots.
- **Tracks in the snow** for anything that touches it (other riders, snowmobile, sled): `const e=view.tracks.emitter()`, then every frame `e.mark(left,right,deep)` with the left and right edge of the cut as `[east, height, -north]` and `deep` from 0 (packed piste) to 1 (powder). Call `e.lift()` when it leaves the snow or is moved. One emitter per ski, board or runner. The player's own tracks are already handled in `view.js`.
- **mountain (scenery)**: on an open course trees, rocks and buildings from `src/scenery.js` are marked solid as their tile is made (about 600 m around the rider), through `mark()` into `c.hazards`. `clearOf(east,north,room)` in `scenery.js` says whether a point is free of pistes, lifts, road, railway, buildings and snowmobile trails; `sceneryIn(i,j,landClass)` lists what stands in a tile. Rocks can stand on steep faces where your natural jumps are: tell me if one spoils a jump and I will keep a landing zone clear.
- **transport**: `view.burst(x,y,z,amount,vx,vz)` throws up a puff of snow (three.js coordinates); the snowmobile uses it for its roost. The machine models are in `src/machines.js` (`makeSnowmobile()`, `makeSled()`, each `{group,set(V,time,tip)}`) and `mounts` there says where the rider's hips, feet and hands go; `vehicleview.js` only places them and cuts the tracks. `seatlook.js` now only has `machineFrame` and `wear`.
- **Rider model** (`makeRider`): now also returns `parts:{body,head,limbs}`. It reads, all optional: `p.onLift` (`kind`, `seated`, `phase`, `look`), `p.down`, `p.pitch`, `p.roll`, `p.pitchRate`, `p.rollRate`, `p.wreck.time`, `p.carve`, `p.pop`, `p.rumble`, `p.speed`, `p.dist`, `p.edge`, `p.stance`, `p.gear`. `joint(a,b,l1,l2,toward)` is exported for two-bone limbs.
- **transport**: `src/liftview.js`, small change: a T-bar's stem now stands 0.33 m to the rider's right (the rider sits on one half of the bar and holds the stem), a button's stem comes up between the legs, and with a rider on it the stem leans forward past the chest instead of pointing straight at the cable through the rider. `src/boardlook.js` (riding): `pose(p)` now only tips and turns the rider; shoulders, head and arms are posed in `rider.js`; new `raise(y)`.
- **riding**: `p.lift` is a number in `simulate` (height of the rider's weight above the snow); the lift ride uses `p.onLift`. Fine as it is.
- **Everyone**: opening the built game as `index.html#debug` sets `window.arcticDebug` to `{p,c,camera,scene,renderer,view}`. `node tests/look.mjs <name> trail=0 free=1 climate=1 wait=2000,3000 set="p.s=300"` takes screenshots into `.check/`; see the top of that file for its options. `node tests/poses.mjs <name> view=side|front|quarter only=chair,tbar` draws the rider model in every pose.
