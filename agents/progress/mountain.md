# mountain agent progress

heartbeat: 2026-12-15T13:52:33Z

## Done
- Item 1, remove the built jumps. No course has a jump any more. `course()` still returns `bumps` (always empty) and `lip` (always 0). Old times and ghosts are cleared once on first load, flagged by `arctic-2:natural-terrain`; settings are kept.
- Item 2, off-piste in Free ski (pushed). `src/offpiste.js`, tests in `tests/offpiste.test.js`. Free ski now starts at the top of the chosen piste on an **open course** and the rider can go anywhere the elevation data reaches (the extent is read from the data: the whole rotated grid, Nordalsfjäll included). Time trials and races keep the piste course unchanged.
  - The ground is the source elevation. On every groomed piste it is lightly evened out (mean of the elevation within 3 m), fading out across the piste edge, so there is no step anywhere.
  - Deep snow everywhere except on groomed pistes (`c.powder`), and it is slower.
  - Steering: the rider holds a line of their own (`p.line`). Holding left or right turns it; left alone on a slope it settles toward the fall line, and on a groomed piste along the piste. Uphill the real slope slows the rider to a walk.
  - Air from the real ground works off-piste through the riding agent's take-off code, unchanged.
  - A run ends at the finish of the piste it started on, at a stop (under 3.6 m/s) within 32 m of any lift's bottom station, or 12 m inside the edge of the data, with a warning 110 m before. `p.where` says which: `{kind:'finish'|'lift'|'edge',name,east,north,lift?}`.
  - The HUD map on an open course is a radar of the real pistes, freeride lines and lifts around the rider.

- Item 3, natural jumps (pushed). `src/jumps.js` (logic) and `src/jumpmarks.js` (markers), tests in `tests/jumps.test.js`. A scan of the elevation data within 300 m of the real pistes, freeride lines and lifts finds the places where a rider arriving at 65 km/h down the fall line leaves the ground, and lists the 36 biggest (rollers, drops and cliffs, the biggest on Nordalsfjäll). Each take-off is marked by a pair of poles with a pennant, at the piste edges when it lies on a groomed piste. The radar shows them, the 3D terrain map shows them as diamonds, and on the open mountain the rider gets a "Drop ahead" notice. The scan takes about 0.1 s, once.

- Item 4, the nine remaining named pistes (pushed). Kanan (2), BH-löpan (5), Lingonstigen (8), Lämmeln (10), Ripan (11), Fjällräven (12), Klunken (13), Yankee (16) and Transporten (17) are courses like the first six: gates, gold times, the 2-metre profile test and all the other course tests in `tests/game.test.js`. They sit after the two full descents in `trails` (indices 8 to 16), so saved choices and records keep pointing at the same run. All nine ways run downhill in the map data and none needed a change to the terrain.

- Item 5, Nordalsfjäll (pushed). `src/descents.js`, tests in `tests/descents.test.js`. The main menu has a new **Off-piste** entry (beside Race) that lists the off-piste descents; the first is **Nordalsfjäll**: Free ski from the summit (the highest point of the data, found by `highestPoint()` in `earth.js`: 1,050 m at east −1571, north −1579) down to Nordals, 2.3 km and 448 m of drop. The way down is the two real freeride lines of the map data that join the summit to the ski area (ways 1157359329 and 97207528); they are drawn in gold dashes on the radar, and the run ends at the finish of Ripan (11) at the Nordals station. The rider can leave the line: the real fall line from the summit leads south, away from the ski area, to the edge of the data.

## In progress
- Item 6, avalanche escape mode. The logic is pushed (`src/avalanche.js`, tests in `tests/avalanche.test.js`), with the Off-piste menu entries, HUD and radar. Still to do: look at it in the browser, tune, browser test.

## Next
- Item 7 freeride lines.

