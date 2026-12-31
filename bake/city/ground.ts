// The ground of a cell as faces that do not overlap: road, gutters, kerbs, pavements, painted lines, lots, green.
// Kerbs and gutters are swept along the edge of the pavement; everything follows the terrain.
import { layer, MARKING } from "../layers.ts";
import { Builder, fraction, look, type Look } from "./build.ts";
import { CELL, Dice, LOT, TIDE, ROAD, WALK, type City } from "./data.ts";
import { coated, uneven } from "./craft.ts";
import { broken, coloured, cracks as filled, laneAt, lines as lanes, malls, renewed, rubber, tar, words, worn } from "./lanes.ts";
import { clip, cut, snap, turns, type Grid, type Multi, type Pt } from "./cut.ts";
import { bands, parkPaint, parksIn, turf } from "./open.ts";
import { CLIFF, climbs, stairs } from "./stairs.ts";
import { painted } from "./street.ts";
import { BEHIND, block, railing, ROOTED, STEEP, walls } from "./walls.ts";
import { aprons } from "./aprons.ts";
import { yards } from "./yards.ts";

const KERB = 0.15, KERB_W = 0.16, GUTTER_W = 0.42, LOT_Y = 0.1;
const rings = (p: Float32Array[]): Pt[][] => p.map(r => { const o: Pt[] = []; for (let i = 0; i < r.length; i += 2) { const q: Pt = [snap(r[i]), snap(r[i + 1])], l = o[o.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) o.push(q); } return o; }).filter(r => r.length > 2);
const union = (list: Multi): Multi => list.length ? clip("union", [list[0]], ...list.slice(1).map(p => [p])) : [];
const minus = (a: Multi, ...b: Multi[]): Multi => clip("difference", a, ...b);
const both = (a: Multi, b: Multi): Multi => clip("intersection", a, b);
const within = (a: Multi, box: Pt[][]): Multi => a.length ? clip("intersection", a, [box]) : a;
const inRings = (x: number, z: number, poly: Pt[][]) => { let c = false; for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const inside = (x: number, z: number, m: Multi) => m.some(p => inRings(x, z, p));

const MORTAR = { ...look(0x5d5a54, layer.concrete, 0.95), cavity: 120, extra: 255 };
export const GROUND = {
  road: look(0x4c4c4d, layer.asphalt, 0.95), worn: look(0x5a5956, layer.asphaltWorn, 0.95), alley: look(0x5e5d5a, layer.asphaltWorn, 0.95),
  gutter: look(0x8b887f, layer.concrete, 0.95), /* `extra`: kerbstones, for the shader. */ kerb: { ...look(0x96928a, layer.concrete, 0.9), extra: 255 }, edging: { ...look(0x75716a, layer.concrete, 0.92), extra: 255 }, lot: look(0x86827a, layer.concreteWorn, 0.95), soil: look(0x5c4b39, layer.soil, 1), grass: look(0x55613a, layer.soil, 1), water: look(0x23322f, 60, 0.05),
  walks: [look(0xa19c92, layer.paverSlab, 0.95), look(0x98928a, layer.paverBlock, 0.95), look(0x8b8c8b, layer.paverBlock, 0.95), look(0xaaa59c, layer.stonePave, 0.9), look(0x958b82, layer.paverBlock, 0.95)] as Look[], band: look(0x6b6966, layer.stonePave, 0.85),
  white: look(0xdedcd4, MARKING, 0.6), yellow: look(0xb98c40, MARKING, 0.6), courts: [look(0x9a8867, layer.soil, 1), look(0x9a8867, layer.soil, 1), look(0x52685a, layer.concrete, 0.95), look(0x80604e, layer.concrete, 0.95)],
};

/** The stones of the pavements in a quarter. */
export const walkway = (x: number, z: number): Look => GROUND.walks[Math.floor(fraction(Math.sin(Math.floor(x / 256) * 7.1 + Math.floor(z / 256) * 3.3) * 917.3) * GROUND.walks.length)];

/** A backdrop cell shares the survey and paint geometry but omits kerb
 * profiles, wear and furnishing. The builder can be anchored in another cell. */
export function ground(b: Builder, city: City, backdrop?: [number, number]) {
  const [x0, z0] = backdrop ?? [b.ox, b.oz];
  const x1 = x0 + CELL, z1 = z0 + CELL, box: Pt[][] = [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]]];
  // A little beyond the cell, so that kerbs meet across its border.
  const m = 1.2, wide: Pt[][] = [[[x0 - m, z0 - m], [x1 + m, z0 - m], [x1 + m, z1 + m], [x0 - m, z1 + m]]];
  const take: Record<string, Multi> = {}, add = (k: string, p: Pt[][]) => (take[k] ??= []).push(p);
  for (const t of city.around(x0, z0, x1, z1, 20)) for (const a of t.areas) for (const p of a.polygons) {
    let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity;
    const r0 = p[0]; for (let i = 0; i < r0.length; i += 2) { lx = Math.min(lx, r0[i]); hx = Math.max(hx, r0[i]); lz = Math.min(lz, r0[i + 1]); hz = Math.max(hz, r0[i + 1]); }
    if (lx > x1 + m || hx < x0 - m || lz > z1 + m || hz < z0 - m) continue;
    const r = rings(p);
    if (!r.length) continue;
    const kind = a.kind; if (kind === 9 && r.length === 1 && p[0].length === 8) continue;
    add(kind <= 1 ? "road" : kind === 2 ? "walk" : kind === 3 ? "island" : kind === 5 || kind === 6 ? "green" : kind === 7 ? a.code === 1 ? "sea" : "water" : kind === 8 ? "court" : kind === 9 ? "white" : kind === 10 ? "yellow" : kind === 11 || kind === 16 ? "plaza" : kind === 14 ? "tactile" : kind === 13 ? "parking" : "other", r);
  }
  for (const q of lanes(city, x0, z0, x1, z1)) if (q.some(([x, z]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m)) add("white", [q.map(([x, z]): Pt => [snap(x), snap(z)])]);
  const get = (k: string, area = wide) => within(union(take[k] ?? []), area);
  if (backdrop) {
    for (const t of city.around(x0, z0, x1, z1, 4)) for (const p of t.props) {
      if (p.kind !== 5 || p.x <= x0 - 4 || p.x >= x1 + 4 || p.z <= z0 - 4 || p.z >= z1 + 4) continue;
      const marks = painted(p);
      for (const k of ["white", "yellow"] as const) for (const q of marks[k]) {
        add(k, q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)])));
      }
    }
    const t = city.manifest.terrain, grid: Grid = [t.step, t.x0, t.z0];
    const patch = (area: Multi, material: Look, offset: number) => {
      if (area.length) drape(b, area, (x, z) => city.ground(x, z) + offset, material, grid);
    };
    // Use mutually exclusive faces, including on sloped terrain. No z-fighting.
    const walk = within(union([...get("walk"), ...get("island"), ...get("plaza")]), box);
    const road = minus(get("road", box), walk);
    const white = both(get("white", box), road);
    const yellow = minus(both(get("yellow", box), road), white);
    patch(white, GROUND.white, 0);
    patch(yellow, GROUND.yellow, 0);
    patch(minus(road, white, yellow), GROUND.road, 0);
    patch(walk, walkway(x0, z0), KERB);
    patch(minus([box], walk, road), GROUND.lot, LOT_Y);
    return;
  }
  const island0 = minus(get("island"), get("walk")), first = union([...get("walk"), ...island0]), way = get("road"), cracks = slits(first, (x, z) => !inside(x, z, first) && !inside(x, z, way));
  const walk = cracks.length ? minus(union([...get("walk"), ...cracks]), island0) : get("walk"), island = island0, raised = union([...walk, ...island]), road = closed(minus(way, raised), raised);
  // Along the edge of what is raised, where a road is on the other side.
  const patches: { area: Multi; look: Look }[] = [], seals: Multi = [], kerbs: Multi = [], gutters: Multi = [], dice = new Dice(x0, z0, 3);
  const height = (x: number, z: number) => city.ground(x, z), land = city.manifest.terrain, grid: Grid = [land.step / 2, land.x0, land.z0];
  const inRoad = (x: number, z: number) => inside(x, z, road);
  for (const poly of raised) for (const ring of poly) {
    const pts = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring, n = pts.length;
    if (n < 3) continue;
    // polygon-clipping winds outlines one way and holes the other, so that the solid is always on the same side.
    const dir: Pt[] = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
    const p0 = pts[0], d0 = dir[0], mid: Pt = [(p0[0] + pts[1][0]) / 2, (p0[1] + pts[1][1]) / 2], left = inside(mid[0] - d0[1] * 0.02, mid[1] + d0[0] * 0.02, [poly]) ? 1 : -1;
    // Point `i` moved `w` metres into the solid, along the mitre of its two edges.
    const off = (i: number, w: number): Pt => { const a = dir[(i + n - 1) % n], c = dir[i], ax = -a[1] - c[1], az = a[0] + c[0], l = Math.hypot(ax, az) || 1, k = w * left / Math.max(0.35, (ax / l) * -c[1] + (az / l) * c[0]); return [pts[i][0] + ax / l * k, pts[i][1] + az / l * k]; };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = pts[i], q = pts[j], len = Math.hypot(q[0] - p[0], q[1] - p[1]), ox = dir[i][1] * left, oz = -dir[i][0] * left;
      if (len < 0.01) continue;
      const along = (t: number, w: number): Pt => [p[0] + (q[0] - p[0]) * t + ox * w, p[1] + (q[1] - p[1]) * t + oz * w];
      // Edges on the border of the clipped area are no edges.
      const [mx, mz] = along(0.5, 0);
      if (mx < x0 - m + 0.01 || mx > x1 + m - 0.01 || mz < z0 - m + 0.01 || mz > z1 + m - 0.01) continue;
      if (![0.25, 0.5, 0.75].some(t => inRoad(...along(t, 0.12)))) continue;
      const a1 = off(i, KERB_W), b1 = off(j, KERB_W), a2 = off(i, -GUTTER_W), b2 = off(j, -GUTTER_W);
      kerbs.push([[p, q, b1, a1]]); gutters.push([[p, q, b2, a2]]);
      if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
      const e0 = off(i, 0.022), e1 = off(j, 0.022), stones = Math.max(1, Math.round(len / 0.6));
      const at = (o: Pt, e: Pt, t: number): Pt => [o[0] + (e[0] - o[0]) * t, o[1] + (e[1] - o[1]) * t];
      // Stones and the mortar between them side by side in one face: what lies behind another face comes through it from afar.
      const lie = (from: number, to: number, stone: Look, joint: boolean) => {
        const [A, B] = left > 0 ? [to, from] : [from, to], v = (s: Pt, y: number): [number, number, number] => [s[0], height(s[0], s[1]) + y, s[1]];
        const f0 = at(p, q, A), f1 = at(p, q, B), s0 = at(e0, e1, A), s1 = at(e0, e1, B), r0 = at(a1, b1, A), r1 = at(a1, b1, B); if ((r1[0] - r0[0]) * (f1[0] - f0[0]) + (r1[1] - r0[1]) * (f1[1] - f0[1]) <= 0) { const mid: Pt = [(r0[0] + r1[0]) / 2, (r0[1] + r1[1]) / 2]; r0[0] = r1[0] = mid[0]; r0[1] = r1[1] = mid[1]; }
        b.quad(v(f0, -0.06), v(f1, -0.06), v(f1, KERB - 0.022), v(f0, KERB - 0.022), joint ? stone : { ...stone, cavity: 60 });
        b.quad(v(f0, KERB - 0.022), v(f1, KERB - 0.022), v(s1, KERB), v(s0, KERB), joint ? stone : { ...stone, edge: 200 });
        b.quad(v(s0, KERB), v(s1, KERB), v(r1, KERB), v(r0, KERB), stone);
      };
      const g = Math.min(0.004 / len, 0.1 / stones);
      for (let k = 0; k < stones; k++) {
        const tone = 0.9 + 0.2 * fraction(Math.sin(mx * 12.9 + mz * 78.2 + k * 3.7) * 4375.5); lie(k ? k / stones - g : 0, k / stones + g, MORTAR, true);
        lie(k / stones + g, (k + 1) / stones - g, { ...GROUND.kerb, tint: GROUND.kerb.tint.map(c => Math.min(255, c * tone)) as [number, number, number] }, false); if (k === stones - 1) lie(1 - g, 1, MORTAR, true);
      }
      // Trenches for pipes run beside the kerb, and across: the road over them was laid later, and sealed round its edge.
      if (len > 2.6 && dice.chance(Math.min(0.75, len / 26))) {
        const across = dice.chance(0.35), l = across ? dice.range(0.7, 1.2) : Math.min(len - 0.4, dice.range(1.6, 15)), w0 = across ? GUTTER_W + 0.02 : dice.range(0.62, 3.2), w1 = w0 + (across ? dice.range(1.8, 6) : dice.range(0.65, 1.7)), u0 = dice.range(0.2, len - l - 0.1), P = (u: number, w: number) => along(u / len, w);
        if ([[u0, w0], [u0 + l, w0], [u0 + l, w1], [u0, w1], [u0 + l / 2, w1], [u0 + l / 2, (w0 + w1) / 2]].every(([u, w]) => inRoad(...P(u, w)))) patch(P, u0, u0 + l, w0, w1, patches, seals, dice);
      }
      // Grates in the gutter, and the guard pipe on the kerb of the wide roads.
      if (len > 0.8 && dice.chance(len / 24)) { const [gx, gz] = along(0.5, 0.21); b.put("road.grate", gx, height(gx, gz) + 0.004, gz, Math.atan2(-(q[1] - p[1]), q[0] - p[0])); }
    }
  }
  const kerb = kerbs.length ? within(union(kerbs), wide) : [], gutter = gutters.length ? minus(within(union(gutters), wide), raised) : [];
  const roadGutter = gutter.length ? both(gutter, road) : [];
  for (const props of [...city.around(x0, z0, x1, z1, 4).map(t => t.props), words(city, x0 - 4, z0 - 4, x1 + 4, z1 + 4)]) for (const p of props) if (p.kind === 5 && p.x > x0 - 4 && p.x < x1 + 4 && p.z > z0 - 4 && p.z < z1 + 4) {
    const { white, yellow } = painted(p), flat = (q: Pt[][]) => q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)]));
    for (const q of white) add("white", flat(q)); for (const q of yellow) add("yellow", flat(q));
  }
  { const { white, yellow } = aprons(city, x0, z0), flat = (q: Pt[][]) => q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)])); for (const q of white) add("white", flat(q)); for (const q of yellow) add("yellow", flat(q)); }
  // Squares with a step in them: finely cut, and where it is steep what stands behind the stones of a wall.
  const squares: Multi = []; { const S = land.step; for (let i = Math.floor((x0 - land.x0) / S); land.x0 + i * S < x1; i++) for (let j = Math.floor((z0 - land.z0) / S); land.z0 + j * S < z1; j++) { const x = land.x0 + i * S, z = land.z0 + j * S; if (city.stepped(x + S / 2, z + S / 2)) squares.push([[[snap(x), snap(z)], [snap(x + S), snap(z)], [snap(x + S), snap(z + S)], [snap(x), snap(z + S)]]]); } }
  const stepped = squares.length ? within(union(squares), box) : [], steep = stepped.length ? minus(stepped, road) : [], white = minus(get("white", box), steep), yellow = minus(get("yellow", box), white, steep), tactile = minus(within(get("tactile"), box), road);
  const paths = get("plaza"), plaza = minus(union([...paths, ...slits(paths, (x, z) => !inside(x, z, paths))]), raised, road), water = minus(get("water"), raised, road), green = minus(get("green"), raised, road, plaza, water), court = minus(get("court"), raised, road, plaza), sea = minus(get("sea"), raised, road, plaza, green, court);
  const lot = minus([box] as Multi, raised, road, plaza, water, green, court, sea);
  const paving = walkway(x0, z0);
  // Car parks by the hour, and the bands of the squares.
  const lets = parksIn(city, x0, z0, x1, z1).map(parkPaint), round = (q: Pt[][]) => q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)])), asphalt = lets.length ? minus(within(union(lets.map(l => round([l.base]))), box), stepped, raised, road, plaza, water, green, court, sea) : [], bayed = lets.length ? both(union(lets.flatMap(l => l.lines.map(round))), asphalt) : [];
  const strips = bands(city, x0, z0), banded = strips.length ? within(union(strips.map(q => round([q]))), box) : [];
  /** The ground, and behind the stones of a wall a little lower: where a wall turns, what is behind it must not come through. */
  const deep = !stepped.length ? height : (x: number, z: number) => { const e = 0.2, rise = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / e / 2, by = Math.min(1, Math.max(0, (rise - 0.75) / 0.35)); return height(x, z) - (by && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([u, v]) => city.stepped(x + u * 0.6, z + v * 0.6)) ? 0.34 * by : 0); };
  const faces = (area: Multi, y: number, m: Look | ((x: number, z: number) => Look), g: Grid, steepest = STEEP) => {
    if (!stepped.length) { drape(b, within(area, box), (x, z) => height(x, z) + y, m, g); return; } drape(b, minus(within(area, box), stepped), (x, z) => height(x, z) + y, m, g);
    const at = (x: number, z: number) => typeof m === "function" ? m(x, z) : m;
    const inner = within(both(area, stepped), box); drape(b, inner, (x, z) => deep(x, z) + y, (x, z) => { const e = 0.2, rise = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / e / 2; if (rise < 0.26) return at(x, z); if (rise < steepest) { const t = turf(x, z), n = uneven(x * 0.7, z * 0.7, 4, 0.3); return coated(GROUND.grass, (0.7 + 0.18 * t) * n, 0.2, [98, 90, 62], 0.9 * Math.max(0, 1 - 1.1 * t)); } return BEHIND; }, [0.5, land.x0, land.z0]);
  };
  const lay = (area: Multi, y: number, m: Look | ((x: number, z: number) => Look)) => drape(b, within(area, box), (x, z) => height(x, z) + y, m, grid);
  // What is painted on a road or let into it takes the place of the road, at the same height: nothing lies on anything.
  const slabs: Multi = []; verge(b, road, raised, box, height, dice, slabs); const bed = slabs.length ? within(minus(union(slabs), raised), box) : [];
  const lined = [white, yellow, bed], red = minus(within(within(union(coloured(city, x0, z0, x1, z1).map(q => [q.map(([x, z]): Pt => [snap(x), snap(z)])])), box), box), raised, roadGutter, ...lined), wide2 = red.length ? both(red, road) : [];
  // Lanes that are closed to cars: small stones, a band of dark ones every few metres.
  const lanes2 = malls(city, x0, z0, x1, z1), mall = lanes2.length ? minus(within(both(union(lanes2.map(m => [m.ring.map(([x, z]): Pt => [snap(x), snap(z)])])), road), box), roadGutter, white, yellow, bed) : [];
  for (const c of filled(city, x0, z0, CELL)) seals.push([c.map(([x, z]): Pt => [snap(x), snap(z)])]);
  // Whole lengths of a lane that were laid anew, under what was dug up since; and round a lid that was lifted.
  const ringOf = (r: Pt[]): Pt[][] => [r.map(([x, z]): Pt => [snap(x), snap(z)])], laid = (age: number) => look(TARS[Math.min(TARS.length - 1, Math.floor(age * TARS.length))], layer.asphalt, 0.95), lids = covers(city, x0, z0);
  patches.unshift(...renewed(city, x0, z0, x1, z1).map(r => { seals.push(...r.seams.map(ringOf)); return { area: [ringOf(r.ring)], look: laid(r.age) }; }));
  for (const l of lids) if (l.cut) patches.push({ area: [ringOf(Array.from({ length: l.round ? 22 : 4 }, (_, i): Pt => { const a = l.round ? i / 22 * 6.2832 : l.turn + 0.785 + i * 1.5708, r = l.round ? l.cut! : l.cut! * 1.25; return [l.x + Math.cos(a) * r, l.z + Math.sin(a) * r]; }))], look: laid(l.age) });
  const tyres = rubber(city, x0, z0, x1, z1).map(r => ({ area: minus(within([ringOf(r.ring)], box), raised, white, yellow, roadGutter, bed, wide2, mall), gone: r.gone })).filter(r => r.area.length);
  const rubbed = union(tyres.flatMap(t => t.area)), lines = minus(within(union(seals), box), raised, white, yellow, roadGutter, bed, wide2, mall, rubbed), above: Multi[] = [roadGutter, white, yellow, bed, lines, wide2, mall, rubbed], open = [...patches].reverse().map(p => { const area = minus(within(p.area, box), raised, ...above); above.push(area); return { area, look: p.look }; });
  // What traffic and weather have done to it, by the half metre; to paint and patches by the hand's width.
  const soft = (area: Multi, G: number, m: (x: number, z: number) => Look) => drape(b, within(area, box), height, m, [G, x0, z0], true), DUST: [number, number, number] = [122, 114, 100];
  const wheels = (t: ReturnType<typeof tar>) => ({ rough: Math.round(255 * (0.92 - 0.6 * Math.min(1, t.use))), extra: Math.round(127 * Math.min(2, t.off)) });
  const driven = (m: Look) => (x: number, z: number): Look => { const t = tar(city, x, z); return { ...coated(m, t.by, 0, DUST, t.dust * 0.3), ...wheels(t) }; }, paint = (m: Look, more = 0) => (x: number, z: number): Look => { const w = worn(city, x, z, more), t = tar(city, x, z); return { ...coated(m, 0.8 + 0.2 * t.by, w), ...wheels(t) }; };
  // Trodden and rained on: darker where it is not swept, along walls and at the foot of posts.
  const trod = (m: Look) => (x: number, z: number): Look => { const n = uneven(x * 0.31, z * 0.31, 9, 0.17); let by = 0; for (const [u, v] of [[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) if (city.buildingAt(x + u, z + v)) by++; return coated(m, n * (by ? 0.9 : 1), (by ? 0.16 : 0) + 0.3 * Math.max(0, 1.03 - n), DUST, 0.25 * Math.max(0, n - 1)); };
  // A street is as old as the last time it was laid.
  const plain = minus(road, ...above); soft(plain, 0.5, (x, z) => { const l = laneAt(city, x, z), age = l ? fraction(Math.sin((l.piece.id % 4096) * 12.9 + 3.1) * 437.5) : 0.7, old = l && l.busy < 0.7 ? 0.35 + 0.65 * age : 0.75 * age, m = GROUND.road, t = m.tint.map((c, k) => c + (GROUND.worn.tint[k] - c) * old) as [number, number, number]; return driven({ ...m, tint: t })(x, z); });
  soft(minus(roadGutter, white, yellow, bed), 0.5, (x, z) => { const t = tar(city, x, z); return coated(GROUND.gutter, 0.86 + 0.14 * t.by, 0.25 + 0.3 * t.dust); }); lay(bed, -0.03, BED);
  soft(minus(white, raised, bed), 0.25, paint(GROUND.white)); soft(minus(yellow, raised, bed), 0.25, paint(GROUND.yellow, 0.2)); soft(wide2, 0.25, paint(RED, 0.06));
  if (mall.length) {
    const cross = lanes2.length ? bandsOf(lanes2.map(m => m.ring)) : [], dark = cross.length ? both(mall, union(cross.map(q => [q.map(([x, z]): Pt => [snap(x), snap(z)])]))) : [], tone = MALLS[Math.floor(fraction(Math.sin(lanes2[0].at[0] * 7.7) * 311.7) * MALLS.length)];
    soft(minus(mall, dark), 0.7, (x, z) => trod(tone[0])(x, z)); soft(dark, 0.7, (x, z) => trod(tone[1])(x, z));
  }
  lay(lines, 0, SEAL); { const none = [] as Multi; let done = none; for (const t of tyres) { const area = done.length ? minus(t.area, done) : t.area; done = union([...done, ...t.area]); soft(area, 0.25, (x, z) => ({ ...RUBBER, cavity: Math.round(255 * t.gone(x, z)), ...wheels(tar(city, x, z)) })); } } for (const p of open) soft(p.area, 0.5, driven(p.look));
  if (banded.length) { const banding = (a: Multi) => both(a, banded); lay(banding(minus(walk, kerb, tactile)), KERB, GROUND.band); lay(banding(plaza), KERB - 0.03, GROUND.band); }
  drape(b, within(minus(walk, kerb, tactile, banded), box), (x, z) => height(x, z) + KERB, trod(paving), [0.8, x0, z0], true); lay(tactile, KERB - 0.004, paving); lay(minus(island, kerb), KERB, GROUND.lot);
  if (asphalt.length) { const tyre = (m: Look, by = 0) => (x: number, z: number): Look => { const n = uneven(x * 0.45, z * 0.45, 5, 0.2); return coated(m, n * (0.93 + 0.12 * fraction(Math.sin(Math.floor(x / 5) * 9.7 + Math.floor(z / 5) * 5.3) * 91.7)), by + 0.25 * Math.max(0, 1.1 - n)); }; drape(b, minus(asphalt, bayed), (x, z) => height(x, z) + LOT_Y, tyre(GROUND.worn), [1, x0, z0], true); drape(b, bayed, (x, z) => height(x, z) + LOT_Y, tyre(GROUND.white, 0.36), [0.5, x0, z0], true); }
  const rows = plaza.length ? climbs(city, x0, z0, x1, z1) : [], flight = rows.length ? within(both(minus(plaza, banded), union(rows)), box) : []; stairs(b, city, flight, KERB - 0.03, [0.5, x0, z0]);
  faces(minus(plaza, banded, flight), KERB - 0.03, GROUND.walks[3], grid, CLIFF); { /* Each plot has the floor that its owner gave it. */ let open = minus(lot, asphalt); const cast = (area: Multi, m: Look) => { for (const poly of area) faces([poly], LOT_Y, { ...m, extra: squared(poly, x0, z0) }, grid); };
    if (open.length) for (const y of yards(city, x0, z0).yards) {
      const line = y.area.map(q => q.map(r => r.map(([x, z]): Pt => [snap(x), snap(z)]))), mine = both(open, line); if (!mine.length) continue; open = minus(open, line);
      if (y.floor === "slab") cast(mine, y.look); else drape(b, mine, (x, z) => height(x, z) + LOT_Y, y.floor === "paved" ? trod(y.look) : (x, z) => { const n = uneven(x * 0.45, z * 0.45, 5, 0.2); return coated(y.look, n, 0.1 + 0.25 * Math.max(0, 1.1 - n)); }, [1.6, x0, z0], true);
    }
    cast(open, GROUND.lot); } if (green.length) drape(b, within(green, box), (x, z) => deep(x, z) + KERB, (x, z) => { const t = turf(x, z); return coated(GROUND.grass, 0.86 + 0.2 * t, 0.2, [106, 90, 66], 0.85 * Math.max(0, 1 - 1.25 * t)); }, [1.6, x0, z0], true); faces(court, LOT_Y, GROUND.courts[Math.floor(fraction(Math.sin(Math.floor(x0 / 256) * 3.7 + Math.floor(z0 / 256) * 9.1) * 517.3) * GROUND.courts.length)], grid, ROOTED); if (take.water || take.sea) {
    // Water lies under what crosses it, too.
    const tidal = get("sea"), fresh = minus(get("water"), tidal), deck = union([...raised, ...road, ...plaza]);
    if (fresh.length) banks(b, fresh, deck, green.length > 0, city, (x, z) => city.water(x, z), box, m, grid); if (tidal.length) banks(b, tidal, deck, false, city, () => TIDE, box, m, grid);
  }
  // The step between a road and the ground beside it where there is no pavement.
  step(b, road, box, height, grid, { free: (x, z) => !inside(x, z, raised) }); step(b, raised, box, height, grid, { low: LOT_Y - (stepped.length ? 0.42 : 0.05), top: KERB, edging: GROUND.edging, at: (x, z) => inside(x, z, lot) || inside(x, z, court) }); verge(b, road, raised, box, height, dice);
  tiles(b, take.tactile ?? [], height, x0, z0, x1, z1);
  for (const l of lids) b.put(l.part, l.x, city.ground(l.x, l.z) + 0.004 + (l.walk ? KERB : 0), l.z, l.turn); if (stepped.length) walls(b, city, LOT_Y);
}

/** What lanes are paved with, and the bands across them. */
const MALLS: [Look, Look][] = [[look(0xa08674, layer.paverBlock, 0.92), look(0x5f5651, layer.paverBlock, 0.9)], [look(0xa39d92, layer.stonePave, 0.9), look(0x67625c, layer.stonePave, 0.88)], [look(0x9b9288, layer.paverBlock, 0.92), look(0x8a5a48, layer.paverBlock, 0.92)], [look(0x8f8d8a, layer.stonePave, 0.9), look(0xb7ab98, layer.stonePave, 0.9)]];
/** Bands across strips, every five metres and a half from where each begins. */
const bandsOf = (strips: Pt[][]): Pt[][] => strips.flatMap(([a, c, d, e]) => { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), t = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], out: Pt[][] = []; for (let s = 2; s < l - 1; s += 5.5) out.push([[a[0] + t[0] * s, a[1] + t[1] * s], [a[0] + t[0] * (s + 0.45), a[1] + t[1] * (s + 0.45)], [e[0] + t[0] * (s + 0.45), e[1] + t[1] * (s + 0.45)], [e[0] + t[0] * s, e[1] + t[1] * s]]); void d; return out; }).filter((q, i, all) => !all.slice(0, i).some(o => { const S = (p: Pt, r: Pt, c: Pt) => (r[0] - p[0]) * (c[1] - p[1]) - (r[1] - p[1]) * (c[0] - p[0]); return Math.hypot(q[0][0] + q[3][0] - o[0][0] - o[3][0], q[0][1] + q[3][1] - o[0][1] - o[3][1]) < 4 || (S(q[0], q[3], o[0]) * S(q[0], q[3], o[3]) < 0 && S(o[0], o[3], q[0]) * S(o[0], o[3], q[3]) < 0); }));
/** Where the land ends at water: a wall of concrete, dark and green up to where the tide comes, a coping along its top; about ponds and
 *  moats, that have green beside them, one of great stones that leans back. What crosses it is a deck: a girder at each side, open below. */
