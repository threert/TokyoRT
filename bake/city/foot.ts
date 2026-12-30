// The foot of a building: what its walls stand on, how they meet the ground, and what lies between them and the street.
// Foundations with their flashing and vents, courses of stone, grit and weeds in the corner of wall and ground, beds,
// paving, low walls, steps, and the things that people keep there.
import { floorOf } from "./yards.ts";
import { cycle } from "./cycles.ts";
import { rail, type Rail, type RailPoint } from "@threert/sculpt";
import { fractal } from "@threert/sculpt";
import { MARKING, layer } from "../layers.ts";
import { look, raise, type Builder, type Look, type V3 } from "./build.ts";
import { CELL, Dice, GREEN, ISLAND, LOT, RAIL, ROAD, WALK, WATER, type Building, type City } from "./data.ts";
import { runs, type Facet, type Pt, type Volume } from "./mass.ts";
import { barrier, floor } from "./street.ts";
import { parkedCar } from "./stands.ts";
import { green, hedgeOf, low } from "./greens.ts";
import { walkway } from "./ground.ts";

export type FootKind = "house" | "flats" | "office" | "zakkyo" | "hall" | "glass";
export type FootStyle = { kind: FootKind; wall: Look; foot: Look; trim: Look; frame: number; pipe: number; shop: boolean };
/** What `face` found on each wall near the ground: openings that reach it, doors, and stretches that parts stand on. */
export type Marks = { /** Every opening: from, to, sill, head. */ holes: Map<Facet, [number, number, number, number][]>; gaps: Map<Facet, Pt[]>; doors: { f: Facet; u: number; w: number; out: number }[]; taken: Map<Facet, Pt[]> };
export const marks = (): Marks => ({ holes: new Map(), gaps: new Map(), doors: [], taken: new Map() });

type Strip = Pick<Facet,"x"|"z"|"tx"|"tz"|"w">;
type Opening = [number,number,number,number];
/** Survey buildings can have two overlapping skins just a few
 * centimetres apart. The skirting on either one must respect the
 * openings in both, including the part around a recessed step. */
export function skirtingCuts(f:Strip,holes:ReadonlyMap<Strip,Opening[]>){
  const out=[...(holes.get(f)??[])];
  for(const [g,list] of holes){
    if(g===f || !list.length)continue;
    const dot=f.tx*g.tx+f.tz*g.tz;
    if(Math.abs(dot)<.996)continue;
    const x=g.x-f.x,z=g.z-f.z,at=x*f.tx+z*f.tz;
    const offset=z*f.tx-x*f.tz,rate=g.tz*f.tx-g.tx*f.tz;
    // Two outlines can agree at the corner, then separate by several
    // decimetres over a long frontage. Require a common end of their
    // overlap and a shallow angle. Keep detached, parallel walls intact.
    const start=Math.max(0,Math.min(at,at+dot*g.w)),end=Math.min(f.w,Math.max(at,at+dot*g.w));
    const gap=(u:number)=>Math.abs(offset+rate*(u-at)/dot);
    const paired=end-start>4 && Math.abs(rate)<.025 && Math.min(gap(start),gap(end))<.055;
    const duplicate:Opening[]=[];
    for(const [l,r,b,t] of list){
      const a=Math.max(0,at+Math.min(dot*l,dot*r)),c=Math.min(f.w,at+Math.max(dot*l,dot*r));
      if(c<=a || gap((a+c)*.5)>(paired ? .52 : .225))continue;
      out.push([a,c,b,t]);
      if(paired&&gap((a+c)*.5)>.085)duplicate.push([a,c,b,t]);
    }
    // A narrow pier between adjoining shops has its own base. A second
    // copy on the diverging outer skin would leave an isolated bollard.
    duplicate.sort((p,q)=>p[0]-q[0]);
    for(let i=1;i<duplicate.length;i++){
      const [,l,b,t]=duplicate[i-1],[r,,B,T]=duplicate[i];
      if(l<r&&r-l<.29&&Math.min(t,T)-Math.max(b,B)>1.4)
        out.push([l,r,Math.max(b,B),Math.min(t,T)]);
    }
  }
  return out;
}
/** The distance recorded on the rounded rail includes the arc along
 * a corner, while shop dimensions run along the straight wall. Convert
 * from one to the other by projecting the jamb on the actual segments.
 * Unwrap the seam of a closed path against the unrounded distance. */
export function railStation(path:Rail,total:number,f:Strip,start:number,u:number){
  const x=f.x+u*f.tx,z=f.z+u*f.tz,expected=start+u;
  let answer=expected,best=Infinity;
  for(const [i,j] of path.spans){
    const a=path.points[i],c=path.points[j],dx=c.x-a.x,dz=c.y-a.y,dd=dx*dx+dz*dz;
    if(dd<1e-12)continue;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.y)*dz)/dd));
    const d=(x-a.x-t*dx)**2+(z-a.y-t*dz)**2;
    const extent=c.at-a.at+(path.closed&&c.at<a.at-1e-6?total:0);
    let point=a.at+t*extent;
    if(path.closed && total>0)point+=Math.round((expected-point)/total)*total;
    const score=d+.000001*(point-expected)**2;
    if(score<best){best=score;answer=point;}
  }
  return Math.abs(answer-expected)<1e-6?expected:answer;
}

export const mark = (m: Map<Facet, Pt[]>, f: Facet, a: number, c: number) => { const l = m.get(f); if (l) l.push([a, c]); else m.set(f, [[a, c]]); };

// ---- paths

/** The part of a path from `a` to `c`, in metres from its start; `total` closes a closed one. */
function between(path: Rail, a: number, c: number, total: number): Rail {
  const points: RailPoint[] = [], spans: [number, number][] = [], ids = new Map<string, number>();
  for (const shift of path.closed ? [0, total] : [0]) for (const [i, j] of path.spans) {
    const p = path.points[i], q = path.points[j], s = p.at + shift; let e = q.at + shift; if (e < s - 1e-6) e += total; if (e - s < 1e-6) continue;
    const t0 = Math.max(0, (a - s) / (e - s)), t1 = Math.min(1, (c - s) / (e - s)); if (t1 - t0 < 1e-6) continue;
    const at = (t: number, own: number) => { if (t > 0 && t < 1) { const l = Math.hypot(p.nx + (q.nx - p.nx) * t, p.ny + (q.ny - p.ny) * t) || 1; return points.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, nx: (p.nx + (q.nx - p.nx) * t) / l, ny: (p.ny + (q.ny - p.ny) * t) / l, at: s + (e - s) * t }) - 1; } const k = `${own}|${shift}`; let n = ids.get(k); if (n === undefined) ids.set(k, n = points.push({ ...path.points[own], at: t ? e : s }) - 1); return n; };
    spans.push([at(t0, i), at(t1, j)]);
  }
  return { closed: false, points, spans };
}
/** Where a path is after `t` metres, and which way its outside is. */
function locate(path: Rail, t: number): [number, number, number, number] {
  for (const [i, j] of path.spans) { const p = path.points[i], q = path.points[j]; if (t <= q.at + 1e-6 && q.at > p.at) { const k = Math.max(0, (t - p.at) / (q.at - p.at)); return [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.nx + (q.nx - p.nx) * k, p.ny + (q.ny - p.ny) * k]; } }
  const p = path.points[path.points.length - 1]; return [p.x, p.y, p.nx, p.ny];
}
/** What is left of [a, c] beside the given stretches. */
function rest(a: number, c: number, cut: Pt[], least = 0.05): Pt[] {
  const out: Pt[] = []; let at = a; for (const [s, e] of [...cut].sort((p, q) => p[0] - q[0])) { if (s > at + least) out.push([at, Math.min(s, c)]); at = Math.max(at, e); if (at >= c) break; } if (c > at + least) out.push([at, c]); return out;
}

