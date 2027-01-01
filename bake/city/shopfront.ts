// Shops where a street turns: glass that goes round the corner with the wall, one shop behind all of it, its board bent the same way.
// And what shops put out on the pavement: racks, cases, crates, banners.
import { rail } from "@threert/sculpt";
import { EMISSIVE, layer } from "../layers.ts";
import { look, raise, type Builder, type Look, type V3 } from "./build.ts";
import { dose, faded } from "../fade.ts";
import { Dice, ISLAND, ROAD, type Building, type City } from "./data.ts";
import { tones, trading, type Rooms, type Trade } from "./interior.ts";
import { within, type Facet, type Pt } from "./mass.ts";
import { colours, fontFor } from "./signs.ts";
import { floor } from "./street.ts";
import { write } from "./text.ts";

type Opening = { u0: number; u1: number; y0: number; y1: number; depth: number };
type Put = (piece: string, u: number, y: number, w: number, more?: Parameters<Builder["put"]>[5]) => void;
const bright = (h: number) => (h >> 16 & 255) * 0.3 + (h >> 8 & 255) * 0.6 + (h & 255) * 0.1 > 120;

/** One of the short walls of a curve at the ground. The first of them makes what all share. False if there is no room for a shop. */
export function corner(b: Builder, city: City, q: Building, f: Facet, all: Facet[], y: number, h: number, openings: Opening[], put: Put, dice: Dice, rooms: Rooms, o: { frame: number; foot: Look; trim: Look; canopy: boolean; busy: number }): boolean {
  void dice; const same = (g?: Facet): g is Facet => !!g?.curved && g.part === f.part; let first = f; while (same(first.prev) && first.prev !== f && all.includes(first.prev)) first = first.prev; const list: Facet[] = []; for (let g: Facet | undefined = first; same(g) && !list.includes(g); g = g.next) list.push(g);
  let need = y; for (const g of list) for (const u of [0, g.w / 2, g.w]) need = Math.max(need, floor(city, g.x + g.tx * u + g.nx * 0.4, g.z + g.tz * u + g.nz * 0.4)); const H = h - (need - y); if (H < 2.5) return false; y = need;
  const a = first, e = list[list.length - 1], more = [!!a.prev?.curved && a.prev !== e, !!e.next?.curved && e.next !== a], PIER = 0.2, u0 = f === a && more[0] ? PIER : 0.05, u1 = f.w - (f === e && more[1] ? PIER : 0.05), paved = (u: number, w: number) => floor(city, f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w) + 0.035;
  const head = H - (o.canopy ? 0.32 : 0.12), top = Math.min(2.75, Math.max(2.1, head - 0.62)), sy = top / 2.7, w = u1 - u0, c0 = (u0 + u1) / 2, d = new Dice(Math.round(first.x * 4), Math.round(first.z * 4), 151);
  // One of its walls is the way in: the middle one, or the next that the pavement meets level.
  const level = (g: Facet) => { const s = floor(city, g.x + g.tx * g.w / 2 + g.nx * 0.5, g.z + g.tz * g.w / 2 + g.nz * 0.5); return y - s < 0.24; }, way0 = list.length < 3 ? undefined : [...list.keys()].sort((i, j) => Math.abs(i - (list.length - 1) / 2) - Math.abs(j - (list.length - 1) / 2)).map(i => list[i]).find(g => g.w > 1.25 && g !== a && g !== e && level(g)), door = f === way0;
  openings.push({ u0, u1, y0: y + 0.04, y1: y + 0.04 + top, depth: 0.2 });
  if (door) { const s = w / 2; put("door.auto", c0, y + 0.04, -0.16, { sx: s, sy, tint: o.frame }); for (const e of [-1, 1]) put("glass.pane", c0 + e * 0.475 * s, y + 0.04 + 1.07 * sy, -0.195, { sx: 0.89 * s, sy: 2.02 * sy }); put("glass.pane", c0, y + 0.04 + 2.46 * sy, -0.205, { sx: 1.92 * s, sy: 0.36 * sy }); }
  else { const sx = w / 1.6; put("shop.pane", c0, y + 0.04, -0.16, { sx, sy, tint: o.frame }); put("glass.pane", c0, y + 0.04 + 1.47 * sy, -0.205, { sx: 1.52 * sx, sy: 2.38 * sy }); }
  let { trade, name } = trading(d); for (let k = 0; k < 12 && [...name].length > list.length * 1.6; k++) ({ trade, name } = trading(d, trade));
  if (!door && list.length > 2) goods(b, city, f, u0, u1, [0, 0], trade, o.busy * 0.6, new Dice(Math.round(f.x * 4), Math.round(f.z * 4), 157), put, paved);
  if (f !== first) return true;
  // The way round, and a little of the walls on both sides.
  const end: Pt = [e.x + e.tx * e.w, e.z + e.tz * e.w], pts: Pt[] = list.map(g => [g.x, g.z]), r = list.map(g => g.r0); pts.push(end); r.push(e.r1);
  if (more[0]) { pts[0] = [a.x + a.tx * PIER, a.z + a.tz * PIER]; r[0] = 0; } else if (a.prev) { pts.unshift([a.x - a.prev.tx * 0.12, a.z - a.prev.tz * 0.12]); r.unshift(0); } if (more[1]) { pts[pts.length - 1] = [end[0] - e.tx * PIER, end[1] - e.tz * PIER]; r[r.length - 1] = 0; } else if (e.next) { pts.push([end[0] + e.next.tx * 0.12, end[1] + e.next.tz * 0.12]); r.push(0); }
  const way = rail(pts, { radius: i => r[i], tolerance: 0.003, turn: 0.4 }); b.sweep(way, rail([[-0.28, 0.04], [0.05, 0.04], [0.05, -1.0]], { radius: i => i === 1 ? 0.012 : 0 }), look(d.pick([0x55514d, 0x76716b, 0x3f3d3b, 0x8a837a]), layer.granite, 0.6), { at: raise(y), caps: true });
  if (head - top > 0.42) {
    const lo = top + 0.14, hi = Math.min(head, top + 0.95), [ground, ink] = colours(d), glows = bright(ground), g = glows ? look(ground, EMISSIVE, 0.35, 0.42) : look(ground, layer.paint, 0.4), l = glows ? look(ink, layer.paint, 0.4) : look(ink, EMISSIVE, 0.35, 0.6), edge = look(0x2a2b2d, layer.metal, 0.5, 0.5);
    b.sweep(way, rail([[-0.02, hi + 0.02], [0.13, hi + 0.02], [0.13, hi - 0.025]], { radius: i => i === 1 ? 0.01 : 0 }), edge, { at: raise(y) }); b.sweep(way, rail([[0.12, hi - 0.02], [0.12, lo + 0.02]]), g, { at: raise(y) }); b.sweep(way, rail([[0.13, lo + 0.025], [0.13, lo - 0.02], [-0.02, lo - 0.02]], { radius: i => i === 1 ? 0.01 : 0 }), edge, { at: raise(y) });
    // Its ends, where another shop's board begins.
    for (const [on, [x, z], g] of [[more[0], pts[0], a], [more[1], pts[pts.length - 1], e]] as const) if (on) b.slab([x, y, z], g.tx, g.tz, -0.012, 0.012, lo - 0.02, hi + 0.02, -0.02, 0.13, edge, { bevel: 0.003, skip: "b" });
    const chars = [...name], font = fontFor(name, d), per = Math.ceil(chars.length / list.length), from = Math.floor((list.length - Math.ceil(chars.length / per)) / 2);
    list.forEach((g, i) => { const c = chars.slice((i - from) * per, (i - from + 1) * per).join(""); if (i < from || !c) return; write(b, { o: [g.x + g.tx * g.w / 2 + g.nx * 0.122, 0, g.z + g.tz * g.w / 2 + g.nz * 0.122], tx: g.tx, tz: g.tz, nx: g.nx, nz: g.nz }, c, 0, y + (lo + hi) / 2, g.w * 0.86, (hi - lo) * 0.7, { font, look: l, raise: 0.016 }); });
  }
  // The shop behind it, narrower at the back as the house lets it.
  let mx = 0, mz = 0; for (const g of list) { mx += g.nx; mz += g.nz; } const n = Math.hypot(mx, mz) || 1; mx /= n; mz /= n; const M: Pt = [(a.x + end[0]) / 2, (a.z + end[1]) / 2], half = Math.hypot(end[0] - a.x, end[1] - a.z) / 2 * 0.55, back = (deep: number): [Pt, Pt] => [[M[0] - mx * deep - mz * half, M[1] - mz * deep + mx * half], [M[0] - mx * deep + mz * half, M[1] - mz * deep - mx * half]], ok = (p: Pt) => within(q, ...p) && !rooms.some(t => t(...p));
  let deep = 5.1; while (deep > 0.6 && !back(deep).every(ok)) deep -= 0.3; const near = (p: Pt) => Math.hypot(p[0] - end[0], p[1] - end[1]), B = back(deep).sort((p, s) => near(p) - near(s)), IN = 0.24;
  const rim: Pt[] = [...list.map((g, i): [Pt, Facet, Facet] => [[g.x, g.z], list[i - 1] ?? g, g]), [end, e, e] as [Pt, Facet, Facet]].map(([[x, z], g, k]) => { const nx = g.nx + k.nx, nz = g.nz + k.nz, l = Math.hypot(nx, nz) || 1; return [x - nx / l * IN, z - nz / l * IN]; }), ring = [...rim, ...B], up = top + 0.03, flat = (v: number) => [Float32Array.from(ring.flatMap(([x, z]) => [x, y + v, z]))], c: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  rooms.push((x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; });
  const warm = trade === "food", { side, floor: ground, top: white } = tones(trade, d);
  const walls: [Pt, Pt][] = [[rim[rim.length - 1], B[0]], [B[0], B[1]], [B[1], rim[0]]];
  b.inside(() => { b.sheet(flat(0.045), ground); b.sheet(flat(up), white, 0, true); for (const [p, s] of walls) { const P = ([x, z]: Pt, v: number): V3 => [x, y + v, z], into = (c[0] - p[0]) * -(s[1] - p[1]) + (c[1] - p[1]) * (s[0] - p[0]) > 0; if (into) b.quad(P(p, 0.045), P(s, 0.045), P(s, up), P(p, up), side); else b.quad(P(s, 0.045), P(p, 0.045), P(p, up), P(s, up), side); } });
  const [hue, power] = warm ? [0xffc58c, 0.31] : trade === "clothes" ? [0xffe6c8, 0.38] : [0xf3f6ff, 0.42]; b.glows.sheet([Float32Array.from(ring.flatMap(([x, z]) => [c[0] + (x - c[0]) * 0.7, y + up - 0.05, c[1] + (z - c[1]) * 0.7]))], look(hue, EMISSIVE, 0.5, power), 0, true);
  const shelf = ({ goods: ["in.wall", "in.wall2", "in.fridge"], food: ["in.liquor", "in.strips"], clothes: ["in.rack", "in.rack2", "in.rack3"], books: ["in.books", "in.covers"], office: ["in.notices"], salon: ["in.covers"] } as Record<Trade, string[]>)[trade];
  for (const [p, s] of walls) { const L = Math.hypot(s[0] - p[0], s[1] - p[1]), tx = (s[0] - p[0]) / L, tz = (s[1] - p[1]) / L; let nx = -tz, nz = tx; if ((c[0] - p[0]) * nx + (c[1] - p[1]) * nz < 0) { nx = -nx; nz = -nz; } const m = Math.floor((L - 0.7) / 1.3), off = trade === "clothes" ? 0.32 : 0.03, from = (L - m * 1.3) / 2; for (let i = 0; i < m; i++) { const t = from + (i + 0.5) * 1.3; b.put(d.pick(shelf), p[0] + tx * t + nx * off, y + 0.045, p[1] + tz * t + nz * off, Math.atan2(nx, nz)); } }
  if (deep > 3 && !warm && trade !== "office") b.put(trade === "clothes" ? "in.rack" : trade === "books" ? "in.covers" : "in.gondola", c[0], y + 0.045, c[1], Math.atan2(mx, mz));
  for (const g of list) { if (g === way0) continue; const w = 0.75, x = g.x + g.tx * g.w / 2 - g.nx * w, z = g.z + g.tz * g.w / 2 - g.nz * w, turn = Math.atan2(g.nx, g.nz); if (trade === "clothes") b.put("in.mannequin", x, y + 0.045, z, turn + d.range(-0.4, 0.4), { tint: d.pick([0x2e3a4d, 0xb9a88a, 0x7a2f2a, 0xe6e1d6, 0x46504a, 0x1e1e20]) }); else if (warm && list.indexOf(g) % 2 === 0) b.put("in.stool", x, y + 0.045, z, turn); else if (trade === "books" || trade === "salon") b.put("in.covers", x, y + 0.045, z, turn); }
  for (const g of list) b.put(warm ? "in.pendant" : "in.spots", (c[0] + g.x + g.tx * g.w / 2) / 2, y + up, (c[1] + g.z + g.tz * g.w / 2) / 2, 0, warm ? { tint: 0x2a2a2c } : {});
  return true;
}

