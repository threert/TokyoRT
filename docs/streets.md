# Street detail across Tokyo

The native street build uses one set of modeling rules for the **251 km² survey**. The geographic scope is the rectangle covered by TokyoRT, including water and rail land. Both the installed streets and the streets built during a walk use `bake/city/cell-worker.ts`. The data in a survey varies by neighborhood. Shop interiors, signs, weathering and other missing details come from rules. A generated storefront can differ from the one at that address.

The **100 GB limit** covers the street installation. The player reads the distant city and the shared parts from that installation, then reads or builds nearby cells. On a first visit to a street outside the installed set, the player can show the district or block model while the cells are being built. The native window displays the loading state. Fast travel can outrun generation. The website uses its own static bake.

For the optional single-cell Shibuya pilot see [Street lighting at walking height](walk-lighting.md).
For optional upper façades and window interiors see [Surveyed high-rises](towers.md).

## Build

Follow [the setup instructions](../README.md#building-it) first. The build needs Node 24, the pinned engine and its desktop host. The commands below use separate paths for the survey, build intermediates and installation.

```sh
npm run setup
npm run data -- tokyo
npm run streets -- build --area=tokyo --city=city-base --dir=city-live --gb=100 --reserve=6 --threads=4
npm run streets -- warm --dir=city-live --core=5 --compression=fast --threads=4
npm run streets -- preload --dir=city-live --threads=4
npm run streets -- verify --dir=city-live --quality --map=out/coverage.png --grid=out/streets.html
npm run play -- city-live
npm run play -- city-live --street=asakusa
```

The build command produces a playable city. `warm` installs streets that can open without a local bake. `preload` uses the remaining cache space. Stop and repeat a command to resume. One process owns an installation at a time. Close the player before running a packaging or verification command.

- **Compression**. The `--compression=fast` option uses the interactive encoder for an offline build. The default `compact` encoder spends more CPU time on storage. Both preserve the same decoded mesh pages, instances and ray shells. An existing cell retains its encoding on resume.
- **Build space** includes `data/`, the working files under `city-base/`, engine build products and `out/`. Keep space for the full raw mesh files during compression. These paths are outside the installed data budget.
- **Installation** includes `city-live/city/`, the distant geometry, compiled tiles, generator inputs, permanent cells and the evictable cache. Keep the files together. The recipe uses a shared raster and V8 archives. Run the generator with the same source revision as the build. The generator checks the modeling revision in `recipe.json` and `streets.json`. Set `STREET_THREADS=0` to view an older installation with compatible files. Generate new streets in a fresh installation after a rule change.
- **Verification** reads the entire geometry payload and checks the decoded bytes against the CRC for each frame. `report --details` counts stored bytes by layer using frame boundaries without decompressing the frames. `report` measures coverage from complete blocks.
- **Storage** uses decimal GB. The budget reserves 128 MiB for file allocation and metadata. `--reserve=6` keeps a further six billion bytes available to the runtime cache. An interrupted cell write cannot replace a finished cell. Warm-up checks the combined size of the four cells before storing a block.
- **Concurrency** sets the number of cell workers with `--threads`. Each worker needs memory for its own mesh builder in addition to the shared survey. Start with two on a machine with limited memory. `STREET_THREADS` selects the runtime worker count.
- **Inputs** can include a skinned pedestrian model via `--with=walker.glb` at build time. The default build uses the car models from setup. The [sources and attribution](../README.md#sources) apply to the generated data.

For a smaller build use `npm run data -- shibuya`, then `--area=shibuya --city=city-shibuya-base --dir=city-shibuya-live --gb=10 --reserve=2` with `build`. Keep the selected directory on subsequent commands. `centre` also works. Use a fresh pair of directories after changing areas, models or generator code. `install` handles an existing base built with `bake/net.ts --streets`, `bake/afar.ts --streets` and `bake/world.ts`.

## Shibuya and the city preview

The player's **M** key opens the same map as the [README](../README.md#where-to-explore). Tap the area label on a touch screen. The red dot locates the player. Choose **Inspect 5 × 5** and select a square to see its film overlap and the number of permanent blocks out of 64. Choose **Back to Tokyo** for the survey. Choose a destination on the map, or press **1** to return to Shibuya. A first visit to the outer survey explains the city-scale rendering test. The **City preview** label remains after that message fades.

The map answers three separate questions.

| What the player sees | What it measures |
|---|---|
| Film area, In development or City preview | Production scope at the camera position. The gold footprint follows the 400 reference cells. |
| White overlay in the native street build | Complete permanent 128 m blocks in this installation. Cached blocks can leave the disk and do not appear in this layer. |
| Permanent block, Cached at launch or On demand, followed by the loading state | Source of the current block at startup and readiness of the near neighborhood in memory. Static builds show whether street data exists at this location. |

The grid centers on the block boundary closest to Shibuya station. **E5** contains the crossing. Rows run north to south and columns run west to east. The current **5 × 5** area covers C3 through G7 and measures **26.21 km²**. The editor keeps the surrounding addresses for planning. Each square measures 1,024 m on a side. The core contains **1,600 blocks**. The 128 m border adds 164 blocks, for a total of **7,056 cells** including corners. The squares group the existing 128 m blocks without changing the 64 m meshes, ray geometry or the 2,048 m streaming districts.

```sh
npm run streets -- report --dir=city-live --grid=out/streets.html
npm run streets -- warm --dir=city-live --core=3
npm run streets -- warm --dir=city-live --zones=E4,E5
npm run streets -- preload --dir=city-live --zones=F5
```

The HTML file works offline. Select an odd square size from 1 to 9, or draw a set of squares. The planner includes one **128 m border** around the selection, counting overlaps once. The border protects the 72 m near radius for a camera at the edge. A full 5 × 5 selection covers 26.21 km² and needs 1,764 blocks with its border. The 9 × 9 alternative in the editor would cover 84.93 km² and need 5,476 blocks. The borders can extend into the city preview.

The planner uses measured prices for complete blocks and estimates for the others. It shows a fresh installation and the cost of retaining existing permanent blocks. Both include the base and cache allowance. `--core` grows in rings, so a partial build concentrates coverage around Shibuya. `--zones` follows the requested order. A small survey clips the requested blocks at the index boundary. Check the reported count and run `verify` after baking.

The [zone definitions](../src/zones.ts) govern the grid and the film outline. To update the README diagram from a full survey, run `npm run streets -- report --dir=city-live --diagram=docs/img/street-progress.png`. The map uses the road network in the installation.

## Choose the streets

```sh
npm run streets -- warm --dir=city-live --priority --threads=4
npm run streets -- warm --dir=city-live --seed=5 --threads=4
npm run streets -- warm --dir=city-live --route="13,3341;-190,3285;490,2290" --threads=4
npm run streets -- warm --dir=city-live --walk=竹下通り --threads=4
npm run streets -- warm --dir=city-live --threads=4
```

`--seed=5` sets a target of 5 GB of permanent cells, including previously installed ones. The installation budget always applies. `--route` selects a walk through a list of points in local metres from Shinjuku station, east and south positive. A single point requests its neighborhood. Multiple points use the road network. The next default warm-up retains those blocks. `--walk` follows the longest continuous pedestrian way with the supplied survey name. `--walk=turns` selects the 360 m benchmark. `--walk=loop` selects the central road route.

Without `--core`, `--zones` or a route, the default order starts with the camera locations, filmed Shibuya streets and a connected walk through the center. `--priority` stops there. The planner groups street segments that require the same surrounding blocks. It solves a sequence of minimum cuts to select groups by added metres per estimated MB. It trims the last group to fit and revises its cost estimates after each batch. The planner fits a cost in MB to completed blocks. It uses the distant mesh, ray shell, vegetation and street length alongside the perimeter, lower facade area and corner count of the buildings. The facade term covers the bottom 15 m of walls, with a 200 m perimeter limit per building. A corner contributes in proportion to the square root of building height. This gives a heuristic selection for the space available. The writer enforces the limit with file sizes.

`preload` starts with circles around the first **48 m** of a walk at each of the 12 additional locations in [street-stops.ts](../tools/street-stops.ts). The queue then covers the reference cameras and the named walks along 渋谷センター街 and 竹下通り. The player accepts `--street=asakusa`, `ikebukuro`, `sangenjaya`, `kiba`, `nakano`, `ueno`, `shinagawa`, `ariake`, `nakanosakaue`, `shimokitazawa`, `nakameguro` and `kinshicho`. These points affect the initial view and storage order. Modeling uses the same code at every coordinate. The cache can replace those streets on later walks.

For a first visit to a chosen street, prepare the route before opening the player.

```sh
npm run streets -- preload --dir=city-live --street=kinshicho
npm run streets -- preload --dir=city-live --walk=竹下通り
npm run streets -- preload --dir=city-live --route="13,3341;-190,3285;490,2290"
```

An explicit `preload` protects all blocks of the requested route and the permanent streets during the command. It can evict other cached blocks in order of last use. If the route exceeds the cache, the command reports the number of complete blocks and returns a failure status. A launch point requests the first 50 m of the benchmark along its initial heading. Without an explicit route, `preload` fills free space.

## Reading the map

`npm run streets -- report --dir=city-live --map=out/survey.png --overview` draws the full survey. Green blocks show permanent detail. Blue shows complete blocks that depend on the replaceable cache. The pale lines mark streets with **72 m of permanent detail** on every side. Orange follows the priority walk, including any gaps in the installation. The panel at right counts the covered length. Omit `--overview` for a closer view of the walk.

## What the numbers mean

| Field in `report` | Measurement |
|---|---|
| `installed` | Logical bytes of all files under the installation path at the time of the report |
| `allocated` | Filesystem blocks used by files and directories, in bytes. Null when unavailable |
| `accounted` | Fixed data with allocation headroom, permanent cells and current cache |
| `permanent` and `cache` | Installed cells kept across visits and evictable cells created during play |
| `survey.indexedKm` | Length within the world index before checking for installed cells |
| `survey.indexedInteriorKm` | Length whose entire 72 m neighborhood fits the index |
| `survey.outsideMetres` | Road or footway length beyond the last indexed block, measured in metres |
| `seeds.km2` | Number of complete permanent blocks × 128 m × 128 m |
| `seeds.km` | Ground-level road centerlines and surveyed footways within those blocks |
| `seeds.interiorKm` | Lower bound on street length with all blocks within **72 m** installed |
| `interiorKmPerInstalledGB` | Street length with complete 72 m surroundings, including cache, divided by all installed GB |
| `interiorKmPerSeedGB` | `seeds.interiorKm` divided by permanent cell GB |
| `seeds.connected.largestKm2` | Largest set of permanent blocks joined across shared edges |
| `seeds.inside72.largestKm2` | Largest connected area with 72 m of clearance to every uninstalled block |
| `seeds.inside128` | The same check with 128 m of clearance |
| `inventory.film` | Installed cells in the 400-cell film footprint. Check the count before comparing densities |
| `ready` | Same coverage measures after including complete cached blocks |
| `loop.longestKm` | Longest continuous stretch of the priority walk with the full 72 m neighborhood |
| `footpaths` | Whole route, covered length and longest segment of each named walk, with and without cache |
| `incompleteCells` | Files in partial blocks, excluded from coverage |

`verify` checks both file bytes and filesystem allocation against the budget where block counts are available. A link to a file in another directory counts toward the installation. `allocated` can differ across file systems.

This survey contains **4,876.018 km** of ground routes. The world index contains 4,875.953 km of them. Two boundary blocks beyond its east and south edges account for 65.147 m. Up to 4,874.018 km pass the 72 m neighborhood test on the index. This is a geometric limit. An installed neighborhood requires four generated cells per block.

The clearance measures count **4 m squares** whose entire area passes the distance check. Edge sharing joins squares into connected regions. They give a lower bound on the interior. Coverage measures installation state. A measured walk can encounter missing frames during upload, even on an installed street.

Lengths use the local ground plane. Each geometric segment appears once even when traffic travels in both directions. A segment crossing a block boundary contributes its clipped length to each side. The interior test divides a segment into pieces of up to eight metres and checks a disc at each midpoint with radius 72 m plus half the piece length. This covers both endpoints and all the points between them. Repeated travel in the priority walk counts as walking distance. The survey and installed street totals count each identical segment once.

### What a pedestrian sees

```sh
npm run streets -- report --dir=city-live --quality
```

The report separates the film streets, the rest of the current development area, the rest of the nine-square-wide planning map and the survey beyond it. `permanent72M` and `ready72M` sample the neighborhood across district boundaries. Each road piece belongs to the area containing its midpoint. Divide by `sampledM` to compare coverage.

`paired` counts blocks with **four complete cells** in this installation. For those locations `meshRatio` divides the triangle count of the four finest street meshes by that of the matching 128 m mesh. It excludes separate leaf meshes and reports placed parts as `instances`. `rayRatio` compares the near ray shells with the block shell. Each ratio uses sums over the same blocks. A region with zero pairs has no ratio. Counts measure stored representations. Camera distance, occlusion and the mesh budget determine what the player sees. A sample of popular streets can overrepresent busy shopfronts.

For a placement check, `reviewDoors` counts door models with an A-board facing the same way (cosine at least 0.996), 0.3–1.2 m in front, within 0.25 m of the centerline and 0.3 m of the same height. The test uses the world position of each placed part, including parts that cross cell boundaries. Check the opening, pavement and sight lines in the game before treating a candidate as an obstruction.

A street-facing lift or stair core reserves its ground-floor bay before the shop pass. `overlappingDoors` counts door models whose opening overlaps another by **at least 10 cm** at a depth difference up to 30 cm, height difference up to 35 cm and facing cosine at least 0.996. A pair contributes two doors. Width comes from the scaled kit mesh. The test flags a shop entrance that shares a bay with a lobby even when the paving is clear.

The broader test counts standing items between **22 cm and 1.5 m** in front of a door and within **35 cm** of its height. `pathDoors` counts doors with an item origin in the middle 90 cm. `sideDoors` counts doors with an origin between 45 cm and 2.5 m to either side. The same entrance can have both. `pathOrigins` groups item and door pairs by kit name. `pavementItems` includes deliveries, displays, parking and planting. Compare the counts and rates together. Deleting displays can reduce conflicts and leave the street empty. Neither test computes pedestrian accessibility.

The independent `approachDoors` check covers the first **90 × 100 cm outside the door**. It projects each standing item's kit bounds onto the ground, with the saved scale, rotation and offset from the placement point. It clips that rectangle to the approach strip and counts the door if any part reaches into the first metre. The 35 cm height test still applies. `approachOrigins` counts pairs by kit name. A display rack can extend 57 cm from its placement point. An item at the other side of an alley can compete for space with a doorway. Bounds also include leaves, handlebars, and empty space between grouped pots. Check these candidates against the scene.

The [placement pass](../bake/city/thresholds.ts) uses the width and depth of loose items, including a bicycle turned across a door. It tests the two sides of that door for level ground, conflicts and a clear way past. If neither side works it omits the item. The pass runs after the kerb correction and before the ground wear pass and the visual and ray meshes. It sees the doors in that build cell. The report also checks pairs across cells. The menu artwork must match the trade and a term on the sign. The model infers use from the building and the tenant. It has no record of past occupants.

The room planner tests the inside of each shop bay and leaves space for a tenant on the opposite frontage. A door needs at least **1.45 m of room depth**. The planner tests both ends of the bay. When the opening does not fit or the pavement falls away it uses a display window. A lift lobby cuts through both the stair tower and the wall behind it. A lobby without space for a visible interior gets a solid door.

Two checks look through the door. `insideDoors` counts doors with a floor fixture origin **5–105 cm inside**, within 45 cm of the centerline and 35 cm in height. `aisleDoors` tests a **90 × 100 cm** rectangle against the rotated footprint of each kit fixture within 40 cm in height. The origin of a shelf is its back board. The front edge can block an entrance when the origin is outside that rectangle. `floorFixtures` counts the checked models, including exterior uses of the same models. Compare door and fixture counts with both rates. The placement pass checks a single cell. Reports can find pairs across neighboring cells. Neither check models a complete walking path through a room.

**Judge facades in the rendered image.** Match lens, camera height, time, weather, renderer, internal resolution and output size. Wait for the street and ray shells to settle. Turn moving actors off for a capture pair. A shot in `src/still.ts` accepts `exposure: 0.5` for a one-stop reduction with the same meter. Change one setting per comparison.

The native review reads installed streets with generation and moving traffic off. It saves **1600 × 900** images and `measurements.json` in a new directory under `out/review-streets/`. Set `STREET_REVIEW_OUT` to select another parent. The control set includes the Aoyama wall under three lighting or exposure conditions, a storefront on dry and wet days, and a level view of the shelving.

```sh
npm run review:streets -- city-live
npm run review:streets -- city-live --zones=E5,F4
npm run review:streets -- city-live --zones=focus
```

The zone runs choose an entrance near the center of each selected square, preferring automatic doors. Selection uses the door records, ground height, the building raster and a 72 m disk coverage test. The camera faces the door at **4 m**. Keep the resulting camera records for the comparison. A different generator version may move a door or select a different tenant. Occlusion by trees, signs or parked vehicles still needs review.

Set `run` to the capture directory. The following regions apply to the Aoyama control. Crop the same pixels in both files. Choose new regions after moving the camera. Exclude sky and unrelated objects when marking a material.

```sh
echo '{"width":1600,"height":900,"tile":16,"boxes":{"wall":[1352,30,240,320],"panel":[1334,177,128,96],"display":[482,442,192,144]}}' > out/regions.json
node tools/streets-facades.ts out/regions.json "$run/aoyama.png" "$run/aoyama-low.png"
```

Each rectangle gives left, top, width and height in output pixels. The script measures 8-bit display luma. Within each **16 × 16** tile, the span is P90 minus P10. `lowContrastPct` counts tiles with a span below 10 levels. `brightLowContrastPct` requires a median of at least 235 as well. `white255Pct` counts pixels where all three channels equal 255. Clipped highlights, bright surfaces with low contrast, and dark surfaces with low contrast can change independently. These thresholds flag candidates. A painted wall can look right with little contrast, and a flat photograph of a shop can have plenty.

**Spatial scale.** A rectangle with a known image scale can also be measured in metres. For the level view of the convenience store, 900 pixels of vertical resolution, a 55° vertical field of view and a 4 m distance give about **216.11 px/m** at the opening.

```sh
echo '{"width":1600,"height":900,"boxes":{"front":[48,224,1104,512]},"pixelsPerMetre":{"front":216.110489}}' > out/shelves.json
node tools/streets-facades.ts out/shelves.json "$run/shelves.png"
```

[`scaleSignal`](../tools/streets-facades.ts) integrates pixel luma on both halves of a square window in each direction. At each position the response is `hypot(meanLeft - meanRight, meanTop - meanBottom)`. The tool moves the window by a quarter of its side and reports P50, P90 and the fraction reaching 10 gray levels for each scale. A span below four pixels or larger than the crop has no value. Fractional pixels at window edges contribute in proportion to area. Values at 10, 20, 40, 80 and 100 cm show different parts of a shopfront. Fine noise cancels within a large half-window. A wall with a painted pattern can score like a display with depth. The plane calibration does not apply to distant shelves or the pavement in front of it.

**Surface response.** Compare the same door dry and wet. Look at the threshold, the strip under the canopy, the drip line and the exposed pavement. The ground pass stores a wear and shelter estimate in vertex channels. Wall retention depends on orientation, height, joints and cavities. Ceramic joints use the pixel footprint. Shelves use a local occlusion estimate from the recess and board spacing. These estimates supplement the ray geometry. They do not simulate historical foot traffic or store a weather history. Check that fingerprints stay in place as the camera moves and that indoor surfaces stay dry.

For a walking review, sample every 5 m in both directions on routes chosen before rendering. Include side streets and residential streets. Check whether the door recess, awning shadow and interior change with viewpoint. Mark visibly weak regions, then divide the sum of affected facade pixels times distance by the corresponding sum for visible facades. Count the union of overlapping marks once. Keep missing captures separate. Report the worst tenth of 50 m sections and the longest continuous failure alongside the total. Compare the same routes with and without preloaded detail to separate a content issue from a late arrival.

### Trace a placed object

Run the production generator for the **64 m cell that owns the object**. A shop facade can extend into a neighboring cell. Add that cell to the comma-separated list if the shop is missing.

```sh
npm run streets -- explain --dir=city-live --cells=-1_52,0_52
npm run streets -- explain --dir=city-live --cells=-1_52 --piece=prop.crates
npm run streets -- explain --dir=city-live --cells=-1_52 --piece=all
```

The default lists the pavement categories from `report --quality`. Each entry includes a zero-based instance index, a kit name, position in world metres, rotation in radians and the generating step. Building entries include the building ID. A tenant can add a trade, a shop name, the source of the sign text and the type of shopfront. A street placement can record which openings qualified it for a delivery, display or parked vehicle. `movedFrom` gives the position before corrections to the kerb and door clearance.

The report checks the **cell geometry hash and every byte of the instance table** before listing objects. Each annotation follows the generated instance through corrections and removals. The installed files do not store annotations. `--piece=all` covers kit instances. Wall triangles, procedural texture samples and moving traffic are outside the instance table. A rule that selected an object is evidence for review. It does not establish the use or history of the real building.

### Estimate street coverage

`npm run streets -- report --dir=city-live --plan` estimates how much road the permanent budget can cover with 72 m of clearance. It fixes the priority walk and film footprint and selects the remaining blocks using their measured or predicted sizes. It makes no changes to the installation.

- **`forecast.interiorKm`** counts completed street segments for that selection. `seeds.interiorKm` counts the streets on disk.
- **`forecast.modelUpperKm`** gives a ceiling for the same price table. If a block costs `p` metres per MB, a minimum cut maximizes `metres − p × MB` over the graph of streets and their required blocks. Adding `p × budget in MB` to that maximum bounds any selection that fits. The report rounds up to whole metres.
- **`forecast.estimatedBlocks`** counts blocks without measured file sizes in the price table. Any error in those sizes affects both the selection and the ceiling. Neither field proves an optimum for the finished city. Each stage of `warm` refits prices and keeps work already installed.

### Compare storage and generated models

```sh
npm run streets -- report --dir=city-live --details --deflate
npm run streets -- compare --dir=city-live --threads=2
npm run streets -- compare --dir=city-live --districts --threads=2
npm run streets -- compare --dir=city-live --cells=0_52,138_-39 --threads=2
```

`--deflate` decodes the film cells, then runs raw DEFLATE level 6 with a full flush on each page. The page boundaries and input bytes match those of the installation. The baseline excludes an index. The installed byte count includes the page table, cell header and checksums. Check `baseline.complete` before quoting the size per square kilometre. This compares encoders for this dataset. It cannot establish storage efficiency relative to another engine.

`compare` regenerates the cells containing the reference views and launch points in memory with the player's generator. It compares the decoded geometry, levels of detail, ray proxies, instance bytes and placement counts. It reports missing samples as `skipped`. Use `--cells` to require specific 64 m cell coordinates. A missing requested sample or a byte mismatch fails the command. Both checks leave installed cells in place.

`compare --districts` chooses one street sample per streaming district from the road and footpath network. It takes the midpoint of the street piece closest to the district center among the blocks in the world index. It builds each cell in a temporary directory under `out/` with the offline worker, then runs the player worker on the same coordinates. Missing samples or mismatches fail the run. The output lists the locations and byte counts. This tests model equality at the sampled cells. It does not measure how long a street takes to appear.

### Measured storage on the film footprint

The 400 Shibuya cells cover **1.6384 km²**. They contain 16,557 pages with 23,135,744,822 original bytes, 1,190,079 part placements and 89,029,248 ray triangles. Each encoding in this comparison uses those pages. Storage for the common city and the shared kit is separate.

| Stream | DEFLATE, MB | Street package, MB |
|---|---:|---:|
| Near meshes | 4,488.13 | 2,476.27 |
| Merged meshes | 1,545.13 | 851.62 |
| Foliage | 1,133.18 | 72.77 |
| Far ray shells | 147.48 | 77.17 |
| Near ray shells | 750.80 | 311.79 |
| Instance transforms and attributes | 19.27 | 19.27 |
| Cell headers and seek tables | excluded | 2.71 |
| **Total** | **8,084.00** | **3,811.61** |
| **GB/km²** | **4.934** | **2.326** |

The installed increment is **52.85% smaller** than the DEFLATE comparison. Use `--details --deflate` on a package with all 400 cells to repeat it. The static website uses another dataset and page layout. Its published file sizes are a separate measurement.

### Base package

The four streams for the survey, districts, shared parts and moving objects total **49,490,590,188 bytes** before packing and **6,895,142,585 bytes** in frame payloads. Reading these streams back at offsets across frame boundaries produced identical bytes in 5,245 reads. With the page indices, survey, materials, generator inputs, other city files and allocation allowance, the base accounts for **8.530 GB** of the 100 GB limit. The default 6 GB cache leaves **85.470 GB** for permanent cells. Survey revisions and optional assets change the totals.

## Rendering and ray tracing

The generator produces the near mesh, the merged mesh used across the street, foliage, part placements and the ray geometry in the same job. **Four 64 m cells replace a 128 m block**. A near cell waits for its ray shapes and the ray hierarchy above it. Rays meet the same simplified shells and instanced tree crowns as in the static bake. A frame with hardware queries can still have geometry in transit. The benchmark records both conditions.

Each mesh step or ray shape occupies a seekable frame. Compression predicts integer representations of the coordinates and vertex references. The decoder checks the CRC of the original bytes. This adds no geometric quantization. The near mesh builder uses a 4 mm error threshold, a property of mesh simplification. Survey and placement accuracy depend on the input data.

**Foliage** uses the same tree kit at multiple sizes. A leaf group refers to the source vertices and one transform in the frame. The encoder predicts the position, normal, color and surface fields, then stores the integer difference or XOR for each field. Unmatched vertices stay in the frame. The decoder reads the kit and one frame to reconstruct any level. The sparse tree templates for the distant blocks live in `crowns.zst` and count toward the fixed bytes. A placement or grid collision cannot change the rendered leaf.

**References** to vertices use a one-byte code for short distances. Longer distances use that byte and a separate stream of high bits. A vertical edge can reference the same earlier vertex for X and Z. The decoder checks the original bytes for each level before handing them to the renderer.

**Transitions** use separate draws for vegetation and buildings. The player reserves slots for both the district and street models at startup. During motion it can start the visual switch up to five metres before a cell enters the 72 m neighborhood. The old representation stays in place until the replacement has ray geometry. A visual mesh can leave the view before the parent ray proxy is ready. In that case the parent keeps its child shells until it has a replacement. A jump that takes the whole hierarchy out of range releases the shells from the district down to the individual cells.

The player starts a service bound to `127.0.0.1` on a free port. Each launch uses a fresh URL. A cold start can build the first block during shader compilation. During movement the queue checks the corridor up to 90 seconds or 192 m ahead. Blocks within 72 m of the camera take priority. After a turn, a block visited within the past 35 seconds keeps priority over lookahead while it remains within 112 m. A jump clears the velocity estimate. The cache pins the active neighborhood and evicts other blocks in order of recent use. The service releases idle generators.

### Static and generated views

A separate Shibuya control used **44 cells** covering the station bridge and an Aoyama street. The generator and the static bake produced identical decoded payloads across 1,880 pages (2,745,549,920 bytes). Both runs placed the same camera, stopped traffic and rendered 228 frames at 1600 × 900 with a 1200 × 675 internal image and temporal reconstruction. The four generated captures ended with zero missing cells, waiting cells or missing active ray proxies, with a store pressure multiplier of 1.

| Camera | Day SSIM | Rain at 21:00 SSIM | Day luma SSIM | Rain luma SSIM |
|---|---:|---:|---:|---:|
| Station bridge | 0.994035 | 0.980978 | 0.989513 | 0.954154 |
| Aoyama | 0.995810 | 0.983053 | 0.992758 | 0.957432 |

The camera at the bridge uses `guard` in `tools/views.json`. The Aoyama camera is at (1241, 2650) and 1.65 m above ground, looking at (1200, 2632) and 4 m above ground with a 57° field of view. The rain test sets `wet` to 1. FFmpeg measured SSIM on YUV 4:4:4 frames. The first two columns include chroma. The last two measure brightness. Temporal lighting and the order in which data arrives can affect the frame. These samples check the four views after loading. They cannot exclude transient shading differences during a swap.

## Test a walk

The player and benchmark share presets. The walking presets reserve up to 512 MiB on Apple silicon and 1,024 MiB on other CPUs for decoded byte ranges. This CPU cache retains recent reads across turns. The player starts one generation worker on a base M5, on hosts with fewer than five logical CPUs or with less than 24 GB of RAM. Other hosts start up to two workers on demand. `STREET_THREADS` overrides their count. `auto` selects `performance` for a base Apple M5 and `balanced` elsewhere. The `performance` and `balanced` presets use a 2,048 MiB virtual mesh pool on Apple silicon and 2,176 MiB elsewhere. All three presets keep the near distance, hardware reflections, shadows, ambient occlusion and indirect light. They change the sample counts, the screen error budget and the distance at which buildings break into parts. `quality` requests 58.33% render scale with a one-pixel error target. It reserves 2,650 MiB on Apple silicon and 2,176 MiB elsewhere. It opens blocks, quarters and districts at 192, 480 and 1,520 m to keep room for street detail. `custom` takes settings from `STREET_VIEW`.

At 1920 × 1080 output, `balanced` requests 960 × 540. `performance` requests 640 × 360 with an automatic upscaler, or 480 × 270 with temporal upscaling on the base M5. These are **internal** resolutions. Inspect `hardware.render`, `hardware.upscaler` and `hardware.reconstructionFallback`. A Windows build needs the ThreeRT DLSS build prerequisites and `--with-dlss` to use DLSS.


```sh
npm run bench:streets -- city-live
npm run bench:streets -- city-live --walk=turns
npm run bench:streets -- city-live --walk=渋谷センター街
npm run bench:streets -- city-live --walk=竹下通り
STREET_SIZE=1920x1080 STREET_VIEW='{"route":[[-194.67,3293.36],[-248.91,3267.8]],"speed":1.75,"seconds":20,"up":1.68,"tilt":0.07}' npm run bench:streets -- city-live
```

The last command uses POSIX shell syntax. On Windows set `$env:STREET_SIZE` and `$env:STREET_VIEW` in PowerShell before running the same npm command. A run prints one JSON record after `street-benchmark`. Record the build revision, device, route, output and internal dimensions, upscaler, cache state and power mode with the result.

### Repeating a first visit

Choose `--bench-cache=installed` (the default), `--bench-cache=start` or `--bench-cache=empty`. The last two create a temporary directory under `out/bench-streets/` and open the same city files, with a separate cache for the run. The tool removes the directory on exit. The extra test data is outside the playable installation. The report includes `benchCache` and the number of available cells before generation in `initialCells`.

- `start` copies the cells covering the first **72 m radius** from the installation. It fails if a starting block is missing. The turn test begins with five blocks (20 cells). Generation must keep up after the first corner of a new block enters that radius.
- `empty` starts with the shared city and zero local detail. Startup includes the time to generate the first block. A slow machine can take minutes to finish the near circle. Both options require generation workers.

```sh
STREET_THREADS=0 STREET_VIEW='{"reach":-1}' npm run bench:streets -- city-live --walk=turns
npm run bench:streets -- city-live --walk=turns --bench-cache=start
STREET_VIEW='{"timeout":1200}' npm run bench:streets -- city-live --walk=turns --bench-cache=empty
```

### Interpreting a run

- **Presentation**. `--bench-mode=window` uses the engine's hidden window and native swapchain. A desktop compositor can pace a hidden window differently from a visible one. `--bench-mode=throughput` allows two frames in flight offscreen. `--bench-mode=capture` waits for the GPU after each draw. The benchmark chooses capture when a shot or recording is requested and window mode otherwise. Compare results in the same mode.
- **Routes**. `--walk=turns` traverses the same 60 m sidewalk six times with five reversals. The two named walks traverse one continuous survey line each. `--walk=loop` runs the central circuit. Named runs wait for the initial 72 m neighborhood before starting the motion timer. The default walking speed is 1.75 m/s. Set `seconds` to end a test partway through a route.
- **First visit**. Use a block absent from both `seed/` and `cache/`. Compare `firstDetailMs`, `readyMs`, `backgroundFrames`, `homeFrames` and `missingBlockFrames`. Set `"waitAll":true` to wait for all requested blocks before timing movement. Set `"before"` and `"after"` to PNG paths to capture the initial block and settled view.
- **Return visit**. Repeat the route from the same installation. `STREET_THREADS=0` in the benchmark prevents new generation. A missing home block then times out.
- **Latency**. `transfers.ms` times the interval from a near or generation request to receipt of all four cell records, including lookahead requests for generation. It excludes installed blocks delivered before either request. `publication.blocks` counts every transfer during motion, including those early deliveries. `arrivals.ms` measures the time from entering the 72 m neighborhood until its near cells have visible geometry and active ray proxies. A prefetched block can measure zero. `inMotionMs` excludes startup and `unfinished` counts incomplete samples. Exclude unfinished samples from percentiles and report them beside the result.
- **Motion**. FPS and frame-time percentiles use wall time between frame callbacks. `gpuMs` describes the renderer's timestamped view when supported. `backgroundGpuMs` counts samples while the service reports occupied generation workers. `publication.gpuMs` measures a two-second window after each block transfer during motion, including cache hits and overlapping transfers. Use the same route, settings and device for a preloaded control. A null GPU timing means the device supplied no samples. Track P95, P99 and frames over 50 and 100 ms. `rayMisses` counts frames containing a visible near cell without its active ray proxy. `fallbackFrames` counts frames without the hardware reflection and indirect-light path. `gaps` counts frames with an incomplete city hierarchy. `neighborhoodFrames` counts frames that have the home cell, all active detail within 72 m, ray proxies and the city hierarchy. `completeFrames` requires the surrounding stream to have no waiting cells or pending ray shells as well. `incompleteFrames` counts frames with a waiting cell, a missing cell, a pending ray shell or an unavailable home cell. It can overlap a block that has not arrived.
- **Distance and delay**. `travel.neighborhood` integrates the time each frame stays on screen, up to the route limit. `readyMetres` counts distance at the chosen speed. `longestMetres` is the longest stretch without a break. `unavailableMs` and `longestBreakMs` include the full duration of a late frame. `travel.atTarget` requires a complete stream and a mesh error multiplier of 1.001 or less. Repeated passes count each time in these two measures. Captures use the film clock.
- **Displayed detail**. `quality.pressure` is the multiplier that the mesh store applies to its pixel-error targets under memory pressure. One means no increase. `quality.worstPixels` reports the largest screen error among resident meshes still waiting for their requested detail. Zero indicates no such backlog. Compare these across neighborhoods at the same internal resolution. `stalls` lists the 20 longest frame intervals above 50 ms and their callback phases.
- **I/O**. `reads.movingBytes` measures decoded bytes sent over the local connection during motion, including instances and ray geometry. `movingMeshMiB` counts bytes received by the virtual mesh store. `peak` is the maximum number of concurrent range requests. `failed` includes truncated reads. These byte counts differ from compressed disk usage.
- **Recording**. `"capture":{"prefix":"/absolute/path/frame-","fps":24}` in the view writes numbered PNGs. The directory must exist. Capture advances in fixed time steps, so FPS is omitted. Time a separate run with capture off. Frame intervals during capture include encoding and disk writes. A device validation error or an exit without a complete benchmark record fails the run.

### Measured turn test

The M5 turn results below predate the host setting described under [the longer walk](#the-longer-walk). The route covers **359.76 m** at 1.75 m/s with five reversals. These single runs used the native hidden window, 1920 × 1080 output, a fixed internal resolution, temporal denoising and hardware ray queries, without frame generation. The clock for motion starts after the initial neighborhood arrives. “Ready” measures the distance traveled with the full 72 m neighborhood. “At target” also requires no waiting, unlit or missing cells and a mesh-store pressure multiplier of 1.001 or less. Both are time-weighted. The frame time columns are in milliseconds.

| Device and internal resolution | Initial detail | FPS | P95 | P99 | Frames > 50 ms | Ready | At target |
|---|---|---:|---:|---:|---:|---:|---:|
| M5 · 480 × 270 temporal | Installed | 32.02 | 37.26 | 53.95 | 85 | 100% | 96.08% |
| M5 · 480 × 270 temporal | Start | 33.68 | 41.47 | 83.58 | 277 | 85.19% | 83.51% |
| RTX 5070 Laptop · 960 × 540 DLSS | Installed | 63.13 | 19.82 | 23.53 | 0 | 100% | 98.78% |
| RTX 5070 Laptop · 960 × 540 DLSS | Start | 57.76 | 23.01 | 27.00 | 1 | 83.57% | 81.93% |
| RTX 5070 Laptop · 640 × 360 DLSS | Installed | 80.74 | 17.63 | 20.13 | 0 | 100% | 98.80% |
| RTX 5070 Laptop · 640 × 360 DLSS | Start | 68.22 | 20.02 | 23.52 | 1 | 85.21% | 83.76% |

- The base M5 had 32 GB of unified memory, a 30 W adapter and one generation worker on first visits. A two-worker start on the same route reached **3,334 ms** for one frame. That result led to the single-worker default.
- The Windows machine had an RTX 5070 Laptop with 8 GB, driver 621.24, a Core Ultra 9 285H and 32 GB of memory. It ran on AC in Balanced mode, with two generation workers on first visits. The Windows runs used an earlier survey revision. Compare cache states on the same device. No M3 Max or desktop RTX 5070 measurement is available.
- Installed runs used zero workers. Start runs used separate installations with the same five initial blocks as `--bench-cache=start`. Those runs each delivered one further block during motion. Five to six arrival intervals ended without full detail. Completed-arrival P99 alone omits those misses. An incomplete neighborhood can cost less to render.
- All six runs recorded **zero missing active ray proxies**, zero gaps in the city hierarchy and zero fallback frames in motion. These checks include block models while the fine cells are in transit. They cannot establish matching lighting at every distance.
- At 960 × 540, GPU P95 was 15.92 ms installed and 15.73 ms while generating. The publication window had 12 GPU samples. At 640 × 360 the figures were 10.52 and 10.03 ms, with 15 publication samples. Too few blocks arrived to certify a 2 ms P95 budget for updates. The M5 supplied no GPU timestamps.
- The frame-time targets are P95/P99 of 36/42 ms at 30 FPS on a base M5 and 20/25 ms at 60 FPS on faster devices, with no frames over 50 ms. The two installed RTX Laptop runs met those thresholds. The M5 runs and the first-visit runs missed at least one. The results describe this sidewalk and power state.

### The longer walk

The central circuit begins at Shibuya Station. The first **1,000 m** at 4 m/s used 38 block transfers in motion. The near neighborhood was ready throughout the run. A second run began at the same place at walking speed. Both used the M5 performance preset, the installed route, a 1920 × 1080 hidden window, a 480 × 270 internal image and no generation workers. A separate process was packing other cells for part of these tests.

| Speed | Distance | Frames | FPS | P95 ms | P99 ms | Ready | At target |
|---|---:|---:|---:|---:|---:|---:|---:|
| 4 m/s | 1,000 m | 6,017 | 24.07 | 60.24 | 70.86 | 100% | 70.28% |
| 1.75 m/s | 180.25 m | 2,874 | 27.89 | 51.92 | 64.00 | 100% | 85.59% |

Both runs had zero missing active ray proxies, hierarchy gaps and fallback frames. Neither met the 30 FPS frame-time targets. A separate first visit to Asakusa with no local detail took 11.75 s for the block view, 74.22 s for the first detail and 142.35 s to reach the benchmark start condition while stationary. The Asakusa sample used 1200 × 675 internally and MetalFX at 1600 × 900 output. Startup time depends on the street, device, worker count and cache.

On a base M5 with macOS 27.2.1 the native host stopped in the JavaScriptCore collector in two loop runs and a third run with concurrent collection disabled. The two measurements above completed with `JSC_useFTLJIT=false`. The street launcher passes that setting to the child process on a base M5 with Darwin 27 unless the environment specifies a value. The benchmark reports the selected setting in `jscFTL`. This is a workaround. The cause of the crashes and long-session stability remain open.

```sh
STREET_THREADS=0 STREET_VIEW='{"reach":-1,"speed":4,"seconds":250}' npm run bench:streets -- city-live --walk=loop
STREET_THREADS=0 STREET_VIEW='{"reach":-1,"speed":1.75,"seconds":103}' npm run bench:streets -- city-live --walk=loop
```