// ---- where the lot ends

type Edges = { grid: Map<number, number[]>; fences: number[] };
const parked = new WeakMap<Builder, Pt[]>(), known = new WeakMap<Builder, Edges>(), G = 8, key = (i: number, j: number) => (i + 20000) * 40009 + j + 20000;
/** The outlines of roads and pavements round a cell, and the fences of the survey. */
function edges(b: Builder, city: City): Edges {
  let e = known.get(b); if (e) return e; known.set(b, e = { grid: new Map(), fences: [] }); const M = 40;
  for (const t of city.around(b.ox, b.oz, b.ox + CELL, b.oz + CELL, M)) {
    for (const a of t.areas) if (a.kind <= 3) for (const p of a.polygons) for (const r of p) for (let i = 0; i < r.length; i += 2) {
      const k = (i + 2) % r.length, [ax, az, bx, bz] = [r[i], r[i + 1], r[k], r[k + 1]]; if (Math.max(ax, bx) < b.ox - M || Math.min(ax, bx) > b.ox + CELL + M || Math.max(az, bz) < b.oz - M || Math.min(az, bz) > b.oz + CELL + M) continue;
      for (let x = Math.floor(Math.min(ax, bx) / G); x <= Math.floor(Math.max(ax, bx) / G); x++) for (let z = Math.floor(Math.min(az, bz) / G); z <= Math.floor(Math.max(az, bz) / G); z++) { const l = e.grid.get(key(x, z)); if (l) l.push(ax, az, bx, bz); else e.grid.set(key(x, z), [ax, az, bx, bz]); }
    }
    for (let i = 0; i < t.walls.length; i += 5) { const w = t.walls; if (w[i + 4] < 0 && Math.abs(w[i] - b.ox - 32) < 80 && Math.abs(w[i + 1] - b.oz - 32) < 80) e.fences.push(w[i], w[i + 1], w[i + 2], w[i + 3]); }
  }
  return e;
}
/** Metres from a point to the first edge of a road or pavement. */
function toEdge(e: Edges, x: number, z: number, dx: number, dz: number, far: number): number {
  let best = far; for (let i = Math.floor(Math.min(x, x + dx * far) / G); i <= Math.floor(Math.max(x, x + dx * far) / G); i++) for (let j = Math.floor(Math.min(z, z + dz * far) / G); j <= Math.floor(Math.max(z, z + dz * far) / G); j++) { const l = e.grid.get(key(i, j)); if (l) for (let k = 0; k < l.length; k += 4) { const ex = l[k + 2] - l[k], ez = l[k + 3] - l[k + 1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) continue; const px = l[k] - x, pz = l[k + 1] - z, t = (px * ez - pz * ex) / det, s = (px * dz - pz * dx) / det; if (t > 0.02 && t < best && s >= -1e-6 && s <= 1 + 1e-6) best = t; } }
  return best;
}
const fenced = (e: Edges, x: number, z: number, r: number) => { const f = e.fences; for (let i = 0; i < f.length; i += 4) { const dx = f[i + 2] - f[i], dz = f[i + 3] - f[i + 1], t = Math.min(1, Math.max(0, ((x - f[i]) * dx + (z - f[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(f[i] + dx * t - x, f[i + 1] + dz * t - z) < r) return true; } return false; };

// ---- looks

const CONCRETE = [0xa19d94, 0x949189, 0xaeaaa0], STONES = [0x6b6764, 0x4a4745, 0x8d8780, 0x7a6358, 0x5a5f63, 0x9b9488], GRIT = look(0x6f6556, layer.soil, 1), MOSS = look(0x5b6638, layer.soil, 1), SOIL = look(0x483a2b, layer.soil, 1), GRAVEL = [0xa8a59d, 0x8f8b84, 0xb5aa98], KERB = look(0x9a968d, layer.concreteWorn, 0.92), JOINT = look(0x3c3a37, layer.concrete, 0.95);
const PAVING: [number, number][] = [[0x8f8a82, layer.paverSlab], [0x9a7f6d, layer.paverBlock], [0x77736e, layer.stonePave], [0x6a6765, layer.paverSlab], [0xa79c8c, layer.stonePave], [0x8d6a58, layer.paverBlock], [0xb0aaa0, layer.paverSlab]];
const tone = (m: Look, t: number): Look => ({ ...m, tint: m.tint.map(c => Math.max(0, Math.min(255, Math.round(c * t)))) as [number, number, number] });
/** Splashes and dust: thick at the ground, gone at half a metre. */
export const splash = (y: number) => y <= 0.02 ? 225 : Math.round(225 * Math.exp(-(y - 0.02) / 0.17));

export function feet(b: Builder, city: City, q: Building, s: FootStyle, v: Volume, m: Marks): number {
  if (v.y0 > q.base + 0.5) return 0;
  b.count("building");
  const d = new Dice(q.id, 71), seen = (f: Facet) => f.gap > 0.4, e = edges(b, city), list: { path: Rail; list: Facet[] }[] = runs(v.facets, q.base + 0.3, seen);
  for (const f of v.facets) if (f.outline && f.w > 0.3 && f.y0 < q.base + 0.4 && seen(f)) list.push({ path: rail([[f.x, f.z], [f.x + f.tx * f.w, f.z + f.tz * f.w]]), list: [f] });
  const type = s.kind === "house" ? "foundation" : s.kind === "hall" ? "stub" : s.kind === "glass" ? "steel" : d.weigh([[4, "stone"], [2, "tile"], [2, "mortar"]] as const), tall = type === "foundation" ? d.range(0.26, 0.44) : type === "stub" ? d.range(0.5, 0.85) : type === "steel" ? 0.14 : type === "stone" ? d.pick([0.3, 0.45, 0.62, 0.9]) : type === "tile" ? d.range(0.25, 0.5) : d.range(0.16, 0.3);
  const stone = tone(look(d.pick(STONES), layer.granite, 0.55), d.range(0.9, 1.1)), concrete = look(d.pick(CONCRETE), layer.concreteWorn, 0.93), metal = look(s.frame, layer.metal, 0.45, 0.6), vents = d.pick([0x8f9294, 0x4a4d50, 0xb9b6ac]);
  /** How far it stands out of the wall. */ let proud = 0;
  for (const { path, list: walls } of list) {
    const from: number[] = []; let total = 0; for (const f of walls) { from.push(total); total += f.w; }
    // Along a slope the top of the foot goes down in steps, each as long as the street lets it.
    const holes = walls.flatMap((f, i) => {
      const project=(u:number)=>railStation(path,total,f,from[i],u);
      return skirtingCuts(f,m.holes).map(([a,c,y0,y1])=>[project(a),project(c),y0,y1]);
    }), most = v.y1 - 0.4, runsAt: { a: number; c: number; y: number }[] = [];
    { const k = Math.max(1, Math.round(total / 0.5)), hs = Array.from({ length: k }, (_, i) => { const [x, z, nx, nz] = locate(path, (i + 0.5) * total / k); return Math.min(most, Math.max(q.base, floor(city, x + nx * 0.4, z + nz * 0.4))); }); let i0 = 0, lo = hs[0], hi = hs[0];
      for (let i = 1; i <= k; i++) { const l = Math.min(lo, hs[i] ?? 0), h = Math.max(hi, hs[i] ?? 0); if (i === k || (h - l > 0.34 && (i - i0) * total / k > 1.4)) { runsAt.push({ a: i0 * total / k, c: i * total / k, y: hi }); i0 = i; lo = hi = hs[i]; } else { lo = l; hi = h; } } }
    let rise = tall; for (const s of runsAt) for (const o of holes) if (o[0] < s.c && o[1] > s.a && o[2] > s.y + 0.2) rise = Math.min(rise, o[2] - s.y - 0.05);
    const ranges = runsAt.flatMap(s => rest(s.a, s.c, holes.filter(o => o[2] < s.y + rise + 0.02 && o[3] > s.y + 0.05).map(([a, c]): Pt => [a - 0.02, c + 0.02])).map(([a, c]) => ({ a, c, Y: s.y }))), yAt = (t: number) => (runsAt.find(s => t <= s.c) ?? runsAt[runsAt.length - 1]).y; let Y = 0;
    const belt = (p: Rail, section: Pt[], r: number, k: Look, dirt = true) => b.sweep(p, rail(section, { closed: true, radius: i => i === 1 || i === section.length - 1 ? r : 0, tolerance: 0.002 }), k, { at: raise(Y), caps: true, cavity: dirt ? splash : undefined });
    const block = (w: number, h: number, lean = 0): Pt[] => [[-0.012, h], [w - lean, h - lean * 0.6], [w, Math.min(h - 0.03, 0.34)], [w, Math.min(h - 0.06, 0.16)], [w, 0.05], [w, -0.95], [-0.012, -0.95]].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.004) as Pt[];
    let out = 0.02;
    for (const { a, c, Y: y } of ranges) {
      Y = y; const p = a <= 1e-6 && c >= total - 1e-6 && path.closed ? path : between(path, a, c, total); if (!p.spans.length) continue;
      if (type === "foundation") {
        out = 0.008; belt(p, block(out, rise), 0.002, concrete);
        // The flashing under the boards throws the rain clear of it.
        belt(p, [[-0.012, rise + 0.045], [0.006, rise + 0.045], [0.032, rise + 0.012], [0.032, rise - 0.002], [-0.012, rise - 0.002]], 0.002, metal, false);
      } else if (type === "stub") { out = 0.055; belt(p, block(out, rise, 0.03), 0.008, concrete); }
      else if (type === "steel") { out = 0.02; belt(p, block(out, rise), 0.003, look(0x8e9294, layer.metal, 0.35, 0.8)); }
      else if (type === "mortar") { out = 0.014; belt(p, block(out, rise, 0.006), 0.004, tone(concrete, 0.72)); }
      else if (type === "tile") { out = 0.026; belt(p, block(out, rise, 0.012), 0.01, tone({ ...s.foot, layer: layer.tileBorder }, 0.72)); }
      else {
        // Slabs, one by one, their joints open.
        out = 0.03; belt(p, block(0.012, rise - 0.006), 0.002, JOINT); const n = Math.max(1, Math.round((c - a) / (rise > 0.5 ? 0.75 : 0.6))), rows = rise > 0.7 ? 2 : 1;
        for (let k = 0; k < n; k++) for (let r = 0; r < rows; r++) { const o = r ? 0.5 : 0, x0 = Math.max(a, a + (k + o) * (c - a) / n), x1 = Math.min(c, a + (k + o + 1) * (c - a) / n), h1 = rise * (r ? 0.5 : 1), h0 = r || rows === 1 ? -0.95 : rise * 0.5; if (x1 - x0 < 0.04) continue; const w = between(path, x0 + 0.002, x1 - 0.002, total); if (w.spans.length) belt(w, h0 < 0 ? block(out, h1 - 0.003) : [[0, h1], [out, h1], [out, h0 + 0.003], [0, h0 + 0.003]], 0.005, tone(stone, 0.86 + 0.26 * d.next())); }
      }
      proud = Math.max(proud, out); b.count(`foot ${type}`); grit(b, city, path, a, c, out, d); b.count("foot grit");
    }
    if (type === "foundation" && rise > 0.27) walls.forEach((f, i) => { const n = Math.floor(f.w / 3.2); for (let k = 0; k < n; k++) { const u = (k + 0.5) * f.w / n; if (!clash([...(m.gaps.get(f) ?? []), ...runsAt.slice(1).map((s): Pt => [s.a - from[i], s.a - from[i]]), ...(m.taken.get(f) ?? [])], u - 0.3, u + 0.3)) b.put("foot.vent", ...point(f, u, out + 0.002, yAt(from[i] + u) + rise * 0.52 - 0.095), turnOf(f), { tint: vents }); } });
  }
  const open = (f: Facet) => m.doors.some(o => o.f === f) ? 0 : 1;
  for (const f of [...v.facets].sort((f, g) => open(f) - open(g))) if (!f.curved && f.w > 0.9 && f.y0 < q.base + 0.6 && f.gap > 0.55) { yard(b, city, q, s, f, m, e, new Dice(q.id, f.x * 4, f.z * 4)); b.count("foot yard"); }
  return proud;
}
const clash = (l: Pt[], a: number, c: number) => l.some(p => p[0] < c && p[1] > a), turnOf = (f: Facet) => Math.atan2(-f.tz, f.tx), point = (f: Facet, u: number, w: number, y: number): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w];

/** Dust, sand and moss that the wind and the rain leave in the corner of wall and ground; weeds in it. */
function grit(b: Builder, city: City, path: Rail, a: number, c: number, out: number, d: Dice) {
  const n = Math.max(1, Math.round((c - a) / 0.13)); let last = -1, ly = 0;
  for (let i = 0; i <= n; i++) {
    const [x, z, nx, nz] = locate(path, a + (c - a) * i / n), y = floor(city, x + nx * 0.3, z + nz * 0.3), k = fractal(x * 1.7, 0.3, z * 1.7, 3), w = out + 0.012 + 0.075 * Math.max(0, k + 0.35) ** 1.6 + 0.012 * d.next(), h = 0.007 + 0.016 * Math.max(0, k + 0.4), mossy = (nz < 0 ? 0.25 : -0.1) + fractal(x * 0.5 + 9, 0, z * 0.5, 2) > 0.12, m = tone(mossy ? MOSS : GRIT, 0.85 + 0.35 * d.next());
    const p = b.vertex(x + nx * (out - 0.004), y + h, z + nz * (out - 0.004), nx * 0.35, 0.94, nz * 0.35, m, 150), o = b.vertex(x + nx * w, y - 0.008, z + nz * w, nx * 0.2, 0.98, nz * 0.2, m, 60); void o;
    if (last >= 0 && Math.abs(y - ly) < 0.035) { b.tri(last, last + 1, p + 1); b.tri(last, p + 1, p); } last = p; ly = y;
    if (d.chance(0.035)) { const kind = city.kindAt(x + nx * 0.3, z + nz * 0.3); if (kind !== ROAD || d.chance(0.5)) { const t = Math.atan2(nx, nz), tint = d.pick([0xffffff, 0xf0e2b0, 0xd9e6c0, 0xe8cf9a]); b.put(d.weigh([[4, "leaf.weed3"], [2, "leaf.weed1"], [1.6, "leaf.weed2"]] as const), x + nx * (out + 0.02), y, z + nz * (out + 0.02), t, { s: d.range(0.7, 1.35), tint }); } }
  }
}

/** Ground that a wall has already laid: where two walls look at the same ground, the later one stops at it. */
type Land = { ring: Pt[]; box: [number, number, number, number]; /** Paving before a shop: how it looks, and how high it is over the lot. */ paved?: { look: Look; top: number } };
const lands = new WeakMap<Builder, Land[]>();
const land = (ring: Pt[]): Land => ({ ring, box: [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))] });
const onLand = ({ ring, box }: Land, x: number, z: number) => { if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return false; let is = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if (az > z !== bz > z && x < ax + (z - az) / (bz - az) * (bx - ax)) is = !is; } return is; };

