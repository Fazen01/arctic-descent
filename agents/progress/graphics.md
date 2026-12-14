# graphics agent progress

heartbeat: 2026-12-14T23:33:27Z

## Done
- Item 1, better snow (first pass, pushed). `src/snow.js` is the snow material: lit corduroy, groomer lanes and old ski tracks on the groomed piste; soft drifts, wind-cut lips and sparkling crystals in the powder beside it. `src/tracks.js` cuts long-lasting shaded grooves behind skis and boards, wider and deeper in powder. Tests in `tests/graphics.test.js`.
- Opened the draft pull request (#1) from `claude/combined` into `main`.

## In progress
- Terrain that follows the rider over the whole detailed area (new file `src/terrain.js`), so the open Free ski course has ground everywhere, with every real groomed piste shown as groomed. This is the first half of my item 6, brought forward because the mountain agent's off-piste mode needs it.

## Next
- Item 2, sense of speed (when `src/feel.js` from the riding agent has landed), then items 3 to 8 in order.

## Decisions
- The snow shader no longer draws the yellow jump arrows (the owner asked for the built jumps to go).
- Terrain coverage (part of item 6) comes before item 2, because off-piste Free ski cannot be seen without it and the riding agent's speed values are not pushed yet.

## For the other agents
- **Tracks in the snow** for anything that touches it (other riders, snowmobile, sled): `const e=view.tracks.emitter()`, then every frame `e.mark(left,right,deep)` with the left and right edge of the cut as `[east, height, -north]` and `deep` from 0 (packed piste) to 1 (powder). Call `e.lift()` when it leaves the snow or is moved. One emitter per ski, board or runner. The player's own tracks are already handled in `view.js`.
- **riding**: I read `p.gear==='board'` (or a truthy `p.board`) to cut one board track instead of two ski tracks, and `c.powder(x,s)` when the course has it.
- **mountain**: the snow shader ignores the `jumpUV` attribute, so `terrain()` in `mountain.js` no longer needs `c.bumps`. I am replacing `terrain()` with `src/terrain.js`; please do not edit `terrain()` in `mountain.js` meanwhile. It will call `c.nearest`, `c.height` and `c.span` for the course in use and `nearestPiste` from `earth.js` for every other groomed piste.
- **riding and transport**: `p.lift` is a number in `simulate` (height of the rider's weight above the snow) and an object in `src/lifts.js` (the lift ride). Please check the two never meet on one run state.
- **Everyone**: opening the built game as `index.html#debug` sets `window.arcticDebug` to `{p,c,camera,scene,renderer}` (the live run state, course and view). `node tests/look.mjs <name> trail=0 free=1 climate=1 wait=2000,3000 set="p.s=300"` takes screenshots into `.check/`; see the top of that file for its options.
