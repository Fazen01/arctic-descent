# Riksgränsen · Arctic Descent

On this development branch, run `npm ci` once and `npm run build` to refresh [index.html](index.html). Open the resulting file directly in a WebGL 2 browser such as Chrome or Edge. It contains the terrain, fonts, sound synthesis, map and illustrations. Playing the built file requires no account, server or installation.

![Carving down Blåbärsbacken, captured in Chrome](preview.jpg)

## First run

The first run starts on **Smygarn** with **Realistic** physics. Choose **Equipment → Physics → Fun** for faster acceleration on gentle slopes and longer jumps. Your browser remembers subsequent choices.

Realistic free skiing uses the uphill or downhill component of gravity, resistance from the snow, edge and braking losses, and air drag proportional to speed squared. The tuning assumes 52 kg including equipment, air density of 1.2 kg/m³ and effective drag areas of 0.39 m² upright and 0.21 m² tucked. These are gameplay estimates. The model also allows a low-speed push on flat snow.

Choose **Start run** for continuous free skiing. Follow the piste or pick your own line. Crossing a finish keeps you on the mountain. **Race** against computer skiers and **Avalanche Escape** are optional challenges with their own results. Ordinary descents including Nordalsfjäll have no avalanches.

**Equipment** (E at the main menu) lets you compare the skier and snowboarder. Drag the rider or use the arrow keys to turn, and choose **Zoom in** for a closer look. The same model appears on the mountain. In free skiing, missed landings use an articulated body with ground contacts for the skis, poles and snowboard. You get back up automatically.

Hold **W** or **↑** on flat snow to push off with the poles and skate. Release to glide, or keep holding to tuck as you gain speed. Each ski leaves a mark along its contact with the snow. Surface lifts have a packed uphill lane with grooves from earlier riders.

Release the turn control to unload the edges before linking the next carve. Braking on a snowboard turns the board across the slope. On the snowmobile the trigger pressure controls throttle and braking, and holding the brake firmly at a standstill engages reverse. A hard turn under braking lets the track slide outwards.

**Ride a lift** by following the compass to a bottom station and gliding towards the lower wheel from either side below 15 km/h. You can also stop next to the pickup. Slow down with S or the down arrow. You line up on the uphill side and push off as the next carrier rounds the wheel. Hold W to fast-forward, or use Space to skip the ride. At the top you glide clear and can ski to the next lift or head downhill anywhere.

The game uses a single-rider button on Nordalsliften beside Blåbärsbacken and a double T-bar on Vinkelliften. The map data identifies Nordalsliften as a surface lift. The button shape is an interpretation. Other skiers and snowboarders share your pickup motion and have their own jackets, helmet colours and heights.

Leave Katterjåkkliften to the left towards Smygarn. At the bottom, look across from the lift toward the station. The stationary electric train, platform furniture and overhead wires are modeled from winter references along the mapped railway. The train is scenery and follows no timetable.

**Explore** opens the travel map. The blue arrow marks your position and the red pin marks your next start. Select a spot on open terrain, a summit or a numbered lift to move there. **Full area** includes the back of Nordalsfjäll. Close the map to continue riding. The separate **Trail map** offers named runs and a rotatable 3D terrain view.

In **Free ski**, tap Jump for a hop or hold it for more height. Start a flip early. In Realistic hold Jump while pressing W or S. Use Q or E for a side flip. Release the direction and tap again to chain rotations if you have enough air. An upright drop compresses the legs and can cost speed. A late flip or unfinished spin can put you down.

Enable **Rocket boost** in Equipment for skis, a board or the steering sled. Hold Shift or B to fire. Let go after emptying the tank and wait for the gauge to show Ready. The snowmobile has its own engine. Its track spins faster under power on loose snow and slows under braking.

Use **Settings** to choose clear sky, low sun, snowfall or aurora, change units and camera or toggle audio. Performance mode reduces resolution and removes dynamic shadows. Auto adjusts quality on slower devices.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Carve | Left / right arrows or A / D | Left stick or D-pad |
| Tuck | Up arrow or W | Right trigger |
| Brake | Down arrow or S | Left trigger |
| Jump | Space | A |
| Change view | C | Y |
| Pause or resume | Esc or P | Menu |
| Restart | R | Pause menu |
| Travel map | T | Select |
| Front flip / backflip | W / S in the air | Right stick up / down |
| Side flip | Q / E | LB / RB |
| Grab | Hold G | Hold LB + RB |
| Spin | X | X |
| Fast-forward lift | Hold W | Hold RT |
| Skip the ride | Space | A |
| Scenic view | H | Settings |
| Sound or fullscreen | M or F | On-screen buttons |