/** What the paving of two walls leaves open between them, at a corner or where three meet, is filled with the paving beside it. */
export function mend(b: Builder, city: City) {
  const all = lands.get(b) ?? [], G = 0.25, done = new Set<string>(), covered = (x: number, z: number) => all.some(l => onLand(l, x, z)), round = Array.from({ length: 8 }, (_, i): Pt => [Math.cos(i * Math.PI / 4) * 0.55, Math.sin(i * Math.PI / 4) * 0.55]);
  for (const { box, paved } of all) if (paved) for (let i = Math.floor((box[0] - 0.8) / G); i * G < box[2] + 0.8; i++) for (let j = Math.floor((box[1] - 0.8) / G); j * G < box[3] + 0.8; j++) {
    const x = (i + 0.5) * G, z = (j + 0.5) * G, id = `${i},${j}`; if (done.has(id)) continue; done.add(id); const k = city.kindAt(x, z); /* Kinds are known by the half metre: a corner of a lot may count as pavement. */ if ((k !== LOT && !(k === WALK && round.some(([u, v]) => city.kindAt(x + u, z + v) === LOT))) || city.buildingAt(x, z) || covered(x, z)) continue;
    let near = 0; for (const [u, v] of round) if (city.kindAt(x + u, z + v) === WALK || city.buildingAt(x + u, z + v) || covered(x + u, z + v)) near++; if (near < 6) continue; const r = G * 0.62, y = (u: number, v: number) => city.ground(x + u, z + v) + 0.1 + paved.top - 0.004, q = ([[-r, -r], [-r, r], [r, r], [r, -r]] as Pt[]).map(([u, v]): V3 => [x + u, y(u, v), z + v]); b.quad(q[0], q[1], q[2], q[3], round.some(([u, v]) => city.kindAt(x + u, z + v) === WALK) ? walkway(x, z) : paved.look);
  }
}
/** Between the wall and the street, or the neighbour. */
function yard(b: Builder, city: City, q: Building, s: FootStyle, f: Facet, m: Marks, e: Edges, d: Dice) {
  // Past its end the wall's ground goes on round the corner, to where the next wall's begins: a fan, `fan` metres long.
  const FAR = 7, bend = f.next ? Math.atan2(f.next.nx * f.tx + f.next.nz * f.tz, f.next.nx * f.nx + f.next.nz * f.nz) : 0; let fan = 1; const flat = (u: number, w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w];
  const out = (u: number): Pt => { if (u <= f.w) return [f.nx, f.nz]; const t = Math.min(1, (u - f.w) / fan) * bend, c = Math.cos(t), s = Math.sin(t); return [f.nx * c + f.tx * s, f.nz * c + f.tz * s]; };
  const P = (u: number, w: number): Pt => { if (u <= f.w) return flat(u, w); const [nx, nz] = out(u), [x, z] = flat(f.w, 0); return [x + nx * w, z + nz * w]; }, lot = (u: number, w: number) => { const [x, z] = P(u, w); return city.ground(x, z) + 0.1; }, turn = turnOf(f);
  let street = 0, count = 0; const laid = lands.get(b) ?? []; lands.set(b, laid);
  const near = laid.filter(({ box: o }) => { const x = [flat(-8, 0), flat(f.w + 8, 0), flat(-8, FAR), flat(f.w + 8, FAR)]; return o[0] < Math.max(...x.map(p => p[0])) && o[2] > Math.min(...x.map(p => p[0])) && o[1] < Math.max(...x.map(p => p[1])) && o[3] > Math.min(...x.map(p => p[1])); }), theirs = (u: number, w: number) => near.length > 0 && near.some(l => onLand(l, ...P(u, w))), barred = new Set<number>();
  /** Metres of our own ground before the wall. */
  const reach = (u: number) => { if (theirs(u, 0.05) || theirs(u, 0.25)) { barred.add(u); return 0.03; } const [x, z] = P(u, 0.03), edge = toEdge(e, x, z, ...out(u), FAR); let w = 0.35, common = 0, all = 0; for (; w < edge; w += 0.25) { if (theirs(u, w)) { let lo = w - 0.25, hi = w; for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2; if (theirs(u, mid)) hi = mid; else lo = mid; } return lo; } const [px, pz] = P(u, w), id = city.buildingAt(px, pz); if (id && (id !== q.id || w > 1)) break; const k = city.kindAt(px, pz); if (k === GREEN || k === WATER || k === RAIL) break; all++; if (k === ROAD || k === WALK || k === ISLAND) common++; } if (common > all * 0.5) { count++; street++; return 0.03; } const open = w >= edge && edge < FAR; count++; if (open) street++; return open ? edge : Math.max(0.1, (w - 0.3) * (w < FAR - 0.5 ? 0.5 : 1)); };
  const ends: Pt = [f.a0 < -0.2 ? 0.7 : 0.02, f.w - (f.a1 < -0.2 ? 0.7 : 0.02)]; if (ends[1] - ends[0] < 0.6) return;
  const n = Math.max(2, Math.ceil((ends[1] - ends[0]) / 0.9)), us = Array.from({ length: n + 1 }, (_, i) => ends[0] + (ends[1] - ends[0]) * i / n), ds = us.map(reach), front = street > count * 0.6;
  // Round a corner between two streets the ground belongs to the wall that comes first.
  if (front && bend > 0.08 && bend < 2.6 && f.next && f.next.street > 0.5) { const g = f.next, more = toEdge(e, g.x + g.tx * 0.5 + g.nx * 0.03, g.z + g.tz * 0.5 + g.nz * 0.03, g.nx, g.nz, FAR); if (more < 5 && more > 0.3) { fan = Math.max(0.3, Math.max(more, ds[n]) * bend); const k = Math.max(2, Math.ceil(bend / 0.2)); us.push(f.w); ds.push(reach(f.w)); for (let i = 1; i <= k; i++) { const u = f.w + fan * i / k, r = reach(u); if (r > Math.max(ds[n], more) * 2.5 + 0.5) break; us.push(u); ds.push(r); } } }
  // The line at which the ground of another wall begins.
  for (let i = 0; i + 1 < us.length; i++) if (barred.has(us[i]) !== barred.has(us[i + 1])) { const at = barred.has(us[i]); let lo = us[i], hi = us[i + 1]; for (let k = 0; k < 6; k++) { const mid = (lo + hi) / 2, is = theirs(mid, 0.05) || theirs(mid, 0.25); if (is === at) lo = mid; else hi = mid; } if (hi - us[i] > 0.05 && us[i + 1] - hi > 0.05) { const add = [lo, hi]; us.splice(i + 1, 0, ...add); ds.splice(i + 1, 0, ...add.map(reach)); i += 2; } }
  const shut = us.flatMap((u, i): Pt[] => barred.has(u) ? [[us[i - 1] ?? u, us[i + 1] ?? u]] : []);
  const D = (u: number) => { let i = 0; while (i + 2 < us.length && us[i + 1] < u) i++; const t = Math.min(1, Math.max(0, (u - us[i]) / (us[i + 1] - us[i]))); return ds[i] + (ds[i + 1] - ds[i]) * t; }, least = (a: number, c: number) => { let r = Math.min(D(a), D(c)); us.forEach((u, i) => { if (u > a && u < c) r = Math.min(r, ds[i]); }); return r; }, most = (a: number, c: number) => Math.max(D(a), D(c), ...ds.filter((_, i) => us[i] > a && us[i] < c));
  const right = us[us.length - 1], knots = (a: number, c: number, step = 0.9) => { const l = [a, ...us.filter(u => u > a + 0.05 && u < c - 0.05), c]; return l.flatMap((u, i) => { if (!i) return [u]; const k = Math.max(1, Math.ceil((u - l[i - 1]) / step)); return Array.from({ length: k }, (_, j) => l[i - 1] + (u - l[i - 1]) * (j + 1) / k); }); };
  const own = (a: number, c: number, edge: (u: number) => number, w0 = 0) => { const l = knots(a, c, 9); laid.push(land([...l.map(u => P(u, w0)), ...l.reverse().map(u => P(u, edge(u)))])); return laid[laid.length - 1]; };
  /** A surface from the wall, or `w0` before it, to the edge, `h` over the lot. */
  const cover = (a: number, c: number, w0: number, edge: (u: number) => number, h: number, k: Look, bumpy = 0) => {
    const l = knots(a, c, bumpy ? 0.35 : 0.9); own(a, c, edge, w0); if (l.some(u => theirs(u, w0 + 0.02) || theirs(u, edge(u) - 0.02))) h += 0.012; const rows = Math.max(1, Math.ceil(Math.min(most(a, c), edge((a + c) / 2) - w0 + 1) / (bumpy ? 0.35 : 1.2))), base = b.pos.length / 3;
    for (const u of l) for (let j = 0; j <= rows; j++) { const w = w0 + (edge(u) - w0) * j / rows, [x, z] = P(u, w), y = (px: number, pz: number) => city.ground(px, pz) + 0.1 + h + (bumpy ? bumpy * fractal(px * 2.1, 0, pz * 2.1, 3) : 0), nx = bumpy ? (y(x - 0.05, z) - y(x + 0.05, z)) / 0.1 : 0, nz = bumpy ? (y(x, z - 0.05) - y(x, z + 0.05)) / 0.1 : 0, L = Math.hypot(nx, 1, nz); b.vertex(x, y(x, z), z, nx / L, 1 / L, nz / L, k, j === 0 ? 170 : 25); }
    for (let i = 0; i + 1 < l.length; i++) for (let j = 0; j < rows; j++) { const o = base + i * (rows + 1) + j; b.tri(o, o + 1, o + rows + 2); if (j || w0 > 0 || l[i] < f.w) b.tri(o, o + rows + 2, o + rows + 1); }
  };
  /** Kerb stones on the line `w(u)`. */
  const kerb = (a: number, c: number, w: (u: number) => number, up: number, k = KERB, wide = 0.1) => b.course(knots(a, c, 0.6).map(u => { const e = w(u), [x, z] = P(u, e); return [x, lot(u, e) + up, z]; }), wide, 0.2, () => tone(k, 0.88 + 0.2 * d.next()));
  const across = (u: number, w0: number, w1: number, up: number) => { const k = Math.max(1, Math.round((w1 - w0) / 0.6)); for (let i = 0; i < k; i++) { const a = w0 + (w1 - w0) * (i + 0.005) / k, c = w0 + (w1 - w0) * (i + 0.995) / k, [ax, az] = P(u, a), [cx, cz] = P(u, c); b.stone([ax, lot(u, a) + up, az], [cx, lot(u, c) + up, cz], 0.1, 0.2, tone(KERB, 0.88 + 0.2 * d.next())); } };
  const stones = (a: number, c: number, w: (u: number) => number, up: number) => { for (let u = a + 0.25; u < c; u += 0.5) { const [x, z] = P(u, w(u)); b.put("foot.gravel", x, lot(u, w(u)) + up - 0.004, z, turn + (d.chance(0.5) ? Math.PI : 0) + d.range(-0.1, 0.1), { s: d.range(0.9, 1.1), tint: 0xffffff }); } };
  const gaps = m.gaps.get(f) ?? [], taken = [...(m.taken.get(f) ?? [])], doors = m.doors.filter(o => o.f === f), home = s.kind === "house" || (s.kind === "flats" && !s.shop);
  const bays: Pt[] = [], free = ds.filter((_, i) => !barred.has(us[i])), depth = free.length ? Math.min(...free) : 0; let surface = (_: number) => 0;
  if (!front && depth > 2.9) park();
  if (!front) {
    // A strip along the wall: gravel, bare soil, or a slab with its joints.
    const w = Math.min(depth - 0.06, d.range(0.4, 0.75)); if (w > 0.16) {
      const kind = d.weigh([[home ? 4 : 1.5, "gravel"], [home ? 2 : 0.7, "soil"], [home ? 1.5 : 4, "slab"]] as const); for (const [a, c] of rest(ends[0], ends[1], [...gaps, ...shut], 0.4)) {
        if (kind === "slab") { own(a, c, () => w); const k = Math.max(1, Math.round((c - a) / 1.8)); for (let i = 0; i < k; i++) { const u0 = a + (c - a) * i / k + 0.004, u1 = a + (c - a) * (i + 1) / k - 0.004, [x, z] = P(u0, 0); b.slab([x, Math.max(lot(u0, w / 2), lot(u1, w / 2)), z], f.tx, f.tz, 0, u1 - u0, -0.2, 0.035, 0, w, tone(look(CONCRETE[0], layer.concreteWorn, 0.95), 0.85 + 0.2 * d.next()), { bevel: 0.01, skip: "db" }); } }
        else { cover(a, c, 0, () => w, 0.03, kind === "gravel" ? look(d.pick(GRAVEL), layer.gravel, 0.95) : SOIL, 0.025); if (depth > 0.5) kerb(a, c, () => w, 0.055, KERB, 0.08); if (kind === "gravel") stones(a, c, () => w * 0.55, 0.035); else growth(a, c, w, 0.5); }
      }
      surface = () => 0.035;
    }
  } else if (!home) {
    // Before shops and offices: paving of the house's own, up to the pavement's edge or with stones along a road.
    if (free.length && Math.max(...free) > 0.3) { const [c0, l0] = d.pick(PAVING), road = city.kindAt(...P(f.w / 2, D(f.w / 2) + 0.4)) === ROAD, top = road ? 0.035 : 0.045, /* A strip too narrow for stones of its own is laid together with the pavement. */ slim = !road && free.reduce((n, w) => n + w, 0) / free.length < 1.3, whole = floorOf(q, q.id), k = slim ? walkway(...P(f.w / 2, 0.5)) : /* One paving for all of a plot. */ whole.floor === "paved" ? whole.look : tone(look(c0, l0, 0.9), d.range(0.85, 1.08)); for (const [a, c] of rest(ends[0], right, shut, 0.3)) { /* Pavements are drawn on maps in steps; masons lay a straight course of wide stones, wherever a line comes near them. */ const even = (u: number) => { let n = 0, sum = 0; for (let e = -2.4; e <= 2.41; e += 0.4) { const w = 2.8 - Math.abs(e); sum += D(Math.min(right, Math.max(ends[0], u + e))) * w; n += w; } return sum / n; }; const l = knots(a, c, 0.6), mid = (a + c) / 2, mean = l.reduce((q, u) => q + even(u), 0) / l.length, lean = l.reduce((q, u) => q + (u - mid) * (even(u) - mean), 0) / Math.max(1e-6, l.reduce((q, u) => q + (u - mid) ** 2, 0)), straight = (u: number) => mean + lean * (u - mid), fair = !road && l.every(u => Math.abs(straight(u) - D(u)) < 0.9 && straight(u) > 0.12 && ![0.15, 0.5].some(o => { const [x, z] = P(u, straight(u) + o); return city.kindAt(x, z) === ROAD || theirs(u, straight(u) - 0.05); })), line = fair ? straight : (u: number) => Math.max(0.01, even(u));
      cover(a, c, 0, road ? u => Math.max(0.01, D(u) - 0.05) : slim ? u => Math.max(0.01, D(u) + 0.09) : line, top, k); laid[laid.length - 1].paved = { look: k, top };
      if (!road && !slim) kerb(a, c, line, top + 0.012, tone(KERB, 0.72), 0.26); if (road) kerb(a, c, u => Math.max(0.01, D(u) - 0.05), top + 0.003, tone(KERB, 0.9), 0.1); } surface = () => top; }
  } else {
    for (const o of doors) {
      const a = Math.max(ends[0], o.u - o.w / 2), c = Math.min(right, o.u + o.w / 2); if (c - a < 0.5 || least(a, c) < o.out + 0.15) continue; const [c0, l0] = d.pick(PAVING), way = tone(look(c0, l0, 0.9), d.range(0.8, 1.05)); cover(a, c, 0, u => D(u) - 0.05, 0.035, way); kerb(a, c, u => D(u) - 0.05, 0.038); across(a, 0, least(a, a) - 0.05, 0.05); across(c, 0, least(c, c) - 0.05, 0.05); taken.push([a - 0.1, c + 0.1]);
      { const w = D(o.u) - 0.32; if (w > o.out + 0.3) { const [x, z] = P(o.u + 0.25, w); b.put("foot.meter", x, lot(o.u + 0.25, w) + 0.038, z, turn, { tint: d.pick([0x4a6f96, 0x5d6266, 0x3f4245]) }); } }
      if (D(a) > 1.5 && a > 0.8 && d.chance(0.6)) { const w = D(a - 0.42) - 0.24, [x, z] = P(a - 0.42, w); if (!fenced(e, x, z, 0.5)) { b.put("foot.gatepost", x, lot(a - 0.42, w) + 0.01, z, turn, { tint: d.pick([0xd8d3c6, 0xb9b1a2, 0x8c7a6a, 0xc9c6c0, 0x6f6a66]) }); } }
      taken.push([a - 0.1, a + 0.1]);
    }
    const ways = doors.map((o): Pt => [o.u - o.w / 2 - 0.05, o.u + o.w / 2 + 0.05]);
    for (const [a, c] of rest(ends[0], right, [...ways, ...gaps, ...shut], 0.5)) {
      const deep = least(a, c), wide = most(a, c); if (wide < 0.4) continue;
      if (deep > 4.6 && c - a > 2.7 && s.kind === "house" && d.chance(0.6)) { const u = (a + c) / 2, w = deep - 2.35, [x, z] = P(u, w); if (!fenced(e, x, z, 2.4) && !city.buildingAt(x, z)) { const { piece, tint } = parkedCar(d, true); b.put(piece, x, lot(u, w), z, Math.atan2(-f.nz, f.nx) + (d.chance(0.4) ? Math.PI : 0) + d.range(-0.03, 0.03), { tint }); for (const g of [-0.62, 0.62]) { const [kx, kz] = P(u + g, 0.62); b.beam([kx - f.tx * 0.27, lot(u, 0.6) + 0.05, kz - f.tz * 0.27], [kx + f.tx * 0.27, lot(u, 0.6) + 0.05, kz + f.tz * 0.27], 0.13, 0.12, tone(KERB, 1), 0.02); } own(a, c, D); continue; } }
      const kind = d.weigh([[4, "gravel"], [3.4, "soil"], [1.4, "paved"]] as const), E = (u: number) => Math.max(0.02, D(u) - 0.06), top = kind === "paved" ? 0.035 : 0.04;
      cover(a, c, 0, E, top, kind === "gravel" ? look(d.pick(GRAVEL), layer.gravel, 0.95) : kind === "soil" ? SOIL : tone(look(...d.pick(PAVING), 0.9), d.range(0.8, 1.05)), kind === "paved" ? 0 : 0.035); kerb(a, c, E, 0.07); surface = () => top;
      if (kind === "gravel") { stones(a, c, u => Math.min(0.3, E(u) * 0.5), top); if (deep > 0.9) stones(a, c, u => E(u) - 0.2, top); } if (kind === "soil") growth(a, c, wide - 0.15, 1);
      // What keeps the street out.
      const [mx, mz] = P((a + c) / 2, D((a + c) / 2) - 0.15); if (deep > 0.95 && c - a > 1.1 && !fenced(e, mx, mz, 0.9)) {
        const bound = d.weigh([[3.4, "blocks"], [1.6, "both"], [2, "hedge"], [1.6, "fence"], [1.4, "none"]] as const), l = knots(a + 0.06, c - 0.06, 6), W = (u: number) => D(u) - 0.17, h = bound === "both" ? d.pick([0.4, 0.6]) : d.pick([0.6, 0.8, 1.0, 1.2]);
        for (let i = 0; i + 1 < l.length; i++) { const A = P(l[i], W(l[i])), C = P(l[i + 1], W(l[i + 1])); if (bound === "blocks" || bound === "both") barrier(b, city, ...A, ...C, 0, h); if (bound === "both" || bound === "fence") barrier(b, city, ...A, ...C, 2, bound === "both" ? 0.62 : d.pick([0.9, 1.1]), bound === "both" ? h + 0.05 : 0); if (bound === "hedge") { b.fences.push([...A, ...C]); const L = Math.hypot(C[0] - A[0], C[1] - A[1]), k = Math.max(1, Math.round(L / 0.85)); let sort = ""; for (let j = 0; j < k; j++) { const t = (j + 0.5) / k, x = A[0] + (C[0] - A[0]) * t, z = A[1] + (C[1] - A[1]) * t; b.put(j ? sort : sort = hedgeOf(d), x, floor(city, x, z), z, Math.atan2(-(C[1] - A[1]), C[0] - A[0]) + (j % 2) * Math.PI, { sx: L / k * 1.1, sy: h * 1.35, sz: 0.85, tint: d.pick([0xffffff, 0xe6ecd0, 0xf4e8d8]) }); } } }
      }
    }
  }
  /** Bays for cars on ground that nobody has built on: lines, stops, some of them taken. */
  function park() {
    const clear = (u: number) => { let w = 0.6; const y = city.ground(...P(u, w)); for (; w < 11.5; w += 0.5) { const [x, z] = P(u, w), id = city.buildingAt(x, z); if ((id && (id !== q.id || w > 1)) || city.kindAt(x, z) !== LOT || /* Nobody parks on a bank. */ Math.abs(city.ground(x, z) - y) > 0.12 + 0.12 * w) break; } return w; }, W = 2.5, L = 5, k = Math.floor((ends[1] - ends[0] - 0.4) / W); if (k < 2) return;
    const from = (ends[0] + ends[1] - k * W) / 2, line = look(0xd9d7cf, MARKING, 0.65), list = parked.get(b) ?? []; parked.set(b, list); let last = false;
    for (let i = 0; i <= k; i++) {
      const u = from + i * W, mid = u + W / 2, ok = i < k && [u + 0.1, mid, u + W - 0.1].every(v => clear(v) > L + 2.6) && !fenced(e, ...P(mid, 1), 1.4) && !fenced(e, ...P(mid, 4), 1.4) && !list.some(([x, z]) => { const [px, pz] = P(mid, 3.2); return Math.hypot(px - x, pz - z) < 5.6; });
      if (ok || last) for (let j = 0; j < 5; j++) { const w0 = 0.95 + j, [ax, az] = P(u - 0.05, w0), [bx, bz] = P(u + 0.05, w0), [cx, cz] = P(u + 0.05, w0 + 1), [dx, dz] = P(u - 0.05, w0 + 1), y = (x: number, z: number) => city.ground(x, z) + 0.108; b.quad([ax, y(ax, az), az], [dx, y(dx, dz), dz], [cx, y(cx, cz), cz], [bx, y(bx, bz), bz], line); }
      if (ok) {
        bays.push(P(mid, 3.2)); for (const g of [-0.55, 0.55]) { const [x0, z0] = P(mid + g - 0.28, 1.25), [x1, z1] = P(mid + g + 0.28, 1.25), y = Math.max(city.ground(x0, z0), city.ground(x1, z1)) + 0.22; b.stone([x0, y, z0], [x1, y, z1], 0.14, 0.2, tone(KERB, 1.05), 0.03); }
        if (d.chance(0.55)) { const { piece, tint, long } = parkedCar(d), [x, z] = P(mid + d.range(-0.16, 0.16), 1.05 + long / 2 + d.range(-0.1, 0.25)); b.put(piece, x, city.ground(x, z) + 0.1, z, Math.atan2(-f.nz, f.nx) + (d.chance(0.35) ? Math.PI : 0) + d.range(-0.03, 0.03), { tint }); }
      }
      last = ok;
    }
    list.push(...bays);
  }
  /** What grows in a bed: the tall by the wall, low mounds before it that touch now and then, weeds in what is left. */
  function growth(a: number, c: number, w: number, much: number) {
    const grown: [u: number, v: number, r: number][] = [], room = (u: number, v: number, r: number) => (u < f.w || v > 0.6 * D(u)) && (!front || v + r * 0.9 < D(u) - 0.1) && u - r > a - 0.05 && u + r < c + 0.05 && grown.every(g => Math.hypot(g[0] - u, g[1] - v) > (g[2] + r) * 0.82), area = (c - a) * Math.min(w, 2.2);
    const plant = (piece: string, u: number, v: number, r: number, more: Parameters<Builder["put"]>[5]) => { grown.push([u, v, r]); const [x, z] = P(u, v); b.put(piece, x, lot(u, v) + 0.012, z, d.range(0, 6.28), more); };
    if (w > 0.8) for (let u = a + d.range(0.4, 1.3); u < c - 0.4; u += d.range(1.0, 2.6)) { const s = d.range(0.62, 1.12), r = 0.5 * s, v = Math.max(r * 0.9, Math.min(w - r, r * 0.9 + d.range(0, 0.25))); if (!room(u, v, r) || !d.chance(0.62 * much)) continue; const sy = s * d.range(0.85, 1.15), tint = d.pick([0xffffff, 0xe8f0d8, 0xf4ecd8]); plant("leaf.camellia", u, v, r, { sx: s, sy, sz: s, tint }); const [x, z] = P(u, v); b.put("tree.camellia", x, lot(u, v) + 0.012, z, 0, { sx: s, sy, sz: s }); }
    if (w > 0.42) for (let i = Math.round(area * 3.2 * much + d.next()), bed = d.next(); i > 0; i--) { const s = Math.min(d.range(0.55, 1.05), w / 0.95), r = 0.43 * s, u = d.range(a + r, Math.max(a + r + 0.01, c - r)), v = d.range(r, Math.max(r + 0.01, w - r * 0.95)); if (room(u, v, r)) plant(low(d, bed), u, v, r, { sx: s, sy: s * d.range(0.8, 1.2), sz: s, tint: green(d) }); }
    for (let i = Math.round((c - a) * Math.max(0.4, w) * 1.5 * much + d.next()); i > 0; i--) { const u = d.range(a + 0.1, c - 0.1), v = d.range(0.1, Math.max(0.12, w - 0.08)); if ((u > f.w && v < 0.4 * D(u)) || (front && v > D(u) - 0.12) || grown.some(g => Math.hypot(g[0] - u, g[1] - v) < g[2] * 0.8)) continue; const [x, z] = P(u, v); b.put(d.pick(["leaf.weed1", "leaf.weed2", "leaf.weed1", "leaf.weed3"]), x, lot(u, v) + 0.035, z, d.range(0, 6.28), { s: d.range(0.8, 2), tint: d.pick([0xffffff, 0xf0e2b0, 0xd9e6c0]) }); }
  }
  // ---- things along the wall
  const busy = [...gaps.map(([a, c]): Pt => [a - 0.05, c + 0.05]), ...taken], tints = [0x8a4a33, 0x5b5a58, 0xb9b2a4, 0x3f5a50, 0x33507a, 0xc9c2b0], stock: [number, string, number, number][] = home
    ? [[3, "pots1", 1.8, 0.62], [2.4, "pots2", 1.8, 0.35], [2.4, "pots3", 0.8, 0.55], [1.8, "pots4", 1.15, 0.7], [3, "prop.bicycle", 1.85, 0.62], [1, "prop.scooter", 1.95, 0.7], [1, "foot.tap", 0.75, 0.55], [0.9, "foot.bin", 0.6, 0.6], [1, "foot.broom", 0.8, 0.3], [0.8, "foot.bottles", 0.75, 0.2], [0.7, "foot.blocks", 1.25, 0.3], [0.7, "foot.conduits", 0.35, 0.12]]
    : front ? [[2, "pots3", 0.8, 0.55], [1.2, "pots2", 1.8, 0.35], [2.4, "prop.bicycle", 1.85, 0.62], [0.9, "prop.scooter", 1.95, 0.7], [0.6, "foot.conduits", 0.35, 0.12], [0.6, "prop.crates", 0.6, 0.5], [0.5, "foot.bottles", 0.75, 0.2], [0.8, "prop.pylon", 0.4, 0.4], [0.5, "prop.bundle", 1.2, 0.5], [0.5, "prop.trolley", 0.55, 0.4], [0.4, "prop.ash", 0.3, 0.32], [0.5, "foot.umbrellas", 0.5, 0.35], [0.4, "prop.pails", 0.75, 0.38]]
    : [[2, "foot.bin", 0.6, 0.6], [1.6, "prop.crates", 0.6, 0.5], [1.2, "prop.cartons", 1, 0.55], [1.6, "foot.conduits", 0.35, 0.12], [1.4, "foot.gas", 0.2, 0.1], [1.2, "prop.bicycle", 1.85, 0.62], [0.8, "foot.blocks", 1.25, 0.3], [0.8, "foot.bottles", 0.75, 0.2], [0.8, "foot.broom", 0.8, 0.3], [0.5, "prop.scooter", 1.95, 0.7], [0.7, "pots1", 1.8, 0.62], [1.2, "prop.foams", 1.3, 0.55], [1, "prop.tins", 0.6, 0.32], [1.3, "prop.bundle", 1.2, 0.5], [0.9, "prop.trolley", 0.55, 0.4], [1.2, "prop.pails", 0.75, 0.38], [0.6, "prop.hose", 0.62, 0.35], [0.4, "prop.ash", 0.3, 0.32]];
  const tries = Math.round((ends[1] - ends[0]) * (home ? front ? 0.75 : 0.35 : front ? 0.3 : 0.5) + d.next()), LOOSE = new Set(["prop.crates", "prop.cartons", "prop.foams", "prop.tins", "prop.pylon", "foot.bin", "prop.ash", "foot.umbrellas"]); let beside: Pt | undefined;
  for (let i = 0; i < tries; i++) {
    /* Where one thing stands the next is put down, close against it: they come in heaps, and long stretches of wall have none. */
    const [, what, wide, deep] = d.weigh(stock.map(x => [x[0], x] as const)), u = beside && d.chance(0.62) ? d.chance(0.5) ? beside[1] + wide / 2 + d.range(0.01, 0.12) : beside[0] - wide / 2 - d.range(0.01, 0.12) : d.range(ends[0] + wide / 2, ends[1] - wide / 2); if (u - wide / 2 < ends[0] || u + wide / 2 > ends[1] || clash(busy, u - wide / 2, u + wide / 2) || least(u - wide / 2, u + wide / 2) < deep + 0.08) continue;
    busy.push([u - wide / 2, u + wide / 2]); beside = [u - wide / 2, u + wide / 2]; const y = Math.max(lot(u - wide * 0.3, deep / 2), lot(u + wide * 0.3, deep / 2)) + surface(u) - 0.004, tint = d.pick(tints), bike = what === "prop.bicycle" || what === "prop.scooter", loose = LOOSE.has(what), [x, z] = P(u, bike ? 0.38 : /* These are built round their middle. */ what === "prop.crates" || what === "prop.cartons" || what === "prop.pylon" ? 0.23 + d.range(0, 0.1) : loose ? 0.035 + (d.chance(0.4) ? d.range(0, 0.12) : 0) : 0.035);
    if (what.startsWith("pots")) { b.put(`foot.${what}`, x, y, z, turn, { tint }); b.put(`leaf.${what}`, x, y, z, turn, { tint: d.pick([0xffffff, 0xf4f0d8, 0xe4f0dc]) }); }
    else if (what === "prop.bicycle") cycle(b, d, x, y, z, turn + (d.chance(0.5) ? Math.PI : 0), 0.08);
    else b.put(what, x, y, z, turn + (bike ? (d.chance(0.5) ? Math.PI : 0) + d.range(-0.05, 0.05) : loose ? d.range(-0.14, 0.14) : 0), { tint: bike ? d.pick([0xb8bcbe, 0x1f2224, 0x7a1f22, 0x274a7a, 0xd8d2c0, 0x2f4a3a]) : what === "foot.bin" ? d.pick([0x5f7f9a, 0x6c7274, 0x4f7a5c]) : what === "foot.tap" ? d.pick([0x8c8a84, 0x6a4f3c, 0xb9b6ae]) : tint });
  }
  void LOT;
}

/** Steps up to a door, tiled, their edges round. */
export function porch(b: Builder, city: City, f: Facet, u: number, w: number, deep: number, sill: number, m: Look) {
  const p = (a: number, o: number): Pt => [f.x + f.tx * (u + a) + f.nx * o, f.z + f.tz * (u + a) + f.nz * o], g = floor(city, ...p(0, deep + 0.2)), n = Math.max(1, Math.round((sill - g) / 0.17)), side = tone({ ...m, layer: layer.concreteWorn }, 0.92);
  for (let k = 0; k < n; k++) { const h = (sill - g) * (n - k) / n, o = k * 0.29, line = rail([p(-w / 2 - o, -0.05), p(-w / 2 - o, deep + o), p(w / 2 + o, deep + o), p(w / 2 + o, -0.05)], { radius: 0.05, tolerance: 0.003 });
    b.sweep(line, rail([[-0.42 - (k ? 0 : deep), 0], [0.012, 0], [0.012, -0.034], [0, -0.036], [0, -0.3 - h]], { radius: i => i === 1 ? 0.014 : i === 2 ? 0.006 : 0 }), s => s >= 3 ? side : m, { at: raise(g + h), cavity: y => y > -0.05 ? 20 : splash(h + y) }); }
}