function banks(b: Builder, wet: Multi, deck: Multi, rock: boolean, city: City, level: (x: number, z: number) => number, box: Pt[][], m: number, grid: Grid) {
  const height = (x: number, z: number) => city.ground(x, z);
  const [[x0, z0], , [x1, z1]] = box[0], LOW = look(0x4c5145, layer.concreteWorn, 0.8), WALL = look(0x9b978d, layer.concreteWorn, 0.95), COPE = look(0xb0aca2, layer.concrete, 0.9), DARK: Look = { ...look(0x3f3c36, layer.concreteWorn, 1), cavity: 190 }, STONE = [0x86827a, 0x7a766e, 0x918c82, 0x6f6c66, 0x8a8375].map(c => look(c, layer.granite, 0.95));
  drape(b, within(wet, box), level, GROUND.water, grid);
  /** Edges as seen from the inside of the area, from left to right along A, B; and which way a line beside them turns off at each end. */
  const edges = function* (area: Multi): Generator<{ A: Pt; B: Pt; l: number; nx: number; nz: number; a: Pt; b: Pt }> { for (const poly of area) for (const ring of poly) {
    const R = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.02; }), n = R.length; if (n < 3) continue; const at = (i: number) => R[(i % n + n) % n];
    const dir = R.map((p, i) => { const q = at(i + 1), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l, l]; }), s = inside((R[0][0] + R[1][0]) / 2 - dir[0][1] * 0.015, (R[0][1] + R[1][1]) / 2 + dir[0][0] * 0.015, [poly]) ? 1 : -1, N = (i: number): Pt => { const d = dir[(i % n + n) % n]; return [-d[1] * s, d[0] * s]; };
    const mitre = (i: number): Pt => { const a = N(i - 1), c = N(i), x = a[0] + c[0], z = a[1] + c[1], g = Math.max(0.5, (x * c[0] + z * c[1])); return [x / g, z / g]; };
    for (let i = 0; i < n; i++) { const p = R[i], q = at(i + 1), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue; if (Math.min(Math.abs(mx - x0 + m), Math.abs(mx - x1 - m), Math.abs(mz - z0 + m), Math.abs(mz - z1 - m)) < 0.02) continue; const [nx, nz] = N(i), l = dir[i][2]; yield s > 0 ? { A: p, B: q, l, nx, nz, a: mitre(i), b: mitre(i + 1) } : { A: q, B: p, l, nx, nz, a: mitre(i + 1), b: mitre(i) }; }
  } };
  for (const { A, B, l, nx, nz, a: mA, b: mB } of edges(wet)) {
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, covered = inside(mx - nx * 0.05, mz - nz * 0.05, deck) && inside(mx + nx * 0.05, mz + nz * 0.05, deck), k = Math.max(1, Math.round(l / 4)), d = new Dice(mx, mz, 31), side = [0.4, 1.1].map(w => [mx - nx * w, mz - nz * w] as const), fenced = !covered && !side.some(p => city.buildingAt(...p)) && side.every(p => { const k = city.kindAt(...p); return k === WALK || k === ROAD || k === LOT; });
    for (let j = 0; j < k; j++) {
      const at = (f: number): Pt => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f], a = at(j / k), c = at((j + 1) / k), la = level(...a), lc = level(...c), up = covered ? -0.1 : 0.12, ta = Math.max(la + 0.25, height(...a) + up), tc = Math.max(lc + 0.25, height(...c) + up), h = Math.min(ta - la, tc - lc), P = (o: Pt, y: number, w = 0): [number, number, number] => [o[0] + nx * w, y, o[1] + nz * w], L = l / k, turned = (f: number, w: number): Pt => { const g = at(f); return [g[0] + (mA[0] + (mB[0] - mA[0]) * f) * w, g[1] + (mA[1] + (mB[1] - mA[1]) * f) * w]; };
      if (fenced && h > 0.8) { const [r, s] = [turned(j / k, -0.26), turned((j + 1) / k, -0.26)]; railing(b, [r[0], ta, r[1]], [s[0], tc, s[1]]); }
      if (rock && Math.max(ta - la, tc - lc) > 0.3 && !covered) {
        // Courses of stones that lie level, each stone a little out of line with the next, before the dark of their joints. Where the bank falls the
        // wall goes down with it in steps: the last stones are as high as the ground behind them, and flat on top.
        const lean = 0.2, T = (f: number) => ta + (tc - ta) * f + 0.03, V = (f: number, y: number, o: number): [number, number, number] => { const g = turned((j + f) / k, (T(f) - y) * lean + o); return [g[0], y, g[1]]; }, foot = Math.min(la, lc) - 0.7, course = (r: number) => r * 0.6 + 0.16 * fraction(Math.sin(r * 12.9) * 437.5);
        b.quad(V(0, foot, -0.07), V(1, foot, -0.07), V(1, T(1) - 0.04, -0.07), V(0, T(0) - 0.04, -0.07), DARK); const most = Math.max(T(0), T(1)), ends = 0.16;
        for (let r = Math.floor(foot / 0.6) - 1; course(r) < most - ends; r++) {
          const y0 = course(r), y1 = course(r + 1); if (y1 < foot) continue; const c2 = new Dice(mx, mz, j, r), n = Math.max(1, Math.round(L / c2.range(0.6, 1.1)), Math.ceil(Math.abs(T(1) - T(0)) / 0.32)); let f0 = 0;
          for (let i = 0; i < n; i++) {
            const f1 = i === n - 1 ? 1 : (i + 1) / n + c2.range(-0.16, 0.16) / n, f = [f0, f1], land = Math.max(T(f0), T(f1)); f0 = f1; if (land - y0 < ends) continue; const last = land < y1 + ends, up = last ? land : y1;
            const wet2 = y0 < (la + lc) / 2 + 0.3, t = c2.range(0.86, 1.1) * (wet2 ? 0.62 : 1), base = c2.pick(STONE), M: Look = { ...base, tint: base.tint.map((v, q) => Math.min(255, v * t * (wet2 && q !== 1 ? 0.92 : 1))) as [number, number, number], edge: 60 }, o = c2.range(-0.02, 0.03);
            block(b, [V(f[0], y0, o), V(f[1], y0, o), V(f[1], up, o), V(f[0], up, o)], { out: 0.05, cut: 0.032, joint: 0.008, belly: 0.03, off: () => c2.range(-0.014, 0.014) }, M);
            if (last) { b.quad(V(f[0], up, o + 0.012), V(f[1], up, o + 0.012), V(f[1], up, -0.6), V(f[0], up, -0.6), M); b.quad(V(f[1], up - 0.6, -0.6), V(f[0], up - 0.6, -0.6), V(f[0], up, -0.6), V(f[1], up, -0.6), M); if (Math.abs(T(f[1]) - T(f[0])) > 0.04) { b.quad(V(f[0], y0, -0.6), V(f[0], y0, o), V(f[0], up, o), V(f[0], up, -0.6), M); b.quad(V(f[1], y0, o), V(f[1], y0, -0.6), V(f[1], up, -0.6), V(f[1], up, o), M); } }
          }
        }
        continue;
      }
      const tide = Math.min((la + lc) / 2 + 0.55, Math.min(ta, tc) - 0.1);
      b.quad(P(a, la - 0.85), P(c, lc - 0.85), P(c, tide), P(a, tide), { ...LOW, cavity: 90 }); if (covered) { b.quad(P(a, tide), P(c, tide), P(c, tc), P(a, ta), DARK); continue; } b.quad(P(a, tide), P(c, tide), P(c, tc - 0.3), P(a, ta - 0.3), { ...WALL, extra: 90 });
      b.quad(P(a, ta - 0.3, 0.06), P(c, tc - 0.3, 0.06), P(c, tc, 0.06), P(a, ta, 0.06), COPE); b.quad(P(a, ta - 0.3), P(c, tc - 0.3), P(c, tc - 0.3, 0.06), P(a, ta - 0.3, 0.06), { ...COPE, cavity: 160 }); b.quad(P(a, ta, 0.06), P(c, tc, 0.06), P(c, tc, -0.5), P(a, ta, -0.5), COPE); b.quad(P(c, tc - 0.4, -0.5), P(a, ta - 0.4, -0.5), P(a, ta, -0.5), P(c, tc, -0.5), COPE);
    }
  }
  const over = deck.length && wet.length ? both(deck, wet) : []; if (!over.length) return;
  const THICK = 1.15, low = (x: number, z: number) => Math.max(level(x, z) + 0.12, height(x, z) - THICK); drape(b, within(over, box), low, DARK, grid, false, true);
  for (const { A, B, l, nx, nz } of edges(over)) {
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, o: Pt = [mx - nx * 0.06, mz - nz * 0.06]; if (!inside(...o, wet) || inside(...o, deck)) continue;
    // The girder at the side, and a flange below it: seen from the water, from right to left.
    const k = Math.max(1, Math.round(l / 6)); for (let j = 0; j < k; j++) { const at = (f: number): Pt => [B[0] + (A[0] - B[0]) * f, B[1] + (A[1] - B[1]) * f], a = at(j / k), c = at((j + 1) / k), P = (q: Pt, y: number, w: number): [number, number, number] => [q[0] - nx * w, y, q[1] - nz * w], ha = height(...a) + KERB + 0.12, hc = height(...c) + KERB + 0.12, ba = low(...a), bc = low(...c); if (hc - bc > 0.7) railing(b, [a[0] + nx * 0.02, ha, a[1] + nz * 0.02], [c[0] + nx * 0.02, hc, c[1] + nz * 0.02]);
      b.quad(P(a, ha - 0.32, 0.16), P(c, hc - 0.32, 0.16), P(c, hc, 0.16), P(a, ha, 0.16), COPE); b.quad(P(a, ha, 0.16), P(c, hc, 0.16), P(c, hc, -0.12), P(a, ha, -0.12), COPE); b.quad(P(c, hc - 0.4, -0.12), P(a, ha - 0.4, -0.12), P(a, ha, -0.12), P(c, hc, -0.12), COPE); b.quad(P(a, ha - 0.32, 0.04), P(c, hc - 0.32, 0.04), P(c, hc - 0.32, 0.16), P(a, ha - 0.32, 0.16), { ...COPE, cavity: 170 });
      b.quad(P(a, ba, 0.04), P(c, bc, 0.04), P(c, hc - 0.32, 0.04), P(a, ha - 0.32, 0.04), { ...WALL, extra: 90 }); b.quad(P(a, ba - 0.05, 0.14), P(c, bc - 0.05, 0.14), P(c, bc + 0.05, 0.14), P(a, ba + 0.05, 0.14), COPE); b.quad(P(a, ba + 0.05, 0.14), P(c, bc + 0.05, 0.14), P(c, bc + 0.05, 0.04), P(a, ba + 0.05, 0.04), COPE); b.quad(P(a, ba - 0.05, -0.1), P(c, bc - 0.05, -0.1), P(c, bc - 0.05, 0.14), P(a, ba - 0.05, 0.14), { ...COPE, cavity: 170 }); }
  }
}
const RED = look(0x7d3a34, MARKING, 0.75), SEAL = look(0x1d1d1e, layer.asphalt, 0.1), RUBBER = look(0x232323, MARKING, 0.7), /** Asphalt by its age. */ TARS = [0x2f2f31, 0x37373a, 0x414143, 0x4e4e4e, 0x5c5b58, 0x68665f], BED = look(0x4a4640, layer.soil, 1);
/** Newer asphalt in the road, a dark seal along its edge. */
function patch(at: (u: number, w: number) => Pt, u0: number, u1: number, w0: number, w1: number, patches: { area: Multi; look: Look }[], seals: Multi, d: Dice) {
  const S = 0.03, box = (a: number, c: number, e: number, f: number): Pt[][] => [[[a, e], [c, e], [c, f], [a, f]].map(([u, w]): Pt => { const [x, z] = at(u, w); return [snap(x), snap(z)]; })].map(q => broken(q));
  patches.push({ area: [box(u0, u1, w0, w1)], look: look(d.pick(TARS), layer.asphalt, 0.95) });
  if (d.chance(0.6)) seals.push(box(u0, u1, w0 - S, w0 + S), box(u0, u1, w1 - S, w1 + S));
  if (d.chance(0.6)) seals.push(box(u0 - S, u0 + S, w0, w1), box(u1 - S, u1 + S, w0, w1));
}
/** Polygons cut at the lines of the terrain's own grid, halved, each piece laid on the terrain. */
function drape(b: Builder, area: Multi, y: (x: number, z: number) => number, m: Look | ((x: number, z: number) => Look), grid: Grid, /** Asked for the look at every corner, not once for each square. */ soft = false, /** Seen from below. */ under = false) {
  const ids = new Map<string, number>(), [G, ox, oz] = grid;
  cut(area, grid, (p, gx, gz) => {
    const k = typeof m === "function" ? soft ? undefined : m(ox + (gx + 0.5) * G, oz + (gz + 0.5) * G) : m, v = p.map(([x, z]) => {
      const key = k ? `${x},${z},${k.tint},${k.layer}` : `${x},${z}`;
      let id = ids.get(key);
      if (id === undefined) { const h = y(x, z), nx = y(x - 0.5, z) - y(x + 0.5, z), nz = y(x, z - 0.5) - y(x, z + 0.5), l = Math.hypot(nx, 1, nz); ids.set(key, id = b.vertex(x, h, z, under ? -nx / l : nx / l, under ? -1 / l : 1 / l, under ? -nz / l : nz / l, k ?? (m as (x: number, z: number) => Look)(x, z))); }
      return id;
    });
    const up = turns(p) > 0; for (let j = 1; j + 1 < v.length; j++) if (up !== under) b.tri(v[0], v[j], v[j + 1]); else b.tri(v[0], v[j + 1], v[j]);
  });
}
/** The road without what the survey left of it between a pavement and the lots behind: strips too narrow for a kerb and a gutter. */
function closed(road: Multi, raised: Multi): Multi { const strips = slits(raised, (x, z) => inside(x, z, road), true); return strips.length ? minus(road, union(strips)) : road; }
/** Strips beside an area, narrower than a foot, that `gap` holds for; with `any` whatever lies behind them, or else the area again. */
function slits(area: Multi, gap: (x: number, z: number) => boolean, any = false): Multi {
  const strips: Multi = [], T = [0.002, 0.006, 0.015, 0.04, 0.12, 0.22], W = 0.34;
  for (const poly of area) for (const ring of poly) for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.05) continue;
    const dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l, s = inside((p[0] + q[0]) / 2 - dz * 0.02, (p[1] + q[1]) / 2 + dx * 0.02, [poly]) ? 1 : -1, at = (u: number, w: number): Pt => [p[0] + dx * u + dz * s * w, p[1] + dz * u - dx * s * w];
    // Piece by piece: the other side may come close to one end only.
    const n = Math.ceil(l / 1.5); let from = -1; for (let k = 0; k <= n; k++) {
      const thin = k < n && [0.2, 0.5, 0.8].every(t => any ? !gap(...at((k + t) * l / n, W)) : inside(...at((k + t) * l / n, W), area)) && [0.2, 0.5, 0.8].some(t => T.some(w => gap(...at((k + t) * l / n, w))));
      if (thin && from < 0) from = k; if (!thin && from >= 0) { strips.push([[at(from * l / n - 0.02, -0.01), at(k * l / n + 0.02, -0.01), at(k * l / n + 0.02, W), at(from * l / n - 0.02, W)].map(([x, z]) => [snap(x), snap(z)] as Pt)]); from = -1; }
    }
  }
  return strips;
}
/** Where a lot meets the road without a pavement: a row of edging stones, and before it the gutter's slabs, one by one.
 *  With `cut` nothing is laid: it gets the ground that the slabs will take, for the road to end there. */
