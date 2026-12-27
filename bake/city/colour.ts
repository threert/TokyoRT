// What colours a building wears. An architect chooses them together: the wall, what lies between its windows, the frames, the
// stone at its foot, and at least one of them is far lighter or darker than the rest, for that is what is still seen from
// across a crossing. And whoever builds beside a brown house seldom builds another brown one.
import { layer } from "../layers.ts";
import { look, type Look } from "./build.ts";
import { Dice, type Building, type City } from "./data.ts";

type Family = { name: string; share: number; wall: number[]; second: number[]; frame: number[]; foot: number[]; /** Of what the wall is. */ of: ("tile" | "brick" | "paint" | "concrete" | "granite" | "render")[]; /** Metal and glass come in this as well. */ sheet?: boolean };
const FAMILIES: Family[] = [
  { name: "white", share: 21, wall: [0xebe8e0, 0xe4e2dc, 0xefece3, 0xdedbd3], second: [0x4a4e52, 0x5c5650, 0x3c4146, 0x7a6350], frame: [0x2c2e30, 0x3a3d40, 0xb4b8ba], foot: [0x4b4a4a, 0x8f8a83, 0x6b6966], of: ["tile", "tile", "paint", "render"], sheet: true },
  { name: "cream", share: 16, wall: [0xddd0b3, 0xd6c6a5, 0xe1d5bd, 0xcdbb98], second: [0x6b4a37, 0x86664c, 0x5a4e45], frame: [0x5b4a3b, 0xe3e3df, 0x4a3d33], foot: [0x6f5f52, 0x8c7b6a, 0x5c4b40], of: ["tile", "tile", "render"] },
  { name: "brick", share: 13, wall: [0x8d4b38, 0x9b5a44, 0x7c4333, 0xa3674e], second: [0xd8cfbe, 0xe0dacc, 0xc8bda9], frame: [0xe3e3df, 0xb4b8ba, 0x34302d], foot: [0xb7ada0, 0xcac3b8, 0x5a524c], of: ["brick", "tile"] },
  { name: "brown", share: 12, wall: [0x69493a, 0x5d4437, 0x7a5b47, 0x86644c], second: [0xcfc1a8, 0xbba98d, 0xdcd3c2], frame: [0xb4b8ba, 0x2c2826, 0xd9d6cf], foot: [0x4a403a, 0xa39a8e, 0xb7ada0], of: ["tile", "tile", "granite"], sheet: true },
  { name: "black", share: 9, wall: [0x3b3e42, 0x45474a, 0x33363a, 0x4b4744], second: [0xcac6bc, 0xa5775a, 0xe2e0da, 0x8f6d50], frame: [0x232527, 0xb4b8ba], foot: [0x2f3032, 0x8f8a83], of: ["paint", "tile", "granite"], sheet: true },
  { name: "grey", share: 9, wall: [0xaaaaa6, 0x999b9b, 0xbab8b2], second: [0x7c5b45, 0x3d4247, 0xb9855a, 0xe6e4de], frame: [0x2c2e30, 0x5b4a3b, 0xd9dcdd], foot: [0x6b6966, 0x4a4a4b], of: ["concrete", "concrete", "granite"], sheet: true },
  { name: "sand", share: 9, wall: [0xc79d74, 0xcba588, 0xbd9168, 0xd0ac7e], second: [0xeee8dc, 0x5b4539, 0xdfd4c0], frame: [0x4a3d33, 0xe3e3df], foot: [0x7b6e65, 0x5c4b40], of: ["tile", "render"] },
  { name: "sage", share: 5, wall: [0x8d9a88, 0x7d9197, 0x93a4a4, 0x6d8783], second: [0xe8e6de, 0x464c4a, 0xd5cbb6], frame: [0xe3e3df, 0x34373a], foot: [0x6b6966, 0xb7ada0], of: ["tile", "render"], sheet: true },
  { name: "ochre", share: 2, wall: [0xc6a67c, 0xbe9a70, 0xcfb48e], second: [0xefe9dc, 0x5d4a3a], frame: [0x4a3d33, 0xe3e3df], foot: [0x8f8a83, 0x5c4b40], of: ["render", "tile"] },
];
/** How alike two are: seen from afar white, cream and pale grey are one row of houses, and so are brick, brown and black. */
const LIKE: Record<string, number> = { "white cream": 0.45, "white grey": 0.4, "cream sand": 0.5, "cream ochre": 0.4, "brick brown": 0.65, "brown black": 0.55, "sand ochre": 0.6, "grey sage": 0.35, "brick sand": 0.3, "cream grey": 0.3 };
const alike = (a: number, c: number) => a === c ? 1 : LIKE[`${FAMILIES[a].name} ${FAMILIES[c].name}`] ?? LIKE[`${FAMILIES[c].name} ${FAMILIES[a].name}`] ?? 0;
const sum = FAMILIES.reduce((a, f) => a + f.share, 0), pick = (v: number) => { let k = v * sum; for (let i = 0; i < FAMILIES.length; i++) if ((k -= FAMILIES[i].share) < 0) return i; return 0; };
/** Every building has a turn, by chance; it chooses after those of its neighbours whose turn is earlier, and looks at what they
 *  have on. So the same comes out in whatever order they are asked, by whichever worker. */
