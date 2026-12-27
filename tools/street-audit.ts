// The painted lines of the compiled streets against the Japanese standards for road markings: a report to run before and
// after a change to how the tiles are compiled. It reads the tiles and roads.json, and changes nothing. The bake takes the
// places of the stop lines from this paint and draws the lines themselves by rules of its own (bake/city/lanes.ts).
// The standards are cited by name: 道路標識、区画線及び道路標示に関する命令 (標識令), 警察庁「交通規制基準」 (規制基準).
//   node tools/street-audit.ts [--tiles=data/city/tiles/centre] [--bbox=minX,minZ,maxX,maxZ] [--json=file]
// (bbox in metres east and south of Shinjuku station.)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AREA, PROP, DECAL, decodeTile } from "../bake/city/tileformat.js";
import { PolyIndex, forEachAlong } from "../engine/tools/city/pipeline/landscape.mjs";

export type Box = { minX: number; minZ: number; maxX: number; maxZ: number };
export type Tile = { areas: { kind: number; polygons: ArrayLike<number>[][] }[]; props: { kind: number; variant: number; x: number; z: number }[] };
export type Edge = { highway: string; bridge?: number; tunnel?: number; pts: number[] };
export type Input = { tiles: Tile[]; edges: Edge[]; bbox?: Box | null };
/** A row of the report: `measured` is its text, `values` the numbers (null where there was nothing to measure). */
export type Row = { id: string; item: string; standard: string; source: string; measured: string; value: number | null; values: Record<string, number | null>; unit: string; verdict: string };
export type Report = { rows: Row[]; edgeLines: { cls: string; width: string; km: number; anySide: number; bothSides: number }[] };

const MINOR = new Set(["residential", "unclassified", "living_street"]);
const MAJOR = new Set(["trunk", "primary", "secondary", "tertiary"]);
const WIDTHS: [number, number, string][] = [[0, 4, "< 4 m"], [4, 5.5, "4-5.5 m"], [5.5, 7, "5.5-7 m"], [7, 9, "7-9 m"], [9, 99, ">= 9 m"]];

const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
const f = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : "-");
const inBox = (b: Box | null | undefined, x: number, z: number) => !b || (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);

/** A grid of points for neighbour queries. */
class Grid<T extends { x: number; z: number }> {
  cells = new Map<string, T[]>();
  cell: number;
  constructor(cell: number, items: T[]) { this.cell = cell; for (const it of items) { const k = this.key(it.x, it.z); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k)!.push(it); } }
  key(x: number, z: number) { return Math.floor(x / this.cell) + "," + Math.floor(z / this.cell); }
  near(x: number, z: number, r: number): T[] {
    const out: T[] = [], c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++)
        for (const it of this.cells.get(i + "," + j) ?? []) if (Math.hypot(it.x - x, it.z - z) <= r) out.push(it);
    return out;
  }
}

// ---------------------------------------------------------------- the paint quads
type Quad = { x: number; z: number; ux: number; uz: number; len: number; wid: number; kind: number; ends: [string, string] };
export function paintQuads(tiles: Tile[], bbox?: Box | null): Quad[] {
  const out: Quad[] = [];
  for (const t of tiles) for (const a of t.areas) {
    if (a.kind !== AREA.MARK_WHITE && a.kind !== AREA.MARK_YELLOW) continue;
    for (const rings of a.polygons) {
      const r = rings[0];
      if (rings.length !== 1 || r.length !== 8) continue; // a quad: 4 points
      const p = [0, 1, 2, 3].map((i) => [r[i * 2], r[i * 2 + 1]]);
      const x = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, z = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
      if (!inBox(bbox, x, z)) continue;
      const s0 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), s1 = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]);
      const long = s0 >= s1 ? [p[0], p[1]] : [p[1], p[2]], len = Math.max(s0, s1), wid = Math.min(s0, s1);
      if (len < 1e-3) continue;
      const k = (q: number[]) => q[0].toFixed(2) + ":" + q[1].toFixed(2);
      const end = (q: number[], w: number[]) => [k(q), k(w)].sort().join("|");
      const ends: [string, string] = s0 >= s1 ? [end(p[1], p[2]), end(p[3], p[0])] : [end(p[0], p[1]), end(p[2], p[3])];
      out.push({ x, z, ux: (long[1][0] - long[0][0]) / len, uz: (long[1][1] - long[0][1]) / len, len, wid, kind: a.kind, ends });
    }
  }
  return out;
}
const isLine = (q: Quad) => q.wid >= 0.08 && q.wid <= 0.25 && q.len >= 0.5;
const isBar = (q: Quad) => q.wid >= 0.28 && q.wid <= 0.6;

