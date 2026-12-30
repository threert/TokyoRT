// npm run streets -- build | warm | preload | report | verify | compare | explain [--dir=city-live] [--city=city-base]
// Standard static bakes and the website do not depend on a generator.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, unlinkSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { availableParallelism } from "node:os";
import { stops, walks } from "./street-stops.ts";
import { TOKYO } from "./areas.ts";
import { pedestrians } from "./people.ts";
import { node, root } from "./step.ts";
import { Generators } from "../bake/streets/generate.ts";
import { fidelity } from "../bake/streets/fidelity.ts";
import { compareSamples, filmBaseline, inventoryOf, regenerate } from "../bake/streets/audit.ts";
import { StreetCache, cellsOf, key } from "../bake/streets/cache.ts";
import { corridor, coverage, districtSamples, itinerary, routeCoverage, type Point, walkPath, footpath } from "../bake/streets/coverage.ts";
import { atomic, checkRules, copy, diskUsage, GB, installation, json, prepare, recipeAt, sizeOf, sourceHash, lightingScope, ruleFor } from "../bake/streets/install.ts";
import { blocks, budgets, finish, fixedBytes, lock } from "../bake/streets/package.ts";
import { baseFiles, files, ranges } from "../bake/streets/ranges.ts";
import { Readers } from "../bake/streets/unpack.ts";
import { assess, requirements } from "../bake/streets/selection.ts";
import { costs, costInputs } from "../bake/streets/priority.ts";
import { prioritize, startPath, warm } from "../bake/streets/warm.ts";
import { areas } from "../bake/streets/area.ts";
import { frontages } from "../bake/streets/frontages.ts";
import { coreOrder, zoneBlocks } from "../bake/streets/zones.ts";

