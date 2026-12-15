# Riksgränsen · Arctic Descent

On this development branch, run `npm ci` once and `npm run build` to refresh [index.html](index.html). Open the resulting file directly in a WebGL 2 browser such as Chrome or Edge. It contains the terrain, fonts, sound synthesis, map and illustrations. Playing the built file requires no account, server or installation.

![Carving down Blåbärsbacken, captured in Chrome](preview.jpg)

## First run

Choose **Start run** for the gentle descent to Katterjåkk. Make small early turns between matching flags. Tuck on straights, ease off on bends and steer toward the next gate as you clear the current one. A missed gate adds two seconds. There are no built jumps: air comes only from the real shape of the mountain. The finish is marked **MÅL**.

Choose **Explore** to start at Nordalsfjäll, select another point on the terrain, or ride any of the six lifts. The blue arrow marks your position and the red pin marks your next start. **Full area** includes the back of Nordalsfjäll. Cross between pistes without ending the run. The compass points to the nearest lower station. When the ride prompt appears, use **Enter** or tap the prompt. Where two lifts are close, choose one. Use **Space** to skip the ride and **Ski from here** to continue at the top.

In **Trail map**, select **Katterjåkk** or **Riksgränsen** beside a mountain icon for a full descent. **Free ski** has no gates and ends at the finish, at a lift stop or at the edge of the terrain. Press **T** and choose **Explore from here** to keep skiing past finishes. Use the 3D terrain button to rotate the model, scroll or pinch to zoom, and double-click to reset the view.

**Off-piste** opens the ordinary freeride lines, including Nordalsfjäll. Avalanches occur only when you explicitly choose **Avalanche Escape** and start a challenge.

Use **Settings** to choose clear sky, low sun, snowfall or aurora, change units and camera, toggle audio or hide the personal best ghost. Performance mode reduces resolution and removes dynamic shadows. Auto adjusts quality on slower devices. The game saves each time trial record and replay in local browser storage when available. Moving the HTML file or changing browsers can give you a fresh score history.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Carve | Left / right arrows or A / D | Left stick or D-pad |
| Tuck | Up arrow or W | Right trigger |
| Brake | Down arrow or S | Left trigger |
| Jump | Space | A |
| Change view | C | Y |
| Pause or resume | Esc or P | Menu |
| Restart | R | Pause menu |
| Explore in Free ski | T | Pause → Explore |
| Board a nearby lift | Enter | Select |
| Skip the ride | Space | A |
| Scenic view | H | Settings |
| Sound or fullscreen | M or F | On-screen buttons |

Touch controls appear on devices with a coarse pointer. Landscape orientation gives a wider view of upcoming gates.

## Terrain and course measurements

Lengths are horizontal distances along the mapped lines rounded to metres. The drop is the difference between the two rounded endpoint heights, in metres above approximate sea level. The skier's own distance varies with turns, grade and jumps.

| Course | Length | Start | Finish | Drop | Gates |
| --- | ---: | ---: | ---: | ---: | ---: |
| 14 · Smygarn | 1,120 m | 656 m | 517 m | 139 m | 13 |
| 7 · Blåbärsbacken | 1,253 m | 898 m | 659 m | 239 m | 17 |
| 15 · Apelsinklyftan | 1,554 m | 666 m | 524 m | 142 m | 20 |
| 3 + 4 · Gränsleden 1 + 2 | 1,162 m | 899 m | 592 m | 307 m | 17 |
| 9 · Vargtassen | 1,096 m | 898 m | 630 m | 268 m | 16 |
| 1 · Skimastern | 248 m | 592 m | 524 m | 68 m | 5 |
| Katterjåkk · Blåbärsbacken → Smygarn | 2,401 m | 898 m | 517 m | 381 m | 30 |
| Riksgränsen · Gränsleden → Skimastern | 1,410 m | 899 m | 524 m | 375 m | 22 |

The starting points are at mapped runs near the upper lift terminals. The summit height printed on the supplied panorama is a separate point. For Katterjåkk the game bridges a gap of about 28 m between the two mapped lines. The Riksgränsen lines meet at the same coordinate. Blåbärsbacken is an interpretation of connected unnamed blue segments using the supplied map. Gränsleden includes a summit approach. The game uses the names and numbering on that map.

### What follows the survey

