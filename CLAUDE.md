# Riksgränsen · Arctic Descent

A browser downhill skiing game built with Three.js. The source in `src/` is bundled by `build.mjs` into one standalone `index.html`. `README.md` describes the game, its data sources and its controls.

## Rules that always apply

- **Location.** The game is set only in the real Riksgränsen–Katterjåkk ski area in Swedish Lapland, plus Nordalsfjäll (Gátterjohkka, 1,051 m) beside it. Never add other resorts, invented mountains or regions, and never move the setting. Any new run, lift or trail must be a real one here, with its real name and number (see `assets/pistes-osm.json`, `assets/geometry.json` and `assets/pistes.png`). Name a run only when the map data names it or its position matches the resort map without doubt.
- **Accuracy.** The place stays true to the real data. Do not reshape, raise or flatten the terrain to make a feature work. Pistes, lifts, buildings, the road and the railway stay where the data puts them. Jumps come only from the real terrain. Avalanches occur only in the avalanche-prone areas marked on the resort map, never on groomed pistes. An optimization that changes the shape of the mountain is not acceptable. The one existing exception stays: groomed pistes are lightly smoothed for racing, as `README.md` describes.
- **Privacy.** No commit may carry a real email address. Before the first commit in any checkout, run `git config user.email "Fazen01@users.noreply.github.com"`. Before every push, run `git log --format='%ae %ce' origin/main..HEAD | sort -u` and confirm every address ends in `@users.noreply.github.com`. If one does not, rewrite those commits before pushing. If you cannot, do not push.
- **Built file.** `index.html` is the built game, about 19 MB. Rebuild it to test, but do not commit it on a work branch (run `git checkout -- index.html` before committing). Only a release or wrap-up commit includes it.
- **Bundled data.** Use the map and elevation data in `assets/` as it is. `assets/pistes-osm.json` lists every real downhill piste, freeride line, lift and snowmobile trail in the area in the game's local coordinates. Do not run the scripts in `tools/` and do not download new geodata unless the owner asks for it; the scripts need files that exist only on the owner's computer.
- **Race mode.** Time trials, gates, records and ghost replays must keep working as they do now unless a task says otherwise.

## Commands

```
npm ci
npm run build
npm test
node tests/browser.mjs
```

`npm test` runs the Node tests in `tests/*.test.js`. `node tests/browser.mjs` plays the built `index.html` in headless Chrome. It uses an installed Chrome, or the binary named by `CHROME_PATH`. Extra Chrome flags can be passed in `CHROME_ARGS`, separated by spaces (a container usually needs `--no-sandbox`). Screenshots go to `.check/`, which is not committed.

## Source layout

- `src/game.js`: menus, settings, game loop, records and replays. Imports everything else.
- `src/ski.js`: courses, gates and the skiing simulation. Covered by `tests/game.test.js`.
- `src/earth.js`: real terrain heights, piste routes, lift lines and village data from `assets/`.
- `src/view.js`: the 3D view while skiing (camera, snow spray, ghost).
- `src/mountain.js`, `src/range.js`: near terrain, scenery, sky and the distant mountains.
- `src/rider.js`: the skier model and its animation.
- `src/overview.js`: the rotatable 3D terrain map.
- `src/sound.js`: synthesized audio.
- `src/shell.html`, `src/style.css`: page markup and styling.