const worn = new WeakMap<City, Map<number, number>>(), sizes = new Map<number, number>();
const turn = (q: Building) => new Dice(q.id, 207).next();
const size = (q: Building) => { let r = sizes.get(q.id); if (r === undefined) { r = 4; for (const p of q.polygons) for (let i = 0; i < p[0].length; i += 2) r = Math.max(r, Math.hypot(p[0][i] - q.x, p[0][i + 1] - q.z)); sizes.set(q.id, r); } return r; };
function family(q: Building, city: City): number {
  let known = worn.get(city); if (!known) worn.set(city, known = new Map()); const have = known.get(q.id); if (have !== undefined) return have;
  const d = new Dice(q.id, 201), wishes = [0, 1, 2, 3, 4].map(() => pick(d.next())), R = 60, mine = turn(q), near: [number, number][] = [];
  for (const t of city.around(q.x - R, q.z - R, q.x + R, q.z + R)) for (const o of t.buildings) {
    if (o === q || o.id === q.id || o.height < 7.5) continue; const far = Math.hypot(o.x - q.x, o.z - q.z); if (far > R) continue;
    const gap = Math.max(0, far - (size(q) + size(o)) * 0.8); if (gap > 26 || turn(o) >= mine) continue; near.push([family(o, city), Math.min(1.4, o.height / 16) / (1 + gap / 7)]);
  }
  let best = wishes[0], least = Infinity; wishes.forEach((w, i) => { const cost = near.reduce((a, [n, k]) => a + alike(w, n) * k, 0) + i * 0.08; if (cost < least) { least = cost; best = w; } });
  known.set(q.id, best); return best;
}
export type Colours = { name: string; wall: Look; second: Look; frame: number; foot: Look };
/** What a wall is of as far as a hand reaches: stone, polished or burnt rough, but as often tiles, cast concrete, sheets of metal, plaster or brick. */
export function socle(d: Dice, tint: [number, number, number], tile: number): Look {
  const dim = tint[0] * 0.3 + tint[1] * 0.6 + tint[2] * 0.1 < 110, [l, r, k] = d.weigh([[dim ? 2.2 : 1, [layer.granite, 0.24, 0.82]], [1.6, [layer.granite, 0.62, 1]], [1.9, [tile, 0.6, 1]], [1.3, [layer.tileBorder, 0.7, 1]], [dim ? 0.2 : 1.3, [layer.concrete, 0.88, 1.08]], [1.5, [layer.paint, 0.42, 0.95]], [dim ? 0.3 : 1.2, [layer.lithin, 0.92, 1.05]], [0.8, [layer.brick, 0.85, 1]]] as const);
  return { ...look(0, l, r), tint: tint.map(v => Math.min(240, v * k)) as [number, number, number] };
}
export function attire(q: Building, city: City, kind: string, tile: number): Colours {
  const d = new Dice(q.id, 203), sheeted = kind === "glass" || kind === "tower"; let f = FAMILIES[family(q, city)]; if (sheeted && !f.sheet) f = FAMILIES[d.pick([0, 3, 4, 5])];
  // Glass is dark by day. Rows of it need something pale between them or round them, or the whole front is one dark sheet.
  const rows = sheeted || kind === "ribbon", dim = f.name === "black" || f.name === "brown"; if (rows && f.name === "black" && d.chance(0.45)) f = FAMILIES[0];
  // Paint and tiles on a wall are duller than on a sample card.
  const shade = (hex: number): [number, number, number] => { const k = d.range(0.92, 1.07), w = d.range(-4, 4); const c = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], g = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; return c.map((v, i) => Math.min(246, Math.max(18, (g + (v - g) * 0.8) * k + w * (1 - i)))) as [number, number, number]; };
  const of = sheeted ? "paint" : d.pick(f.of), stuff: Record<string, [number, number]> = { tile: [tile, 0.85], brick: [layer.brick, 0.9], paint: [layer.paint, 0.6], concrete: [layer.concrete, 0.9], granite: [layer.granite, 0.6], render: [layer.lithin, 0.9] }, [l, r] = stuff[of];
  const wall = { ...look(0, l, r), tint: shade(d.pick(f.wall)) }, sl = of === "tile" || of === "brick" ? d.pick([tile, layer.granite, layer.paint]) : d.pick([layer.paint, layer.granite, layer.concrete]);
  return { name: f.name, wall, second: { ...look(0, sl, sl === layer.paint ? 0.5 : 0.8), tint: shade(d.pick(f.second)) }, frame: rows && dim ? d.pick([0xc4c8ca, 0xdcdedd, 0xb09a7c]) : d.pick(f.frame), foot: socle(new Dice(q.id, 287), shade(d.pick(f.foot)), tile) };
}
