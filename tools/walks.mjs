// node tools/walks.mjs <osm_extra.json> <tiles dir>: the streets that are closed to cars, as lines with their names, beside the tiles:
// walks.json. The compiled road graph has only what is driven on, and with that lacks most lanes of shops.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeProjection } from "../engine/tools/city/shared/geo.js";
const [raw, dir] = process.argv.slice(2), { origin, bounds: b } = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")), { elements } = JSON.parse(readFileSync(raw, "utf8")), proj = makeProjection(origin.lon, origin.lat);
const nodes = new Map(elements.filter(e => e.type === "node").map(e => [e.id, proj.project(e.lon, e.lat)])), ways = [], r = v => Math.round(v * 100) / 100;
for (const w of elements) {
  const t = w.tags ?? {}; if (w.type !== "way" || t.highway !== "pedestrian" || t.area === "yes" || (t.bridge && t.bridge !== "no") || (t.tunnel && t.tunnel !== "no") || t.indoor === "yes" || t.covered === "yes" || +t.layer || w.nodes[0] === w.nodes[w.nodes.length - 1]) continue;
  const pts = w.nodes.map(n => nodes.get(n)).filter(Boolean).filter(([x, z]) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ); if (pts.length > 1) ways.push({ name: t.name ?? null, pts: pts.flat().map(r) });
}
writeFileSync(join(dir, "walks.json"), JSON.stringify({ ways })); console.log(`${ways.length} streets on foot, ${ways.filter(w => w.name).length} with a name`);