const CLOTHS = [0xc8302a, 0xe8b020, 0xf2efe8, 0x1f4f97, 0x2f8050, 0xe8752a, 0xd84a7a, 0x26282c], SAYS: Record<Trade, string[]> = { goods: ["大売出し", "激安", "本日特売", "SALE", "新発売"], food: ["営業中", "生ビール", "ランチ", "名物", "うまい", "定食"], clothes: ["SALE", "半額", "新作入荷", "古着買取"], office: ["入居者募集", "無料相談", "初診受付中"], books: ["古本買取", "新刊", "まんが"], salon: ["カット", "初回半額", "予約不要"] };
/** What stands before a shop from u0 to u1, clear of its door. */
export function goods(b: Builder, city: City, f: Facet, u0: number, u1: number, door: Pt, trade: Trade, busy: number, d: Dice, put: Put, paved: (u: number, w: number) => number) {
  const at = (u: number, w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w], room = (u: number, half: number, w: number) => { if (u - half < u0 || u + half > u1 || (u + half > door[0] - 0.1 && u - half < door[1] + 0.1)) return false; for (const a of [-half, 0, half]) for (const e of [w, w + 0.9]) { const p = at(u + a, e), k = city.kindAt(...p); if (city.buildingAt(...p) || (e === w && (k === ROAD || k === ISLAND))) return false; } return Math.abs(paved(u - half, w) - paved(u + half, w)) < 0.12; }, taken: Pt[] = [];
  const set = (half: number, w: number, make: (u: number, y: number) => void) => { for (let k = 0; k < 5; k++) { const u = d.range(u0 + half, Math.max(u0 + half + 0.01, u1 - half)); if (!room(u, half, w) || taken.some(t => t[0] < u + half && t[1] > u - half)) continue; taken.push([u - half - 0.1, u + half + 0.1]); make(u, paved(u, w)); return; } };
  /* Nothing stands where a wheel would take it along. */ const reaches = (u: number, w: number) => [-0.6, 0, 0.6].every(e => { const k = city.kindAt(...at(u + e, w)); return k !== ROAD && k !== ISLAND; });
  const much = 0.35 + busy * 0.65, /* Nobody measures how straight it stands. */ lie = (piece: string, u: number, y: number, w: number, askew: number, more: Parameters<Builder["put"]>[5] = {}) => { const [x, z] = at(u, w + d.range(0, 0.1)); b.put(piece, x, y, z, Math.atan2(f.nx, f.nz) + d.range(-askew, askew), more); };
  if (trade === "clothes") for (let i = 0; i < 2; i++) if (d.chance(0.55 * much)) set(0.68, 0.55, (u, y) => lie(d.pick(["in.rack", "in.rack2", "in.rack3"]), u, y, 0.52, 0.12));
  if (trade === "goods") { for (let i = 0; i < 3; i++) if (d.chance(0.6 * much)) { const cage = d.chance(0.35); set(0.64, 0.36, (u, y) => { if (reaches(u, 0.95)) lie(d.pick(cage ? ["in.wagon", "in.wagon2"] : ["in.stand", "in.stand2", "in.stand3"]), u, y, cage ? 0.36 : 0.05, cage ? 0.09 : 0.03); }); } for (let i = 0; i < 2; i++) if (d.chance(0.45)) { const what = d.pick(["prop.cartons", "prop.crates", "prop.trolley", "foot.umbrellas"]); set(0.35, 0.3, (u, y) => lie(what, u, y, what === "prop.trolley" ? 0.03 : 0.3, 0.16, { tint: d.pick([0xc9a022, 0xa52a20, 0x2f5fa0, 0xd8d8d4]) })); } }
  if (trade === "books" && d.chance(0.6)) set(0.64, 0.35, (u, y) => lie("in.covers", u, y, 0.35, 0.05)); if (trade === "food" && d.chance(0.35)) set(0.35, 0.3, (u, y) => { const what = d.pick(["prop.crates", "foot.umbrellas", "prop.ash", "prop.pails"]); lie(what, u, y, what === "prop.crates" ? 0.3 : 0.05, 0.12, { tint: d.pick([0xc9a022, 0xa52a20, 0x2f5fa0]) }); });
  if (trade === "food" && d.chance(0.5 * much)) set(0.56, 0.24, (u, y) => put("shop.case", u, y, 0.24));
  if (d.chance(0.42 * much)) { const cloth = d.pick(CLOTHS), say = d.pick(SAYS[trade]), ink = look(bright(cloth) ? d.pick([0xc8241c, 0x22242a]) : 0xf6f3ea, layer.plaster, 0.9), m = 1 + d.int(3), font = fontFor(say, d), old = faded(cloth, dose("flag", f.nz, new Dice(f.x, f.z, Math.round(u0 * 10), 337))); for (let i = 0; i < m; i++) set(0.36, 0.5, (u, y) => {
    put("prop.nobori", u - 0.3, y, 0.5, { tint: old }); for (const s of [1, -1]) { const [x, z] = at(u + 0.01, 0.5 + s * 0.036); write(b, { o: [x, 0, z], tx: f.tx * s, tz: f.tz * s, nx: f.nx * s, nz: f.nz * s }, say, 0, y + 1.62, 0.46, 1.55, { font, look: ink, vertical: true, raise: 0.002 }); } }); }
}
