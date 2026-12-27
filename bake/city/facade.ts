// What makes the front of a larger building more than a wall with windows: cladding in panels, a base of stone with tall openings,
// fins and ledges over the glass, floors of louvres, its name, and an advertisement on its roof. All of it follows from the
// building's use and size, from what the map tells of it, and from the dice.
import { EMISSIVE, GLASS, layer } from "../layers.ts";
import { Builder, look, seated, type Look, type V3 } from "./build.ts";
import type { Behind } from "./behind.ts";
import { Dice, type Building, type City, type Sign } from "./data.ts";
import type { Facet, Volume } from "./mass.ts";
import { poster } from "./signs.ts";
import { write, type Plane } from "./text.ts";

// ---- what the map tells

export type Fact = { x: number; z: number; name?: string; colour?: string; material?: string; levels?: number };
const books = new WeakMap<City, Map<number, Fact>>();
/** What people noted down about a building: its name, colour, material, storeys. */
export function told(city: City, q: Building): Fact | undefined {
  let m = books.get(city); if (!m) { books.set(city, m = new Map()); for (const f of city.read("facts.json") as { buildings: Fact[] }[]) for (const o of f.buildings) { const id = city.buildingAt(o.x, o.z), had = id ? m.get(id) : undefined; if (id && (!had || Object.keys(o).length > Object.keys(had).length)) m.set(id, o); } }
  return m.get(q.id);
}
const NAMED: Record<string, number> = { white: 0xeeece6, black: 0x26272a, grey: 0x8d8f90, gray: 0x8d8f90, silver: 0xb9bdc0, brown: 0x7b5844, beige: 0xd8c9ab, red: 0x9c3b2f, orange: 0xc77743, yellow: 0xd9bd66, green: 0x5f7f64, blue: 0x55708f, tan: 0xc0a582, maroon: 0x6a2f2b, lightgrey: 0xc6c8c8, darkgrey: 0x5b5e61 };
export const hexOf = (c?: string) => c === undefined ? undefined : NAMED[c.toLowerCase()] ?? (/^#?[0-9a-f]{6}$/i.test(c) ? parseInt(c.replace("#", ""), 16) : /^#[0-9a-f]{3}$/i.test(c) ? parseInt([...c.slice(1)].map(h => h + h).join(""), 16) : undefined);

// ---- cladding

/** Panels of a wall as the material reads them, from one pair of numbers that is the same all over the wall: their width and height,
 *  and where one of them begins. The joints are drawn by the pixel. */
export type Panels = { w: number; h: number };
const code = (size: number, phase: number) => { const s = Math.max(4, Math.min(1023, Math.round(size * 160))), p = Math.floor(((phase % 1) + 1) % 1 * 64); return ((s << 6 | p) - 32768) / 32767 * 4; };
export function panelled(b: Builder, f: Facet, p: Panels, u: number, y: number): [number, number] {
  const w = Math.round(p.w * 160) / 160, h = Math.round(p.h * 160) / 160; return [code(w, ((f.x - b.ox + f.tx * u) * f.tx + (f.z - b.oz + f.tz * u) * f.tz) / w), code(h, y / h)];
}
/** A size near `about` of which a whole number fills `length`. */
export const share = (length: number, about: number) => length / Math.max(1, Math.round(length / about));

// ---- parts of a front

export type Fins = { every: number; d: number; w: number; look: Look };
/** Blades that run up over the glass, from the base to the roof. */
export function fins(b: Builder, f: Facet, o: Fins, from: number, to: number, y0: number, y1: number, /** How high it may go there, or 0. */ clear: (u: number, y0: number, y1: number) => number) {
  const n = Math.max(1, Math.round((to - from) / o.every));
  for (let i = 0; i <= n; i++) { const u = from + (to - from) * i / n; const top = clear(u, y0, y1); if (top - y0 > 2) b.slab([f.x, 0, f.z], f.tx, f.tz, u - o.w / 2, u + o.w / 2, y0, top, 0, o.d, o.look, { bevel: 0.006, skip: "bd" }); }
}
/** The same on a wide front as someone would draw it: on a part of it only, beside shades that lie flat; from floor to floor out of step; or held by a shelf every few floors. `levels`: the floors. */
export function finned(b: Builder, f: Facet, o: Fins, from: number, to: number, y0: number, y1: number, levels: number[], clear: (u: number, y0: number, y1: number) => number, d: Dice) {
  const W = to - from, how = W < 8 || f.curved ? "whole" : d.weigh([[3, "part"], [2, "step"], [2, "shelf"], [0.6, "whole"]] as const), O: V3 = [f.x, 0, f.z], ys = levels.filter(y => y > y0 + 1 && y < y1 - 1.5);
  if (how === "whole" || ys.length < 3) { fins(b, f, o, from, to, y0, y1, clear); return; }
  const shelf = (a: number, c: number, y: number, out: number, t: number) => { const n = Math.max(1, Math.round((c - a) / 3)); for (let i = 0; i < n; i++) { const p = a + (c - a) * i / n, q = a + (c - a) * (i + 1) / n; if (clear(p + 0.05, y - 0.3, y + 0.3) && clear(q - 0.05, y - 0.3, y + 0.3)) b.slab(O, f.tx, f.tz, p + 0.006, q - 0.006, y - t, y + t, 0, out, o.look, { bevel: 0.006, skip: "b" }); } };
  if (how === "part") {
    const w = Math.max(o.every, Math.round(W * d.range(0.34, 0.64) / o.every) * o.every), left = d.chance(0.5), a = left ? from : to - w, c = left ? from + w : to, m = left ? c : a; fins(b, f, o, a, c, y0, y1, clear);
    // Where the two meet stands a blade that is deeper than either; the shades lie at the heads of the windows.
    const top = clear(m, y0, y1); if (top - y0 > 2) b.slab(O, f.tx, f.tz, m - 0.09, m + 0.09, y0, top, 0, o.d + 0.28, o.look, { bevel: 0.01, skip: "bd" });
    const [p, q] = left ? [m + 0.1, to] : [from, m - 0.1], D = Math.min(0.75, o.d + 0.2); for (const y of ys) { for (const k of [0.33, 0.62, 0.92]) shelf(p, q, y - 0.42, D * k + 0.04, 0.012); const n = Math.max(1, Math.round((q - p) / 1.5)); for (let i = 0; i <= n; i++) { const u = Math.min(q - 0.03, Math.max(p + 0.03, p + (q - p) * i / n)); if (clear(u, y - 0.6, y)) b.slab(O, f.tx, f.tz, u - 0.015, u + 0.015, y - 0.47, y - 0.39, 0, D, o.look, { bevel: 0, skip: "b" }); } }
  } else {
    const step = how === "step" ? 1 + d.int(2) : 2 + d.int(2), at = [y0, ...ys.filter((_, i) => i % step === step - 1), y1]; for (let k = 0; k + 1 < at.length; k++) { const half = how === "step" && k % 2 ? o.every / 2 : 0; if (at[k + 1] - at[k] > 2.1) fins(b, f, o, from + half, to - half, at[k] + (k ? 0.07 : 0), at[k + 1] - (k + 2 < at.length ? 0.07 : 0), clear); if (k) shelf(from, to, at[k], o.d + (how === "shelf" ? 0.16 : 0.03), how === "shelf" ? 0.07 : 0.035); }
  }
}
const DARK = look(0x1d1f21, layer.paint, 0.9), BLADE = [0x8d9396, 0x6d7276, 0xa8a69e, 0x54585b];
/** A floor of machines behind louvres. */
export function louvres(b: Builder, f: Facet, u0: number, u1: number, y0: number, y1: number, seed: number) {
  const P = (u: number, y: number, w: number): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w], m = look(BLADE[seed % BLADE.length], layer.metal, 0.5, 0.5), n = Math.max(2, Math.round((y1 - y0) / 0.19)), h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) { const y = y0 + i * h; b.quad(P(u0, y, -0.03), P(u1, y, -0.03), P(u1, y + h * 0.8, -0.2), P(u0, y + h * 0.8, -0.2), m); b.quad(P(u0, y - 0.012, -0.05), P(u1, y - 0.012, -0.05), P(u1, y, -0.03), P(u0, y, -0.03), { ...m, edge: 160 }); }
  const k = Math.max(1, Math.round((u1 - u0) / 2.4)); for (let i = 0; i <= k; i++) { const u = u0 + 0.03 + (u1 - u0 - 0.06) * i / k; b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.03, u + 0.03, y0, y1, -0.2, 0.0, m, { skip: "bd" }); }
}
/** A tall opening in the base: glass set deep behind blades of bronze or steel. */
export function tall(b: Builder, f: Facet, u0: number, u1: number, y0: number, y1: number, depth: number, frame: Look, seat: Behind, make: number, floors: number[]) {
  const P = (u: number, y: number, w: number): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w], n = Math.max(1, Math.round((u1 - u0) / 1.15)), g = look(0xffffff, GLASS, 0.05);
  const cuts = [y0, ...floors.filter(y => y > y0 + 0.8 && y < y1 - 0.8), y1], w = (u1 - u0) / n;
  for (let j = 0; j + 1 < cuts.length; j++) for (let i = 0; i < n; i++) { const a = u0 + w * i, y = cuts[j], h = cuts[j + 1] - y, [x, , z] = P(a + w / 2, y, 0), s = seated(seat(x, y + 0.5, z), make); b.quad(P(a, y, -depth), P(a + w, y, -depth), P(a + w, y + h, -depth), P(a, y + h, -depth), { ...g, edge: s.edge, extra: s.extra }, s.cavity, [-w / 2, -0.85, w / 2, Math.min(h, 2.55) - 0.85]); }
  for (let i = 0; i <= n; i++) { const u = Math.min(u1 - 0.035, Math.max(u0 + 0.035, u0 + (u1 - u0) * i / n)); b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.03, u + 0.03, y0, y1, -depth - 0.02, -depth + 0.2, frame, { bevel: 0.006, skip: "bdt" }); }
  for (const y of cuts) { const v = Math.min(y1 - 0.05, Math.max(y0 + 0.05, y)), h = y === y0 || y === y1 ? 0.05 : 0.16; b.slab([f.x, 0, f.z], f.tx, f.tz, u0, u1, v - h, v + h, -depth - 0.02, -depth + 0.07, frame, { bevel: 0.006, skip: "blr" }); }
}

