// One cell of the city: its own near mesh and the parts of the kit in it, the merged mesh seen from further off,
// and the shell that rays meet.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cycleShells, includeCycles, cycleContacts } from "./cycle-light.ts";
import { createDecoded, cutMesh, decodeStep, type MeshData, type PackIndex } from "@threert/three/virtual";
import { buildVirtualMesh, ready as builderReady, type Built } from "@threert/three/virtual/build";
import { Builder, concat, placedMesh } from "./build.ts";
import { cached, sources } from "../cached.ts";
import { building } from "./building.ts";
import { crowned } from "../layers.ts";
import { mend } from "./foot.ts";
import { CELL, City, LOT, WALK, type Shared } from "./data.ts";
import { bulk, allowed, flat, met, ready as farReady, reduced, shadowing, sparse } from "./far.ts";
import { furnish } from "./furnish.ts";
import { ground } from "./ground.ts";
import { highway } from "./highway.ts";
import { landmarks, replaced } from "./landmarks.ts";
import { rails } from "./rail.ts";
import { overhead } from "./room.ts";
import { shell, type Shell } from "./shell.ts";
import { slopes } from "./open.ts";
import type { PlacementTrace, Stage } from "./placement.ts";
import { closeDetail } from "./walk-detail.ts";
import { floorFields } from "./floor-field.ts";
import { installCases } from "./food-case.ts";
import { receive } from "./receiving.ts";
import { diningShadows, finishDining } from "./dining-light.ts";
import { clearWindows } from "./parking.ts";
import { keepEntrances } from "./thresholds.ts";
import { soil } from "./soil.ts";
import { signs } from "./signs.ts";
import { street } from "./street.ts";

export type CellJob = { x: number; z: number; /** The hash of what is there already. */ was?: string };
export type CellResult = { floors?:import("../../src/street-format.ts").FloorPixels[]; cases?:import("../../src/street-format.ts").DisplayCase[]; loads?:import("../../src/street-format.ts").Delivery[]; /** Of all that it is made from. */ hash?: string; /** It came out as it was, and was not worked on. */ same?: boolean; near?: Built; far?: Built; /** The leaves of the far mesh: a crowd, simplified in its own way. */ leaves?: Built; /** What rays meet, in four quarters. */ rays?: Shell[]; /** What rays meet of it from further off. */ shade?: Shell; placed: Uint8Array; parts: number; counts: Uint16Array; triangles: { near: number; far: number; rays: number; shade: number }; ms: number[] };
export type CellData = { walkLighting?: boolean | string; tiles: string; out: string; shared: Shared; pieces: string[]; parts: Parts; draft?: boolean };
/** The kit with few triangles, in memory that the threads share. */
export type Parts = { far: Map<string, MeshData>; ray: Map<string, MeshData>; /** A hash of each. */ hash: Map<string, string> };
/** Bytes of a placed part: position and turn (4 floats), scale (3 floats), tint, piece and seed (16 bits each), the slope of the ground under it along x and z (16 bits each, signed, of 1). */
export const PLACED_BYTES = 40;
/** What stands or lies on the ground as it is. The rest is upright and level. */
const GROUNDED = /^(road\.(dots|bars|grate|manhole|valve)|car\.|open\.(stop|flap)|leaf\.weed\.|foot\.(gravel|bin|bottles|mat)|prop\.(bicycle|scooter|rack|crates|bags|cartons|cone|aboard|standsign|pot|planter|bench))/;

