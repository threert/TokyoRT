// node tools/holds.ts [count] [seed]: walls that hold the ground beside a street, picked at random from the whole city, as cameras for
// tools/bench.mjs (CAMS=…): whether a rule holds where nobody looked.
import { City, Dice, GREEN, LOT, PARK, ROAD, WALK } from "../bake/city/data.ts";
const [count = "6", seed = "1"] = process.argv.slice(2), tiles = process.env.TILES ?? "data/city/tiles/centre", city = new City(tiles), { bounds: b } = city.manifest; city.number(); city.rasterize(1);
const d = new Dice(+seed, 5), cameras: Record<string, object> = {}, r = (v: number) => +v.toFixed(1), at: [number, number][] = [];
for (let t = 0; t < 4e6 && at.length < +count; t++) {
  const x = d.range(b.minX, b.maxX), z = d.range(b.minZ, b.maxZ); if (!city.stepped(x, z) || ![LOT, PARK].includes(city.kindAt(x, z)) || city.buildingAt(x, z)) continue;
  const gx = city.ground(x + 0.3, z) - city.ground(x - 0.3, z), gz = city.ground(x, z + 0.3) - city.ground(x, z - 0.3), l = Math.hypot(gx, gz); if (l / 0.6 < 1) continue; const u = gx / l, v = gz / l, low = city.ground(x - u * 4, z - v * 4); if (city.ground(x + u * 4, z + v * 4) - low < 2.4) continue;
  const s = d.chance(0.5) ? 1 : -1, w = d.range(6, 11), e = [x - u * w - v * s * w * 0.7, z - v * w + u * s * w * 0.7]; if (![ROAD, WALK].includes(city.kindAt(e[0], e[1]))) continue;
  let clear = true; for (let f = 0; f < 0.95; f += 0.04) { const X = e[0] + (x - e[0]) * f, Z = e[1] + (z - e[1]) * f; clear &&= !city.buildingAt(X, Z) && city.ground(X, Z) < city.ground(e[0], e[1]) + 1.4 && city.kindAt(X, Z) !== GREEN; } if (!clear || at.some(p => Math.hypot(p[0] - x, p[1] - z) < 600)) continue;
  at.push([x, z]); cameras[`w${at.length}`] = { set: "holds", eye: [r(e[0]), r(e[1]), 1.6], look: [r(x), r(z), r(Math.max(1, city.ground(x, z) - city.ground(e[0], e[1])))], fov: 62, reach: 90 };
}
console.log(JSON.stringify({ light: JSON.parse((await import("node:fs")).readFileSync("tools/bench.json", "utf8")).light, cameras }, null, 1));