function verge(b: Builder, road: Multi, raised: Multi, box: Pt[][], height: (x: number, z: number) => number, d: Dice, cut?: Multi) {
  const [[x0, z0], , [x1, z1]] = box[0], tone = (m: Look, t: number): Look => ({ ...m, tint: m.tint.map(c => Math.min(255, c * t)) as [number, number, number] });
  for (const poly of road) for (const ring of poly) {
    const pts = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring, n = pts.length; if (n < 3) continue;
    const dir: Pt[] = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
    let long = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = pts[long], m = pts[(long + 1) % n]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > Math.hypot(m[0] - l[0], m[1] - l[1])) long = i; });
    const lp = pts[long], lq = pts[(long + 1) % n], left = inRings((lp[0] + lq[0]) / 2 - dir[long][1] * 0.02, (lp[1] + lq[1]) / 2 + dir[long][0] * 0.02, poly) ? 1 : -1;
    // `w` into the road, along the mitre of both edges.
    const off = (i: number, w: number): Pt => { const a = dir[(i + n - 1) % n], c = dir[i], ax = -a[1] - c[1], az = a[0] + c[0], l = Math.hypot(ax, az) || 1, k = w * left / Math.max(0.4, (ax / l) * -c[1] + (az / l) * c[0]); return [pts[i][0] + ax / l * k, pts[i][1] + az / l * k]; };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, p = pts[i], q = pts[j], len = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (len < 0.02 || !cut && (mx < x0 || mx >= x1 || mz < z0 || mz >= z1)) continue;
      const ox = -dir[i][1] * left, oz = dir[i][0] * left; if (inside(mx - ox * 0.05, mz - oz * 0.05, raised) || !inRings(mx + ox * 0.05, mz + oz * 0.05, poly)) continue;
      const W = inRings(mx + ox * 2.2, mz + oz * 2.2, poly) ? 0.38 : inRings(mx + ox * 0.5, mz + oz * 0.5, poly) ? 0.2 : 0, k = Math.max(1, Math.round(len / 0.6)), g = Math.min(0.2, 0.004 / len), line = (w: number) => { const s = off(i, w), e = off(j, w); return (t: number, y: number): [number, number, number] => { const x = s[0] + (e[0] - s[0]) * t, z = s[1] + (e[1] - s[1]) * t; return [x, height(x, z) + y, z]; }; };
      if (cut) { if (W) { const at = (i: number, w: number): Pt => off(i, w).map(snap) as Pt; cut.push([[at(i, -0.004), at(j, -0.004), at(j, W - 0.012), at(i, W - 0.012)]]); } continue; }
      const E = line(0), E1 = line(-0.016), E2 = line(-0.12), A = line(0.07), B = line(Math.max(0.08, W)), quad = (a: [number, number, number], c: [number, number, number], e: [number, number, number], f: [number, number, number], m: Look, up: boolean) => { const flip = up ? (c[2] - a[2]) * (e[0] - a[0]) - (c[0] - a[0]) * (e[2] - a[2]) < 0 : left > 0; if (flip) b.quad(f, e, c, a, m); else b.quad(a, c, e, f, m); };
      for (let s = 0; s < k; s++) {
        const t0 = s / k + g, t1 = (s + 1) / k - g, stone = tone(GROUND.kerb, 0.8 + 0.24 * d.next()), slab = tone(GROUND.gutter, 0.78 + 0.22 * d.next()), T = LOT_Y + 0.01;
        quad(E(t0, 0), E(t1, 0), E(t1, T - 0.016), E(t0, T - 0.016), { ...stone, cavity: 120 }, false); quad(E(t0, T - 0.016), E(t1, T - 0.016), E1(t1, T), E1(t0, T), { ...stone, edge: 200 }, true); quad(E1(t0, T), E1(t1, T), E2(t1, T), E2(t0, T), stone, true);
        if (W && d.next() < 2) { quad(E(t0, 0.03), E(t1, 0.03), A(t1, 0.008), A(t0, 0.008), { ...slab, cavity: 150 }, true); quad(A(t0, 0.008), A(t1, 0.008), B(t1, 0.008), B(t0, 0.008), { ...slab, cavity: 50 }, true); }
      }
      if (W > 0.3 && len > 1.2 && d.chance(len / 30)) { const [gx, , gz] = line(0.2)(0.5, 0); b.put("road.grate", gx, height(gx, gz) + 0.01, gz, Math.atan2(-(q[1] - p[1]), q[0] - p[0])); }
    }
  }
}
/** Faces along the edges of an area that lies lower than what is beside it; with `at`, of one that lies higher, where that holds of the place before it. */
function step(b: Builder, area: Multi, box: Pt[][], height: (x: number, z: number) => number, [G, ox, oz]: Grid, { low = -0.05, top = LOT_Y, edging: given = GROUND.gutter, at: before = undefined as ((x: number, z: number) => boolean) | undefined, free = undefined as ((x: number, z: number) => boolean) | undefined } = {}) {
  const [[x0, z0], , [x1, z1]] = box[0];
  for (const poly of area) for (const r of poly) for (let i = 0; i + 1 < r.length; i++) {
    const p = r[i], q = r[i + 1], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.02 || mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
    const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, s = inRings(mx + nx * 0.03, mz + nz * 0.03, poly) !== !!before ? 1 : -1, [a, c] = s > 0 ? [q, p] : [p, q];
    if (before && !before(mx + nx * s * 0.03, mz + nz * s * 0.03)) continue;
    // As fine as the ground on both sides.
    const ts = [0, 1], stones = before ? Math.max(1, Math.round(l / 0.6)) : 0, g = Math.min(0.0025 / l, 0.1 / (stones || 1)); if (stones) { for (let k = 0; k <= stones; k++) for (const t of [k / stones - g, k / stones + g]) if (t > 0 && t < 1) ts.push(t); } else for (const k of [0, 1]) { const u = a[k], v = c[k], o = k ? oz : ox; if (Math.abs(v - u) > 1e-6) for (let g = o + Math.ceil((Math.min(u, v) - o) / G) * G; g < Math.max(u, v); g += G) ts.push((g - u) / (v - u)); } ts.sort((x, y) => x - y);
    const at = (t: number): Pt => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], P = ([x, z]: Pt, d: number): [number, number, number] => [x, height(x, z) + d, z], E = 0.012, back = ([x, z]: Pt): Pt => [x + nx * -s * E, z + nz * -s * E];
    for (let k = 0; k + 1 < ts.length; k++) if (ts[k + 1] - ts[k] > 1e-5) { const e = at(ts[k]), f = at(ts[k + 1]); /* Kerbstones stand in the same plane. */ if (free && !free((e[0] + f[0]) / 2 - nx * s * 0.03, (e[1] + f[1]) / 2 - nz * s * 0.03)) continue; if (before) {
        // The outermost stones of a pavement: a hand wide, set flush with it, their upper edge worn round. Stone by stone: a longer one would dive under the paving wherever the ground is curved.
        const joint = (ts[k + 1] - ts[k]) * l < 0.008, tone = joint ? 0.55 : 0.86 + 0.28 * fraction(Math.sin(mx * 12.9 + mz * 78.2 + k * 3.7) * 4375.5), edging: Look = { ...given, cavity: joint ? 120 : 0, tint: given.tint.map(c => Math.min(255, c * tone)) as [number, number, number] };
        const W = 0.11, far = ([x, z]: Pt): Pt => [x + nx * -s * W, z + nz * -s * W]; b.quad(P(e, low), P(f, low), P(f, top - E), P(e, top - E), edging); b.quad(P(e, top - E), P(f, top - E), P(back(f), top + 0.0015), P(back(e), top + 0.0015), edging);
        b.quad(P(back(e), top + 0.0015), P(back(f), top + 0.0015), P(far(f), top + 0.0015), P(far(e), top + 0.0015), edging); continue;
      } b.quad(P(e, low), P(f, low), P(f, top - E), P(e, top - E), { ...given, cavity: 90 }); b.quad(P(e, top - E), P(f, top - E), P(back(f), top + 0.0015), P(back(e), top + 0.0015), { ...given, edge: 160 }); }
  }
}
/** Which way the joints run on ground that is cast in fields: along most of the walls and kerbs round it, as 1…254 for a quarter turn. */
function squared(poly: Pt[][], x0: number, z0: number): number {
  let c = 0, s = 0; for (const r of poly) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); if (l < 0.3 || (dx === 0 && (p[0] - x0) % CELL === 0) || (dz === 0 && (p[1] - z0) % CELL === 0)) continue; const a = 4 * Math.atan2(-dz, dx); c += Math.cos(a) * l; s += Math.sin(a) * l; }
  const t = Math.atan2(s, c) / 4; return 1 + Math.round(253 * ((t / (Math.PI / 2) + 1) % 1));
}
/** Tactile paving as real domes and bars: rows of 30 cm tiles along each strip. */
function tiles(b: Builder, strips: Multi, height: (x: number, z: number) => number, x0: number, z0: number, x1: number, z1: number) {
  for (const [ring] of strips) {
    // The longest edge is the strip's direction.
    let best = 0, dx = 1, dz = 0;
    for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; dx = (q[0] - p[0]) / l; dz = (q[1] - p[1]) / l; } }
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of ring) { const u = x * dx + z * dz, v = -x * dz + z * dx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const nu = Math.floor((u1 - u0) / 0.3 + 0.2), nv = Math.max(1, Math.round((v1 - v0) / 0.3)), wide = nv >= 2 || nu <= 2;
    if (nu * nv > 900) continue;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = u0 + (i + 0.5) * 0.3, v = v0 + (j + 0.5) * 0.3, x = u * dx - v * dz, z = u * dz + v * dx;
      if (x < x0 || x >= x1 || z < z0 || z >= z1 || !inRings(x, z, [ring])) continue;
      b.put(wide ? "road.dots" : "road.bars", x, height(x, z) + KERB + 0.001, z, Math.atan2(-dz, dx));
    }
  }
}
/** Manholes and valve covers in the carriageway. */
function covers(city: City, x0: number, z0: number): { part: string; x: number; z: number; turn: number; walk: boolean; /** How far round it the road was cut out and filled anew. */ cut?: number; round: boolean; age: number }[] {
  const d = new Dice(x0, z0, 239), out: ReturnType<typeof covers> = [];
  for (let i = 0; i < 26; i++) {
    const x = x0 + d.range(0, CELL), z = z0 + d.range(0, CELL), big = d.chance(0.55), cut = d.chance(0.5), round = d.chance(0.6), age = d.next(), size = d.range(1.12, 1.4), some = d.chance(0.3); let road = true, turn = d.range(0, 6.28);
    for (let k = 0; k < 8; k++) if (city.kindAt(x + Math.cos(k * 0.785) * 0.9, z + Math.sin(k * 0.785) * 0.9) !== ROAD) road = false;
    if (road) { const l = laneAt(city, x, z); if (l) turn = -Math.atan2(l.piece.b[1] - l.piece.a[1], l.piece.b[0] - l.piece.a[0]); out.push({ part: big ? "road.manhole" : "road.valve", x, z, turn, walk: false, cut: cut ? (big ? 0.42 : 0.2) * size + 0.12 : undefined, round, age }); }
    else if (some && city.kindAt(x, z) === WALK && !city.buildingAt(x, z)) out.push({ part: "road.valve", x, z, turn, walk: true, round, age });
  }
  // Under a pavement lies more than under the road: cables, water, gas, each with its own lids, in line with the street and often two or three together.
  const p = new Dice(x0, z0, 331), free = (x: number, z: number, r: number) => { if (city.kindAt(x, z) !== WALK || city.buildingAt(x, z) || x < x0 || z < z0 || x >= x0 + CELL || z >= z0 + CELL || out.some(o => Math.hypot(o.x - x, o.z - z) < 1.1)) return false; for (let k = 0; k < 8; k++) { const X = x + Math.cos(k * 0.785) * r, Z = z + Math.sin(k * 0.785) * r; if (city.kindAt(X, Z) !== WALK || city.buildingAt(X, Z)) return false; } return true; };
  for (let i = 0; i < 90; i++) {
    let x = x0 + p.range(0, CELL), z = z0 + p.range(0, CELL); const l = laneAt(city, x, z), t = l ? Math.atan2(l.piece.b[1] - l.piece.a[1], l.piece.b[0] - l.piece.a[0]) : 0, n = p.weigh([[5, 1], [3, 2], [1, 3]] as const);
    for (let k = 0; k < n; k++) { const part = p.weigh([[3, "road.lid"], [1.6, "road.lid2"], [4, "road.cock"], [2.4, "road.valve"], [1.4, "road.manhole"]] as const); if (free(x, z, part === "road.cock" ? 0.25 : 0.75)) out.push({ part, x, z, turn: -t + (part === "road.lid2" && p.chance(0.7) ? Math.PI / 2 : 0), walk: true, round: false, age: 1 }); const go = p.range(1.1, 2.2); x += Math.cos(t) * go; z += Math.sin(t) * go; }
  }
  return out;
}