On a phone, drag the right thumb pad sideways to turn, up to tuck or accelerate, and down to brake. Diagonal drags combine both actions. Swipe vertically from Jump to flip or sideways to roll. Grab and Spin appear in the air. On a snowboard, Switch takes the place of Spin on the ground. Tap Rocket for a short burst while you return your thumb to the pad. Braking cancels the burst.

On a lift, tap **Fast** once to fast-forward. Tap again to return to normal speed. Each ride starts at normal speed. **Skip** takes you straight to the top.

The map and speed are on the left. **Settings → Controls** cycles between right hand, left hand and separate buttons. The fullscreen icon opens fullscreen where supported. On iPhone, open the hosted game in Safari, use **Share → Add to Home Screen**, enable **Open as Web App** if offered and launch from the new icon.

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
- **Surrounding mountains.** The outer mesh draws on 32 m ArcticDEM tiles 30_61 and 30_62 out to roughly 25 km. Sampling drops to 112 m beyond 5.12 km. The eastern ridge uses an additional window of tile 30_62_1_1 sampled at 4 m in [east.bin](assets/east.bin). It stores 769 × 1025 signed little-endian decimetre heights, starting 2048 m east and 4096 m south of the local origin. The eastern ridge, Nordalsfjäll and the basin south of Klunken use an 8 m background mesh. Shading follows local gradients and changes in slope at the original 2 m or 4 m spacing and across 8 m and 24 m spans. Rock exposure is estimated from this relief. Performance mode simplifies the mesh.
- **Pistes and structures.** Selected OpenStreetMap ways give the routes, six lift lines, part of the E10 and rail alignment, and building locations. The racing surface smooths bends, the finish approach, small bumps and cross slopes. Physics uses the changing grade of the smoothed profile. The 3D map uses natural vertical proportions.
- **Scenery.** ESA WorldCover guides tree and shrub patches, lake ice and exposed ground. Seventeen complete OpenStreetMap woodland outlines supplement sparse tree cover. OpenStreetMap way 971349353 supplies a cliff edge. For smaller outcrops the game samples the terrain 3, 6 and 16 metres from each site. It favours convex shoulders, estimates shelter under an assumed west-northwest wind and groups stones along the contour. The snow shader adds scoured crust and short drifts behind the rocks. Individual rocks, birches, signs and snow cover are estimates. Use the resort's current maps and information for actual skiing.

- **Light and snow.** The game estimates how much sky is visible in eight directions from the elevation grid. Sheltered gullies get less light from the sky. A simulated cloud layer casts shade along the sun's direction. Old ski and board marks, wind ridges, and loose grains affect how the surface catches light. They leave the measured slope and the collision surface unchanged.

## Sources and acknowledgements

- Porter, Claire, et al. (2023). [ArcticDEM, Version 4.1](https://doi.org/10.7910/DVN/3VDC4W), Harvard Dataverse, V1. Accessed 14–15 December 2026. DEMs provided by the Polar Geospatial Center under NSF-OPP awards 1043681, 1559691, 1542736, 1810976, and 2129685.
- [Snow 02](https://polyhaven.com/a/snow_02) normal map and [Rock 3](https://polyhaven.com/a/rock_3) surface colour and normal maps from Poly Haven, CC0. These provide material detail only.
- [Woodland and cliff outlines](assets/stands.json), [building and railway geometry](assets/resort.json) and [station access geometry](assets/access.json) are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Several woodland features credit Lantmäteriet Topografi 50 in their source tags.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted and transformed route, lift, building and transport geometry in [assets/geometry.json](assets/geometry.json), and the piste, lift and snowmobile trail lines in [assets/pistes-osm.json](assets/pistes-osm.json), are provided under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Zanaga, D., et al. (2022). [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The game crops and resamples the classification raster to a local 9 m grid. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
- [Artwork and prompts](ART.md) covers the original illustrations and user-supplied piste map. [GeoPeaks](https://geopeaks.com/en/ski/riksgransen/#runs) served as a comparison for route lengths and drops. Its assets are not bundled. The standalone file embeds the Three.js and font licenses.

## Development

Use Node.js 24 and run these commands from the project directory. The last three checks use an installed Chrome browser.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
node tests/browser.mjs
node tests/explore.mjs
node tests/phone.mjs
```

The build only needs the supplied assets and installed packages. The tests sample each course profile every two metres against its source and check race and free ski behavior. They check the game against the bundled elevation data. They cannot establish real-world survey accuracy. The Chrome tests open the standalone file, check for unexpected network requests and exercise tricks, uninterrupted skiing, map travel, chairlifts, surface lifts, vehicles and optional challenges.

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
