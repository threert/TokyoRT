// node tools/audit.ts <label> [camera…]: finds the marks of the generator, rings them in the picture, and counts them.
//
// What gives a made-up city away is rarely one bad part. It is where two large surfaces meet and nothing is there, and where
// one thing stands in rows. So the scene of a camera is drawn here into buffers of what lies where, and searched for
//   bare   a stretch of wall in one plane and one stuff, larger than a man would leave it: square metres over that
//   edge   walls that end at the sky, at a corner or on the ground without anything along the edge: metres
//   glass  a sheet of glass without a bar in it, or one that meets the wall without a frame: square metres, metres
//   copy   windows of one make and size of which one sees the same, point by point, with what is round them: how many too many
//   loose  pipes that begin or end in the middle of a wall, corners on a street with nothing at their foot: how many
// SET, CAMS as in bench.mjs; its pictures out/bench/<label>/<camera>.jpg are drawn on if there are any, else a plain view.
// AT=24 [BOX=x0,z0,x1,z1] [SEED=1] [FREE=14,45: metres to what one looks at]: so many street corners picked at random instead: whether a rule holds where nobody looked.
// Sheet: out/audit/<label>.jpg, numbers: out/audit/<label>.json. BEFORE=<label> prints the change.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { deserialize } from "node:v8";
import { resolve } from "node:path";
import { Builder, placedMesh } from "../bake/city/build.ts";
import { compose, parts } from "../bake/city/cell-worker.ts";
import { PLANS } from "../bake/city/building.ts";
import { CELL, City, Dice, WALK } from "../bake/city/data.ts";
import { GLASS, SHOPGLASS, layer } from "../bake/layers.ts";

type Camera = { name: string; eye: number[]; look: number[]; fov: number; trace?: string };
type Found = { kind: Kind; amount: number; id: number; what: string; x: number; y: number };
type Report = { name: string; wall: number; sum: Record<Kind, number>; found: Found[]; mask: Uint8Array; plain: Uint8Array; trace?: string; caught?: boolean; ms: number };
const KINDS = ["bare", "edge", "glass", "copy", "loose"] as const; type Kind = (typeof KINDS)[number];
const UNIT: Record<Kind, string> = { bare: "m²", edge: "m", glass: "m²", copy: "×", loose: "×" }, INK: Record<Kind, [number, number, number]> = { bare: [255, 40, 40], edge: [255, 205, 0], glass: [0, 200, 255], copy: [255, 60, 220], loose: [255, 130, 0] };
const env = process.env, W = 1280, H = 720, REACH = 48, tiles = env.TILES ?? "data/city/tiles/centre", dir = env.DIR ?? "bench";
/** Stuffs whose texture shows joints of its own: a wall of them may be larger before it looks empty. */
const JOINTED = new Set<number>([layer.tile45x95, layer.tile45, layer.tileNicho, layer.tileBorder, layer.brick, layer.siding, layer.corrugated]);

if (isMainThread) await main(); else await work();