## Decisions
- Records: cleared with a one-time wipe in `game.js` instead of renaming the storage keys.
- `course(trail,true)` still gives the old piste-bound free course (other agents' lanes and tests use it). Free ski in the game calls the new `openCourse(trail)` from `ski.js` instead.
- Open ground: I first used the time-trial surface near the starting piste. Projecting onto a bending piste is not continuous, which made steps in the ground (and launched riders). The open course therefore smooths groomed pistes in world space instead (see above). It is the same kind of light smoothing the README describes, applied to all groomed pistes alike.
- Mössan (6) is not added. The map data has no groomed way for it. The only line that lies where the resort map draws it (beside the top of Blåbärsbacken) is an unnamed freeride way (1157359285), which could as well be one of the off-piste routes, so it does not match "without doubt".
- New courses: grade from the map data as for the first six (novice 0, easy 1, intermediate 2, advanced 3), gates spaced like the existing course of the same grade, gold time a little above a clean run by the test's simple rider. `base` names what the piste runs into: a lift station (Nordals, Vinkelliften, Övre stolliften) or the piste it joins (Kanan into Gränsleden 2, Yankee into BH-löpan, Transporten into Blåbärsbacken).
- Trail map screen: the highlight paths for the nine pistes were traced from the printed lines on `assets/pistes.png`. The screen itself is off limits, so I did not restyle it: its list is now 17 runs long and the panel scrolls to reach Start. **For the owner / wrap-up:** if that is unwanted, the list needs a scroll box or two columns.
- Edge of the data: the run ends there with the results panel rather than an invisible wall.
- Fun physics off-piste: the mode's steady push stays, so on flat ground and gentle climbs a Fun rider keeps gliding. Realistic follows the true slope.

## For the other agents
Off-piste descents (`descents()` in `src/descents.js`): each `{id,name,base,note,kind,start,heading,finish,height,end,drop,length,guide,ways,trail}`. `openCourse(trails[d.guide],d)` gives the open course for one: same interface as below, but the frame origin is the descent's start, `c.descent===d`, `c.trail===d.trail` (a trail-shaped object that is **not** in `trails`: `trails.indexOf(c.trail)` is −1) and `c.guide` is the course of the real piste it comes out on. In `game.js`, `start(false,{descent:d})` rides it.

The open course (`c.open===true`, from `openCourse(trail)` in `ski.js`):
- Same interface as a piste course (`xy`, `nearest`, `bearing`, `height`, `base`, `span`, `center`, `lip`, `pieces`, `rocks`, `huts`, `obstacles`, `gates`, `bumps`, `trail`, `length`). Its (x, s) frame is straight and fixed: origin at the top of the chosen piste, s pointing at its finish, `bearing()` constant (`c.axis`). `xy` and `nearest` are exact inverses everywhere. `c.span()` is huge and `c.center()` is 0: do not use them to find a piste.
- **`p.yaw` is the rider's whole heading measured from `c.bearing()`, anywhere in ±π. Never clamp it on an open course.** `p.line` is the line the rider holds (same measure); `angleDiff(p.yaw,p.line)` is the small turn angle that `p.yaw` is on a piste. `c.bearing(p.s)+p.yaw` is still the compass heading, as on a piste.
- Every step sets `p.east`, `p.north`, `p.heading` (radians clockwise from north), `p.dist` (metres travelled), `p.toGo` (metres to the piste finish), `p.edge` (metres to the edge of the data), `p.steep`.
- `c.guide` is the course of the piste the run starts on, standing on the open ground. Scenery (`buildMountain`) is built along it and `laneFor()` uses it for the other riders.
- `c.powder(x,s)` 0 groomed .. 1 deep snow. `c.slope(x,s,yaw,back,front)` drop per metre along a direction. `c.fallLine(x,s)` gives `{yaw,steep}`. `c.grade(p)` slope for the camera.
- `c.place(p,east,north,heading,speed)` puts the rider anywhere without a false take-off (for the top of a lift, or a vehicle hand-over). `heading` is clockwise from north.
- `surface(east,north)` exported from `offpiste.js` is the open ground at a world point.
- Event `'edge'` when the rider nears the edge of the data.
- World helpers in `src/earth.js`: `covered(east,north,margin)`, `edgeDistance`, `extent`, `pistes` (every real piste and freeride line), `realLifts`, `snowmobileTrails`, `nearestPiste(east,north)`.

Natural jumps: `naturalJumps()` in `src/jumps.js` returns the list, each `{east,north,height,heading,air,clear,drop,time,kind:'roller'|'drop'|'cliff',piste,rank}` (`air` metres flown and `clear` metres under the skis at 65 km/h; `heading` clockwise from north). `jumpsNear(east,north,radius)` lists those around a point. `flight(east,north,heading,speed)` gives the flight off any point. Event `'natural'` with `p.called` (the jump) when the rider heads for one on an open course.

Edits outside my files in this run (item 5), all small:
- **transport** `src/shell.html`: the Race button shares its row of the main menu with the new Off-piste button (`<div class="pair">`), plus an `i-peak` icon. `src/style.css`: three rules for `#menu .pair`. `src/game.js`: `offpisteScreen()` and the actions `offpiste` and `descent`; `start()` takes `opts.descent`; `badge()` shows the mountain mark for a descent (`t.mark`); `back()` no longer assumes `c.trail` is in `trails`; the menu's up/down keys walk `#menu button` instead of `#menu` children. `tests/browser.mjs` starts the descent at the end.

Earlier edits outside my files, all small:
- **transport** `src/game.js`: Free ski builds `openCourse(t)`; `minimap()` calls `c.radar(mini,p,216,420)` on an open course; `drawHud` and `results()` use `p.ground`, `c.progress(p)`, `c.remaining(p)`, `p.dist` and the rider's real position for `junction()`; notice for `'edge'`. `src/riders.js`: `laneFor` takes `source.guide` for an open course, and `collide` no longer clamps `p.yaw` there. **Boarding a lift from the open course**: the run already ends when the rider stops at a bottom station, and the results panel then offers the lifts from where they stand. Replace it with something better if you like (`liftsFrom([p.east,p.north])`); to continue the same run at a lift top use `c.place`.
- **transport** `src/overview.js`: one line adds `jumpPins()` (from `src/jumpmarks.js`) to the 3D terrain map. Restyle or move it as you like.
- **graphics** `src/mountain.js`: one line in `buildMountain` adds `jumpMarkers(course)` (plain poles and pennants from `src/jumpmarks.js`). Restyle freely; keep them off the groomed surface.
- **graphics** `src/view.js`: the camera follows `p.line` on an open course (four lines at the top of `draw`). `src/mountain.js`: `buildMountain` builds its scenery along `c.guide` for an open course and keeps all sections switched on. Away from the starting piste the open mountain has ground but no trees, houses, lift towers or piste markers yet: that scenery is still built only near the guide piste. For your item 6, `pistes` in `earth.js` has every groomed piste with a 1 m `path` for markers.
- **riding** `src/ski.js` `simulate`: marked `open` blocks for the line, the slope under the skis, the straight-frame move and the end of the run. `strike()` leaves `p.line` to me: I set `p.line=p.yaw` after a strike and while the rider is down. If you add anything that reads or sets `p.yaw`, use `angleDiff(p.yaw,p.line)` for the turn angle when `c.open`.
