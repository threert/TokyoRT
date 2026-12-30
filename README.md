# TokyoRT

![Four street views of Shibuya, rendered in real time](docs/img/streets.jpg)

251 km² of Tokyo and 720,000 buildings from survey data, streamed as virtual geometry and drawn by three.js r188 with ThreeRT's hybrid ray tracing. Stand under the railway bridge at Shibuya, press `G`, and rise until the city is in sight. The blocks stream as you move.

**To see it, build it on your own machine**: four commands, [below](#building-it). Neither the survey data nor the baked city is in this repository.

## Where to explore

**Start in Shibuya. Press `M` or tap the area label to see the map.** Select **Inspect 5 × 5**, then a square to see how much of it you have installed. Press `1` to return to the crossing. You can cross every boundary.

![Street progress map. The gold streets from Shibuya to Harajuku are inside a green development grid. The rest of the survey is a city-scale rendering preview.](docs/img/street-progress.png)

- **Film area** covers the 1.64 km² from Shibuya to Harajuku used as the visual reference.
- **In development** covers the surrounding squares of a **5 × 5 grid** centered on Shibuya. The grid spans **26.21 km²**, including the film area. This is where we are working on shop entrances, weathering and the placement of street furniture. The native build can prepare all 25 squares. Individual streets still need visual review.
- **City preview** lets you explore the rest of the 251 km² survey. This area tests geometry streaming and rendering across the city. Expect less detail at street level.

The website ships a fixed set of detailed streets. The [native street build](docs/streets.md) supports a **100 GB installation** and can generate street models on the local CPU across the survey. The map can show the permanent blocks in white. On a first visit elsewhere, buildings can stay at block detail while meshes and ray proxies load. A loaded street keeps its development label.

## How it is made

What a survey knows comes in as data: the shape of a building, the way of a street, the name of a station. What it does not know is worked out by rules that hold for all of the city: windows, joints, stains, signs, kerbs, cracks in the road, car parks, trees in raised beds. There is no code for one place.

| Step | Program | What comes out |
|---|---|---|
| Textures, pictures | `bake/textures.ts`, `bake/signs.ts` | scanned relief at true scale; posters, goods, notices |
| Parts | `bake/kit.ts` | 342 sculpted parts (windows, pipes, cars, road signs, trees, grass …), each a virtual mesh |
| From afar | `bake/afar.ts` | blocks of 128 m, quarters of 512 m and districts of 2 km, over all 251 km². A wall is a few numbers (`bake/wall-code.ts`): its storeys and bays, the kind of windows, what is on the ground floor. The shader (`src/facade.ts`) draws windows, balconies and lit rooms from them. The districts have a file of their own, `whole.bin`: every visit reads its beginning |
| Life | `bake/net.ts`, `bake/flow.ts`, `bake/screens.ts` | lanes, crossings and pavements; traffic and lamps seen from the air; screens |
| Cells | `bake/city.ts` | cells of 64 m: walls, ground, rooms, where the parts stand, what rays meet. The middle 50 km² have 12,607 of them; the city of the film and of the website has 400, 1.6 km² from Shibuya to Harajuku |
| Index | `bake/world.ts` | what there is, at any time: a bake can go on while the city is used |

The generators are in `bake/city/`:

| | |
|---|---|
| `building.ts`, `facade.ts`, `foot.ts`, `roof.ts` | the grammar of a building: podium, ribbons, curtain walls, balconies, shops, what gathers at the foot of a wall |
| `ground.ts`, `lanes.ts` | roads with worn paint, patches, cracks and tyre tracks; kerbs stone by stone; the sea wall |
| `furnish.ts`, `open.ts` | signs, rails, bollards, cabinets and kiosks along kerbs; squares, car parks and lawns |
| `railbridge.ts`, `highway.ts`, `rail.ts` | bridges with louvred sides, girders, lamps and abutments; elevated roads |
| `craft.ts` | age: streaks where water runs, dust where it lies, rust at the edges |

A cell close by is its own mesh and its parts, down to 4 mm. From some 70 m it is one merged mesh, then its block, its quarter, its district. One stands in for another only when it is as fine on the screen as what it replaces. Rays meet shells of the same things by the same rule, at most 13.5 million triangles at once.

## Building it

It takes [Node 24](https://nodejs.org) or newer, git and [Rust](https://rustup.rs), on Windows also [MSVC Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with "Desktop development with C++", on a Mac the Xcode Command Line Tools. Light, shadows and reflections are ray traced on a GPU that can do it: NVIDIA RTX, AMD RX 6000 and later, or a Mac with Apple silicon.

```sh
git clone https://github.com/threert/TokyoRT && cd TokyoRT
npm run setup     # the engine (a submodule), its packages, car models and fonts, the client for this machine
npm run data      # survey data of Shibuya and Harajuku, fetched and compiled
npm run bake      # that area from afar, and 16 cells in full detail at the railway bridge
npm run play
```

| On a MacBook Pro with M5 | Time | Fetched | Disk |
|---|---|---|---|
| `setup` | 5 min | the engine and its history, 0.2 GB of models | 1.8 GB |
| `data` | 4 min | 0.5 GB, compressed | 1.8 GB |
| `bake` | 9 min, 14 GB of memory | | 6 GB, and 2 GB of cache that a later bake uses again |

A Windows laptop with a Core Ultra 9 285H and an RTX 5070 takes 6, 4 and some 20 minutes. The first start there takes over half a minute, while the driver compiles the shaders; later ones take 9 seconds.

The memory goes with the threads: `THREADS=3 npm run bake` takes less of it and more time. A command that is stopped, or that fails for want of a network, goes on where it was when it is run again.

### More of the city

`npm run bake -- <area> <part>` adds to what is there. A part is a name, or cells of 64 m from the first to the last, `x0,z0,x1,z1`, counted from Shinjuku station to the east and the south.

| | Cells | Detailed | `city/` | |
|---|---|---|---|---|
| `npm run bake` | 16 | 0.07 km² | 6 GB | the bridge at Shibuya, where the program starts |
| `npm run bake -- shibuya street` | 400 | 1.6 km² | about 27 GB | Shibuya to Harajuku, as in the film |
| `npm run bake -- shibuya all` | 3,186 | 13 km² | about 180 GB | all of the 12 squares |

5 GB of it is there whatever is baked: the area from afar, the shared parts, the signs. A cell adds 50 to 60 MB and 4 s on the M5: half an hour for `street`, some four hours for `all`.

`npm run data -- centre` fetches the middle 50 km² instead: 1.2 GB of survey data that take 10 GB on disk, and 32 GB of memory to compile them. It goes into a city of its own: `npm run bake -- centre street --city=city-centre`, then `npm run play -- city-centre`. `bake/source/ring.ts` compiles the surrounding squares. The static build uses distant models there. The native street build uses those inputs for street detail across the 251 km² survey. `tools/areas.ts` has the areas and parts; add your own there.

### Citywide street generation

After setup, these commands build the survey and start with **5 × 5 squares** around Shibuya. Use `--core=1` for a smaller iteration. The planner includes larger footprints for comparison.

```sh
npm run data -- tokyo
npm run streets -- build --threads=4
npm run streets -- warm --core=5 --compression=fast --threads=4
npm run streets -- preload --threads=4
npm run streets -- verify --quality --map=out/coverage.png --grid=out/streets.html
npm run play -- city-live
```

Use `npm run review:streets -- city-live` for fixed street views in Shibuya and Aoyama. Add `--zones=focus` to sample one entrance in each of the 25 squares. The [facade review](docs/streets.md#what-a-pedestrian-sees) measures features from 10 cm to 1 m, including low-contrast patches on bright walls.

Run `npm run streets -- explain --cells=-1_52` to [trace shop and street objects](docs/streets.md#trace-a-placed-object) to the generation rules for that cell.

Open `out/streets.html` to draw another footprint, see the estimated size with its border and copy the command. `warm --zones=E5,E4` selects two neighboring squares. The budget includes streets installed by previous runs. A larger selection can stop at the limit before every square is complete.

You can start the player after `build`. `warm` installs the streets that stay on disk. `preload` fills the replaceable cache, beginning with 12 more starting points. Stop the player before running either command. On a first visit beyond the installed detail, you may see simpler buildings while the new meshes and their ray geometry load. The static website retains its own fixed coverage.

The **100 GB** budget applies to `city-live/`, including shared assets, survey inputs and a bounded disk cache. The raw survey and the intermediate bake need extra space during the build. [Street detail across Tokyo](docs/streets.md) covers smaller budgets, routes, resume, verification and testing a walk with hardware ray queries.

### What differs from the film

- **DLSS.** The film was recorded on a laptop with an RTX 5070, at 720p, by a client that was built with NVIDIA's SDK. Without it the engine's own upscaler and denoiser do the work, and the picture is softer. How to build with DLSS: [`engine/webgpu/HYBRID.md`](https://github.com/meshy-dev/ThreeRT/blob/main/webgpu/HYBRID.md), then `npm run play -- city --with-dlss`.
- **People.** Their model is not in this repository, so the streets have cars and nobody on foot. `npm run bake -- shibuya bridge --with=walker.glb` adds whoever you like: one skinned glTF binary with one mesh, one picture and an animation called walk, that faces +z and has bones called `Head`, `neck`, `Spine01`, `Spine02`, `LeftHand`, `RightHand` and `RightForeArm`.
- **The Tesla.** It may not be passed on for commercial use, so it is not here either. With the file in `models/model-y.glb` ([Sources](#sources)) the next city is baked with it.
- **The horizon.** From high up the city of the film goes on for 251 km². This one ends where its area does.

### Step by step

`tools/data.ts` and `tools/bake.ts` only call these programs, one after the other, and each can be run by itself: what it does and takes stands in its first lines.

| | |
|---|---|
| `bake/source/` | `scans.ts` relief scans, `catalog.ts` and `fetch.ts` PLATEAU, `land.ts` heights and the land to the horizon, `extract.ts` OpenStreetMap, `coast.ts` the sea, `facts.ts` stations and buildings by name |
| `engine/tools/city/pipeline/compile.mjs` | all of that to tiles of 256 m |
| `bake/` | the steps of the table above, in its order |

`sharp`, `three` and the other packages the engine has too are links to the engine's: run `node tools/link.ts` after an `npm install`.

## Judging it

`tools/views.json` and `tools/scout.json` list views: the one of the reference picture, and others all over the city. A change counts when all of them get better.

```sh
tools/dev.sh guard ginza                 # bakes the cells round these views into dev/
BEFORE=s7 node tools/views.mjs s8        # pictures of every view, and one sheet of before and after
```

`tools/bench.mjs` is the quick look at a change: it bakes as a draft what a few cameras see, in a copy of `dev/`, and lays the pictures beside an earlier run.
`tools/eyes.json` has 24 places at eye height that were picked by chance.

```sh
CAMS=tools/eyes.json SET=eyes SIZE=1200x800 BEFORE=old node tools/bench.mjs new e006 e018
```

`npm test` checks the format of the tiles, and every area that is compiled in `data/city/tiles`. `node tools/street-audit.ts` measures the painted lines of the tiles against the Japanese standards for road markings.

## Running it

```sh
npm run play          # city/, or: npm run play -- <another directory>
```

| Keys | |
|---|---|
| Mouse, `W A S D` | look, walk; `Shift` runs, `Space` jumps |
| `G` | from the street up to all of Tokyo, from morning to dusk |
| `V` | a flight round the city |
| `F` | fly and walk; the wheel sets the speed, `E` and `Q` go up and down |
| `1` … `9`, `0` | places |
| `C` | ride behind a car, the next one with `Shift` |
| `T`, `N`, `[`, `]` | days that pass quickly, the hour |
| `R` | the weather |
| `H`, `K` | numbers, keys |

A gamepad works too.

## In a browser

The same program runs in a browser with WebGPU. `src/town.ts` asks what the device can do and gives up what it cannot:

| | ThreeRT | Browser |
|---|---|---|
| Files | read past the main thread, straight to the GPU where the system can | byte ranges, fetched and unpacked by three workers (`src/packed.ts`) |
| Light | rays for shadows, bounced light and reflections | three shadow maps that follow the eye (`src/shade.ts`), light of the sky, no reflections of the street |
| Pictures of the walls | full size | half the size |
| Cells in detail | up to 72 m | up to 50 m, with fewer cars and people |
| Resolution | DLSS or the engine's own upscaler | the engine's temporal filter; `src/pace.ts` lowers the resolution until 60 frames a second hold |
| Materials | from the pipeline cache | compiled aside; what is not ready is left out until it is (`src/compile.ts`) |

A visit begins with about 130 MB. What is needed after that comes as one moves.

```sh
node tools/web-pack.ts city web-city                                      # what is read whole: smaller pictures, Brotli
node tools/web-deflate.ts city web-city near far side afar whole index kit movers   # what is read in parts: packed to about 40 %
node tools/web-start.ts city web-city reads.json                          # what every visit reads first, in one stream
node tools/web.ts build                                                   # web/dist: landing page (web/site), program (web/play and src)
node tools/web.ts deploy && node tools/web.ts check                       # Cloudflare: web/worker.ts serves the city from a bucket
```

## The film

One flight, played live by the program and captured from its window: `node tools/route.mjs launch clip` prints the `VIEW` for it, from the points, the hours, the weather and the captions in `tools/route.json`. `film/shots.ts` has earlier shots, which `tools/film.sh` renders picture by picture. `node film/jumps.mjs clip.mp4` finds the frames where something in the picture jumps.

## Sources

- Buildings and terrain: [Project PLATEAU](https://www.mlit.go.jp/plateau/) (MLIT) and the Geospatial Information Authority of Japan (GSI), edited.
- Streets, railways, trees and names: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). The compiled tiles and baked cells are not in this repository. The website serves the baked cells; what in them comes from OpenStreetMap is under the ODbL too.
- Relief scans: [Poly Haven](https://polyhaven.com), CC0. Photographs and paintings in advertisements: CC0 (`bake/photos/README.md`). Fonts: SIL Open Font License, with their licences in the release archive.
- Cars, vans and the bus: models from Sketchfab under CC BY 4.0. Authors, titles, links and what was changed: `models/README.md`.
- People on the website: adapted from [Grab3D](https://grab3d.com/license/), CC0. They are not part of this repository, nor is the Tesla Model Y of the film: by [BloxBloger](https://sketchfab.com/3d-models/2026-tesla-model-y-performance-8a0bc252f9da4015a02a7bd99efd4847), CC BY-NC 4.0.
- The compiler of the tiles (`engine/tools/city`) comes from [jeantimex/tokyo](https://github.com/jeantimex/tokyo), MIT.

What the survey does not know is made up. Brands on boards are invented; some shops and buildings carry the names the map has for them, and nothing here is the work of, or endorsed by, their owners.

## The earlier version

Until December 2026 this repository had a path-traced Shinjuku and Shibuya with a far, a middle and a near level of detail. It is in the history, up to `9c08d12`.