export default async (data: CellData) => {
  await builderReady; await farReady;
  const city = new City(data.tiles, data.shared);
  const cycles=data.walkLighting?await cycleShells(data.out):undefined;
  const { mean, programs } = JSON.parse(readFileSync(join(data.out, "signs.json"), "utf8")) as {
    mean: number[][]; programs?: Record<string, number>;
  };
  const { far, ray, hash: marks } = data.parts, levels = data.draft ? 0 : undefined, recipe = sources(new URL("far.ts", import.meta.url), new URL("shell.ts", import.meta.url)) + JSON.stringify(mean), number = new Map(data.pieces.map((n, i) => [n, i]));
  return ({ x, z, was }: CellJob, trace?: PlacementTrace): CellResult => {
    const t0 = performance.now(), x0 = x * CELL, z0 = z * CELL, b = new Builder(x0, z0);
    b.walkLighting = data.walkLighting === true || data.walkLighting === `${x}_${z}`;
    b.programs = programs;
    if (trace) b.trace = trace;
    const loads=compose(b, city, x, z, far);
    trace?.finish(b.placed);
    const t1 = performance.now(), { mesh: own, detail, floors } = floorFields(b, b.mesh());
    const placed = new Uint8Array(b.placed.length * PLACED_BYTES), f = new Float32Array(placed.buffer), u = new Uint32Array(placed.buffer), h = new Uint16Array(placed.buffer), g = new Int16Array(placed.buffer);
    const counts = new Uint16Array(data.pieces.length);
    b.placed.forEach((p, i) => { const n = number.get(p.piece); if (n === undefined) throw new Error(`No part ${p.piece}`); f.set([p.x, p.y, p.z, p.turn, p.sx, p.sy, p.sz], i * 10); u[i * 10 + 7] = p.tint; h[i * 20 + 16] = n; counts[n]++; h[i * 20 + 17] = Math.round(p.seed * 65535); if (p.slope) for (const k of [0, 1]) g[i * 20 + 18 + k] = Math.round(p.slope[k] * 32767); });
    if (!own.index.length) return { placed, counts, parts: 0, triangles: { near: 0, far: 0, rays: 0, shade: 0 }, ms: [t1 - t0] };
    const close=b.walkLighting?diningShadows(b.placed):undefined;
    if(close && cycles){
      includeCycles(b.placed,cycles,close);
      cycleContacts(close,floors);
    }
    const sum = createHash("sha1").update(recipe);
    if(close?.size){
      sum.update("dining-rays-2");
      for(const mesh of new Set(close.values()))for(const a of Object.values(mesh))if(ArrayBuffer.isView(a))sum.update(a as Uint8Array);
    }
    for (const m of [own, ...(b.lit ? [b.lit.mesh()] : [])])
      for (const v of Object.values(m)) if (ArrayBuffer.isView(v)) sum.update(v as Uint8Array);
    sum.update(placed);
    if (loads) sum.update(JSON.stringify(loads));
    counts.forEach((n, i) => { if (n) sum.update(marks.get(data.pieces[i])!); });
    if (detail.length) sum.update("display-cut-2");
    if (floors.length) {
      sum.update("floor-light-1");
      for (const { rgba, ...plane } of floors) sum.update(JSON.stringify(plane)).update(rgba);
    }
    const hash = sum.digest("base64url"), size = { near: 0, far: 0, rays: 0, shade: 0 };
    if (hash === was) return { hash, same: true, placed, counts, parts: 0, triangles: size, ms: [performance.now() - t0] };
    if (trace) throw new Error(`Replay does not match the installed cell ${x}_${z}`);
    const name = `${x}_${z}`, near = closeDetail(own, detail, name, levels, NEAR), t2 = performance.now();
    const slim = trim(b.mesh(false), FINE), merged = concat([slim, ...b.placed.filter(p => !leafy(p) && !p.piece.startsWith("in.")).map(p => placedMesh(far.get(p.piece)!, p))]);
    const all = buildVirtualMesh(merged, { name, levels, error: FINE, weights: { normal: 0.02, surf: 0.1, paint: 0.012, uv: 0.02 } }), crowd = b.placed.filter(p => leafy(p) && !weed(p)), leaves = crowd.length ? buildVirtualMesh(concat(crowd.map(p => placedMesh(far.get(p.piece)!, p))), { name, levels, aggregate: 0.3, finest: 0.22 }) : undefined, t3 = performance.now();
    // Rays start on what is drawn: the ground and the walls are kept to a centimetre, the parts on them are not. Where the
    // merged mesh is drawn, one shell of everything is enough that is as good as that mesh.
    const some = (l: MeshData[]) => concat(l.filter(m => m.index.length)), solid = b.placed.filter(p => (!thin.has(p.piece) || close?.has(p)) && !weed(p) && p.piece !== "glass.pane"), lit = b.lit ? [b.lit.mesh()] : [], walls = met(own, undefined, detail), rays = some([...walls, ...solid.filter(p => close?.has(p) || ray.has(p.piece)).map(p => placedMesh(close?.get(p) ?? ray.get(p.piece)!, p)), ...lit]);
    const crown = () => { const { record: r, bytes } = leaves!, d = createDecoded(r, r.steps.length); r.steps.forEach((s, k) => decodeStep(r, k, bytes.subarray(s.offset, s.offset + s.bytes), d));
      // Hedges and shrubs are smaller than the triangles that are left of them here: they would stand in their own shadow.
      const m = cutMesh(d, 0.9), P = m.position, tall = (i: number) => P[i * 3 + 1] > city.ground(P[i * 3] + x0, P[i * 3 + 2] + z0) + 1.8, index = []; for (let i = 0; i < m.index.length; i += 3) { const [a, c, e] = m.index.subarray(i, i + 3); if (tall(a) || tall(c) || tall(e)) index.push(a, c, e); }
      return { ...m, index: Uint32Array.from(index) };
    };
    const shade = some([reduced(bulk(some([...walls, ...solid.filter(p => !leafy(p) && !p.piece.startsWith("in.")).map(p => placedMesh(far.get(p.piece)!, p))]), 0.35), SHADE, 0.01), ...(leaves ? [crown()] : []), ...lit]), t4 = performance.now();
    return { hash, loads, floors: floors.length ? floors : undefined, cases:b.cases.length?b.cases:undefined, near, far: all, leaves, rays: quartered(rays).map(q => shell(q, mean)), shade: shell(shade, mean), placed, counts, parts: b.placed.length, triangles: { near: own.index.length / 3, far: merged.index.length / 3, rays: rays.index.length / 3, shade: shade.index.length / 3 }, ms: [t1 - t0, t2 - t1, t3 - t2, t4 - t3] };
  };
};
/** All that stands in a cell. `owners`: which runs of the index are whose building. */
export function compose(b: Builder, city: City, x: number, z: number, far: Map<string, MeshData>, owners?: [from: number, to: number, id: number, parts: number][]) {
  const x0 = x * CELL, z0 = z * CELL;
  let start = b.placed.length;
  const record = (stage: Stage) => {
    b.trace?.tag(b.placed, start, { stage });
    start = b.placed.length;
  };
  ground(b, city);
  const groundEnd=b.idx.length;
  record("ground");
  for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL)) for (const q of t.buildings) if (q.x >= x0 && q.x < x0 + CELL && q.z >= z0 && q.z < z0 + CELL && !replaced(q)) { const from = b.idx.length, parts = b.placed.length; building(b, city, q); b.trace?.tag(b.placed, parts, { building: q.id }); owners?.push([from, b.idx.length, q.id, parts]); }
  record("building");
  mend(b, city); record("boundary");
  signs(b, city); record("signs");
  street(b, city); record("street");
  furnish(b, city); record("furnishing");
  slopes(b, city); record("slope");
  rails(b, city); record("rail");
  beneath(b, city, far);
  start = b.placed.length;
  highway(b, city); record("highway");
  landmarks(b, city, x0, z0, CELL, false); record("landmark");
  const bounds = footing(b, city, far);
  keepEntrances(b.placed, (x,z) => {
    const X = x+x0, Z = z+z0, kind = city.kindAt(X,Z);
    if ((kind === WALK || kind === LOT) && !city.buildingAt(X,Z) && !city.onRoad(X,Z)) return city.ground(X,Z);
  }, bounds);
  // Nobody leaves a car on a bank.
  { const over = b.placed.filter(p => { if (!p.piece.startsWith("car.")) return true; const X = p.x + x0, Z = p.z + z0, c = Math.cos(p.turn) * 1.7, s = Math.sin(p.turn) * 1.7, y = city.ground(X, Z); return [[c, -s], [-c, s], [s * 0.5, c * 0.5], [-s * 0.5, -c * 0.5]].every(([u, v]) => Math.abs(city.ground(X + u, Z + v) - y) < 0.3); }); if (over.length < b.placed.length) b.placed.splice(0, b.placed.length, ...over); }
  for (const p of b.placed) if (GROUNDED.test(p.piece)) {
    const e = p.piece.startsWith("car.") ? 1.4 : 0.25, X = p.x + x0, Z = p.z + z0; if (Math.abs(p.y - city.ground(X, Z)) > 0.2) continue;
    const g = [city.ground(X + e, Z) - city.ground(X - e, Z), city.ground(X, Z + e) - city.ground(X, Z - e)].map(v => Math.max(-0.35, Math.min(0.35, v / e / 2))); p.slope = [g[0], g[1]];
  }
  clearWindows(b,city,bounds,groundEnd);
  const loads=receive(b,city,bounds,groundEnd);
  finishDining(b);
  installCases(b,groundEnd);
  if (!(globalThis as { noSoil?: boolean }).noSoil) soil(b, city, far);
  return loads;
}
/** Under an elevated road or a railway there is no room for what is taller than its girders: trees, lamps and poles. */
function beneath(b: Builder, city: City, kit: Map<string, MeshData>) {
  const under = (x: number, z: number) => overhead(city, x, z), tops = new Map<string, number>(), top = (piece: string) => { let h = tops.get(piece); if (h === undefined) { const P = kit.get(piece)?.position; h = 0; if (P) for (let i = 1; i < P.length; i += 3) h = Math.max(h, P[i]); tops.set(piece, h); } return h; };
  const kept = b.placed.filter(p => { if (!/^(tree|leaf|road|prop)\./.test(p.piece)) return true; const h = p.y + top(p.piece) * p.sy; if (h - city.ground(p.x + b.ox, p.z + b.oz) < 3.5) return true; const r = /^(tree|leaf)/.test(p.piece) ? 1.8 : 0; for (const [i, j] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) if (h > under(p.x + b.ox + i, p.z + b.oz + j)) return false; return true; });
  if (kept.length < b.placed.length) { b.placed.length = 0; b.placed.push(...kept); }
}
/** What people put before their doors stands with all of its foot on the pavement: it is drawn in from the kerb, or left out where the pavement is too narrow. */
const LOOSE = /^(foot\.(bin|bottles)|prop\.(crates|bags|cartons|aboard|standsign|pot|planter|bicycle|scooter))/;
const BULKY = /^(car\.|prop\.(bicycle|scooter|rack|crates|bags|cartons|cone|aboard|standsign|pot|planter|vending|recycling)|foot\.(bin|bottles|pots|shelf))/;
function footing(b: Builder, city: City, kit: Map<string, MeshData>) {
  const boxes = new Map<string, number[]>(), box = (piece: string) => { let o = boxes.get(piece); if (!o) { const P = kit.get(piece)!.position; o = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i += 3) { o[0] = Math.min(o[0], P[i]); o[1] = Math.min(o[1], P[i + 2]); o[2] = Math.max(o[2], P[i]); o[3] = Math.max(o[3], P[i + 2]); } boxes.set(piece, o); } return o; };
  const gone = new Set<object>(); let moved = 0;
  const within = (p: Builder["placed"][number], r: number) => b.placed.filter(o => o === p || (o.piece.startsWith("leaf") && Math.hypot(o.x - p.x, o.z - p.z) < r && Math.abs(o.y - p.y) < 0.8));
  if (b.fences.length) for (const p of b.placed) if (BULKY.test(p.piece) && Math.abs(p.y - city.ground(p.x + b.ox, p.z + b.oz)) < 0.4) {
    const X = p.x + b.ox, Z = p.z + b.oz, c = Math.cos(p.turn), s = Math.sin(p.turn), [u0, w0, u1, w1] = box(p.piece), lo = [u0 * p.sx - 0.05, w0 * p.sz - 0.05], hi = [u1 * p.sx + 0.05, w1 * p.sz + 0.05];
    if (b.fences.some(([ax, az, bx, bz]) => {
      const A = [(ax - X) * c - (az - Z) * s, (ax - X) * s + (az - Z) * c], C = [(bx - X) * c - (bz - Z) * s, (bx - X) * s + (bz - Z) * c]; let t0 = 0, t1 = 1;
      for (const k of [0, 1]) { const d = C[k] - A[k]; if (Math.abs(d) < 1e-9) { if (A[k] < lo[k] || A[k] > hi[k]) return false; continue; } const e = (lo[k] - A[k]) / d, f = (hi[k] - A[k]) / d; t0 = Math.max(t0, Math.min(e, f)); t1 = Math.min(t1, Math.max(e, f)); }
      return t0 < t1;
    })) for (const o of within(p, (u1 - u0) / 2)) gone.add(o);
  }
  for (const p of b.placed) if (LOOSE.test(p.piece) && !gone.has(p)) {
    const X = p.x + b.ox, Z = p.z + b.oz, c = Math.cos(p.turn), s = Math.sin(p.turn), [u0, w0, u1, w1] = box(p.piece);
    if (Math.abs(p.y - city.ground(X, Z)) > 0.2) continue;
    // The road's share of the foot, and which way it lies.
    const over = (x: number, z: number) => { let n = 0, dx = 0, dz = 0; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const u = (u0 + (u1 - u0) * i / 4) * p.sx, w = (w0 + (w1 - w0) * j / 4) * p.sz, a = u * c + w * s, e = w * c - u * s; if (city.onRoad(x + a, z + e)) { n++; dx += a; dz += e; } } return { n, dx, dz }; };
    const at = over(X, Z); if (!at.n) continue;
    if (at.n === 25 && p.y - city.ground(X, Z) < 0.05) continue;
    const l = Math.hypot(at.dx, at.dz), walls = (x: number, z: number) => city.buildingAt(x, z) !== 0; let by = 0;
    if (l > 1e-3) for (let d = 0.05; d < 0.45 && !by; d += 0.05) { const x = X - at.dx / l * d, z = Z - at.dz / l * d; if (!over(x, z).n && !walls(x - at.dx / l * 0.12, z - at.dz / l * 0.12)) by = d; }
    const along = within(p, Math.max(u1 - u0, w1 - w0) * p.sx / 2);
    if (by) moved++;
    for (const o of along) if (by) { o.x -= at.dx / l * by; o.z -= at.dz / l * by; } else gone.add(o);
  }
  if (process.env.FOOTING) console.error(`footing: ${b.placed.filter(p => LOOSE.test(p.piece)).length} loose, ${moved} moved, ${gone.size} gone`);
  if (gone.size) { const kept = b.placed.filter(p => !gone.has(p)); b.placed.length = 0; b.placed.push(...kept); }
  return box;
}
/** The kit with few triangles: for the merged mesh and for rays. */
export async function parts(out: string): Promise<Parts> {
  await builderReady; await farReady; const list = readFileSync(join(out, "kit.json"), "utf8"), { size, mtimeMs } = statSync(join(out, "kit.bin"));
  return cached("parts", sources(new URL("far.ts", import.meta.url)) + list + size + mtimeMs, () => few(out, JSON.parse(list) as PackIndex));
}
function few(out: string, index: PackIndex): Parts {
  const bin = readFileSync(join(out, "kit.bin"));
  const far = new Map<string, MeshData>(), ray = new Map<string, MeshData>();
  for (const r of index.meshes) {
    const d = createDecoded(r, r.steps.length);
    r.steps.forEach((s, k) => decodeStep(r, k, new Uint8Array(bin.subarray(r.offset + s.offset, r.offset + s.offset + s.bytes)), d));
    const m = cutMesh(d, 0.002);
    // A crown is worth ten thousand triangles, a shrub what its share of the picture is.
    if (r.name.startsWith("leaf")) { const most = Math.min(10000, 330 * Math.max(...r.size) ** 2), e = (r.steps.filter(s => s.error > 0.1 && s.triangles <= most).at(-1) ?? r.steps[0]).error; /* Where this takes over, a tuft of grass is as high as three pixels. */ far.set(r.name, sparse(cutMesh(d, e), Math.max(4, Math.max(...r.size) < 2 ? most / 5 : most))); if (!crowned(r.name, r.size)) ray.set(r.name, core(cutMesh(d, e * 1.42))); continue; }
    const plain = /^(win\.|door\.|vent\.|shop\.(pane|shutter))/.test(r.name) ? flat(m) : undefined;
    far.set(r.name, plain ?? shadowing(m, { keeps: 0.45, most: 60 })); ray.set(r.name, plain ?? (cap => shadowing(m, { most: cap, cap }))(allowed(r.name, r.size)));
  }
  return { far: shared(far), ray: shared(ray), hash: new Map([...far.keys()].map(k => { const h = createHash("sha1"); for (const m of [far.get(k)!, ray.get(k)]) if (m) for (const v of Object.values(m)) if (ArrayBuffer.isView(v)) h.update(v as Uint8Array); return [k, h.digest("base64url")]; })) };
}
/** A shrub drawn in: light that starts on its outer leaves is not to meet the few and large ones that stand for them. */
function core(m: MeshData): MeshData {
  const P = m.position.slice(); let top = 0; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]);
  const half = [0, 2].map(k => { let n = 0; for (let i = k; i < P.length; i += 3) n = Math.max(n, Math.abs(P[i])); return n; }), out = Math.min(0.3, Math.min(...half) * 0.45);
  for (let i = 0; i < P.length; i += 3) { P[i] *= 1 - out / Math.max(half[0], 0.01); P[i + 2] *= 1 - out / Math.max(half[1], 0.01); P[i + 1] *= 1 - Math.min(0.3, top * 0.35) / Math.max(top, 0.01); }
  return { ...m, position: P };
}
function shared(all: Map<string, MeshData>): Map<string, MeshData> {
  const copy = (v: any) => { if (!ArrayBuffer.isView(v)) return v; const a = v as Float32Array, to = new (a.constructor as any)(new SharedArrayBuffer(a.byteLength)); to.set(a); return to; };
  return new Map([...all].map(([n, m]) => [n, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, copy(v)])) as MeshData]));
}
/** What the merged mesh is good to, in metres. It takes over at 90 m, where a pixel is about nine centimetres. And what
 *  the near one is: at three metres that is a pixel. */
