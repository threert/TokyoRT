// npm run bake [-- <area> <part …>]: a city out of the survey data, into city/. What is there already is not made again, so that a
// larger part can be baked later on.  <part>: a name (tools/areas.ts), cells x0,z0,x1,z1, or all.
//   --city=<dir>      another directory: one is of one area
//   --with=<file.glb>  whoever walks there, as often as you like: a skinned model with a walk (README.md)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PARTS, area } from "./areas.ts";
import { node, root } from "./step.ts";
const words = process.argv.slice(2), option = (n: string) => words.filter(w => w.startsWith(`--${n}=`)).map(w => w.slice(n.length + 3)), said = words.filter(w => !w.startsWith("--")), name = said[0] ?? "shibuya"; area(name);
const parts = said.length > 1 ? said.slice(1) : ["bridge"], city = option("city")[0] ?? "city", tiles = `data/city/tiles/${name}`, at = (f: string) => join(resolve(root, city), f), has = (f: string) => existsSync(at(f));
const boxes = parts.flatMap(p => { if (p === "all") return []; if (PARTS[p]) return PARTS[p].boxes; const b = p.split(",").map(Number); if (b.length !== 4 || b.some(v => !Number.isInteger(v))) { console.error(`There is no part "${p}". There are:\n${Object.entries(PARTS).map(([n, q]) => `  ${n.padEnd(8)} ${q.about}`).join("\n")}\n  all      every cell of the area\n  or cells, from the first to the last: x0,z0,x1,z1`); process.exit(1); }
  // Four cells take the place of a block, or none does.
  return [[b[0] - (b[0] & 1), b[1] - (b[1] & 1), b[2] | 1, b[3] | 1]]; });
if (!existsSync(join(root, tiles, "walks.json"))) { console.error(`${tiles} is not complete: npm run data -- ${name}`); process.exit(1); }
mkdirSync(at(""), { recursive: true }); const was = has("area.json") ? (JSON.parse(readFileSync(at("area.json"), "utf8")) as { area: string }).area : undefined;
if (was && was !== name) { console.error(`${city}/ is a city of the area "${was}": give this one a directory of its own, --city=${city}-${name}`); process.exit(1); } writeFileSync(at("area.json"), JSON.stringify({ area: name }));

const once = (f: string, what: string, script: string, args: string[], heap?: number) => { if (!has(f)) node(what, script, args, { heap }); };
once("layers.json", "surfaces", "bake/textures.ts", ["data/scans", city]); once("signs.json", "signs and posters", "bake/signs.ts", [city]);
node("parts", "bake/kit.ts", [city], { heap: 8000 });
const own = ["model-y.glb", "sedan.glb"].map(f => join(root, "models", f)).filter(existsSync), walkers = option("with").map(f => resolve(f)); for (const f of walkers) if (!existsSync(f)) { console.error(`${f} is not there`); process.exit(1); }
if (!has("movers.json") || walkers.length) node("cars and people", "bake/movers.ts", [city, ...own, ...walkers], { heap: 8000 });
once("walk.bin", "lanes and pavements", "bake/net.ts", [tiles, city], 8000); once("flow.json", "traffic from the air", "bake/flow.ts", [tiles, city, "1"], 8000); once("screens.json", "screens", "bake/screens.ts", [tiles, city, "1"], 8000); once("horizon.bin", "the land to the horizon", "bake/horizon.ts", ["data/horizon", city]);
node("the area from afar", "bake/afar.ts", [tiles, city, "1"], { heap: 8000 });
node("cells", "bake/city.ts", [tiles, city], { heap: 8000, env: boxes.length ? { ONLY: boxes.map(b => b.join(",")).join(" ") } : {} });
node("the index", "bake/world.ts", [tiles, city], { heap: 8000 });
console.log(`\nNext: npm run play${city === "city" ? "" : ` -- ${city}`}`);