/** Line pieces joined end to end (they share their end's two corners) into runs: [length, pieces, ends]. */
function chains(lines: Quad[]) {
  const byEnd = new Map<string, number[]>();
  lines.forEach((q, i) => q.ends.forEach((e) => { if (!byEnd.has(e)) byEnd.set(e, []); byEnd.get(e)!.push(i); }));
  const parent = lines.map((_, i) => i), find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (const ids of byEnd.values()) for (const i of ids.slice(1)) parent[find(i)] = find(ids[0]);
  const runs = new Map<number, Quad[]>();
  lines.forEach((q, i) => { const r = find(i); if (!runs.has(r)) runs.set(r, []); runs.get(r)!.push(q); });
  return [...runs.values()].map((qs) => {
    const len = qs.reduce((s, q) => s + q.len, 0);
    // the run's free ends: end keys used once
    const count = new Map<string, number>();
    for (const q of qs) for (const e of q.ends) count.set(e, (count.get(e) ?? 0) + 1);
    const free = [...count].filter(([, n]) => n === 1).map(([e]) => { const [a, b] = e.split("|").map((s) => s.split(":").map(Number)); return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 }; });
    return { len, qs, free, ux: qs[0].ux, uz: qs[0].uz };
  });
}

// ---------------------------------------------------------------- the audit
export function audit(input: Input): Report {
  const { tiles, edges, bbox } = input;
  const rows: Row[] = [];
  const num = (v: number | null | undefined) => (v != null && Number.isFinite(v) ? v : null);
  const row = (id: string, item: string, standard: string, measured: string, value: number | null, verdict: string, source: string, values: Record<string, number | null | undefined>, unit: string) =>
    rows.push({ id, item, standard, source, measured, value, values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, num(v)])), unit, verdict });
  const within = (v: number, lo: number, hi: number, tol = 0.005) => (!Number.isFinite(v) ? "no data" : v < lo - tol ? "under" : v > hi + tol ? "over" : "ok");

  // paint
  const quads = paintQuads(tiles, bbox);
  const lines = quads.filter(isLine), bars = quads.filter(isBar);
  const barGrid = new Grid(4, bars);
  const parallel = (a: Quad, b: Quad, cos = 0.98) => Math.abs(a.ux * b.ux + a.uz * b.uz) > cos;
  // zebra bars: 2.5-5 m long, with a parallel bar of the same length beside them at under 1.4 m
  const pitchOf = new Map<Quad, number>();
  for (const q of bars) {
    if (q.len < 2.5 || q.len > 5) continue;
    let best = Infinity;
    for (const o of barGrid.near(q.x, q.z, 1.4)) {
      if (o === q || !parallel(q, o) || Math.abs(o.len - q.len) > 0.3) continue;
      const along = Math.abs((o.x - q.x) * q.ux + (o.z - q.z) * q.uz);
      if (along < 0.3) best = Math.min(best, Math.hypot(o.x - q.x, o.z - q.z));
    }
    if (best < Infinity) pitchOf.set(q, best);
  }
  const zebra = [...pitchOf.keys()], stopLines = bars.filter((q) => !pitchOf.has(q) && q.len >= 1);
  // crossings: zebra bars grouped by neighbours
  const zGrid = new Grid(4, zebra), seen = new Set<Quad>(), crossings: { x: number; z: number; n: number }[] = [];
  for (const q of zebra) {
    if (seen.has(q)) continue;
    const group = [q]; seen.add(q);
    for (let i = 0; i < group.length; i++) for (const o of zGrid.near(group[i].x, group[i].z, 1.4)) if (!seen.has(o) && pitchOf.has(o)) { seen.add(o); group.push(o); }
    if (group.length >= 3) crossings.push({ x: group.reduce((s, g) => s + g.x, 0) / group.length, z: group.reduce((s, g) => s + g.z, 0) / group.length, n: group.length });
  }

  const lw = median(lines.map((q) => q.wid));
  row("lane-width", "Lane line width (102)", "0.10-0.15 m (標識令 別表第四; 規制基準 p.94 市街地)", `${f(lw)} m median of ${lines.length} line pieces`, lw, within(lw, 0.1, 0.15),
    "標識令 別表第四; 規制基準 p.94", { median: lw, pieces: lines.length }, "m");
  const runs = chains(lines), dashes = runs.filter((r) => r.len <= 8);
  const dashGrid = new Grid(8, dashes.flatMap((r) => r.free.map((p) => ({ ...p, r }))));
  const gaps: number[] = [];
  for (const r of dashes) {
    let best = Infinity;
    for (const p of r.free) for (const o of dashGrid.near(p.x, p.z, 15)) {
      if (o.r === r || Math.abs(o.r.ux * r.ux + o.r.uz * r.uz) < 0.97) continue;
      const d = Math.hypot(o.x - p.x, o.z - p.z), lat = Math.abs((o.x - p.x) * -r.uz + (o.z - p.z) * r.ux);
      if (d > 1 && lat < 0.15) best = Math.min(best, d);
    }
    if (best < Infinity) gaps.push(best);
  }
  const dl = median(dashes.map((r) => r.len)), dg = median(gaps);
  row("dash", "Lane line dash / gap", "6 m line, 9 m gap urban (規制基準 p.94); 標識令 allows l1 3-10 m, l2 (1-2) l1", `${f(dl, 1)} m / ${f(dg, 1)} m (median of ${dashes.length} dashes)`, dl,
    !Number.isFinite(dl) ? "no data" : Math.abs(dl - 6) < 0.5 && Math.abs(dg - 9) < 0.5 ? "ok" : dl >= 3 && dl <= 10 && dg >= dl * 0.95 && dg <= dl * 2.05 ? "within 標識令, not the urban standard" : "outside 標識令",
    "規制基準 p.94; 標識令", { dash: dl, gap: dg, dashes: dashes.length }, "m");

  // stop lines, with 止まれ's (within 8 m of a STOP symbol) apart
  const decals = tiles.flatMap((t) => t.props.filter((p) => p.kind === PROP.DECAL && inBox(bbox, p.x, p.z)));
  const stopText = new Grid(8, decals.filter((p) => p.variant === DECAL.STOP));
  const sw = median(stopLines.map((q) => q.wid)), swStop = median(stopLines.filter((q) => stopText.near(q.x, q.z, 8).length).map((q) => q.wid));
  row("stop-line", "Stop line width (203)", "0.30-0.45 m (標識令 別表第六)", `${f(sw)} m median of ${stopLines.length}; at 止まれ ${f(swStop)} m`, sw, within(sw, 0.3, 0.45),
    "標識令 別表第六", { median: sw, atStop: swStop, lines: stopLines.length }, "m");
  const zw = median(zebra.map((q) => q.wid)), zg = median(zebra.map((q) => pitchOf.get(q)! - q.wid)), zl = median(zebra.map((q) => q.len));
  row("zebra-bars", "Zebra bar width / gap (201)", "bar 0.45-0.50 m, gap 0.45-0.90 m (標識令 別表第六)", `${f(zw)} m / ${f(zg)} m (${zebra.length} bars, ${crossings.length} crossings)`, zw, within(zw, 0.45, 0.5) === "ok" && within(zg, 0.45, 0.9) === "ok" ? "ok" : "off",
    "標識令 別表第六", { bar: zw, gap: zg, bars: zebra.length, crossings: crossings.length }, "m");
  row("zebra-width", "Zebra crossing width (bar length)", ">= 4 m in principle, 3 m minimum (規制基準 p.77)", `${f(zl)} m`, zl, !Number.isFinite(zl) ? "no data" : zl >= 3.995 ? "ok" : zl >= 2.995 ? "short of 4 m" : "under 3 m",
    "規制基準 p.77", { length: zl }, "m");

  // edge line / 路側帯 line by road class and measured width
  const carriageway = new PolyIndex(24);
  for (const t of tiles) for (const a of t.areas) if (a.kind === AREA.CARRIAGEWAY) for (const rings of a.polygons) {
    carriageway.add(rings.map((r) => { const pts: [number, number][] = []; for (let i = 0; i + 1 < r.length; i += 2) pts.push([r[i], r[i + 1]]); return pts; }));
  }
  const lineGrid = new Grid(8, lines);
  const reach = (x: number, z: number, nx: number, nz: number, s: number) => { for (let d = 0.25; d <= 18; d += 0.25) if (!carriageway.has(x + nx * d * s, z + nz * d * s)) return d; return null; };
  const tally = new Map<string, { n: number; any: number; both: number }>();
  for (const e of edges) {
    const hw = e.highway;
    const cls = MINOR.has(hw) ? "minor" : MAJOR.has(hw) ? "major" : null;
    if (!cls || e.bridge || e.tunnel) continue;
    const pts: [number, number][] = [];
    for (let i = 0; i + 2 < e.pts.length; i += 3) pts.push([e.pts[i], e.pts[i + 2]]);
    forEachAlong(pts, 10, (x: number, z: number, dx: number, dz: number) => {
      if (!inBox(bbox, x, z) || !carriageway.has(x, z)) return;
      const nx = -dz, nz = dx, R = reach(x, z, nx, nz, 1), L = reach(x, z, nx, nz, -1);
      if (R == null || L == null) return;
      const w = R + L, cx = x + nx * (R - L) / 2, cz = z + nz * (R - L) / 2;
      if (w < 2.5) return;
      const sides = new Set<number>();
      for (const q of lineGrid.near(cx, cz, 7)) {
        if (Math.abs(q.ux * dx + q.uz * dz) < 0.96) continue;
        const t = (q.x - cx) * dx + (q.z - cz) * dz, o = (q.x - cx) * nx + (q.z - cz) * nz;
        if (Math.abs(t) <= 5.5 && Math.abs(o) >= Math.max(0.6, w / 2 - 2) && Math.abs(o) <= w / 2 + 0.3) sides.add(Math.sign(o));
      }
      const bucket = WIDTHS.find(([a, b]) => w >= a && w < b)![2], key = cls + "|" + bucket;
      const s = tally.get(key) ?? { n: 0, any: 0, both: 0 };
      s.n++; if (sides.size) s.any++; if (sides.size === 2) s.both++;
      tally.set(key, s);
    });
  }
  const edgeLines = [...tally].map(([k, s]) => { const [cls, width] = k.split("|"); return { cls, width, km: s.n * 10 / 1000, anySide: s.any / s.n, bothSides: s.both / s.n }; })
    .sort((a, b) => a.cls.localeCompare(b.cls) || WIDTHS.findIndex((w) => w[2] === a.width) - WIDTHS.findIndex((w) => w[2] === b.width));
  const minor = [...tally].filter(([k]) => k.startsWith("minor|")).reduce((s, [, v]) => ({ n: s.n + v.n, any: s.any + v.any }), { n: 0, any: 0 });
  const minorShare = minor.n ? minor.any / minor.n : NaN;
  row("rosoku", "路側帯 / edge line on minor roads (108 / 103)", "solid white 0.15-0.20 m, strip >= 0.5 m (標識令 別表第六; 規制基準 p.73)", `${f(minorShare * 100, 1)}% of ${f(minor.n * 10 / 1000, 1)} km sampled carry one`, minorShare,
    !Number.isFinite(minorShare) ? "no data" : minorShare < 0.05 ? "missing" : minorShare < 0.5 ? "partial" : "present",
    "標識令 別表第六; 規制基準 p.73", { share: minorShare, km: minor.n * 10 / 1000 }, "share of the km sampled");

  return { rows, edgeLines };
}