async function main() {
  const [label, ...some] = process.argv.slice(2); if (!label) throw new Error("a label, please"); const t0 = performance.now(), sharp = createRequire(resolve("engine/package.json"))("sharp");
  const shared = deserialize(readFileSync(`cache/${readdirSync("cache").find(n => n.startsWith("city-"))!}`)), all = JSON.parse(readFileSync(env.CAMS ?? "tools/bench.json", "utf8")).cameras, set = env.SET ?? "area";
  const cams: Camera[] = env.AT ? strangers(new City(tiles, shared), +env.AT) : (some.length ? some : Object.keys(all).filter(n => set === "all" || (all[n].set ?? "area") === set)).map(name => ({ fov: 55, ...all[name], name }));
  const kit = await parts(dir), n = Math.min(cams.length, +(env.THREADS ?? 8)), done: Report[] = []; let next = 0;
  await Promise.all(Array.from({ length: n }, () => new Promise<void>((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { shared, kit }, resourceLimits: { maxOldGenerationSizeMb: 5000 }, env: { ...env, PLANS: "1" } }), give = () => { if (next < cams.length) w.postMessage(cams[next++]); else { void w.terminate(); ok(); } }; w.on("message", (r: Report | "ready") => { if (r !== "ready") done.push(r); give(); }); w.on("error", no); })));
  done.sort((a, b) => cams.findIndex(c => c.name === a.name) - cams.findIndex(c => c.name === b.name)); mkdirSync("out/audit", { recursive: true });
  // Pictures with what was found, two to a row.
  const w = 960, h = 540, tiled = []; for (const [i, r] of done.slice(0, 16).entries()) {
    const file = `out/bench/${label}/${r.name}.jpg`, base = existsSync(file) ? sharp(file).resize(W, H) : sharp(Buffer.from(r.plain), { raw: { width: W, height: H, channels: 3 } }), tops = r.found.slice(0, 14);
    const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica" font-size="17" font-weight="bold"><rect width="${W}" height="28" fill="#000" fill-opacity="0.65"/><text x="8" y="20" fill="#fff">${r.name}   ${KINDS.map(k => `${k} ${r.sum[k].toFixed(k === "copy" || k === "loose" ? 0 : 1)} ${UNIT[k]}`).join("   ")}</text>${tops.map(f => `<text x="${Math.min(W - 90, f.x)}" y="${Math.max(44, f.y)}" fill="rgb(${INK[f.kind]})" stroke="#000" stroke-width="3" paint-order="stroke">${f.kind} ${f.amount.toFixed(f.amount < 10 ? 1 : 0)}</text>`).join("")}</svg>`);
    const drawn = await base.composite([{ input: Buffer.from(r.mask), raw: { width: W, height: H, channels: 4 } }, { input: text }]).png().toBuffer(); tiled.push({ input: await sharp(drawn).resize(w, h).toBuffer(), left: i % 2 * w, top: (i >> 1) * h });
  }
  await sharp({ create: { width: Math.min(2, tiled.length) * w, height: Math.ceil(tiled.length / 2) * h, channels: 3, background: "#000" } }).composite(tiled).jpeg({ quality: 88 }).toFile(`out/audit/${label}.jpg`);
  // Numbers: for each hundred square metres of wall that is seen, so that views can be compared.
  const wall = done.reduce((s, r) => s + r.wall, 0), rate = Object.fromEntries(KINDS.map(k => [k, done.reduce((s, r) => s + r.sum[k], 0) / wall * 100])) as Record<Kind, number>, old = env.BEFORE && existsSync(`out/audit/${env.BEFORE}.json`) ? JSON.parse(readFileSync(`out/audit/${env.BEFORE}.json`, "utf8")) : undefined;
  console.log(`${"".padEnd(12)} ${"wall m²".padStart(8)} ${KINDS.map(k => `${k} ${UNIT[k]}`.padStart(10)).join("")}`); if (done.length <= 16) for (const r of done) console.log(`${r.name.padEnd(12)} ${r.wall.toFixed(0).padStart(8)} ${KINDS.map(k => r.sum[k].toFixed(1).padStart(10)).join("")}${r.trace ? env.BEFORE ? r.caught ? `  still some of: ${r.trace}` : `  gone: ${r.trace}` : r.caught ? "  caught" : "  MISSED what was marked by hand" : ""}`);
  console.log(`${"per 100 m²".padEnd(12)} ${wall.toFixed(0).padStart(8)} ${KINDS.map(k => rate[k].toFixed(2).padStart(10)).join("")}`); if (old) console.log(`${"before".padEnd(12)} ${old.wall.toFixed(0).padStart(8)} ${KINDS.map(k => old.rate[k].toFixed(2).padStart(10)).join("")}\n${"change".padEnd(12)} ${"".padStart(8)} ${KINDS.map(k => `${((rate[k] / (old.rate[k] || 1) - 1) * 100).toFixed(0)} %`.padStart(10)).join("")}`);
  // Which rules they come from.
  for (const k of KINDS) { const by = new Map<string, number>(); for (const r of done) for (const f of r.found) if (f.kind === k) by.set(f.what, (by.get(f.what) ?? 0) + f.amount); console.log(`${k.padEnd(6)} ${[...by].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([n, v]) => `${n} ${v.toFixed(0)}`).join(" | ")}`); }
  writeFileSync(`out/audit/${label}.json`, JSON.stringify({ wall, rate, cameras: done.map(({ mask, plain, found, ...r }) => ({ ...r, found: found.slice(0, 40), at: cams.find(c => c.name === r.name) })) })); console.log(`out/audit/${label}.jpg, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
/** Views along pavements that nobody chose. */
function strangers(city: City, n: number): Camera[] {
  const [x0, z0, x1, z1] = (env.BOX ?? "-700,2900,500,3900").split(",").map(Number), d = new Dice(+(env.SEED ?? 1), 9), FREE = (env.FREE ?? "14,45").split(",").map(Number), out: Camera[] = [];
  for (let k = 0; out.length < n && k < n * 4000; k++) { const x = d.range(x0, x1), z = d.range(z0, z1); if (city.kindAt(x, z) !== WALK || city.buildingAt(x, z)) continue; const a = d.range(0, 6.283); let free = 0; while (free < FREE[1] + 2 && !city.buildingAt(x + Math.cos(a) * free, z + Math.sin(a) * free)) free++; if (free < FREE[0] || free > FREE[1]) continue; let clear = true; for (let q = 0; q < 6; q++) if (city.buildingAt(x + Math.cos(q) * 1.6, z + Math.sin(q) * 1.6)) clear = false; if (clear) out.push({ name: `at${out.length + 1}`, eye: [x, z, 1.6], look: [x + Math.cos(a) * 20, z + Math.sin(a) * 20, FREE[0] > 30 ? 3.6 : 5], fov: 58 }); }
  return out;
}

async function work() {
  const { shared, kit } = workerData as { shared: any; kit: Awaited<ReturnType<typeof parts>> }, city = new City(tiles, shared), cells = new Map<string, { b: Builder; owners: [number, number, number, number][] }>(), names = [...kit.far.keys()];
  const cell = (x: number, z: number) => { const k = `${x},${z}`; let c = cells.get(k); if (!c) { const b = new Builder(x * CELL, z * CELL), owners: [number, number, number, number][] = []; compose(b, city, x, z, kit.far, owners); cells.set(k, c = { b, owners }); /* Views seldom share cells: the oldest go. */ if (cells.size > 12) cells.delete(cells.keys().next().value!); } return c; };
  const sizes = new Map<string, [number, number]>(), extent = (n: string) => { let e = sizes.get(n); if (!e) { const P = kit.far.get(n)!.position; let w = 0, h = 0; for (let i = 0; i < P.length; i += 3) { w = Math.max(w, Math.abs(P[i])); h = Math.max(h, P[i + 1]); } sizes.set(n, e = [w * 2, h]); } return e; };
  // What hangs together by its corners is one piece: a plate, a bar, the wall behind them.
  const pieced = new WeakMap<Builder, Int32Array>(), piecesOf = (b: Builder) => { let p = pieced.get(b); if (p) return p; const n = b.pos.length / 3; p = new Int32Array(n).map((_, i) => i); const top = (i: number) => { while (p![i] !== i) i = p![i] = p![p![i]]; return i; }; for (let i = 0; i < b.idx.length; i += 3) { const a = top(b.idx[i]), c = top(b.idx[i + 1]); if (a !== c) p[c] = a; const e = top(b.idx[i + 2]), g = top(a); if (e !== g) p[e] = g; } for (let i = 0; i < n; i++) p[i] = top(i); pieced.set(b, p); return p; };
  parentPort!.on("message", (cam: Camera) => parentPort!.postMessage(look(cam))); parentPort!.postMessage("ready");

  function look(cam: Camera): Report {
    const t0 = performance.now(), [ex, ez] = cam.eye, ey = city.ground(ex, ez) + cam.eye[2], T = Math.tan(cam.fov * Math.PI / 360), S = H / 2 / T, px = 1 / S;
    let f = [cam.look[0] - ex, city.ground(cam.look[0], cam.look[1]) + cam.look[2] - ey, cam.look[1] - ez]; { const l = Math.hypot(...f); f = f.map(v => v / l); } const rl = Math.hypot(f[0], f[2]), r = [-f[2] / rl, 0, f[0] / rl], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const N = W * H, depth = new Float32Array(N).fill(Infinity), nor = new Float32Array(N * 3), off = new Float32Array(N), stuff = new Uint8Array(N), tint = new Uint8Array(N * 3), owner = new Uint32Array(N), tag = new Uint16Array(N), part = new Int32Array(N);
    const cam3 = (x: number, y: number, z: number): [number, number, number] => { const a = x - ex, b = y - ey, c = z - ez; return [a * r[0] + c * r[2], a * u[0] + b * u[1] + c * u[2], a * f[0] + b * f[1] + c * f[2]]; };
    /** One triangle into the buffers. */
    const draw = (p: [number, number, number][], n: number[], d: number, s: number, c: ArrayLike<number>, ci: number, own: number, t: number, pc: number) => {
      const q: [number, number, number][] = []; for (let i = 0; i < 3; i++) { const a = p[i], b = p[(i + 1) % 3]; if (a[2] > 0.15) q.push(a); if (a[2] > 0.15 !== b[2] > 0.15) { const k = (0.15 - a[2]) / (b[2] - a[2]); q.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.15]); } } if (q.length < 3) return;
      const v = q.map(a => [W / 2 + a[0] / a[2] * S, H / 2 - a[1] / a[2] * S, 1 / a[2]]);
      for (let k = 2; k < v.length; k++) {
        const A = v[0], B = v[k - 1], C = v[k], area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(A[1], B[1], C[1]) - 0.5));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5, Y = y + 0.5, a = ((B[0] - X) * (C[1] - Y) - (B[1] - Y) * (C[0] - X)) / area, b = ((C[0] - X) * (A[1] - Y) - (C[1] - Y) * (A[0] - X)) / area, e = 1 - a - b; if (a < 0 || b < 0 || e < 0) continue; const z = 1 / (a * A[2] + b * B[2] + e * C[2]), i = y * W + x; if (z >= depth[i]) continue; depth[i] = z; nor[i * 3] = n[0]; nor[i * 3 + 1] = n[1]; nor[i * 3 + 2] = n[2]; off[i] = d; stuff[i] = s; tint[i * 3] = c[ci]; tint[i * 3 + 1] = c[ci + 1]; tint[i * 3 + 2] = c[ci + 2]; owner[i] = own; tag[i] = t; part[i] = pc; }
      }
    };
    const mesh = (P: ArrayLike<number>, surf: ArrayLike<number>, index: ArrayLike<number>, ox: number, oz: number, ownerOf: (i: number) => number, t: number, pieces?: Int32Array) => {
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, p = [cam3(P[a] + ox, P[a + 1], P[a + 2] + oz), cam3(P[b] + ox, P[b + 1], P[b + 2] + oz), cam3(P[c] + ox, P[c + 1], P[c + 2] + oz)]; if (p[0][2] < 0.15 && p[1][2] < 0.15 && p[2][2] < 0.15) continue; if (Math.min(p[0][2], p[1][2], p[2][2]) > 420) continue;
        const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[c] - P[a], by = P[c + 1] - P[a + 1], bz = P[c + 2] - P[a + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue; nx /= l; ny /= l; nz /= l; const d = nx * (P[a] + ox - ex) + ny * (P[a + 1] - ey) + nz * (P[a + 2] + oz - ez); if (d > 0) continue;
        const s = a / 3 * 4; draw(p, [nx, ny, nz], d, surf[s + 3], surf, s, ownerOf(i), t, pieces ? pieces[index[i]] : -1);
      }
    };
    // The cells round the eye and before it.
    const yaw = Math.atan2(f[2], f[0]), half = Math.atan(T * W / H) + 0.05, cx = Math.floor(ex / CELL), cz = Math.floor(ez / CELL), used: { b: Builder; owners: [number, number, number, number][] }[] = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { let seen = false; for (let q = 0; q < 81 && !seen; q++) { const X = (cx + i + (q % 9) / 8) * CELL - ex, Z = (cz + j + Math.floor(q / 9) / 8) * CELL - ez, d = Math.hypot(X, Z), a = Math.atan2(Z, X) - yaw; seen = d < 42 || (d < REACH + 16 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < half); } if (seen) used.push(cell(cx + i, cz + j)); }
    for (const { b, owners } of used) {
      const runs = owners.filter(o => o[1] > o[0]); let k = 0; mesh(b.pos, b.surf, b.idx, b.ox, b.oz, i => { while (k < runs.length && runs[k][1] <= i) k++; return k < runs.length && runs[k][0] <= i ? runs[k][2] : 0; }, 0, piecesOf(b));
      b.placed.forEach((p, i) => { const X = p.x + b.ox - ex, Z = p.z + b.oz - ez, c = cam3(p.x + b.ox, p.y, p.z + b.oz); if (Math.hypot(X, Z) > REACH + 6 || c[2] < -4 || Math.abs(c[0]) > (c[2] + 6) * T * W / H + 6) return; const m = placedMesh(kit.far.get(p.piece)!, p); let id = 0; for (let q = 0; q < owners.length; q++) if (owners[q][3] <= i && (owners[q + 1]?.[3] ?? Infinity) > i) { id = owners[q][2]; break; } mesh(m.position as Float32Array, m.surf as Uint8Array, m.index as Uint32Array, b.ox, b.oz, () => id, names.indexOf(p.piece) + 1); });
    }

    // Patches: pixels in one plane and of one stuff.
    const up = new Int32Array(N).map((_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, glassy = (i: number) => stuff[i] === GLASS || stuff[i] === SHOPGLASS, own = (i: number) => owner[i] > 0 && depth[i] < REACH;
    const alike = (i: number, j: number) => stuff[i] === stuff[j] && owner[i] === owner[j] && (tag[i] === 0) === (tag[j] === 0) && /* A joint a third of a pixel wide is still seen as a line. */ (part[i] === part[j] || depth[i] > 40) && nor[i * 3] * nor[j * 3] + nor[i * 3 + 1] * nor[j * 3 + 1] + nor[i * 3 + 2] * nor[j * 3 + 2] > 0.998 && Math.abs(off[i] - off[j]) < 0.012 + depth[i] * 0.0003 && (glassy(i) || Math.abs(tint[i * 3] - tint[j * 3]) + Math.abs(tint[i * 3 + 1] - tint[j * 3 + 1]) + Math.abs(tint[i * 3 + 2] - tint[j * 3 + 2]) < 24);
    for (let i = 0; i < N; i++) if (own(i)) { if (i % W < W - 1 && own(i + 1) && alike(i, i + 1)) up[root(i)] = root(i + 1); if (i + W < N && own(i + W) && alike(i, i + W)) up[root(i)] = root(i + W); }
    const ray = (i: number) => { const a = (i % W + 0.5 - W / 2) * px, b = (H / 2 - (i / W | 0) - 0.5) * px; return [f[0] + r[0] * a + u[0] * b, f[1] + r[1] * a + u[1] * b, f[2] + r[2] * a + u[2] * b]; };
    type Patch = { area: number; y0: number; y1: number; x0: number; x1: number; n: number; sx: number; sy: number }; const patch = new Map<number, Patch>(); let wall = 0;
    for (let i = 0; i < N; i++) if (own(i)) { const k = root(i), q = ray(i), z = depth[i], a = z * z * px * px / Math.max(0.06, Math.abs(q[0] * nor[i * 3] + q[1] * nor[i * 3 + 1] + q[2] * nor[i * 3 + 2])), y = q[1] * z, x = (q[0] * nor[i * 3 + 2] - q[2] * nor[i * 3]) * z; if (Math.abs(nor[i * 3 + 1]) < 0.35) wall += a; const p = patch.get(k); if (!p) patch.set(k, { area: a, y0: y, y1: y, x0: x, x1: x, n: 1, sx: i % W, sy: i / W | 0 }); else { p.area += a; p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.n++; p.sx += i % W; p.sy += i / W | 0; } }

    const mask = new Uint8Array(N * 4), found: Found[] = [], sum = { bare: 0, edge: 0, glass: 0, copy: 0, loose: 0 } as Record<Kind, number>, styles = new Map(PLANS.map(p => [p.id, `${p.kind} ${p.order} ${p.plan}`])), whose = (id: number) => styles.get(id) ?? (id ? "building" : "street");
    const stain = (i: number, k: Kind, a: number) => { if (mask[i * 4 + 3] >= a) return; mask.set(INK[k], i * 4); mask[i * 4 + 3] = a; }, dot = (x: number, y: number, k: Kind, s = 1) => { for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H) stain((y + j) * W + x + i, k, 235); };
    const upright = (i: number) => Math.abs(nor[i * 3 + 1]) < 0.35, plain = (i: number) => own(i) && upright(i) && tag[i] === 0 && stuff[i] < 40, broad = (i: number) => { const p = patch.get(root(i))!; return p.y1 - p.y0 > 0.5 && p.x1 - p.x0 > 0.45 && p.area > 0.5; };
    // bare, glass: patches that are too large.
    const rings = new Map<number, Kind>();
    for (const [k, p] of patch) { if (!upright(k) || p.n < 160) continue; const most = glassy(k) ? 3.4 : JOINTED.has(stuff[k]) ? 5 : 2.2, thick = p.area / Math.max(p.y1 - p.y0, p.x1 - p.x0); if ((plain(k) && thick > 0.5 || glassy(k)) && p.area > most) { const kind: Kind = glassy(k) ? "glass" : "bare"; rings.set(k, kind); sum[kind] += p.area - most; found.push({ kind, amount: p.area - most, id: owner[k], what: whose(owner[k]), x: p.sx / p.n, y: p.sy / p.n }); } }
    for (let i = 0; i < N; i++) if (own(i)) { const k = root(i), kind = rings.get(k); if (!kind) continue; const x = i % W; stain(i, kind, 60); if (x === 0 || x === W - 1 || i < W || i >= N - W || root(i - 1) !== k || root(i + 1) !== k || root(i - W) !== k || root(i + W) !== k) dot(x, i / W | 0, kind); }
    // edge: what is at the border of a wall.
    const ends = new Map<number, { n: number; x: number; y: number }>(), edge = (i: number, m: number, kind: Kind = "edge") => { sum[kind] += m; dot(i % W, i / W | 0, kind); const key = owner[i] * 2 + +(kind === "glass"), e = ends.get(key) ?? { n: 0, x: i % W, y: i / W | 0 }; e.n += m; ends.set(key, e); };
    for (let i = W; i < N - W; i++) { if (i % W === W - 1) continue; const z = depth[i];
      if (plain(i) && broad(i)) { const q = ray(i), c = Math.max(0.12, Math.abs(q[0] * nor[i * 3] + q[2] * nor[i * 3 + 2]) / Math.hypot(q[0], q[2])), across = z * px / c, tall = z * px;
        const a = i - W; if (depth[a] > z + 0.9) edge(i, across); const d = i + W; if (owner[d] === 0 && depth[d] < z + 0.3 && nor[d * 3 + 1] > 0.8 && tag[d] === 0) edge(i, across);
        const s = i + 1; if (plain(s) && owner[s] === owner[i] && broad(s) && Math.abs(depth[s] - z) < 0.3) { const n = nor[i * 3] * nor[s * 3] + nor[i * 3 + 2] * nor[s * 3 + 2]; if (n < 0.9 && (nor[s * 3] - nor[i * 3]) * r[0] + (nor[s * 3 + 2] - nor[i * 3 + 2]) * r[2] > 0) edge(i, tall); } }
      // Glass beside the wall that it is in, where one would see a frame of four centimetres.
      if (own(i) && glassy(i) && upright(i) && z * px < 0.03) for (const j of [i + 1, i - 1]) if (plain(j) && broad(j) && Math.abs(depth[j] - z) < 0.5) edge(i, z * px, "glass"); }
    for (const [k, e] of ends) if (e.n > 0.6) found.push({ kind: k % 2 ? "glass" : "edge", amount: e.n, id: k >> 1, what: whose(k >> 1), x: e.x, y: e.y });
    /** Whether a point is seen. */
    const seen = (x: number, y: number, z: number, slack = 0.5) => { const c = cam3(x, y, z); if (c[2] < 0.5 || c[2] > REACH) return undefined; const X = Math.round(W / 2 + c[0] / c[2] * S), Y = Math.round(H / 2 - c[1] / c[2] * S); if (X < 2 || Y < 2 || X > W - 3 || Y > H - 3) return undefined; return depth[Y * W + X] > c[2] - slack ? [X, Y] : undefined; };
    // copy: windows of one size on one wall, and how much else is there. loose: ends of pipes.
    for (const { b, owners } of used) for (const [n, o] of owners.entries()) {
      const list = b.placed.slice(o[3], owners[n + 1]?.[3] ?? o[3] + 4000), walls = new Map<string, typeof list>(); for (const p of list) if (/^(win\.|ac\.|vent|sign|balcony|stair|box|flag|lamp)/.test(p.piece)) { const k = `${p.turn.toFixed(2)},${Math.round((p.x * Math.sin(p.turn) + p.z * Math.cos(p.turn)) / 1.5)}`, l = walls.get(k); if (l) l.push(p); else walls.set(k, [p]); }
      for (const l of walls.values()) {
        const by = new Map<string, typeof list>(); for (const p of l) if (p.piece.startsWith("win.")) { const k = `${p.piece},${p.sx.toFixed(2)},${p.sy.toFixed(1)}`, m = by.get(k); if (m) m.push(p); else by.set(k, [p]); }
        for (const most of by.values()) {
          // What is seen of each and just round it, point by point: those that show the same are copies, whatever the rules thought.
          if (most.length < 12) continue; const [bw, bh] = extent(most[0].piece), views: { at: [number, number]; s: Int32Array }[] = [];
          for (const p of most) { const c = Math.cos(p.turn), q = Math.sin(p.turn), s = new Int32Array(99).fill(-1); let n = 0; for (let j = 0; j < 11; j++) for (let i = 0; i < 9; i++) { const u = ((i + 0.5) / 9 - 0.5) * (bw * p.sx + 0.4), v = ((j + 0.5) / 11 - 0.08) * (bh * p.sy + 0.4) / 0.92, a = cam3(p.x + b.ox + c * u, p.y + v, p.z + b.oz - q * u); if (a[2] < 0.5 || a[2] > REACH) continue; const X = Math.round(W / 2 + a[0] / a[2] * S), Y = Math.round(H / 2 - a[1] / a[2] * S); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (Math.abs(depth[k] - a[2]) > 0.9) continue; s[j * 9 + i] = stuff[k] * 64 + (tint[k * 3] >> 4) + (Math.abs(nor[k * 3 + 1]) > 0.5 ? 32 : 0); n++; } const at = seen(p.x + b.ox, p.y + bh * p.sy * 0.5, p.z + b.oz, 0.9); if (n > 60 && at) views.push({ at: at as [number, number], s }); }
          const free = new Set(views); let best: typeof views = []; for (const a of views) { if (!free.has(a)) continue; const same = [...free].filter(e => { let n = 0, k = 0; for (let i = 0; i < 99; i++) if (a.s[i] >= 0 && e.s[i] >= 0) { n++; if (a.s[i] === e.s[i]) k++; } return n > 45 && k > n * 0.86; }); for (const e of same) free.delete(e); if (same.length > best.length) best = same; }
          if (best.length < 13) continue; sum.copy += best.length - 12; for (const { at } of best) dot(at[0], at[1], "copy", 4); found.push({ kind: "copy", amount: best.length - 12, id: o[2], what: whose(o[2]), x: best[0].at[0], y: best[0].at[1] });
        }
      }
      const lines = new Map<string, { x: number; z: number; turn: number; y0: number; y1: number }>(); for (const p of list) if (p.piece === "pipe.down" || p.piece === "pipe.duct") { const k = `${p.piece}${p.x.toFixed(1)},${p.z.toFixed(1)}`, e = lines.get(k), y1 = p.y + 3 * p.sy; if (e) { e.y0 = Math.min(e.y0, p.y); e.y1 = Math.max(e.y1, y1); } else lines.set(k, { x: p.x + b.ox, z: p.z + b.oz, turn: p.turn, y0: p.y, y1 }); }
      for (const p of lines.values()) { const nx = Math.sin(p.turn), nz = Math.cos(p.turn), top = city.topAt(p.x - nx * 0.7, p.z - nz * 0.7), low = city.ground(p.x + nx * 0.3, p.z + nz * 0.3), closed = (y: number) => b.finished.some(e => Math.hypot(e[0] - p.x, e[2] - p.z) < 0.5 && Math.abs(e[1] - y) < 0.7); for (const [y, bad] of [[p.y1, top - p.y1 > 0.5], [p.y0, p.y0 - low > 0.6]] as const) if (bad && !closed(y)) { const a = seen(p.x + nx * 0.1, y, p.z + nz * 0.1); if (a) { sum.loose++; for (let q = 0; q < 24; q++) dot(Math.round(a[0] + Math.cos(q / 24 * 6.283) * 12), Math.round(a[1] + Math.sin(q / 24 * 6.283) * 12), "loose"); found.push({ kind: "loose", amount: 1, id: o[2], what: whose(o[2]), x: a[0] + 14, y: a[1] }); } } }
    }
    for (const { b } of used) for (const { at: [x, y, z], done } of b.corners) { if (done || b.placed.some(p => /^(foot\.|prop\.|box\.|leaf|street\.)/.test(p.piece) && !p.piece.startsWith("foot.basin") && Math.hypot(p.x + b.ox - x, p.z + b.oz - z) < 0.9)) continue; const a = seen(x, y + 0.6, z); if (!a) continue; sum.loose++; const s = Math.max(6, 0.7 * S / cam3(x, y + 0.6, z)[2]); for (let q = 0; q < 60; q++) dot(Math.round(a[0] + Math.cos(q / 60 * 6.283) * s), Math.round(a[1] + Math.sin(q / 60 * 6.283) * s), "loose"); found.push({ kind: "loose", amount: 1, id: city.buildingAt(x, z), what: "foot of a corner", x: a[0] + s, y: a[1] }); }
    found.sort((a, b) => b.amount * ({ copy: 0.5, loose: 6 } as any)[b.kind] || b.amount - a.amount);
    // A plain view for when there is no picture.
    const view = new Uint8Array(N * 3); for (let i = 0; i < N; i++) { if (depth[i] === Infinity) { view.set([168, 190, 210], i * 3); continue; } const l = 0.55 + 0.3 * nor[i * 3 + 1] + 0.18 * nor[i * 3] + 0.12 * nor[i * 3 + 2], c = glassy(i) ? [70, 84, 94] : [tint[i * 3], tint[i * 3 + 1], tint[i * 3 + 2]]; for (let k = 0; k < 3; k++) view[i * 3 + k] = Math.max(0, Math.min(255, c[k] * l)); }
    const mid = found.some(g => cam.trace?.split(" ").includes(g.kind)) && (() => { for (let y = H * 0.25 | 0; y < H * 0.75; y++) for (let x = W * 0.25 | 0; x < W * 0.75; x++) { const m = (y * W + x) * 4; if (mask[m + 3] > 200) return true; } return false; })();
    return { name: cam.name, wall, sum, found, mask, plain: view, trace: cam.trace, caught: mid, ms: performance.now() - t0 };
  }
}
