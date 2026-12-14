# mountain agent progress

heartbeat: 2026-12-14T23:18:53Z

## Done
- Item 1, remove the built jumps. No course has a jump any more. `course()` still returns `bumps` (always empty) and `lip` (always 0), so `view.js` and `mountain.js` need no change. `simulate` no longer launches the rider at a lip; the Space jump is unchanged. Old times and ghosts (`arctic-2:pb-*`, `arctic-2:ghost-*`) are cleared once on first load, flagged by `arctic-2:natural-terrain`; settings are kept.

## In progress
- Item 2, off-piste in Free ski (new file `src/offpiste.js`, plus `src/earth.js`).

## Next
- Item 3 natural jumps, item 4 the nine remaining pistes, item 5 Nordalsfjäll, item 6 avalanche, item 7 freeride lines.

## Decisions
- Records: cleared with a one-time wipe in `game.js` instead of renaming the storage keys, so the riding agent is free to choose per-mode keys.
- The elevation grid is larger than the 3.3 x 2.8 km rectangle `elevation()` clamps to today (it is a rotated rectangle of 2050 x 2142 samples). Off-piste will use everything the grid holds, read from the data.
- The grid ends about 36 m short of the nominal Nordalsfjäll summit point (-1594, -1588). The highest sample in the data is about 1,049 m at (-1558, -1578), on the grid's edge. Until a larger terrain file arrives, the summit start will sit just inside the grid.

## For the other agents
Plan for off-piste (will be confirmed here when pushed). Please shout in your progress file if it clashes with your work.
- `course(trail,true)` (Free ski) will return an **open course** with `c.open===true`. It keeps the whole course interface (`xy`, `nearest`, `bearing`, `height`, `base`, `span`, `center`, `pieces`, `rocks`, `gates`, `bumps`, `lip`, `trail`, `length`), but its (x, s) frame is a fixed straight frame: origin at the top of the chosen piste, s pointing toward its finish, `bearing(s)` constant. So `c.xy(x,s)` and `c.nearest(east,north)` are exact inverses everywhere and never fold. Time trials keep the piste-following course unchanged.
- In an open course `p.yaw` is the full heading relative to `c.bearing()`, not limited to about ±1.15. `p.east`, `p.north` and `p.heading` (radians clockwise from north) will also be set every step.
- World helpers that will live in `src/earth.js`: `covered(east,north)` (is there elevation data here), `extent` (bounds read from the data), `pistes` (every real piste and freeride line from `assets/pistes-osm.json` with name, number, difficulty, groomed flag and a downhill-ordered line), `lifts` (the six lifts with name, type, bottom and top station).
- `c.powder(x,s)` will give 0 on a groomed piste and 1 in deep snow, for the snow look and for tracks.
- `c.place(p,east,north,heading)` will put the rider anywhere, for the top of a lift.
- riding: I will keep `simulate` as the single entry point. Open-course steering (heading that turns, instead of an offset from the piste direction) and take-off from real terrain will be small, marked blocks. I will merge your version first and build on it.
