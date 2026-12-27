// node bake/source/extract.ts <extract.osm.pbf> <raw dir> south west north east: what the city compiler asks of
// OpenStreetMap, cut out of a published extract instead: the same files as its queries give. ODbL.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { read, type Tags, type Way } from "./pbf.ts";
const [file, raw, s, w, n, e] = process.argv.slice(2), south = +s, west = +w, north = +n, east = +e, t0 = performance.now();

const { ids, lats, lons, tagged, ways, relations, find } = read(file);
console.log(`${ids.length} nodes, ${ways.size} ways, ${relations.length} relations, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
const inside = (i: number) => i >= 0 && lats[i] >= south && lats[i] <= north && lons[i] >= west && lons[i] <= east, near = new Set<number>(); for (const v of ways.values()) if (v.refs.some(q => inside(find(q)))) near.add(v.id);
const close = relations.filter(r => r.members.some(m => m.type === "way" ? near.has(m.ref) : m.type === "node" && inside(find(m.ref))));

// The queries of the city compiler, one statement a line: kind["key"], ["key"="value"] or ["key"~"^(a|b)$"].
const source = readFileSync(new URL("../../engine/tools/city/pipeline/fetch.mjs", import.meta.url), "utf8"); mkdirSync(raw, { recursive: true });
for (const [, name, body] of source.matchAll(/'(osm\w*\.json)': `([^`]*)`/g)) {
  const rules = [...body.matchAll(/^\s*(node|way|relation|nwr)((?:\["[^"]+"(?:[~=]"[^"]*")?\])+)\(\{bb\}\);/gm)].map(([, kind, f]) => ({ kind, tests: [...f.matchAll(/\["([^"]+)"(?:([~=])"([^"]*)")?\]/g)].map(([, k, op, v]) => { const re = op === "~" ? new RegExp(v) : undefined; return (t: Tags) => t[k] !== undefined && (!op || (re ? re.test(t[k]) : t[k] === v)); }) })), statements = body.split("\n").filter(l => l.includes("{bb}")).length;
  if (rules.length !== statements) throw new Error(`${name}: ${rules.length} of ${statements} statements understood`);
  const hit = (kind: string, t?: Tags) => !!t && rules.some(r => (r.kind === kind || r.kind === "nwr") && r.tests.every(f => f(t))), centre = body.includes("out center"), out = new Map<string, object>();
  const node = (id: number) => { const i = find(id); if (i >= 0) out.set(`n${id}`, { type: "node", id, lat: +lats[i].toFixed(7), lon: +lons[i].toFixed(7), ...(tagged.has(id) && { tags: tagged.get(id) }) }); }, way = (v?: Way) => { if (!v) return; out.set(`w${v.id}`, { type: "way", id: v.id, nodes: v.refs, tags: v.tags }); for (const q of v.refs) node(q); };
  const middle = (refs: number[]) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of refs) { const i = find(q); if (i < 0) continue; a = Math.min(a, lats[i]); b = Math.max(b, lats[i]); c = Math.min(c, lons[i]); d = Math.max(d, lons[i]); } return { lat: (a + b) / 2, lon: (c + d) / 2 }; };
  for (const [id, t] of tagged) if (hit("node", t) && inside(find(id))) node(id);
  for (const id of near) { const v = ways.get(id)!; if (hit("way", v.tags)) { if (centre) out.set(`w${id}`, { type: "way", id, center: middle(v.refs), tags: v.tags }); else way(v); } }
  for (const r of close) if (hit("relation", r.tags)) { const own = r.members.filter(m => m.type === "way").map(m => ways.get(m.ref)); if (centre) out.set(`r${r.id}`, { type: "relation", id: r.id, center: middle(own.flatMap(v => v?.refs ?? [])), tags: r.tags }); else { out.set(`r${r.id}`, { type: "relation", ...r }); for (const v of own) way(v); for (const m of r.members) if (m.type === "node") node(m.ref); } }
  writeFileSync(join(raw, name), JSON.stringify({ elements: [...out.values()] })); console.log(`${name}: ${out.size} elements`);
}
