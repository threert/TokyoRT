# TokyoRT

Walk through Shibuya, then press `G` to rise above Tokyo. TokyoRT turns Japanese survey data and OpenStreetMap into a 3D city. [ThreeRT](https://github.com/meshy-dev/ThreeRT) streams and renders it in three.js as you move. You can change the time and weather as you fly.

[Walk in your browser](https://tokyo.threert.app/play/) · [Download ThreeRT](https://threert.dev/download/) · [Build and run](#building-it) · [How streaming works](#how-it-is-made) · [Explore a larger area](#more-of-the-city) · [Developer guide](docs/DEVELOPMENT.md)

![Flying over Tokyo at sunrise, with geometry counters and camera ground speed visible](docs/img/tokyo-dawn.jpg)

**15.3 km in 16.8 seconds, in one take.** The camera averaged 5,350 km/h over Tokyo Bay for the first five seconds. In Shibuya it covered 90 m in one second (324 km/h), staying less than 10 m above the street. As the sun set and rain moved in, the city lit up in real time.

| Geometry clusters | Glass towers | Rain in Shibuya |
| --- | --- | --- |
| ![A band of blue and orange reveals the geometry clusters beneath the city view](docs/img/geometry-clusters.jpg) | ![Glass towers and the railway seen on the descent into Shibuya](docs/img/shibuya-towers.jpg) | ![Illuminated shopfronts, umbrellas and reflections on wet pavement](docs/img/center-gai.jpg) |

The development build averaged **53.8 FPS on an RTX 5070 Laptop GPU** with DLSS from 960 × 540 to 1080p. We preloaded the flight path and kept the Shibuya street geometry resident. The [capture notes](docs/DEVELOPMENT.md#the-tokyo-flight) explain the counters and how this run differs from a local build.

## How it is made

The full survey covers **251 km² and about 720,000 buildings**. It supplies building shapes, roads, terrain and names. Shared rules generate details such as window frames, shopfronts, kerbs and road wear. The area you can explore at street level depends on which cells you build.

| Stage | What happens | Code |
| --- | --- | --- |
| Survey data | Compile buildings, elevation and street maps into 256 m tiles. | [Sources](bake/source/) · [Compiler setup](tools/data.ts) |
| City generation | Build distant districts and detailed street cells. Share meshes for windows, trees, vehicles and street furniture. | [Distant geometry](bake/afar.ts) · [Street generators](bake/city/) · [Parts](bake/kit.ts) |
| Spatial streaming | Index the city and select the areas around the camera. | [World index](bake/world.ts) · [CityStream](src/stream.ts) |
| Rendering | Stream geometry into GPU memory, cull hidden clusters and update lighting as the world changes. | [Town](src/town.ts) · [ThreeRT virtual geometry](https://github.com/meshy-dev/ThreeRT/tree/main/packages/three/src/virtual) |

### From a district to a shopfront

A **2,048 m district** splits into **512 m quarters**, then **128 m blocks**. Where street detail is available, four **64 m cells** can replace a block. At a distance, a [facade shader](src/facade.ts) draws windows and lit rooms from a compact wall description. Up close, the renderer can draw the individual parts.

ThreeRT's [VirtualStore](https://github.com/meshy-dev/ThreeRT/blob/main/packages/three/src/virtual/stream.ts) looks ahead along the camera's motion and estimates how much difference finer geometry would make on screen. If the camera arrives first, TokyoRT keeps the coarser mesh visible while the finer one loads. The [VirtualGeometryPipeline](https://github.com/meshy-dev/ThreeRT/blob/main/packages/three/src/virtual/pipeline.ts) selects and draws visible clusters on the GPU.

At street level, [TokyoRT reserves detail for vehicle bodies and wheels](src/street-budget.ts) before drawing them. Drivers [check parking spaces and pedestrian clearance](src/clearance.ts) as they move. A small geometry pool opens fewer blocks at once. As you rise, visible groups of trees get more detail if their projected error would turn several branches into a single triangle. Hidden groups keep their usual priority.

The [Web preview](https://tokyo.threert.app/play/bridge/) keeps one complete walk in memory. Nearby buildings have solid facades, with a survey drawing beyond the skyline. The [exporter](tools/web-foliage.ts) gives each compatible folded leaf a patch of [procedural foliage](src/preview/sprig.ts). The browser draws the gaps and shading on the existing geometry, without downloading another texture or exchanging models as you walk.

The native renderer also keeps simplified geometry for rays to hit, including surfaces outside the camera view. The build step prepares the city geometry. The [clock and weather](src/clock.ts) drive the lighting at runtime.

## Building it

Start with the railway bridge in Shibuya. The default build generates **16 detailed cells** and a wider view of the surrounding area. The repository contains the generators. The commands below fetch the data and build the city locally.

Install Git, [Node.js 24+](https://nodejs.org/) and [Rust](https://rustup.rs/). On Windows, install [MSVC Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with **Desktop development with C++**. On macOS, install the Xcode Command Line Tools.

```sh
git clone https://github.com/threert/TokyoRT.git
cd TokyoRT
npm run setup
npm run data
npm run bake
npm run play
```

The first build took about 18 minutes on an M5 MacBook Pro and 30 minutes on a Core Ultra 9 laptop with an RTX 5070. See [disk usage, memory and setup options](docs/DEVELOPMENT.md#build-requirements) before building a larger area.

### More of the city

Choose how many detailed cells to build. The bake reuses existing work. Disk estimates cover the `city/` directory.

| Area | Command | Cells | Disk |
| --- | --- | ---: | ---: |
| Shibuya railway bridge | `npm run bake` | 16 | 6 GB |
| Shibuya to Harajuku | `npm run bake -- shibuya street` | 400 | 27 GB |
| Full Shibuya survey area | `npm run bake -- shibuya all` | 3,186 | 180 GB |

For the 50 km² central survey or custom cell ranges, see [building other areas](docs/DEVELOPMENT.md#building-other-areas).

## Running it

Start with `npm run play`. Try `G` for the climb, then `F` to explore and `R` to change the weather.

| Action | Controls |
| --- | --- |
| Look and walk | Mouse and `W A S D` · `Shift` to run · `Space` to jump |
| Switch between walking and flying | `F` · wheel to change speed · `E` and `Q` to climb and descend |
| Rise from the street or take a tour | `G` or `V` |
| Jump to a location or follow a car | `1`–`9`, `0` · `C` to follow · `Shift+C` for another car |
| Change the light and weather | `T` to run the clock · `N` for the next preset · `[` and `]` to adjust the hour · `R` for weather |
| Show statistics or help | `H` or `K` |

Gamepads also work.

### Browser preview

[Open the Shibuya walk](https://tokyo.threert.app/play/). Choose a street, then wait for the walk to finish loading. Limited connections can start with a panorama. For citywide flight, choose **Open in ThreeRT** or add `https://github.com/threert/TokyoRT` to the [native client](https://threert.dev/download/). Use ThreeRT 0.6.12 or later to open a specific street. The first load can take a few minutes. The client streams the rest as you travel. The detailed walking area covers 1.6 km² between Shibuya and Harajuku. Flight covers 251 km² of central Tokyo.

On supported clients, TokyoRT keeps up to 1.5 GiB of startup data for your next visit. **Places & keys** shows how much it kept. Choose **Clear & turn off** to free that space. The city still needs a connection.

For a smaller offline district, [open Shibuya in Places](https://places.threert.app/p/threert/tokyo/crossing/) and choose **Open district in Places**. After the first download and local preparation, that district stays on the device.

The browser opens one street at a time. Walk, turn, change the weather and watch traffic with all the selected geometry already in GPU memory. Beyond the walking boundary, buildings visible down long streets keep their facades and lit windows. The rest of the skyline uses outlines. Open ThreeRT for continuous travel, flight and supported ray tracing.

After setup and data preparation, run `npm run preview:bake`, `npm run preview:build` and `npm run preview`. The [browser guide](docs/DEVELOPMENT.md#browser-build) covers the four street links, small exports, camera captures and local checks.

### Share a district in Places

[place.json](place.json) describes two Shibuya walks, a wider flight area, evening lights and a ring course. It belongs to the optional [Places](https://github.com/threert/Places) collection. TokyoRT keeps its own city renderer and can run independently.

After setup and data preparation, use a native bake covering the crossing and bridge. The exporter needs 20 detailed cells, the self-contained `city/kit.bin` and the source survey tiles. The standard 16-cell bridge alone misses part of the crossing. The bake rounds the selection out to whole blocks.

```sh
npm run bake -- shibuya -2,50,2,53
node tools/export-place.mjs /path/to/Places
```

Supply `out/place/` to the collection publisher for validation. The export uses the Places author kit. The location is an approximate map anchor, with local Y in metres relative to the scene datum. The zero elevation is a local reference. The player uses the exported ground for walking.

## Sources and license

TokyoRT is [MIT licensed](LICENSE). Buildings and terrain come from [Project PLATEAU](https://www.mlit.go.jp/plateau/) (MLIT) and [GSI Japan](https://maps.gsi.go.jp/). Streets, railways, trees and names are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the ODbL.

See [data and asset credits](docs/DEVELOPMENT.md#data-and-asset-credits) for the vehicle models, people, textures, fonts and other third-party materials.
