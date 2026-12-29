# Street lighting at walking height

The Shibuya preview follows the windows of a tailor, a denim shop, a restaurant and a bookshop. It occupies one 64 m cell in the Tokyo survey. The continuous camera test covers 25.17 m inside that cell. Shop names, displays, prices and interiors are illustrative.

## Reproduce the pilot

Use the Tokyo data and prerequisites in [Street detail across Tokyo](streets.md). Choose new paths for both the bake and the street installation. Existing installations keep their own recipe and cached cells.

```sh
npm run streets -- build --area=tokyo --city=city-walk-bake --dir=city-walk-preview --walk-lighting=-1_51
npm run streets -- warm --dir=city-walk-preview --route=-49.185,3292.784 --threads=1
npm run streets -- explain --dir=city-walk-preview --cells=-1_51 --piece=all
npm run play -- city-walk-preview --street=shibuya-window --walk-lighting --preset=balanced
```

The build option stamps the chosen cell in the recipe. A fresh street build also keeps the original textured Rocketbox poses in the last level of the movers pack. Earlier levels continue to stream at distance. The option applies to this shared pack within the preview installation. An existing movers pack is reused as supplied. Rebuilding only cells will leave its geometry unchanged. The warm step also prepares ordinary surroundings for that point. The player switch enables the walking camera response and reads the optional lighting pages. The player stop opens on the pavement looking into the restaurant at dusk. It uses the normal walking controls. Supply `STREET_VIEW` overrides such as `{"hour":8,"wet":0}` for the same position in morning sunlight. The window stop is meant for the player. The benchmark requires a route on the pavement.

Keep the signed cell identifier on the build command for this experiment. An unqualified build switch applies the rules across the installation. There is no need to rebuild an ordinary street installation to play this preview separately.

## What to inspect

- **Case and shop windows**. Move sideways and compare the reflection with the dish rims, glass edges, metal shelves and clothing behind them. Small surfaces need blockers that survive geometric simplification. The case and racks integrate nearby fixed sources and partial visibility when the street is built.
- **Restaurant**. Inspect the table feet, chair legs and stool rims. A small number of nearby floor grids preserve direct illumination, open sky, local visibility and indirect light through mesh simplification. The streaming texture holds four 512 × 512 slots, 4 MiB in all. Missing or distant pages use the mesh values.
- **Small dishes and bottles**. The kitchen counter and table share a 256 KiB texture. Three channels integrate pendant visibility over the actual kit at three mounting heights. The fourth stores near-field ambient access. It contains no colours or camera information. The close view reconstructs the ceramic lip and the curved steel feet from the profile of each fixture. Their highlights move with the viewer. Older installations without this optional texture keep ordinary shading.
- **Stone steps**. From the pavement, look for a pool of light on each horizontal tread. Each leading edge screens the next step from part of the lower glazing. The directional contribution fades with daylight. This pass leaves the vertical risers alone.
- **Bicycle**. Parked cycles use closer ray geometry. Short-range visibility is sampled against that geometry and follows each parking position, rotation and slope. The precomputed field is only for parked objects. Rebuild the cell after moving a fixed prop or lamp. Edits to the geometry of a table or counter also require rebuilding the shared visibility texture.
- **Pedestrians**. Watch a light dress in the sun and a walker in the shade. The simplified body used for ray intersections changes pose while the drawn cloth interpolates. For the surface of this batch, start outgoing rays one 5 cm step out. The street and shop windows still see the full proxy. Contacts closer than 5 cm on the body may be weaker. If a vehicle skin shares this batch, its outgoing rays also get this offset.
- **Soles**. The opt-in shading adds a short contact under each sole and a wider contribution from the ankle. This is an approximation for indirect visibility during motion. At most 16 pairs within 21 m get local contacts. Both slots stay assigned as a foot lifts. Their weights fade with height and with distance to the first omitted pair. The ordinary path still uses up to 16 individual soles within 8 m.
- **Faces**. Compare the same eyelids, nose and mouth at several steps, including a side view in shade. Independent simplification at a 4.5 mm cutoff can remove different edges at each pose. Keeping the nearest level intact also preserves the texture coordinates across those edges. The opt-in bake checks the revision and filenames of the eight built-in walkers. It leaves custom models alone.
- **Fabric**. For the pinned Rocketbox patterns, the loader corrects two dye masks in memory before mip generation. Eyes stay outside the dye regions. The knitted shirt hem follows the jacket dye where the mesh follows the thighs. No changes are written to the source pack or the cache.
- **Time and motion**. Check direct sun, overcast or shade and dusk separately. A clear-day sun shadow can have a crisp edge. Look for loss of texture, uneven edges, floating feet, reflected light that fails to move with the eye and lighting that jumps as a cell loads.

The native renderer combines hardware ray queries with rasterization and precomputed lighting. Disabling hardware rays leaves the fixed lighting and conventional shadows in place. Validate which path actually rendered using the device log and the hybrid state. For comparisons match the camera, ground height, weather, exposure settings, loaded cells, render dimensions and upscaler. Compare frame times in a separate throughput run. A fixed-step video does not measure display throughput.

## Checks

```sh
npm run typecheck
node --test --test-concurrency=2 tests/*.test.ts
```

The tests cover cell scoping, legacy behavior, light and geometry packing, contact on sloping streets, failed optional reads, nearby grid replacement, the player stop, foot selection across steps and camera turns, clothing masks, built-in pose selection and separation of player and compiler flags.