const [command, ...args] = process.argv.slice(2);
const option = (key: string, fallback = "") => args.find(a => a.startsWith("--" + key + "="))?.slice(key.length + 3) ?? fallback;
const dir = resolve(root, option("dir", "city-live")), city = resolve(root, option("city", "city-base"));
const area = option("area", "tokyo"), threads = Number(option("threads", String(Math.max(1, Math.min(6, availableParallelism() - 3)))));
if (!Number.isInteger(threads) || threads < 1 || threads > 32) throw new Error("Set --threads=1 to 32");
if (command === "build" || command === "install") {
  if (!["tokyo", "centre", "shibuya"].includes(area)) throw new Error("Use --area=tokyo, centre or shibuya");
  const lighting = lightingScope(args);
  const towerPlans = args.filter(a => a.startsWith("--tower-plan=")).map(a => a.slice("--tower-plan=".length));
  if (towerPlans.some(f => !f || !existsSync(f))) throw new Error("Expected a tower district JSON file");
  if (command === "install" && towerPlans.length) throw new Error("Specify tower districts during build");
  const limit = Math.round(Number(option("gb", "100")) * GB);
  const reserve = Math.round(Number(option("reserve", "6")) * GB);
  budgets(limit, reserve);
  const src = (area === "tokyo" ? TOKYO : [area]).map(a => join(root, "data/city/tiles", a));
  const tiles = src.join("+"), has = (file: string) => existsSync(join(city, file));
  const marker = join(city, "area.json");
  if (src.some(d => !existsSync(join(d, "manifest.json")) || !existsSync(join(d, "walks.json"))))
    throw new Error(`Missing surveys. Run npm run data -- ${area}`);
  if (dir === city || dir.startsWith(city + sep) || city.startsWith(dir + sep)) throw new Error("Separate the bake directory from the installation");
  if (existsSync(join(dir, "streets.json"))) throw new Error("Already installed. Use warm or report to continue.");
  if (has("area.json") && json<{ area: string }>(marker).area !== area) throw new Error("The bake belongs to another area");
  if (command === "build" && !has("area.json") && (has("afar.bin") || has("net.json"))) throw new Error("Choose a new --city or install an existing street bake");
  mkdirSync(dir, { recursive: true });
  const session = join(dir, ".install");
  if (!existsSync(session) && readdirSync(dir).some(file => file !== ".DS_Store")) {
    throw new Error("Choose an empty installation directory");
  }
  mkdirSync(city, { recursive: true });
  const unlock = lock(dir);
  try {
    if (existsSync(session)) {
      const previous = json<{ area: string; city: string }>(session);
      if (previous.area !== area || previous.city !== city) throw new Error("Incomplete installation belongs to another bake");
    } else atomic(session, JSON.stringify({ city, area }));
    if (command === "build") {
      atomic(marker, JSON.stringify({ area }));
      const once = (file: string, what: string, script: string, args: string[], heap = 8500) => {
        if (!has(file)) node(what, "bake/" + script + ".ts", args, { heap });
      };
      once("layers.json", "materials", "textures", ["data/scans", city]);
      once("signs.json", "signs", "signs", [city]);
      once("kit.json", "kit", "kit", [city]);
      const models = ["model-y.glb", "sedan.glb"].map(f => join(root, "models", f)).filter(existsSync);
      if (!has("movers.json")) {
        const walkers = await pedestrians(args, 8);
        node("traffic and pedestrians", "bake/movers.ts", [city, ...(lighting ? ["--walk-poses"] : []), ...models, ...walkers], { heap: 8500, env: { THREADS: String(threads) } });
      }
      once("survey.zst", "street survey", "net", [tiles, city, "--streets"], 12000);
      once("flow.json", "traffic at a distance", "flow", [tiles, city, "1"], 11000);
      once("screens.json", "screens", "screens", [tiles, city, "1"], 11000);
      once("horizon.bin", "horizon", "horizon", ["data/horizon", city]);
      node("the entire city", "bake/afar.ts", [tiles, city, "--streets"], { heap: 9500, env: { THREADS: String(threads) } });
      // The first survey contains the central districts. Only read the
      // surrounding rings for custom plans that may extend outside them.
      if (args.includes("--towers")) towerPlans.unshift("bake/towers/shibuya.json");
      if (towerPlans.length) node("high rises", "bake/towers.ts",
        [towerPlans.length === 1 && args.includes("--towers") ? src[0] : tiles, city, ...towerPlans], { heap: 9500 });
      node("the index", "bake/world.ts", [tiles, city], { heap: 6000 });
    }
    if (!existsSync(join(dir, "recipe.json"))) await prepare(dir, city, src, undefined, lighting);
    else {
      const recipe = recipeAt(dir);
      checkRules(recipe);
      if (lighting && recipe.rules !== ruleFor(lighting)) throw new Error("Use a new street directory for --walk-lighting");
      if (sourceHash(dir, recipe.areas) !== recipe.source || recipe.areas.length !== src.length) throw new Error("Incomplete or different input survey");
      for (const [i, a] of recipe.areas.entries()) {
        const read = (from: string) => json<{ area: string }>(join(from, "manifest.json")).area;
        if (read(join(dir, "tiles", a)) !== read(src[i])) throw new Error("Different area for resumed installation");
      }
    }
    // Only incomplete packages can get here. A failed compression pass can
    // leave a complete first file or a partial second file behind.
    for (const name of files) for (const ext of [".trt", ".pages", ".trt.partial", ".pages.partial"]) {
      const path = join(dir, name + ext);
      if (existsSync(path)) unlinkSync(path);
    }
    if (existsSync(join(dir, "crowns.zst"))) unlinkSync(join(dir, "crowns.zst"));
    for (const file of ["world.json", "index.bin"]) copy(join(city, file), join(dir, "city", file));
    const seed = existsSync(join(dir, "seed")) ? sizeOf(join(dir, "seed")) : 0;
    const budget = limit - fixedBytes(dir) - seed - Math.max(reserve, sizeOf(join(dir, "cache")));
    if (budget <= 0) throw new Error("Street inputs exceed the requested limit");
    node("seekable distant geometry", "bake/streets/base.ts", [
      city, dir, String(threads), String(budget),
    ]);
    const result = await finish(dir, city, limit, reserve);
    unlinkSync(session);
    console.log(`${result.blocks} blocks. Base including headroom ${(result.fixed / GB).toFixed(3)} GB. Next run npm run streets -- warm --dir=${relative(root, dir)}`);
  } finally { unlock(); }
} else if (command === "explain") {
  const unlock = lock(dir);
  try {
    const { explain } = await import("../bake/streets/explain.ts");
    console.log(JSON.stringify(await explain(dir, option("cells").split(","), option("piece")), null, 2));
  } finally { unlock(); }
} else if (command === "compare") {
  const config = installation(dir), unlock = lock(dir);
  try {
    if (sourceHash(dir, config.areas) !== config.source) throw new Error("Changed street inputs");
    if (args.includes("--districts")) {
      if (option("cells")) throw new Error("Choose --districts or --cells");
      const world = json<Parameters<typeof districtSamples>[0]>(join(dir, "city/world.json"));
      const samples = districtSamples(world, coverage(dir).segments, blocks(dir));
      mkdirSync(join(root, "out"), { recursive: true });
      const scratch = mkdtempSync(join(root, "out", "districts-"));
      try {
        const cache = new StreetCache(scratch, config.source, Number.MAX_SAFE_INTEGER, dir);
        const result = await compareSamples(dir, cache, samples.map(v => v.id), threads);
        console.log(JSON.stringify({ ...result, samples, source: config.source }, null, 2));
      } finally { rmSync(scratch, { recursive: true, force: true }); }
    } else {
      const cache = new StreetCache(dir, config.source, config.limit - config.fixed);
      const views = json<Record<string, { eye: number[] }>>(join(root, "tools/views.json"));
      const locations = [...Object.values(views).map(({ eye }) => eye), ...Object.values(stops).map(p => [p.x, p.z])];
      const selected = new Set(option("cells") ? option("cells").split(",") : locations.map(([x, z]) => key(Math.floor(x / 64), Math.floor(z / 64))));
      const skipped = option("cells") ? [] : [...selected].filter(id => !cache.entries.has(id));
      for (const id of skipped) selected.delete(id);
      const result = await regenerate(cache, [...selected], threads);
      console.log(JSON.stringify({ ...result, skipped }, null, 2));
    }
  } finally { unlock(); }
} else if (command === "warm" || command === "preload" || command === "verify" || command === "report") {
  const config = installation(dir), unlock = lock(dir);
  try {
    const fixed = fixedBytes(dir);
    if (fixed > config.fixed) throw new Error("Untracked data in the installation");
    const possible = blocks(dir), cache = new StreetCache(dir, config.source, config.limit - config.fixed);
    if (command === "warm" || command === "preload") {
      checkRules(config);
      const permanent = command === "warm";
      const first = args.includes("--priority");
      const targets = ["walk", "route", "street", "core", "zones"].filter(k => option(k));
      if (targets.length > 1) throw new Error("Choose one of --walk, --street, --route, --core or --zones");
      if (!permanent && option("core")) throw new Error("Use warm --core for a permanent area or preload --zones for a visit");
      if (first && (!permanent || targets.length)) throw new Error("Use --priority with a default warm");
      const points = option("route") ? option("route").split(";").map(v => v.split(",").map(Number) as Point) : undefined;
      if (points?.some(p => p.length !== 2 || !p.every(Number.isFinite))) throw new Error("Use --route='x,z;x,z' with positions in metres");
      if (!permanent && option("seed")) throw new Error("Use --seed with warm. Preload writes to the replaceable cache.");
      const budget = permanent ? Math.min(cache.limit - config.reserve, Math.round(Number(option("seed", "100")) * GB)) : cache.limit;
      const path = option("street") ? startPath(option("street")) : option("walk") ? walkPath(dir, option("walk")) : undefined;
      const fronts = frontages(dir);
      const order = first ? [...itinerary(coverage(dir,fronts).net,fronts).priority].filter(id => possible.has(id))
        : option("core") ? coreOrder(Number(option("core")), possible, fronts)
        : option("zones") ? [...zoneBlocks(option("zones").split(","),true,fronts)].filter(id => possible.has(id))
        : path ? [...corridor(path,undefined,fronts)].filter(id => possible.has(id))
        : prioritize(dir, possible, cache, points, budget, permanent);
      const requested = targets.length ? [...order] : undefined;
      if (requested && !requested.length) throw new Error("No blocks of this walk lie in the survey");
      const compression = option("compression", "compact");
      if (compression !== "compact" && compression !== "fast") throw new Error("Choose --compression=compact or fast");
      await warm(dir, cache, requested ?? order, threads, budget, console.log, permanent ? "seed" : requested ? "route" : "free",
        compression === "fast" ? (d, n) => new Generators(d, n, undefined, true) : undefined);
      if (requested && permanent) {
        const count = requested.filter(id => cellsOf(id).every(k => cache.entries.get(k)?.permanent)).length;
        console.log(`${count} / ${requested.length} requested blocks permanent`);
      }
      if (requested && !permanent) {
        const missing = requested.filter(id => !cache.complete(id));
        if (missing.length) throw new Error(`Only ${requested.length - missing.length} of ${requested.length} blocks fit or had geometry. Choose a shorter walk.`);
        console.log(`${requested.length} route blocks ready`);
      }
    }
    let inventory;
    if (command === "verify") {
      if (sourceHash(dir, config.areas) !== config.source) throw new Error("Changed street inputs");
      if (config.blocks !== possible.size || cache.seed + config.reserve > cache.limit) throw new Error("Invalid street capacity");
      const readers = new Readers(dir);
      try {
        for (const name of baseFiles(dir)) {
          const f = await ranges(dir, name, readers.read);
          try {
            let next = 0;
            await Promise.all(Array.from({ length: Math.min(threads, 3) }, async () => {
              while (next < f.bytes) {
                const at = next, n = Math.min(f.bytes - at, 12 * 1024 ** 2);
                next += n;
                await f.read(at, n);
              }
            }));
            console.log("Verified", f.bytes, "bytes of", name);
          } finally { await f.close(); }
        }
        inventory = await inventoryOf(cache, possible, threads, readers.read);
      } finally { await readers.close(); }
    } else if (args.includes("--details")) inventory = await inventoryOf(cache, possible, threads);
    const baseline = args.includes("--deflate") ? await filmBaseline(cache) : undefined;
    const c = coverage(dir), ready = new Set([...possible].filter(b => cache.complete(b)));
    const permanent = new Set([...ready].filter(b => cellsOf(b).every(id => cache.entries.get(id)?.permanent)));
    const seeds = c.measure(permanent), measured = c.measure(ready);
    const quality = args.includes("--quality") ? await fidelity(cache, c, permanent, ready) : undefined;
    const plan = itinerary(c.net,c.fronts), loop = routeCoverage(plan.path, permanent,c.fronts);
    // Plan from the priority route alone so that a previous choice of
    // permanent streets does not predetermine the answer.
    let forecast;
    if (args.includes("--plan")) {
      const fixed = new Set([...plan.priority].filter(id => possible.has(id)));
      const { actual, estimates } = costs(costInputs(dir, c.lengths), cache);
      const prices = new Map([...estimates, ...actual]);
      const fixedMB = [...fixed].reduce((s, k) => s + prices.get(k)!, 0);
      const room = (cache.limit - config.reserve) / 1e6 - fixedMB;
      if (room < 0) forecast = { fitsPriority: false, measuredBlocks: actual.size, priorityMB: fixedMB };
      else {
        const score = assess(requirements(c.segments, possible, fixed), prices, c.lengths, room);
        const baseKm = c.measure(fixed).interiorKm;
        const selected = new Set([...fixed, ...score.chosen]);
        forecast = {
          fitsPriority: true, measuredBlocks: actual.size, estimatedBlocks: possible.size - actual.size,
          priorityBlocks: fixed.size, priorityMB: fixedMB, permanentGB: (fixedMB + score.mb) / 1000,
          ...c.measure(selected), ...areas(selected),
          modelUpperKm: Math.ceil(baseKm * 1000 + 0.5 + score.bound) / 1000,
        };
      }
    }
    const footpaths = Object.fromEntries(walks.map(name => {
      const path = footpath(dir, name);
      return [name, path.length ? { permanent: routeCoverage(path, permanent,c.fronts), ready: routeCoverage(path, ready,c.fronts) } : null];
    }));
    if (option("diagram")) {
      const file = resolve(root, option("diagram"));
      if (!file.endsWith(".png") || file.startsWith(dir + sep)) throw new Error("Write the zone diagram outside the installation");
      const { writeZoneDiagram } = await import("./street-grid.ts");
      await writeZoneDiagram(file, dir);
    }
    if (option("grid")) {
      const file = resolve(root, option("grid"));
      if (!file.endsWith(".html") || file.startsWith(dir + sep)) throw new Error("Write the HTML grid outside the installation");
      const { writeGrid } = await import("./street-grid.ts");
      await writeGrid(file, dir, c, cache, config);
    }
    if (option("map")) {
      const file = resolve(root, option("map"));
      if (!file.endsWith(".png") || file.startsWith(dir + sep)) throw new Error("Write the PNG map outside the installation");
      const { writeMap } = await import("./streets-map.ts");
      await writeMap(file, c, permanent, new Set([...ready].filter(b => !permanent.has(b))), cache.seed, args.includes("--overview"));
    }
    const usage = diskUsage(dir);
    if (command === "verify" && Math.max(usage.installed, usage.allocated ?? 0) > config.limit)
      throw new Error("Installation exceeds the disk budget");
    console.log(JSON.stringify({
      quality, inventory, baseline, forecast, rules: config.rules, source: config.source, limit: config.limit, reserve: config.reserve, fixed: config.fixed,
      ...usage, accounted: config.fixed + cache.used, permanent: cache.seed, cache: cache.used - cache.seed,
      baseBlocks: possible.size, survey: c.extent(possible), seeds: { ...seeds, ...areas(permanent) }, ready: { ...measured, ...areas(ready) }, loop, footpaths, incompleteCells: cache.entries.size - ready.size * 4,
      interiorKmPerInstalledGB: usage.installed ? +(measured.interiorKm * GB / usage.installed).toFixed(3) : 0,
      interiorKmPerSeedGB: cache.seed ? +(seeds.interiorKm * GB / cache.seed).toFixed(3) : 0,
    }, null, 2));
  } finally { unlock(); }
} else {
  console.log("npm run streets -- build | install | warm | preload | report | verify | compare | explain [--dir=city-live] [--threads=4]");
  console.log("build accepts --towers for Shibuya and --tower-plan=<district.json> for additional high rises");
  if (command && command !== "--help") process.exitCode = 1;
}