- **Slope shapes and heights.** The source is the [Polar Geospatial Center ArcticDEM](https://www.pgc.umn.edu/data/arcticdem/) v4.1 surface mosaic, tile 30_62_1_1 at 2 m spacing near the pistes. The game stores the original polar grid samples rounded to 0.1 m and interpolates them at local coordinates. The grid spacing describes the distance between samples. Absolute height accuracy depends on the underlying surface observations, including snow and structures.
- **Height reference.** Horizontal coordinates use local metre offsets from approximately 68.42° N, 18.13° E in SWEREF 99 TM (EPSG 3006). The conversion treats WGS84 and SWEREF 99 as approximately coincident. The [Lantmäteriet SWEN17_RH2000 geoid model](https://www.lantmateriet.se/sv/geodata/gps-geodesi-och-swepos/Transformationer/Geoidmodeller/) from [PROJ](https://cdn.proj.org/se_lantmateriet_SWEN17_RH2000.tif) converts ellipsoid heights to estimated RH 2000 elevations.
- **Surrounding mountains.** The outer mesh draws on 32 m ArcticDEM tiles 30_61 and 30_62 out to roughly 25 km. Sampling drops to 112 m beyond 5.12 km. The eastern ridge uses an additional window of tile 30_62_1_1 sampled at 4 m in [east.bin](assets/east.bin). It stores 769 × 1025 signed little-endian decimetre heights, starting 2048 m east and 4096 m south of the local origin. The eastern ridge and Nordalsfjäll use an 8 m background mesh with finer shading derived from the height grids. Performance mode simplifies the mesh.
- **Pistes and structures.** Selected OpenStreetMap ways give the routes, six lift lines, part of the E10 and rail alignment, and building locations. The racing surface smooths bends, the finish approach, small bumps and cross slopes. Physics uses the changing grade of the smoothed profile. The 3D map uses natural vertical proportions.
- **Scenery.** ESA WorldCover guides tree and shrub patches, lake ice and exposed ground. Seventeen complete OpenStreetMap woodland outlines supplement sparse tree cover. OpenStreetMap way 971349353 supplies a cliff edge. Most individual rocks are inferred from the steepness and curvature of the terrain. Birch positions, snow cover and rock details are illustrative. No individual tree or boulder survey is included. Use the resort's current maps and information for actual skiing.

## Sources and acknowledgements

- Porter, Claire, et al. (2023). [ArcticDEM, Version 4.1](https://doi.org/10.7910/DVN/3VDC4W), Harvard Dataverse, V1. Accessed 14–15 December 2026. DEMs provided by the Polar Geospatial Center under NSF-OPP awards 1043681, 1559691, 1542736, 1810976, and 2129685.
- [Snow 02](https://polyhaven.com/a/snow_02) normal map and [Rock 3](https://polyhaven.com/a/rock_3) surface colour and normal maps from Poly Haven, CC0. These provide material detail only.
- [Woodland and cliff outlines](assets/stands.json), [building and railway geometry](assets/resort.json) and [station access geometry](assets/access.json) are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Several woodland features credit Lantmäteriet Topografi 50 in their source tags.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted and transformed route, lift, building and transport geometry in [assets/geometry.json](assets/geometry.json), and the piste, lift and snowmobile trail lines in [assets/pistes-osm.json](assets/pistes-osm.json), are provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Zanaga, D., et al. (2022). [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game crops and resamples the classification raster to a local 9 m grid. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
- [Artwork and prompts](ART.md) covers the original illustrations and user-supplied piste map. [GeoPeaks](https://geopeaks.com/en/ski/riksgransen/#runs) served as a comparison for route lengths and drops. Its assets are not bundled. The standalone file embeds the Three.js and font licenses.

## Development

Use Node.js 24 and run these commands from the project directory. The last two checks use an installed Chrome browser.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
node tests/browser.mjs
node tests/explore.mjs
```

The build only needs the supplied assets and installed packages. The tests sample each course profile every two metres against its source and check race and free ski behavior. They check the game against the bundled elevation data. They cannot establish real-world survey accuracy. The Chrome test opens the same standalone file, checks for unexpected network requests, completes a race and verifies that the record and replay survive.

### Optional data refresh

The scripts under tools are only for developers rebuilding the geodata. They read public Cloud Optimized GeoTIFF windows and a small OpenStreetMap extract. The measured values above describe the included snapshot. Check for changed way IDs before using a new extract.

```powershell
node tools/fetch-height.mjs
curl.exe -fsSL --max-time 60 'https://api.openstreetmap.org/api/0.6/map.json?bbox=18.088,68.395,18.188,68.434' -o .check/local-map.json
node tools/export.mjs
node tools/export-valley.mjs
node tools/export-east.mjs
npm.cmd run build
npm.cmd test
```
