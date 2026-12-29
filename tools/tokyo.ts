// npm run data -- tokyo. Street detail in every survey uses the same inputs as in the centre.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { degrees, RINGS, TOKYO } from "./areas.ts";
import { node, root } from "./step.ts";

const data = join(root, "data"), pbf = join(data, "pbf/tokyo.osm.pbf"), tiles = (id: string) => join(data, "city/tiles", id), raw = (id: string) => join(data, "city/raw", id);
const have = (id: string) => existsSync(join(tiles(id), "manifest.json"));
if (!have("centre") || !existsSync(pbf) || !existsSync(join(tiles("centre"), "walks.json"))) node("the centre", "tools/data.ts", ["centre"]);
if (!TOKYO.every(have)) {
  const ring = join(data, "ring"), cat = join(data, "cat"), box = degrees([34, 48, 51, 66]);
  node("heights", "bake/source/land.ts", [ring, "elevation", ...[box[0] - 0.005, box[1] - 0.005, box[2] + 0.005, box[3] + 0.005].map(String)]);
  for (const squares of RINGS) {
    if (have(`ring_${squares[0]}_${squares[2]}`)) continue;
    node("catalogue", "bake/source/catalog.ts", [cat, ...squares.map(String)]);
    node("survey", "bake/source/fetch.ts", [ring, cat, ...squares.map(String), "bldg,tran,brid,frn,veg"]);
  }
  node("compile the surrounding areas", "bake/source/ring.ts", [data, pbf]);
}
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const rows = TOKYO.slice(1).map(id => ({ id, ...read(join(tiles(id), "manifest.json")).bounds }));
for (const { id } of rows) {
  if (existsSync(join(tiles(id), "walks.json"))) continue;
  node("pedestrian streets", "tools/walks.mjs", [join(raw(id), "osm_extra.json"), tiles(id)]);
}
// Read the PBF twice for the entire outer belt. Splitting it at the coast before joining shores leaves gaps at the boundaries.
const box = [Math.floor(Math.min(...rows.map(r => r.minX))), Math.floor(Math.min(...rows.map(r => r.minZ))), Math.ceil(Math.max(...rows.map(r => r.maxX))), Math.ceil(Math.max(...rows.map(r => r.maxZ)))];
const stage = join(data, "ring");
mkdirSync(stage, { recursive: true });
for (const kind of ["facts", "coast"]) {
  if (rows.every(r => existsSync(join(tiles(r.id), kind + ".json")))) continue;
  const path = join(stage, kind + ".json");
  node(kind, "bake/source/" + kind + ".ts", [pbf, path, ...box.map(String)], { heap: 9000 });
  const all = read(path);
  for (const r of rows) {
    const inside = ({ x, z }: { x: number; z: number }) => x >= r.minX && z >= r.minZ && x < r.maxX && z < r.maxZ;
    const keep = ([key]: [string, unknown]) => {
      const [x, z] = key.split("_").map(v => +v * 256);
      return x < r.maxX && z < r.maxZ && x + 256 > r.minX && z + 256 > r.minZ;
    };
    const fields = kind === "coast" ? { tiles: Object.fromEntries(Object.entries(all.tiles).filter(keep)) } : { stations: all.stations.filter(inside), buildings: all.buildings.filter(inside) };
    writeFileSync(join(tiles(r.id), kind + ".json"), JSON.stringify({ attribution: all.attribution, ...fields }));
  }
}
if(TOKYO.some(id=>!existsSync(join(tiles(id),"tenants.json"))))
  node("ground-floor businesses","bake/source/tenants.ts",[pbf,...TOKYO.map(tiles)],{heap:9000});
console.log(`${TOKYO.length} surveys ready`);
