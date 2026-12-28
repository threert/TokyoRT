# TokyoRT

![Four street views of Shibuya, rendered in real time](docs/img/streets.jpg)

251 km² of Tokyo and 720,000 buildings from survey data, streamed as virtual geometry and drawn by three.js r188 with ThreeRT's hybrid ray tracing. Stand under the railway bridge at Shibuya, press `G`, and rise until the whole city is in sight: no loading screens, and no levels of detail that switch.

**To see it, build it on your own machine**: neither the survey data nor the baked city is in this repository. [Set up](#setting-up) the engine, fetch the [survey data](#survey-data), [bake](#baking) as much of the city as you want, and [run it](#running-it).

## How it is made

What a survey knows comes in as data: the shape of a building, the way of a street, the name of a station. What it does not know is worked out by rules that hold for all of the city: windows, joints, stains, signs, kerbs, cracks in the road, car parks, trees in raised beds. There is no code for one place.

| Step | Program | What comes out |
|---|---|---|
| Textures, pictures | `bake/textures.ts`, `bake/signs.ts` | scanned relief at true scale; posters, goods, notices |
| Parts | `bake/kit.ts` | 206 sculpted parts (windows, pipes, cars, road signs, trees, grass …), each a virtual mesh |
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

## Setting up

```sh
git clone https://github.com/threert/TokyoRT && cd TokyoRT
npm run setup        # the engine (submodule), its packages, car models and fonts, and the client for this machine
npm run typecheck
```

`sharp`, `three` and the other packages the engine has too are links to the engine's (`tools/link.sh`): run `sh tools/link.sh` after an `npm install`.

### Survey data

None of it is in this repository. It goes to `data/` (about 10 GB for the middle 50 km²). `data/centre` is the raw data of the middle.

```sh
node bake/source/catalog.ts data/cat 38 43 55 62                                       # what PLATEAU has of each square
node bake/source/land.ts data/centre elevation 35.645 139.683 35.705 139.792           # heights, GSI
node bake/source/fetch.ts data/centre data/cat 38 43 55 62 bldg,tran,brid,frn,veg      # buildings, roads and bridges, PLATEAU
mkdir -p data/pbf data/city/raw && curl -o data/pbf/tokyo.osm.pbf https://download.bbbike.org/osm/bbbike/Tokyo/Tokyo.osm.pbf
node bake/source/extract.ts data/pbf/tokyo.osm.pbf data/centre 35.65 139.6875 35.7 139.7875
ln -s ../../centre data/city/raw/centre
CITY_ROOT=$PWD/data/city node --max-old-space-size=22000 engine/tools/city/pipeline/compile.mjs --area=centre
```

`bake/source/ring.ts` compiles the squares around the middle, which are only seen from afar.

### Baking

```sh
T=data/city/tiles/centre
node bake/textures.ts /path/to/polyhaven/tex city && node bake/signs.ts city && node --max-old-space-size=8000 bake/kit.ts city
node bake/movers.ts city walker.glb                       # traffic, and people from any rigged walker; model-y.glb and sedan.glb are optional
node bake/afar.ts $T city 1 && node bake/net.ts $T city && node bake/flow.ts $T city 1 && node bake/screens.ts $T city 1
ONLY="0,50,3,53" node bake/city.ts $T city                # 16 cells: half a minute. Boxes start even and end odd.
THREADS=12 node bake/city.ts $T city                      # every cell: some hours, about 375 GB
node bake/world.ts $T city
```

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
npm run play          # city/, or: npm run play -- street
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
