// node bake/source/coast.ts <extract.osm.pbf> <out.json> x0 z0 x1 z1: the sea, which the map knows only by its shore, as polygons
// for each tile of 256 m between two corners. A shore has the land on its left and the water on its right. ODbL.
import { writeFileSync } from "node:fs"; import clipping from "polygon-clipping"; import { read } from "./pbf.ts";
const [file, out, ...corners] = process.argv.slice(2), T = 256, [x0, z0, x1, z1] = corners.map((v, i) => (i < 2 ? Math.floor(+v / T) : Math.ceil(+v / T)) * T);
type P = [number, number]; const { lats, lons, ways, find } = read(file);
/** Metres from Shinjuku station, y to the north. */
const LAT = 35.6896, LON = 139.7005, M = 111132.95 - 559.85 * Math.cos(2 * LAT * Math.PI / 180) + 1.18 * Math.cos(4 * LAT * Math.PI / 180), K = 111412.88 * Math.cos(LAT * Math.PI / 180) - 93.5 * Math.cos(3 * LAT * Math.PI / 180), B = { x0, y0: -z1, x1, y1: -z0 };
// Pieces of the shore, joined end to end.
const shores = [...ways.values()].filter(w => w.tags.natural === "coastline").map(w => [...w.refs]), at = new Map(shores.map(s => [s[0], s])), used = new Set<number[]>(), chains: number[][] = [], ends = new Set(shores.map(s => s[s.length - 1]));
const follow = (s: number[]) => { const c = [...s]; used.add(s); for (let n = at.get(c[c.length - 1]); n && !used.has(n); n = at.get(c[c.length - 1])) { used.add(n); c.push(...n.slice(1)); } chains.push(c); };
for (const s of shores) if (!used.has(s) && !ends.has(s[0])) follow(s); for (const s of shores) if (!used.has(s)) follow(s);
// Cut at the box. `s`: how far round its edge a point is, clockwise from the north-west.
const W = B.x1 - B.x0, H = B.y1 - B.y0, round = ([x, y]: P) => Math.abs(y - B.y1) < 1e-6 ? x - B.x0 : Math.abs(x - B.x1) < 1e-6 ? W + B.y1 - y : Math.abs(y - B.y0) < 1e-6 ? W + H + B.x1 - x : 2 * W + H + y - B.y0, corner: P[] = [[B.x1, B.y1], [B.x1, B.y0], [B.x0, B.y0], [B.x0, B.y1]], stops = [W, W + H, 2 * W + H, 2 * (W + H)];
const isles: P[][] = [], open: P[][] = [], inside = ([x, y]: P) => x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1;
const cut = (a: P, b: P): [P, P] | undefined => { let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]]; for (const [p, q] of [[-d[0], a[0] - B.x0], [d[0], B.x1 - a[0]], [-d[1], a[1] - B.y0], [d[1], B.y1 - a[1]]]) { if (!p) { if (q < 0) return; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); } if (t0 >= t1) return; const e = (t: number): P => { const x = a[0] + d[0] * t, y = a[1] + d[1] * t; return [Math.abs(x - B.x0) < 1e-6 ? B.x0 : Math.abs(x - B.x1) < 1e-6 ? B.x1 : x, Math.abs(y - B.y0) < 1e-6 ? B.y0 : Math.abs(y - B.y1) < 1e-6 ? B.y1 : y]; }; return [e(t0), e(t1)]; };
for (const c of chains) {
  const p = c.map(find).filter(i => i >= 0).map((i): P => [(lons[i] - LON) * K, (lats[i] - LAT) * M]); if (p.length < 2) continue; const ring = c[0] === c[c.length - 1];
  if (p.every(inside)) { if (ring) isles.push(p.slice(0, -1)); else console.log(`a shore of ${p.length} points ends in the open at ${p[0]}`); continue; }
  // From outside, so that what a ring has inside is in one piece.
  let from = 0; if (ring) { from = p.findIndex(q => !inside(q)); p.pop(); } const n = p.length, steps = ring ? n : n - 1; let piece: P[] = [];
  for (let k = 0; k < steps; k++) { const e = cut(p[(from + k) % n], p[(from + k + 1) % n]); if (!e) { if (piece.length > 1) open.push(piece); piece = []; continue; } const l = piece[piece.length - 1]; if (!l || Math.hypot(l[0] - e[0][0], l[1] - e[0][1]) > 1e-3) { if (piece.length > 1) open.push(piece); piece = [e[0]]; } piece.push(e[1]); }
  if (piece.length > 1) open.push(piece);
}
// Along a shore with the water on the right, and on along the edge of the box, clockwise, to where the next shore begins.
const left = new Set(open), seas: P[][] = [];
while (left.size) { const first = left.values().next().value!, ring: P[] = []; let c = first; for (;;) { left.delete(c); ring.push(...c); const s = round(c[c.length - 1]); let next = first, best = Infinity; for (const q of [...left, first]) { const d = (round(q[0]) - s + 2 * (W + H)) % (2 * (W + H)); if (d < best) { best = d; next = q; } } for (let k = 0; k < 8; k++) { const d = stops[k % 4] + (k > 3 ? 2 * (W + H) : 0) - s; if (d > 0 && d < best) ring.push(corner[k % 4]); } if (next === first) break; c = next; } seas.push(ring); }
const close = (r: P[]): P[] => [...r, r[0]], area = (r: P[]) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2, islands = isles.filter(r => area(r) > 0);
console.log(`${shores.length} pieces of shore, ${open.length} across the box, ${islands.length} islands and ${isles.length - islands.length} basins`);
type Multi = P[][][]; let sea: Multi = seas.length ? clipping.union([close(seas[0])], ...seas.slice(1).map(r => [close(r)])) as Multi : []; const basins = isles.filter(r => area(r) < 0); if (basins.length) sea = clipping.union(sea as any, ...basins.map(r => [close(r)]) as any) as Multi; if (islands.length) sea = clipping.difference(sea as any, ...islands.map(r => [close(r)]) as any) as Multi;
// Halved again and again: a tile is cut out of little.
const tiles: Record<string, number[][][]> = {}; let sum = 0;
const share = (m: Multi, a: number, b: number, c: number, d: number) => { if (!m.length) return; if (c - a <= T && d - b <= T) { tiles[`${a / T}_${-d / T}`] = m.map(p => p.map(r => r.slice(0, -1).flatMap(([x, y]) => [+x.toFixed(2), +(-y).toFixed(2)]))); for (const p of m) sum += Math.abs(area(p[0])) - p.slice(1).reduce((s, r) => s + Math.abs(area(r)), 0); return; } const wide = c - a > d - b, h = wide ? a + Math.ceil((c - a) / T / 2) * T : b + Math.ceil((d - b) / T / 2) * T; for (const [e, f, g, i] of wide ? [[a, b, h, d], [h, b, c, d]] : [[a, b, c, h], [a, h, c, d]]) share(clipping.intersection(m as any, [[[e, f], [g, f], [g, i], [e, i], [e, f]]] as any) as Multi, e, f, g, i); };
share(sea, B.x0, B.y0, B.x1, B.y1); writeFileSync(out, JSON.stringify({ attribution: "© OpenStreetMap contributors, ODbL", tiles }));
console.log(`${(sum / 1e6).toFixed(1)} km² of sea in ${Object.keys(tiles).length} tiles`);
