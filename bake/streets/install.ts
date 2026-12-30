// A street installation holds one copy of the distant city and kit, the compact inputs
// of the cell generator and a bounded directory of ready-to-render cells.
import { createHash } from "node:crypto";
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PackIndex } from "@threert/three/virtual";
import type { CellData } from "../city/cell-worker.ts";
import { readArchive, writeArchive } from "./archive.ts";
import { settingLight } from "../../src/fixtures.ts";
import { pedestrianPaths, type PedestrianWay } from "../../src/promenade.ts";

export const GB = 1_000_000_000;
export const maximum = 100 * GB;
// The byte format can stay the same when buildings, props and wear change.
// Bump this when a newly generated cell would disagree with an installed one.
export const rules = "frontage-10";
/** Opt in once at creation so streaming and offline generation agree. */
export const walkRules = "frontage-12-walk";
// A pilot may select one cell by its normal streaming identifier. Keep
// its scope in the rule stamp, so online generation, a resume and a
// replay all agree even if the CLI flags are no longer present.
const cellName = /^(?:0|-?[1-9]\d{0,6})_(?:0|-?[1-9]\d{0,6})$/;
export function lightingScope(args: readonly string[]): boolean | string {
  const flags = args.filter(a => a === "--walk-lighting" || a.startsWith("--walk-lighting="));
  if (!flags.length) return false;
  if (flags.length > 1) throw new Error("Choose one walking preview scope");
  if (flags[0] === "--walk-lighting") return true;
  const id = flags[0].slice("--walk-lighting=".length);
  if (!cellName.test(id)) throw new Error("Use --walk-lighting or --walk-lighting=x_z with a cell identifier");
  return id;
}
export function ruleFor(scope: boolean | string) {
  if (typeof scope === "boolean") return scope ? walkRules : rules;
  if (!cellName.test(scope)) throw new Error("Invalid walking preview cell");
  return walkRules+"@"+scope;
}
export function scopeOf(tag?: string) {
  if (tag === walkRules) return true;
  if (tag?.startsWith(walkRules+"@")) {
    const cell = tag.slice(walkRules.length+1);
    if (cellName.test(cell)) return cell;
  }
  return false;
}
export type Recipe = { version: 1; source: string; areas: string[]; rules?: string };
export function checkRules(recipe: Recipe) {
  if (recipe.rules !== rules && !scopeOf(recipe.rules)) throw new Error("Street modeling rules changed. Build in a new directory, or use STREET_THREADS=0 to view the installed cells.");
}
export type Install = Recipe & { limit: number; reserve: number; fixed: number; blocks: number };
export const json = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8"));
export function atomic(path: string, data: string | Uint8Array) {
  const tmp = path + ".tmp." + process.pid;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
}
export function sizeOf(path: string): number {
  const s = statSync(path);
  return s.isDirectory() ? readdirSync(path).reduce((n, leaf) => n + sizeOf(join(path, leaf)), 0) : s.size;
}
/** File bytes and filesystem allocation (512-byte st_blocks units). Charge
 *  each path in an installation once, including hard links to build inputs.
 *  The Windows file statistics API can leave st_blocks unavailable. */
export function diskUsage(path: string) {
  let installed = 0, allocated: number | null = process.platform === "win32" ? null : 0;
  function visit(file: string) {
    const s = statSync(file);
    if (allocated !== null) allocated = Number.isSafeInteger(s.blocks) && s.blocks >= 0 ? allocated + s.blocks * 512 : null;
    if (s.isDirectory()) for (const leaf of readdirSync(file)) visit(join(file, leaf));
    else installed += s.size;
  }
  visit(path);
  return { installed, allocated };
}
const assets = [
  "kit.json", "signs.bc7", "signs.json", "layers-a.bc7", "layers-a.bin", "layers-b.bin", "layers.json",
  "movers.json", "folk-a.bin", "folk-b.bin", "flow.bin", "flow.json", "ground.bin", "horizon.bin",
  "net.json", "screens.json", "terrain.bin", "tops.bin", "walk.bin",
];
export function copy(from: string, to: string) {
  const tmp = to + ".tmp." + process.pid;
  copyFileSync(from, tmp, constants.COPYFILE_FICLONE);
  renameSync(tmp, to);
}
/** A copied or resumed installation can be checked without the raw survey. */
export function sourceHash(dir: string, areas: string[]) {
  const hash = createHash("sha256");
  for (const name of areas) {
    const folder = join(dir, "tiles", name);
    for (const file of readdirSync(folder).sort()) if (/\.(bin|json)$/.test(file)) {
      hash.update(name + "/" + file).update(readFileSync(join(folder, file)));
    }
  }
  for (const file of ["survey.zst", "parts.zst", "city/kit.json", "city/signs.json"]) hash.update(readFileSync(join(dir, file)));
  return hash.digest("hex");
}
/** Existing surveys keep pedestrian streets separately from the motor
 * graph. Bring those small polylines into the runtime copy as well. */
