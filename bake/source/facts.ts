// node bake/source/facts.ts <extract.osm.pbf> <out.json> x0 z0 x1 z1: what OpenStreetMap knows of single things, for the generators to
// go by where it does: names of stations, names, colours and materials of buildings. ODbL.
import { writeFileSync } from "node:fs";
import { makeProjection } from "../../engine/tools/city/shared/geo.js";
import { read } from "./pbf.ts";

const [file, out, ...box] = process.argv.slice(2), [x0, z0, x1, z1] = box.map(Number), { project } = makeProjection(139.7005, 35.6896), { lats, lons, tagged, ways, relations, find } = read(file);
const at = (refs: number[]): [number, number] | undefined => { let x = 0, z = 0, n = 0; for (const r of new Set(refs)) { const i = find(r); if (i < 0) continue; const [a, b] = project(lons[i], lats[i]); x += a; z += b; n++; } return n ? [+(x / n).toFixed(1), +(z / n).toFixed(1)] : undefined; };
const here = (p?: [number, number]): p is [number, number] => !!p && p[0] >= x0 && p[0] <= x1 && p[1] >= z0 && p[1] <= z1;
const stations: object[] = [], buildings: object[] = [], seen = new Set<string>();
for (const [id, t] of tagged) if ((t.railway === "station" || t.railway === "halt") && t.name) { const p = at([id]); if (here(p) && !seen.has(`${t.name}${t.operator}`)) { seen.add(`${t.name}${t.operator}`); stations.push({ name: t.name, by: t.operator ?? "", subway: t.station === "subway", x: p[0], z: p[1] }); } }
const keep = (refs: number[], t: Record<string, string>) => {
  if (!t.building || t.building === "no") return; const colour = t["building:colour"] ?? t["building:color"], material = t["building:material"] ?? t["building:cladding"] ?? t["building:facade:material"], name = t.name; if (!colour && !material && !name) return;
  const p = at(refs); if (here(p)) buildings.push({ x: p[0], z: p[1], ...(name && { name }), ...(colour && { colour }), ...(material && { material }), ...(t["building:levels"] && { levels: +t["building:levels"] }) });
};
for (const w of ways.values()) if (w.tags) keep(w.refs, w.tags as Record<string, string>);
for (const r of relations) if (r.tags) keep(r.members.filter(m => m.type === "way" && m.role !== "inner").flatMap(m => ways.get(m.ref)?.refs ?? []), r.tags as Record<string, string>);
writeFileSync(out, JSON.stringify({ attribution: "© OpenStreetMap contributors, ODbL", stations, buildings })); console.log(`${stations.length} stations, ${buildings.length} buildings: ${buildings.filter((b: any) => b.name).length} with a name, ${buildings.filter((b: any) => b.colour).length} with a colour, ${buildings.filter((b: any) => b.material).length} with a material`);