const FINE = 0.08, /* From ninety metres on. */ SHADE = 0.15, NEAR = 0.004;

/** The four quarters of a cell's triangles: a frame takes in one of them. */
function quartered(m: MeshData): MeshData[] {
  const parts: number[][] = [[], [], [], []], P = m.position; for (let t = 0; t < m.index.length; t += 3) { const v = m.index[t] * 3; parts[(P[v] > CELL / 2 ? 1 : 0) + (P[v + 2] > CELL / 2 ? 2 : 0)].push(m.index[t], m.index[t + 1], m.index[t + 2]); }
  return parts.map(index => { const to = new Map<number, number>(), from: number[] = [], out = Uint32Array.from(index, v => { let k = to.get(v); if (k === undefined) { to.set(v, k = from.length); from.push(v); } return k; }); return { position: gather(m.position, from, 3), normal: new Float32Array(0), surf: gather(m.surf!, from, 4), paint: gather(m.paint!, from, 4), index: out }; });
}
const gather = <T extends Float32Array | Uint8Array>(a: T, list: number[], k: number): T => { const o = new (a.constructor as any)(list.length * k); list.forEach((v, i) => { for (let c = 0; c < k; c++) o[i * k + c] = a[v * k + c]; }); return o; };
const leafy = (p: { piece: string }) => p.piece.startsWith("leaf"), weed = (p: { piece: string }) => p.piece.startsWith("leaf.weed");
/** Parts that lie flat on what carries them. */
export const thin = new Set(["road.manhole", "road.valve", "road.dots", "road.bars", "road.grate", "box.intercom", "in.stool", "in.notices", "in.strips", "rail.lid", "rail.insulator", "rail.drain"]);
const trim = (m: MeshData, error: number): MeshData => reduced(m, error);