export function streetNetwork(from: string, areas: string[]) {
  const raw = readFileSync(join(from,"net.json"));
  const paths = pedestrianPaths(areas.flatMap(dir => {
    const file = join(dir,"walks.json");
    return existsSync(file) ? [json<{ways:PedestrianWay[]}>(file)] : [];
  }));
  if (!paths.length) return raw;
  const net = JSON.parse(raw.toString("utf8"));
  if (JSON.stringify(net.promenades)===JSON.stringify(paths)) return raw;
  return Buffer.from(JSON.stringify({...net,promenades:paths}));
}

/** The distant meshes may still be baking while the first streets are built. */
export async function prepare(dir: string, from: string, tiles: string[], survey = join(from, "survey.zst"), walkLighting: boolean | string = false) {
  if (existsSync(join(dir, "recipe.json"))) throw new Error("This installation already has a recipe. Use a new directory for a different survey or kit.");
  const city = join(dir, "city");
  mkdirSync(city, { recursive: true });
  mkdirSync(join(dir, "cache"), { recursive: true });
  for (const name of assets) if (name!=="net.json") copy(join(from, name), join(city, name));
  atomic(join(city,"net.json"),streetNetwork(from,tiles));
  if(walkLighting){
    const { makeSettingLight }=await import("../city/setting-light.ts");
    atomic(join(city,settingLight.file),makeSettingLight());
  }
  const notice = "ROCKETBOX-LICENSE.md";
  if (existsSync(join(from, notice))) copy(join(from, notice), join(city, notice));
  const areas = tiles.map((src, i) => {
    const name = "area-" + i, dest = join(dir, "tiles", name);
    mkdirSync(dest, { recursive: true });
    for (const file of readdirSync(src).sort()) if (/\.(bin|json)$/.test(file)) {
      copy(join(src, file), join(dest, file));
    }
    return name;
  });
  copy(survey, join(dir, "survey.zst"));
  const { parts } = await import("../city/cell-worker.ts");
  writeArchive(join(dir, "parts.zst"), await parts(from));
  const recipe: Recipe = { version: 1, source: sourceHash(dir, areas), areas, rules: ruleFor(walkLighting) };
  atomic(join(dir, "recipe.json"), JSON.stringify(recipe));
  return recipe;
}
export function inputs(dir: string, recipe: Recipe): CellData {
  const out = join(dir, "city");
  return {
    walkLighting: scopeOf(recipe.rules),
    out, tiles: recipe.areas.map(a => join(dir, "tiles", a)).join("+"),
    pieces: json<PackIndex>(join(out, "kit.json")).meshes.map(m => m.name),
    shared: readArchive(join(dir, "survey.zst")), parts: readArchive(join(dir, "parts.zst")),
  };
}
export function recipeAt(dir: string) {
  const r = json<Recipe>(join(dir, "recipe.json"));
  if (r.version !== 1 || !r.areas.length || r.areas.some((a, i) => a !== "area-" + i)) throw new Error("Unknown street recipe");
  return r;
}
export function installation(dir: string): Install {
  const s = json<Install>(join(dir, "streets.json"));
  const recipe = recipeAt(dir);
  if (s.source !== recipe.source || s.rules !== recipe.rules || JSON.stringify(s.areas) !== JSON.stringify(recipe.areas) ||
      s.version !== 1 || ![s.fixed, s.limit, s.reserve, s.blocks].every(Number.isSafeInteger) || s.blocks < 1 ||
      s.fixed < 1 || s.reserve < 0 || s.fixed + s.reserve > s.limit || s.limit > maximum) throw new Error("Invalid installation or storage limit");
  return s;
}
