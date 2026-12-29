// npm run data [-- <area>]: all that the city is made from, into data/. What is there already is not fetched again.
// data/scans  relief scans, Poly Haven           data/horizon  the land as far as Mt. Fuji, GSI      data/cat  what PLATEAU has
// data/pbf    an extract of OpenStreetMap         data/city/raw/<area>  buildings, roads, heights     data/city/tiles/<area>  compiled
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { area, codes, degrees } from "./areas.ts";
import { download, node, root } from "./step.ts";
if (process.argv[2] === "tokyo") { await import("./tokyo.ts"); process.exit(0); }
const name = process.argv[2] ?? "shibuya", { squares, heap } = area(name), box = degrees(squares), data = join(root, "data"), raw = `data/city/raw/${name}`, tiles = `data/city/tiles/${name}`, pbf = "data/pbf/tokyo.osm.pbf", there = (f: string) => existsSync(join(root, f));
if (!there("engine/tools/city/pipeline/compile.mjs")) { console.error("The engine is missing: npm run setup"); process.exit(1); }

node("relief scans, 0.3 GB", "bake/source/scans.ts", ["data/scans"]);
node("the land to the horizon", "bake/source/land.ts", ["data/horizon", "horizon"]);
node("what PLATEAU has", "bake/source/catalog.ts", ["data/cat", ...squares.map(String)]);
// A little more than the squares: a height at their edge is between two tiles.
node("heights", "bake/source/land.ts", [raw, "elevation", ...[box[0] - 0.005, box[1] - 0.0045, box[2] + 0.005, box[3] + 0.0045].map(v => v.toFixed(4))]);
node("buildings, roads and bridges", "bake/source/fetch.ts", [raw, "data/cat", ...squares.map(String), "bldg,tran,brid,frn,veg"]);
const got = new Set(readdirSync(join(root, raw, "plateau")).map(f => f.slice(0, 8))), missing = codes(squares).filter(c => !got.has(c)); if (missing.length) { console.error(`Nothing came for ${missing.join(", ")}: run this again`); process.exit(1); }
if (!there(pbf)) await download("OpenStreetMap", "https://download.bbbike.org/osm/bbbike/Tokyo/Tokyo.osm.pbf", pbf);
const maps = ["osm.json", "osm_land.json", "osm_extra.json", "osm_poi.json"];
if (!maps.every(f => there(`${raw}/${f}`))) node("streets, trees and names of the area", "bake/source/extract.ts", [pbf, raw, ...box.map(v => v.toFixed(6))], { heap: 9000 });
if (!there(`${tiles}/manifest.json`)) node("compiling", "engine/tools/city/pipeline/compile.mjs", ["--area=centre", ...(name === "centre" ? [] : [`--squares=${squares}`, `--name=${name}`])], { heap, env: { CITY_ROOT: join(data, "city") } });
// Beside the tiles: the sea, what the map knows of single buildings and stations, and the streets without cars.
const { bounds: b } = JSON.parse(readFileSync(join(root, tiles, "manifest.json"), "utf8")) as { bounds: Record<"minX" | "minZ" | "maxX" | "maxZ", number> }, corners = [b.minX, b.minZ, b.maxX, b.maxZ].map(v => String(Math.round(v)));
if (!there(`${tiles}/coast.json`)) node("the sea", "bake/source/coast.ts", [pbf, `${tiles}/coast.json`, ...corners], { heap: 9000 });
if (!there(`${tiles}/facts.json`)) node("stations and buildings by name", "bake/source/facts.ts", [pbf, `${tiles}/facts.json`, ...corners], { heap: 9000 });
if (!there(`${tiles}/walks.json`)) node("streets on foot", "tools/walks.mjs", [`${raw}/osm_extra.json`, tiles]);
if (!there(`${tiles}/tenants.json`)) node("ground-floor businesses","bake/source/tenants.ts",[pbf,tiles],{heap:9000});
const size = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
console.log(`\n${name} is ready: ${(size(join(root, raw)) / 1e9).toFixed(1)} GB of survey data, ${(size(join(root, tiles)) / 1e6).toFixed(0)} MB compiled. Next: npm run bake${name === "shibuya" ? "" : ` -- ${name}`}`);
