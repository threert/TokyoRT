// The body of a building: one or more volumes, each a ring of walls that know their neighbours, so that a corner is
// rounded by both walls that meet in it and mouldings run round it in one piece.
import { rail, type Rail } from "@threert/sculpt";
import type { Look } from "./build.ts";
import { Dice, ISLAND, ROAD, WALK, type Building, type City } from "./data.ts";

export type Pt = [number, number];
export type Facet = {
  /** Start of the wall at its foot, direction along it, outward normal. */
  x: number; z: number; tx: number; tz: number; nx: number; nz: number;
  w: number; y0: number; y1: number;
  /** Outline as (along, height) if the wall is not a plain rectangle. */
  outline?: Pt[];
  /** 0 to 1: how much of it looks on a street; metres to what stands before it. */
  street: number; gap: number;
  prev?: Facet; next?: Facet;
  /** Corners at both ends: half the angle that the wall turns by, positive outwards; radius. */
  a0: number; a1: number; r0: number; r1: number;
  /** One of the short walls that make a curve, and in which of its shops it lies where it is long. */
  curved?: boolean; part?: number;
  look?: Look;
  /** Parts that another volume covers: along, height. */
  covered: [number, number, number, number][];
  /** Has neither windows nor shops. */
  blind?: boolean;
};
export type Volume = { ring?: Pt[]; holes?: Pt[][]; y0: number; y1: number; facets: Facet[]; role: "body" | "top" | "core" | "bay" | "house"; look?: Look };

