# Surveyed high-rises

The optional tower pack adds upper façades to buildings that have measured wall surfaces. The default district covers the station at Shibuya. The original street generator still owns entrances, shops, pedestrians, collision geometry and ground floors. All buildings keep their existing distant and near shells.

## Build a district

Start with the [street setup](streets.md#build) and a fresh pair of bake and installation directories. The following example keeps the existing walking-lighting study near the shop windows.

```sh
npm run streets -- build --area=tokyo --city=city-tower-base --dir=city-tower-live --towers --walk-lighting=-1_51
npm run streets -- warm --dir=city-tower-live --route="13,3341;-11,3350;-49.185,3292.784" --threads=2
npm run streets -- report --dir=city-tower-live
npm run play -- city-tower-live --street=shibuya-window --walk-lighting --preset=balanced
```

The `--towers` flag loads [the Shibuya plan](../bake/towers/shibuya.json). Add `--tower-plan=bake/towers/nishi-shinjuku.json` to the build command to include a second district. One or more `--tower-plan=<file>` options can also stand alone. The [Nishi-Shinjuku plan](../bake/towers/nishi-shinjuku.json) has no landmark overrides. It exercises the regular design rules.

For a fast bake into a scratch directory with the central survey already available, run this from the repository root.

```sh
node bake/towers.ts data/city/tiles/centre out/tower-example
node --test tests/towers.test.ts
```

The optional arguments after the output folder are district JSON files. With no files the bake uses the Shibuya plan. The survey may be a list of tile folders joined by `+`. Keep the same order as the main city bake so rooftop equipment shares the original deterministic seeds.

For a full bake, run the tower pass before `bake/world.ts`. The world index advertises version 1 of the pack when all three files are present. A resumed bake retains these files. Use clean output paths for a baseline. The street installer copies the files before it seals the fixed-byte budget. To compare two views of one installed pack, pass `towers: false` or `towers: true` to `Town.load`. The default follows `world.json`. Enabling the feature explicitly requires the files.

## Extend the survey

A district has a `centre` pair in local world coordinates (X and Z, in metres) and a positive `radius` in metres. A file can also contain an array of districts. The default `materials` policy is `"survey"`. It uses building use, recorded storey count, façade material and a weak colour hint. The hint influences the finish without being treated as exact albedo. The Shibuya station plan uses `"curtain"` to keep the originally captured finish schedule. A building shared by overlapping districts has a single virtual record. A named design takes precedence over an automatically selected family.

- Unnamed buildings need measured vertical surfaces and a height of at least 70 m. A stable seed and occupancy select the façade. The survey policy also varies the opaque share and the depth of the window reveals. Offices, civic buildings and hotels can receive projecting sills, a screened lift core, metal shading or occasional double-height lounge windows. Buildings without surveyed sides keep their original material.
- Each optional landmark entry provides a name, survey centre, family number from 0 through 8, floor spacing, the elevation of a reference course (`first`) and a lower elevation (`limit`). Matching uses the building centre within 8 m. Named candidates must be at least 42 m tall. The lower edge is always at least 12 m above the building base.
- [Named finishes](../src/tower-details.ts) specify projecting details, lettering, screen structures, equipment or additional ray geometry. The [geometry builder](../bake/towers/model.ts) clips façade profiles to measured openings and setbacks. [Window shading](../src/towers.ts) uses a two-layer, view-dependent atlas of 48 procedural layouts. The interiors give depth to windows and cannot be entered.
- The pack keeps a single full-detail cut for thin profiles. The virtual pipeline culls meshlets and streams the same building record across street-cell changes. Only the six named primary buildings add solid external framing to the tracing scene. The main city shell provides the large flat shadow and reflection proxies.
- Each roof beacon keeps its animation phase. The new coordinates are only applied to exact matches in the flow archive. A supported position needs a flat piece of roof and clearance from equipment.

## Checks and scope

The Shibuya sample in this revision has 32 towers, 1,133 wall sections, 293,940 triangles and 4,608 meshlets. Six buildings contribute 151,896 frame triangles to the additional ray geometry. The three asset files together occupy 25,189,721 bytes. The study installation grows by 25,189,752 bytes including its manifest and local study marker. Storage, GPU residency and visible geometry are different quantities.

With the full Tokyo survey, the second district adds 37 buildings. Together the two districts have 820,060 triangles in 12,844 clusters, 128 beacon positions and a 64,411,110-byte pack including the shared room atlas. A central-survey-only bake clips one building at the western edge. The wider configuration is a separate test. The Shibuya film uses only the 32-building pack. Check memory pressure, reflections and screen-space aliasing at street level and in distant views before expanding the always-available layer.

All façades here are authored interpretations. The survey defines the envelope. Interior use, active windows, materials and signs are art direction. The original city attribution is retained. Visual references include [Shibuya Scramble Square](https://kkaa.co.jp/project/shibuya-scramble-square/), [Hikarie](https://www.tokyu-cnst.co.jp/architecture-design/works/works2414/) and [Shibuya Stream](https://shibuyastream.jp/about/).