export function formatReport(r: Report, title: string): string {
  const out = [`# Street audit: ${title}`, "", "| Item | Standard (source) | Measured | Verdict |", "|---|---|---|---|"];
  for (const x of r.rows) out.push(`| ${x.item} | ${x.standard} | ${x.measured} | ${x.verdict} |`);
  out.push("", "Edge or 路側帯 line beside the carriageway, by road class and measured width (samples every 10 m):", "", "| Class | Width | km | Line on a side | Both sides |", "|---|---|---|---|---|");
  for (const e of r.edgeLines) out.push(`| ${e.cls} | ${e.width} | ${f(e.km, 1)} | ${f(e.anySide * 100, 1)}% | ${f(e.bothSides * 100, 1)}% |`);
  return out.join("\n");
}

if (import.meta.main) {
  const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const dir = arg("tiles") ?? "data/city/tiles/centre", b = arg("bbox")?.split(",").map(Number);
  const bbox = b && { minX: b[0], minZ: b[1], maxX: b[2], maxZ: b[3] };
  const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")), roads = JSON.parse(readFileSync(join(dir, m.roads), "utf8")), S = m.tileSize;
  const tiles = (m.tiles as { x: number; z: number; file: string }[]).filter((t) => !bbox || (t.x * S <= bbox.maxX && (t.x + 1) * S >= bbox.minX && t.z * S <= bbox.maxZ && (t.z + 1) * S >= bbox.minZ))
    .map((t) => decodeTile(new Uint8Array(readFileSync(join(dir, t.file))).buffer) as unknown as Tile);
  const report = audit({ tiles, edges: roads.edges, bbox });
  console.log(formatReport(report, `${m.name}, ${tiles.length} tiles`));
  const json = arg("json"); if (json) writeFileSync(json, JSON.stringify(report, null, 1));
}