const facet = (a: Pt, c: Pt, y0: number, y1: number): Facet => { const w = Math.hypot(c[0] - a[0], c[1] - a[1]), tx = (c[0] - a[0]) / w, tz = (c[1] - a[1]) / w; return { x: a[0], z: a[1], tx, tz, nx: -tz, nz: tx, w, y0, y1, street: 0, gap: 0, a0: 0, a1: 0, r0: 0, r1: 0, covered: [] }; };
export function simplify(ring: ArrayLike<number>): Pt[] {
  let p: Pt[] = []; for (let i = 0; i < ring.length; i += 2) p.push([ring[i], ring[i + 1]]);
  for (let pass = 0; pass < 3; pass++) {
    const q = p.filter((c, i) => { const a = p[(i + p.length - 1) % p.length], d = p[(i + 1) % p.length], l = Math.hypot(d[0] - a[0], d[1] - a[1]); return Math.hypot(c[0] - a[0], c[1] - a[1]) > 0.06 && (l < 1e-6 || Math.abs((d[0] - a[0]) * (c[1] - a[1]) - (d[1] - a[1]) * (c[0] - a[0])) / l > 0.05); });
    if (q.length === p.length || q.length < 3) break;
    p = q;
  }
  return p;
}
export const areaOf = (p: Pt[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; s += a[1] * c[0] - a[0] * c[1]; } return s / 2; };
export const inside = (p: Pt[], u: number, y: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && u < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export function within(q: Building, x: number, z: number) { let c = false; for (const p of q.polygons) for (const r of p) for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }

/** The widest wall and whether any looks on a street: enough to choose what to build. */
export function outlook(q: Building, city: City): { width: number; street: boolean; corner: boolean; /** How far the pavement before it is over its base: on a slope that is where its lowest wall begins. */ lift: number } {
  const told = city.views; if (told && q.id * 4 < told.length) { const [width, lift, street, corner] = told.subarray(q.id * 4, q.id * 4 + 4); return { width, lift, street: !!street, corner: !!corner }; }
  const list = q.surfaces.some(x => !x.roof) ? surveyed(q) : q.polygons.flatMap(p => { const r = wound(simplify(p[0])); return r.length < 3 ? [] : r.map((a, i) => facet(a, r[(i + 1) % r.length], q.base, q.base + q.height)); });
  for (const f of list) survey(f, q, city);
  const on = list.filter(f => f.street > 0.5 && f.w > 4);
  let lift = 0; for (const f of list) if (f.street > 0.5 && f.w > 2.5) for (let u = 0.3; u < f.w; u += 0.8) lift = Math.max(lift, city.ground(f.x + f.tx * u + f.nx * 0.4, f.z + f.tz * u + f.nz * 0.4) + 0.12 - q.base);
  return { lift, width: Math.max(0, ...list.map(f => f.w)), street: list.some(f => f.street > 0.5), corner: on.some(f => on.some(g => Math.abs(f.tx * g.tx + f.tz * g.tz) < 0.6)) };
}
/** What a wall looks at. */
function survey(f: Facet, q: Building, city: City) {
  let seen = 0, n = 0, gap = 0;
  for (let u = Math.min(0.8, f.w / 2); u < f.w; u += Math.max(1, f.w / 8)) {
    n++; let d = 0.6, street = false;
    for (; d < 14; d += 0.6) {
      const x = f.x + f.tx * u + f.nx * d, z = f.z + f.tz * u + f.nz * d, id = city.buildingAt(x, z);
      if (id && (id !== q.id || d > 1.5) && city.topAt(x, z) > f.y0 + 1.5) break;
      const k = city.kindAt(x, z); if (!id && d < 5 && (k === ROAD || k === WALK || k === ISLAND)) street = true;
    }
    if (street) seen++; gap += d;
  }
  f.street = seen / Math.max(1, n); f.gap = gap / Math.max(1, n);
}
/** Neighbours in a ring, and what the walls turn by between them. */
function link(list: Facet[]) {
  for (const f of list) {
    const ex = f.x + f.tx * f.w, ez = f.z + f.tz * f.w; let best = 0.07;
    for (const g of list) if (g !== f && !g.prev && g.y0 < f.y1 - 0.3 && g.y1 > f.y0 + 0.3) { const d = Math.hypot(g.x - ex, g.z - ez); if (d < best) { best = d; f.next = g; } }
    if (!f.next) continue;
    const g = f.next, a = Math.atan2(f.tx * g.tz - f.tz * g.tx, f.tx * g.tx + f.tz * g.tz);
    // The normal is on the right with z to the south: turning away from it is a corner that points outwards.
    g.prev = f; f.a1 = g.a0 = -a / 2;
    if (Math.abs(a) > 2.9) { f.next = g.prev = undefined; f.a1 = g.a0 = 0; }
  }
}
/** The radius of each corner, no more than its walls have room for. Curves take all of it. */
function round(list: Facet[], radius: (f: Facet, g: Facet) => number) {
  for (const f of list) if (f.next) { const g = f.next, a = Math.abs(f.a1), t = Math.tan(a); f.r1 = g.r0 = a < 0.01 ? 0 : f.curved || g.curved ? Math.min(f.curved ? f.w : 1e9, g.curved ? g.w : 1e9) / 2 / t * 0.999 : Math.min(radius(f, g), Math.min(f.w, g.w) * 0.45 / t); }
}

/** Outlines have round walls as strings of short straight ones, each as long as it happened to be drawn. They become curves in equal
 *  steps, so that glass, sills and boards go round them as they do round a corner that was made round here. Wants linked walls. */
function curves(list: Facet[]): Facet[] | undefined {
  const STEP = 1.7, bends = (f: Facet) => { const a = 2 * f.a1; return !!f.next && a > 0.035 && a < 0.75; }, ok = (f?: Facet): f is Facet => !!f && !f.outline && !f.curved && f.w < 4.8, done = new Set<Facet>(), out: Facet[] = []; let any = false;
  for (const f of list) {
    if (done.has(f) || !ok(f)) continue; let a = f; while (ok(a.prev) && a.prev !== f && bends(a.prev) && !done.has(a.prev)) a = a.prev;
    const run = [a]; let g = a; while (bends(g) && ok(g.next) && g.next !== a && !done.has(g.next) && Math.abs(g.next.y0 - a.y0) < 0.25 && Math.abs(g.next.y1 - a.y1) < 0.25) run.push(g = g.next!);
    const long = run.reduce((n, h) => n + h.w, 0), turn = run.slice(0, -1).reduce((n, h) => n + 2 * h.a1, 0); if (run.length < 3 || long / run.length > 3 || long < 2.6 || turn < 0.22) continue;
    const n = Math.max(3, Math.round(long / STEP)), end = run[run.length - 1], pts: Pt[] = []; let k = 0, past = 0;
    for (let i = 0; i <= n; i++) { const s = long * i / n; while (k < run.length - 1 && s > past + run[k].w) past += run[k++].w; const u = Math.min(run[k].w, s - past); pts.push(i === n ? [end.x + end.tx * end.w, end.z + end.tz * end.w] : [run[k].x + run[k].tx * u, run[k].z + run[k].tz * u]); }
    // One shop has some eight metres of it.
    const shops = Math.max(1, Math.round(n / 5)); for (let i = 0; i < n; i++) out.push({ ...facet(pts[i], pts[i + 1], a.y0, a.y1), curved: true, part: Math.floor(i * shops / n) }); for (const h of run) done.add(h); any = true;
  }
  return any ? [...list.filter(f => !done.has(f)), ...out] : undefined;
}

/** Walls of the survey, where it has them. */
export function surveyed(q: Building): Facet[] {
  const out: Facet[] = []; let vote = 0;
  const list = q.surfaces.filter(s => !s.roof).map(({ rings: [r] }) => {
    let nx = 0, ny = 0, nz = 0; const n = r.length;
    for (let i = 0; i < n; i += 3) { const j = (i + 3) % n; nx += (r[i + 1] - r[j + 1]) * (r[i + 2] + r[j + 2]); ny += (r[i + 2] - r[j + 2]) * (r[i] + r[j]); nz += (r[i] - r[j]) * (r[i + 1] + r[j + 1]); }
    const l = Math.hypot(nx, ny, nz); if (l < 0.02 || Math.abs(ny / l) > 0.25) return undefined;
    const h = Math.hypot(nx, nz); nx /= h; nz /= h;
    let cx = 0, cz = 0; for (let i = 0; i < n; i += 3) { cx += r[i] * 3 / n; cz += r[i + 2] * 3 / n; }
    const a = within(q, cx + nx * 0.2, cz + nz * 0.2), c = within(q, cx - nx * 0.2, cz - nz * 0.2); if (a !== c) vote += (a ? -1 : 1) * l;
    return { r, nx, nz };
  });
  const flip = vote < 0 ? -1 : 1;
  for (const w of list) {
    if (!w) continue;
    const nx = w.nx * flip, nz = w.nz * flip, tx = nz, tz = -nx, r = w.r; let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < r.length; i += 3) { const u = r[i] * tx + r[i + 2] * tz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    if (u1 - u0 < 0.05 || y1 - y0 < 0.05) continue;
    const d = r[0] * nx + r[2] * nz, outline: Pt[] = []; let plain = r.length >= 12;
    for (let i = 0; i < r.length; i += 3) { const u = r[i] * tx + r[i + 2] * tz - u0, y = r[i + 1]; outline.push([u, y]); if ((u > 0.04 && u < u1 - u0 - 0.04) || (y > y0 + 0.06 && y < y1 - 0.06)) plain = false; }
    out.push({ ...facet([tx * u0 + nx * d, tz * u0 + nz * d], [tx * u1 + nx * d, tz * u1 + nz * d], y0, y1), ...(!plain && { outline }) });
  }
  return out;
}
/** Seen from above with z to the south, an outline has its outside on the right as the walls need it. */
const wound = (p: Pt[], hole = false) => (areaOf(p) > 0) === !hole ? p : [...p].reverse();

export type Shape = {
  /** Radius of ordinary corners. */ radius: number;
  /** What happens where two streets meet, and its size. */ corner: "round" | "cut" | "plain"; size: number;
  /** Storeys' heights from the ground to the roof. */ levels: number[];
  /** Storeys that stand back at the top, and by how much. */ back: number; step: number;
  /** A tower for stairs and lifts at the front, a bay, a groove. */ front: "core" | "bay" | "groove" | "none";
  /** A house on the roof for the lift. */ hut: boolean;
};
/** All volumes of a building. The first is its body. */
export function volumes(q: Building, city: City, s: Shape, d: Dice): Volume[] {
  const y0 = q.base, y1 = q.base + q.height, n = s.levels.length - 1, split = s.back > 0 && n - s.back >= 2 && !q.surfaces.length ? s.levels[n - s.back] : y1, out: Volume[] = [], finish = (v: Volume, r = s.radius) => {
    if (v.role === "body" || v.role === "top") {
      link(v.facets); const all = curves(v.facets), free = (f: Facet) => { f.prev = f.next = undefined; f.a0 = f.a1 = 0; }; (all ?? v.facets).forEach(free);
      if (all) { v.facets = all; if (v.ring) { link(all); const o = v.ring[0], a = all.reduce((p, f) => Math.hypot(f.x - o[0], f.z - o[1]) < Math.hypot(p.x - o[0], p.z - o[1]) ? f : p), ring: Pt[] = []; let g: Facet | undefined = a; do { ring.push([g!.x, g!.z]); g = g!.next; } while (g && g !== a && ring.length <= all.length); if (g === a && ring.length > 2) v.ring = ring; all.forEach(free); } }
    }
    for (const f of v.facets) if (!f.gap) survey(f, q, city); link(v.facets); round(v.facets, (f, g) => f.street > 0.4 || g.street > 0.4 || f.gap > 3 ? r : Math.min(r, 0.05)); out.push(v); return v;
  };
  const ringFacets = (ring: Pt[], a: number, b: number, curve = new Set<string>()) => ring.map((p, i) => { const c = ring[(i + 1) % ring.length], f = facet(p, c, a, b); if (curve.has(`${p}|${c}`)) f.curved = true; return f; }).filter(f => f.w > 0.02);
  if (q.surfaces.some(x => !x.roof)) { const v = finish({ y0, y1, facets: surveyed(q), role: "body" }); front(v); return out; }
  const single = q.polygons.length === 1 && q.polygons[0].length === 1;
  if (!single) { for (const p of q.polygons) { const rings = p.map((r, k) => wound(simplify(r), k > 0)).filter(r => r.length > 2); if (rings.length) finish({ ring: rings[0], holes: rings.slice(1), y0, y1, facets: rings.flatMap(r => ringFacets(r, y0, y1)), role: "body" }); } return out; }
  let ring = wound(simplify(q.polygons[0][0])); if (ring.length < 3) return out;
  const look = ring.map((p, i) => { const f = facet(p, ring[(i + 1) % ring.length], y0, y1); survey(f, q, city); return f; }), curve = new Set<string>();
  // Where two streets meet the corner is cut off or goes round.
  if (s.corner !== "plain" && q.height > 6) {
    const next: Pt[] = [];
    ring.forEach((p, i) => {
      const a = look[(i + look.length - 1) % look.length], b = look[i], turn = -Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz);
      if (a.street < 0.5 || b.street < 0.5 || turn < 0.9 || turn > 2.1 || a.w < 5 || b.w < 5) { next.push(p); return; }
      const cut = Math.min(s.size * (s.corner === "round" ? Math.tan(turn / 2) : 1), a.w * 0.35, b.w * 0.35);
      if (s.corner === "cut") { next.push([p[0] - a.tx * cut, p[1] - a.tz * cut], [p[0] + b.tx * cut, p[1] + b.tz * cut]); return; }
      const r = cut / Math.tan(turn / 2), cx = p[0] - a.tx * cut - a.nx * r, cz = p[1] - a.tz * cut - a.nz * r, n = Math.max(3, Math.min(7, Math.round(r * turn / 1.15))), from = Math.atan2(a.nz, a.nx), list: Pt[] = [];
      for (let k = 0; k <= n; k++) { const t = from - turn * k / n; list.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); }
      list.forEach((c, k) => { if (k) curve.add(`${list[k - 1]}|${c}`); }); next.push(...list);
    });
    ring = next;
  }
  const body = finish({ ring, y0, y1: split, facets: ringFacets(ring, y0, split, curve), role: "body" });
  let upper = ring;
  if (split < y1) {
    // The top storeys stand back from the streets, as the law of light has it.
    for (const f of look) if (f.street > 0.5 && f.w > 3) { const line = (p: Pt) => (p[0] - f.x) * f.nx + (p[1] - f.z) * f.nz + s.step, r: Pt[] = []; for (let i = 0; i < upper.length; i++) { const a = upper[i], c = upper[(i + 1) % upper.length], da = line(a), dc = line(c); if (da <= 0) r.push(a); if (da > 0 !== dc > 0 && Math.abs(da - dc) > 1e-6) { const t = da / (da - dc); r.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } } upper = r; if (upper.length < 3) break; }
    upper = upper.length > 2 ? wound(simplify(upper.flat())) : [];
    if (upper.length > 2 && areaOf(upper) > 14) finish({ ring: upper, y0: split, y1, facets: ringFacets(upper, split, y1), role: "top" }); else { upper = ring; body.y1 = y1; for (const f of body.facets) f.y1 = y1; }
  }
  front(body);
  // The house over the lift, away from the street.
  if (s.hut && areaOf(upper) > 45) {
    const main = [...look].sort((a, b) => b.street * b.w - a.street * a.w)[0], w = d.range(2.6, 4.2), l = d.range(3, 5.5), h = d.range(2.7, 3.3) + (d.chance(0.4) ? 1.8 : 0); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of upper) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    let best: Pt[] | undefined, far = -Infinity; for (let i = 0; i < 40; i++) { const cx = d.range(x0, x1), cz = d.range(z0, z1), at = (u: number, v: number): Pt => [cx + main.tx * u - main.nx * v, cz + main.tz * u - main.nz * v], box = [at(-l / 2, -w / 2), at(-l / 2, w / 2), at(l / 2, w / 2), at(l / 2, -w / 2)], back = -((cx - main.x) * main.nx + (cz - main.z) * main.nz); if (back > far && [at(-l / 2 - 0.5, -w / 2 - 0.8), at(-l / 2 - 0.5, w / 2 + 0.4), at(l / 2 + 0.5, w / 2 + 0.4), at(l / 2 + 0.5, -w / 2 - 0.8)].every(p => inside(upper, ...p))) { far = back; best = box; } }
    if (best) { const v: Volume = { ring: wound(best), y0: y1 - 0.02, y1: y1 + h, facets: ringFacets(wound(best), y1 - 0.02, y1 + h), role: "house" }; for (const f of v.facets) { f.street = 0; f.gap = 8; f.blind = true; } finish(v, 0.03); }
  }
  return out;

  /** Something that stands out of the front, or a groove down it. */
  function front(v: Volume) {
    if (s.front === "none") return;
    const f = v.facets.filter(f => f.street > 0.5 && !f.outline && !f.curved && f.w > 6.5 && f.y1 - f.y0 > 8 && f.y0 < q.base + 1).sort((a, b) => b.w - a.w)[0]; if (!f) return;
    const box = (u0: number, u1: number, out: number, a: number, b: number, role: Volume["role"], radius: number) => {
      const at = (u: number, w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w], ring = wound([at(u0, -0.4), at(u0, out), at(u1, out), at(u1, -0.4)]), all = ringFacets(ring, a, b), w: Volume = { ring, y0: a, y1: b, facets: all, role };
      for (const g of all) { const n = g.nx * f.nx + g.nz * f.nz; g.gap = f.gap; g.street = n > 0.5 ? 1 : 0; if (n < 0.5) g.blind = true; } finish(w, radius);
      // Behind it nobody sees the wall; its back is in the wall.
      w.facets = w.facets.filter(g => g.nx * f.nx + g.nz * f.nz > -0.5); f.covered.push([u0, u1, a, b]);
    };
    const end = d.chance(0.5), top = q.surfaces.length ? f.y1 - 0.4 : f.y1;
    if (s.front === "core") { const w = Math.min(f.w * 0.35, d.range(2.1, 3.2)), u = end ? 0.25 : f.w - 0.25 - w; box(u, u + w, d.range(0.18, 0.42), f.y0 - 0.6, top + (q.surfaces.length || split < y1 ? 0.5 : d.range(0.9, 2.6)), "core", d.pick([0.03, 0.08, 0.25])); }
    else if (s.front === "bay" && n > 3) { const w = f.w * d.range(0.42, 0.62), u = end ? d.range(0.5, 1) : f.w - w - d.range(0.5, 1), a = s.levels[1] + 0.12, b = Math.min(top - 0.35, s.levels[Math.max(3, n - d.int(2))] - 0.3); if (b > a + 5) box(u, u + w, d.range(0.45, 0.85), a, b, "bay", d.pick([0.04, 0.12, 0.35])); }
    else if (s.front === "groove") { const w = d.range(0.9, 1.7), u = f.w * d.range(0.25, 0.75) - w / 2; f.covered.push([u, u + w, s.levels[1], f.y1 + 1]); (f as Facet & { groove?: Pt }).groove = [u, u + w]; }
  }
}