// ---- names

const FAMILY = ["宮坂", "桐生", "三崎", "東和", "大森", "青木", "富士見", "若葉", "千歳", "丸山", "長谷部", "白石", "北川", "藤森", "高輪台", "栄", "協栄", "日向", "松葉", "明和", "相模", "平成", "新和", "菱田", "小泉", "桜井", "朝日野", "梅沢", "光陽", "永和"], ENDS = ["ビル", "ビル", "ビル", "ビルディング", "第二ビル", "会館", "本社ビル", "プラザ"];
const DULL = /(ビル|ビルディング|ビルヂング|プラザ|会館|タワー)$/, MAKES = /(銀行|生命|海上|三菱|三井|住友|東映|日産|ソニー|NTT|JR|東急|西武|小田急|カメラ|損保|新聞|放送|テレビ)/;
/** What stands on a building in letters: its own name if that is no maker's or bank's, or one that it could have. */
export function nameOf(q: Building, fact: Fact | undefined, d: Dice): string | undefined {
  const n = fact?.name?.replace(/[(（].*$/, "").trim(); if (n && DULL.test(n) && !MAKES.test(n) && n.length < 13) return n;
  void q; return d.chance(fact?.name ? 0.4 : 0.26) ? d.pick(FAMILY) + d.pick(ENDS) : undefined;
}
const planeOf = (f: Facet, u: number, w: number): Plane => ({ o: [f.x + f.tx * u + f.nx * w, 0, f.z + f.tz * u + f.nz * w], tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz });
/** The name in letters of metal between the uppermost windows and the edge of the roof, at one end of a front. */
export function nameplate(b: Builder, f: Facet, name: string, wall: Look, low: number, high: number, out: number, d: Dice) {
  const room = high - low, size = Math.min(1.25, room * 0.62, f.w / (name.length + 2)); if (size < 0.3) return; const long = size * name.length * 1.02, dim = (wall.tint[0] + wall.tint[1] + wall.tint[2]) / 3 < 128, ink = dim ? look(d.pick([0xf0efe9, 0xe3e1da, 0xd9c48f]), layer.paint, 0.4) : look(d.pick([0x2a2c30, 0x3b3126, 0x1f3556, 0x6b5a3a]), layer.metal, 0.4, 0.4);
  const u = d.weigh([[5, long / 2 + 0.9], [3, f.w - long / 2 - 0.9], [2, f.w / 2]] as const); if (u - long / 2 < 0.3 || u + long / 2 > f.w - 0.3) return; write(b, planeOf(f, u, out), name, 0, (low + high) / 2, long, size * 1.12, { font: d.pick([1, 2, 3]), look: ink, raise: 0.07 });
}

/** An advertisement over the edge of the roof, on a frame that one sees from behind and from the side. */
export function hoarding(b: Builder, city: City, walls: Facet[], top: number, d: Dice): boolean {
  /** The roof behind a wall; the wall may go on past it as a parapet. */
  const roof = (f: Facet) => city.topAt(f.x + f.tx * f.w / 2 - f.nx * 1.8, f.z + f.tz * f.w / 2 - f.nz * 1.8);
  const on = walls.filter(f => f.street > 0.5 && !f.curved && !f.outline && f.w > 5 && f.y1 > top - 6 && roof(f) > f.y1 - 2.4 && roof(f) < f.y1 + 0.4).sort((a, c) => c.w - a.w).filter((f, i, l) => !i || (i === 1 || l.length < 3) && Math.abs(f.nx * l[0].nx + f.nz * l[0].nz) < 0.7).slice(0, 2); if (!on.length) return false;
  if (city.around(on[0].x - 4, on[0].z - 4, on[0].x + 4, on[0].z + 4, on[0].w).some(t => t.signs.some(s => s.y - s.h / 2 > top - 1 && Math.hypot(s.x - on[0].x, s.z - on[0].z) < on[0].w + 6))) return false;
  const h = d.range(3.2, 5.4), pic = d.int(1 << 20), sides = on.length > 1 && on[0].w < on[1].w * 2.2 ? 2 : 1;
  for (const f of on.slice(0, sides)) { const w = Math.min(f.w - 1.6, sides > 1 ? 13 : h * d.range(1.8, 3)), end = sides > 1 && f.next === on.find(g => g !== f), u = sides > 1 ? end ? f.w - w / 2 - 0.9 : w / 2 + 0.9 : f.w / 2, s = { x: f.x + f.tx * u - f.nx * 0.9, z: f.z + f.tz * u - f.nz * 0.9, nx: f.nx, nz: f.nz, y: f.y1 + 1.1 + h / 2, w, h, style: 6, text: "", color: 0 } as unknown as Sign; poster(b, { o: [s.x, 0, s.z], tx: s.nz, tz: -s.nx, nx: s.nx, nz: s.nz }, s, new Dice(pic), { roof: true, foot: Math.min(f.y1, roof(f)) }); }
  return true;
}
export const lamp = look(0xfff1da, EMISSIVE, 0.35, 0.5);
export { DARK };
export type { Volume };
