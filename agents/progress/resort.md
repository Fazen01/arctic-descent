# Riksgränsen and Katterjåkk scenery

This branch builds on `claude/combined` at `a2a8960`. The usual `npm run build` generates the standalone game. The built file and reference media are local.

## What changed

- The course no longer puts seven cabins and a lodge at its finish. The arch, fencing, flags and crowd belong to races and time trials. Free Ski uses the existing finish logic without that scenery.
- `src/resort.js` supplies the building outlines for both scenery paths. `src/scenery.js` draws them on the open mountain. `src/mountain.js` draws them alongside a race. A wall is registered for collisions only when its building is drawn. `src/feel.js` measures distance to the nearest point on its outline.
- The model includes 60 of 80 mapped structures. Seventeen would intrude into the game’s groomed corridors. Two roofs belong to the railway and one feature is tagged as ruins. There is a further clearance check for the width of the current race. Roof pitch, wall colours, storey counts where untagged, chimneys, window styles and lighting are illustrative.
- `src/railway.js` follows Malmbanan, including the snow galleries. `src/valley.js` draws the buildings, railway, E10 and land-cover-based birch stands at a distance. The fine and distant terrain height data are unchanged. The snow shader fades the ridges where lane coordinates stretch at junctions.
- Lift cables and carriers share the riding geometry. Rocks are kept clear of transport corridors. Free Ski uses the simulated riders only. Setting off on skis after parking on the finish line no longer ends the new run until the rider has left that area and returned.
- Press **H** or use **Settings → Scenic view** to hide the dashboard and hints. The countdown and touch controls stay available.

## Data

[assets/resort.json](../../assets/resort.json) is derived from the same existing local [OpenStreetMap](https://www.openstreetmap.org/copyright) extract used to make `assets/geometry.json`. © OpenStreetMap contributors, made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The 80 outlines match the existing 80 building centres in order. Coordinates use local east and north in metres relative to `geometry.json`’s centre, rounded to 0.01 m. That is storage precision. Two adjacent mapped railway ways continue the alignment at the ends. Gallery IDs come from the tunnel tags. No reference photos or video frames are textures in the game.

## Checks

`node --test tests/resort.test.js` checks the mapped footprints, piste and transport clearance, roof coverage, snow galleries, collision geometry and finish re-entry. For a visual check, try Skimastern in Free Ski with low sun, then Smygarn toward Katterjåkk. The hotel wings and the gallery are visible from Skimastern. The tourist station is across the tracks at Katterjåkk.