/** The walls that a moulding at a height runs along, as paths with the walls' own corners. Only those that are seen. */
export function runs(facets: Facet[], y: number, seen: (f: Facet) => boolean): { path: Rail; list: Facet[] }[] {
  const ok = (f?: Facet): f is Facet => !!f && !f.outline && f.y0 < y + 0.01 && f.y1 > y - 0.01 && seen(f), done = new Set<Facet>(), out: { path: Rail; list: Facet[] }[] = [];
  for (const f of facets) {
    if (done.has(f) || !ok(f)) continue;
    let a = f; const first = f; while (ok(a.prev) && a.prev !== first && !done.has(a.prev)) a = a.prev;
    const closed = ok(a.prev) && a.prev === first && first !== a || (a === first && ok(a.prev) && a.prev === a), list: Facet[] = []; let g: Facet | undefined = a;
    while (ok(g) && !done.has(g)) { done.add(g); list.push(g); g = g.next; }
    // With z to the south the outside is on the left of the walls' own direction, as `rail` wants it.
    const pts: Pt[] = list.map(h => [h.x, h.z]), r = list.map(h => h.r0), ring = closed && g === a; if (!ring) { const h = list[list.length - 1]; pts.push([h.x + h.tx * h.w, h.z + h.tz * h.w]); r.push(h.r1); }
    out.push({ path: rail(pts, { closed: ring, radius: i => r[i], tolerance: 0.003, turn: 0.5 }), list });
  }
  return out;
}
