// node bake/source/ring.ts <data dir> <pbf>: compiles the squares around the core in twelve parts, which have its origin. Parts
// that are there already are left alone. <data dir>/ring has the raw data of all of them.
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
const [data, pbf] = process.argv.slice(2).map(p => resolve(p)), here = import.meta.dirname, root = join(data, "city"), t = performance.now();
const parts: number[][] = []; for (let c = 51; c < 67; c += 4) parts.push([44, 48, c, c + 3], [34, 37, c, c + 3]); for (const [a, b] of [[51, 54], [63, 66]]) parts.push([38, 40, a, b], [41, 43, a, b]);
const run = (heap: number, ...args: string[]) => execFileSync(process.execPath, [`--max-old-space-size=${heap}`, ...args], { env: { ...process.env, CITY_ROOT: root }, stdio: ["ignore", "ignore", "inherit"] });
for (const [r0, r1, c0, c1] of parts) {
  const name = `ring_${r0}_${c0}`, raw = join(root, "raw", name); if (existsSync(join(root, "tiles", name, "manifest.json"))) continue; mkdirSync(join(raw, "plateau"), { recursive: true });
  const codes = new Set<string>(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) codes.add(`5339${Math.floor(r / 10)}${Math.floor(c / 10)}${r % 10}${c % 10}`);
  // Two wards' copies of a square are the same file.
  for (const f of readdirSync(join(data, "ring", "plateau"))) if (codes.has(f.slice(0, 8)) && /_(bldg|tran|brid)\.gml$/.test(f) && !existsSync(join(raw, "plateau", f))) linkSync(join(data, "ring", "plateau", f), join(raw, "plateau", f));
  if (!existsSync(join(raw, "dem"))) symlinkSync(join(data, "ring", "dem"), join(raw, "dem"), "junction");
  const s = 80 / 120 / 80, w = 1 / 80; if (!existsSync(join(raw, "osm_poi.json"))) run(9000, join(here, "extract.ts"), pbf, raw, String(35 + 1 / 3 + r0 * s), String(139 + c0 * w), String(35 + 1 / 3 + (r1 + 1) * s), String(139 + (c1 + 1) * w));
  run(12000, join(here, "../../engine/tools/city/pipeline/compile.mjs"), "--area=centre", `--squares=${r0},${r1},${c0},${c1}`, `--name=${name}`);
  console.log(`${name} after ${((performance.now() - t) / 1000).toFixed(0)} s`);
}
console.log("done");
