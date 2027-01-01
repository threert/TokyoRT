// npm run bake [-- <area> <part …>]: a city out of the survey data, into city/. What is there already is not made again, so that a
// larger part can be baked later on.  <part>: a name (tools/areas.ts), cells x0,z0,x1,z1, or all.
//   --preview [--only=crossing,bridge]   only the selected near cells, without flight or ray data
//   --city=<dir>      another directory: one is of one area
//   --people=<0 to 8>  how many sorts of people walk there; 8 if nothing is said, and 0 for a city of cars alone
//   --with=<file.glb>  somebody of your own, as often as you like: a skinned model with a walk (docs/DEVELOPMENT.md)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { STREETS } from "../src/preview/data.ts";
import { PARTS, area } from "./areas.ts";
import { pedestrians } from "./people.ts";
import { node, root } from "./step.ts";
const words = process.argv.slice(2), option = (n: string) => words.filter(w => w.startsWith(`--${n}=`)).map(w => w.slice(n.length + 3)), said = words.filter(w => !w.startsWith("--")), name = said[0] ?? "shibuya"; area(name);
const preview = words.includes("--preview"), only = option("only")[0]?.split(",");
if (preview && said.length > 1 || !preview && only) throw new Error("Use --preview --only=<street>,… to bake selected Web walks");
if (only && only.some(key => !STREETS.some(s => key === s.key))) throw new Error("Unknown Web walk");
const parts = said.length > 1 ? said.slice(1) : ["bridge"], city = option("city")[0] ?? (preview ? "out/bake-preview" : "city"), tiles = `data/city/tiles/${name}`, at = (f: string) => join(resolve(root, city), f), has = (f: string) => existsSync(at(f));
const boxes = preview ? STREETS.filter(p => !only || only.includes(p.key)).map(p => p.cells) : parts.flatMap(p => { if (p === "all") return []; if (PARTS[p]) return PARTS[p].boxes; const b = p.split(",").map(Number); if (b.length !== 4 || b.some(v => !Number.isInteger(v))) { console.error(`There is no part "${p}". There are:\n${Object.entries(PARTS).map(([n, q]) => `  ${n.padEnd(8)} ${q.about}`).join("\n")}\n  all      every cell of the area\n  or cells, from the first to the last: x0,z0,x1,z1`); process.exit(1); }
  // Four cells take the place of a block, or none does.
  return [[b[0] - (b[0] & 1), b[1] - (b[1] & 1), b[2] | 1, b[3] | 1]]; });
if (!existsSync(join(root, tiles, "walks.json"))) { console.error(`${tiles} is not complete: npm run data -- ${name}`); process.exit(1); }
if (preview && !has("preview-only.json") && (has("cells.ndjson") || has("world.json") || has("area.json"))) throw new Error("Choose an empty preview directory. Use preview:pack to slice an existing city.");
if (!preview && has("preview-only.json")) throw new Error("This is a preview bake. Choose another directory for the full city.");
mkdirSync(at(""), { recursive: true }); const was = has("area.json") ? (JSON.parse(readFileSync(at("area.json"), "utf8")) as { area: string }).area : undefined;
if (was && was !== name) { console.error(`${city}/ is a city of the area "${was}": give this one a directory of its own, --city=${city}-${name}`); process.exit(1); } writeFileSync(at("area.json"), JSON.stringify({ area: name }));
if (preview) writeFileSync(at("preview-only.json"), JSON.stringify({ version: 1 }));

const once = (f: string, what: string, script: string, args: string[], heap?: number) => { if (!has(f)) node(what, script, args, { heap }); };
once("layers.json", "surfaces", "bake/textures.ts", ["data/scans", city]); once("signs.json", "signs and posters", "bake/signs.ts", [city]);
node("parts", "bake/kit.ts", [city], { heap: 8000 });
const own = preview ? [] : ["model-y.glb", "sedan.glb"].map(f => join(root, "models", f)).filter(existsSync), asked = words.some(w => /^--(people|with)=/.test(w)), moved = has("movers.json") && !asked, walkers = preview || moved ? [] : await pedestrians(words, 8);
if (!moved) node("cars and people", "bake/movers.ts", [city, ...own, ...walkers], { heap: 8000 });
once("walk.bin", "lanes and pavements", "bake/net.ts", [tiles, city], 8000); once("ground.bin", "ground lighting and traffic", "bake/flow.ts", [tiles, city, "1"], 8000); once("screens.json", "screens", "bake/screens.ts", [tiles, city, "1"], 8000); if (!preview) once("horizon.bin", "the land to the horizon", "bake/horizon.ts", ["data/horizon", city]);
if (!preview) node("the area from afar", "bake/afar.ts", [tiles, city, "1"], { heap: 8000 });
node("cells", "bake/city.ts", [tiles, city], { heap: 8000, env: boxes.length ? { ONLY: boxes.map(b => b.join(",")).join(" ") } : {} });
if (preview) {
  node("Web preview", "tools/web-preview.ts", [city, option("out")[0] ?? "out/preview", ...(only ? ["--only=" + only.join(",")] : [])]);
  console.log("\nNext: npm run preview:build");
  process.exit(0);
}
node("the index", "bake/world.ts", [tiles, city], { heap: 8000 });
console.log(`\nNext: npm run play${city === "city" ? "" : ` -- ${city}`}`);
