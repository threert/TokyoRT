// A building: its body, cut and stepped as the street has them; walls opened for windows; piers, bands and mouldings that
// run round its corners in one piece; parts of the kit hung on it; a roof with what stands on roofs. What it looks like
// follows from its use, height and the dice. No wall meets another in a bare edge, and nothing ends where a corner is.
import { wallSurvey } from "../../src/elevations.ts";
import { DISPLAY_GLASS, DINING_GLASS, dumplingShop, storefrontGlass } from "../../src/glazing.ts";
import { elevation } from "./elevation.ts";
import { cornerPassage, doorReservations, occludedApproach, protectShopReturn } from "./doorway.ts";
import earcut from "earcut";
import { feet, mark, marks, porch, splash, type FootKind, type Marks } from "./foot.ts";
import { rail } from "@threert/sculpt";
import { kit } from "../kit/index.ts";
import { EMISSIVE, FACADE, layer } from "../layers.ts";
import { encode } from "../wall-code.ts";
import { Builder, glassOf, look, raise, type Look, type V3 } from "./build.ts";
import { behind, type Behind } from "./behind.ts";
import { rearAisle, room, shopAccess, shopPlan, tradeOf, trading, type Rooms } from "./interior.ts";
import { finned, fins, hexOf, hoarding, louvres, nameOf, nameplate, panelled, share, tall as opening, told, type Fact, type Fins, type Panels } from "./facade.ts";
import { board, colours, fontFor, formFor, tenants } from "./signs.ts";
import { lobbyFront, shopFittings, splitCovers } from "./frontage.ts";
import { arcade, type Stair } from "./arcade.ts";
import { shutterFittings } from "./shutter.ts";
import { fitPortal,storeFinish } from "./portal.ts";
import { smallKitchen } from "./eatery.ts";
import { doorFinish, shopDoor } from "./shop-door.ts";
import { noren } from "./noren.ts";
import { graniteBase, shopSteps, type Notch } from "./stoop.ts";
import { boardOf } from "./stands.ts";
import { windowNotice } from "./notices.ts";
import { doorDecals } from "./paper.ts";
import { cafeKind } from "./cafe-plan.ts";
import { cuisine } from "./samples.ts";
import { tenantTrade } from "./tenants.ts";
import { broadShop, signedReturns, tenantSign } from "./shop-signs.ts";
import { Dice, LOT, ROAD, type Building, type City } from "./data.ts";
import { BAGS, floor } from "./street.ts";
import { lay, pitched } from "./roof.ts";
import { BARE, ROUND, bent, casing, corner as angle, crown, finish, guard, hopper, ridges, sash, type Finish } from "./edges.ts";
import { clad, cladding, rings, seams, type Cladding, type Rect } from "./clad.ts";
import { cowl, deck as platform, hutch, pipes, rungs, scaffold, steelOf } from "./steel.ts";
import { write } from "./text.ts";
import { adorn, dressed, fill, hungOn, surround, trade as commerce, type Dress, type Front, type Pane } from "./dress.ts";
import { boxes, coreOf, gallery, loggia, portal, scheme, skinned, STAIR, stairwell, strong, type Scheme, type Skin } from "./front.ts";
import { attire } from "./colour.ts";
import { lobby, wayside } from "./low.ts";
import { showFloors } from "./show-floors.ts";
import { fullStore } from "../../src/survey/shopfronts.ts";
import { footwear } from "./shoes.ts";
import { cargo,receiving } from "./receiving.ts";
import { adWindow } from "./window-ad.ts";
import type { ShopWindow } from "./merchandise.ts";
import { corner, goods } from "./shopfront.ts";
import { pictured } from "../kit/interior.ts";
import { CALM, POSTERS } from "../layers.ts";
import { areaOf, inside, outlook, runs, simplify, volumes, within, type Facet, type Pt, type Shape, type Volume } from "./mass.ts";
/** What hangs out over the pavement is clad in sheet metal, not laid in brick or tiles. */
const sheet = (m: Look): Look => m.layer === layer.brick || m.layer === layer.tileBorder ? { ...m, layer: layer.paint, rough: 128 } : m;

type Opening = { u0: number; u1: number; y0: number; y1: number; depth: number; /** What closes it is made by whoever opened it. */ own?: boolean; /** What closes it at the back, if no part does. */ back?: Look };
type Kind = "house" | "flats" | "zakkyo" | "office" | "ribbon" | "glass" | "tower" | "hotel" | "hall";
const tinge = (c: number, d: Dice) => [16, 8, 0].reduce((s, k) => s | Math.min(255, Math.max(0, (c >> k & 255) + d.int(9) - 4)) << k, 0);
type Style = {
  kind: Kind; wall: Look; foot: Look; trim: Look; accent: Look; frame: number; pipe: number; reveal: number;
  levels: number[]; bay: number; window: string; balcony: "solid" | "bars" | "panel"; flat: number; shop: boolean; lamps: boolean;
  /** How the front is put together: windows in a wall, piers and beams, or bands from corner to corner. */
  order: "wall" | "grid" | "bands"; pier: { w: number; d: number; r: number }; band: { d: number; r: number; h: number };
  cornice: number; edge: number; joints: boolean; canopy: number; shape: Shape;
  /** How the wall is clad, and its base; storeys of that base; blades and ledges before the glass; floors of machines. */
  panels?: Panels; slabs?: Panels; podium: number; fins?: Fins; ledge: number; plant: number[]; fact?: Fact;
  /** How it closes its walls at the top, at corners and round glass; how high the windows of a wall go. */ finish: Finish; heads: Map<Facet, number>; /** Its plates, where the finish of the top begins, and what is laid when that is known. */ plates: Cladding; tops: Map<Facet, number>; later: (() => void)[];
  /** Who sits behind its windows. */ behind: Behind; /** How its front is put together. */ plan: Scheme; skin?: Skin; /** What it wears, and how much trade there is round it. */ dress: Dress; busy: number; /** A deck of machines stands over its front, or a scaffold round it. */ decked?: boolean; repair?: boolean;
};

const WALLS: Record<string, number[]> = {
  tile: [0xe6e3dc, 0xd9d6cf, 0xc6c4c0, 0x9c9d9e, 0xe9e7e1, 0x55565a, 0xb9a68c, 0xcfc4b0, 0x8f7561, 0x7c5a48, 0x8a4a38, 0x6a5246, 0xa8a59c, 0xdcd0ba, 0xb9bcbc, 0x8a8c8c],
  paint: [0xe8e6df, 0xdcd8cc, 0xcac6ba, 0xb4b4b0, 0x8e9092, 0xd8c8ac, 0xcdb9a6, 0xa9b2b4, 0xc4a68e, 0xefede8, 0x6c7074],
  siding: [0xe6e3da, 0xd3c9b6, 0xb0a48f, 0x8d8f90, 0x5b5148, 0x7e6a58, 0xa7b0b2, 0xc9b79a, 0x3f4448, 0xdbd8d0],
  panel: [0xe9eae8, 0xd3d6d7, 0xb9bcbd, 0x93979a, 0xdfdcd4, 0x3a3d40, 0xc9c4b8, 0xe2dccd, 0x5f6467],
  stone: [0x8f8a83, 0x6b6966, 0xb7ada0, 0x4a4a4b, 0xa39a8e, 0x7b6e65, 0xbab4aa, 0xcac3b8],
};
const TOWERS = { metal: [0xa9b0b4, 0xc6cacb, 0x8b949a, 0x767f86, 0xd6d8d6], stone: [0xcfc9bd, 0xddd9d0, 0xb9b4aa, 0xc9bfae, 0xa8a59f], glass: [0x3d4952, 0x55636d, 0x2f3a42, 0x6d7d87, 0x4a5660] };
const FRAMES = [0xb4b8ba, 0xb4b8ba, 0x5b4a3b, 0x2c2e30, 0xe3e3df, 0x7d7469];
const PIPES = [0xd8d4c8, 0xb9b4a8, 0x8f8b82, 0x4d463f, 0xe4e2dc];
const ZINC = look(0xa2a8aa, layer.metal, 0.5, 0.6), PIPE = look(0xb9bdbb, layer.metal, 0.45, 0.5);
const TRIM = look(0xb3aea4, layer.concrete, 0.9), COPING = look(0xa9adaf, layer.metal, 0.5, 0.6), DARK = look(0x2a2a2b, layer.paint, 0.9);
const ROOFS = [look(0x9a9c98, layer.sheet, 0.9), look(0x868b80, layer.sheet, 0.95), look(0xa8a49a, layer.concreteWorn, 0.95), look(0x74797b, layer.sheet, 0.95), look(0x6f7f74, layer.sheet, 0.95), look(0x8f8c86, layer.concrete, 0.95), look(0xb5b3ac, layer.sheet, 0.95)];
const TILES = [look(0x4a4d52, layer.roofTile, 0.6), look(0x3c3a3a, layer.roofTile, 0.6), look(0x6b4b3b, layer.roofTile, 0.7), look(0x55606a, layer.roofTile, 0.6), look(0x7a3f30, layer.roofTile, 0.7), look(0x4b4d50, layer.sheet, 0.8), look(0x5d5149, layer.sheet, 0.8), look(0x3e464d, layer.sheet, 0.8), look(0x6a4a42, layer.sheet, 0.8)];
/** What a flat roof is covered with, the same from near and from afar. */
const deck = (q: Building): Look => ROOFS[new Dice(q.id, 5).int(ROOFS.length)];
/** What a sloping one is: tiles on a house, metal on a hall. */
const cover = (q: Building): Look => sloping(q) > 2500 ? look(0xb4b8b6, layer.metal, 0.5) : TILES[new Dice(q.id, 6).int(TILES.length)];
/** Square metres of roof that are not level. */
function sloping(q: Building): number {
  let sum = 0;
  for (const { roof, rings: [r] } of q.surfaces) if (roof) { let x = 0, y = 0, z = 0; for (let i = 0; i < r.length; i += 3) { const j = (i + 3) % r.length; x += (r[i + 1] - r[j + 1]) * (r[i + 2] + r[j + 2]); y += (r[i + 2] - r[j + 2]) * (r[i] + r[j]); z += (r[i] - r[j]) * (r[i + 1] + r[j + 1]); } const a = Math.hypot(x, y, z); if (Math.abs(y) < a * 0.985) sum += a / 2; }
  return sum;
}


/** What was built, for whoever wants to count. */
export const PLANS: { id: number; x: number; z: number; h: number; kind: string; order: string; was: string; plan: string; suit: string; wall: readonly number[]; front?: Facet; stair: boolean; roof: string }[] = [];
export function building(b: Builder, city: City, q: Building) {
  const begin = b.placed.length;
  const dice = new Dice(q.id, 11), view = outlook(q, city), style = choose(q, city, view, dice, told(city, q), commerce(city, q)), all = q.height < 1.8 ? [] : volumes(q, city, style.shape, new Dice(q.id, 23));
  if (!all.length || !all[0].facets.length) { roofs(b, city, q, deck(q), dice, undefined, []); return; }
  const walls = all.filter(v => v.role === "body" || v.role === "top").flatMap(v => v.facets), main = walls.filter(f => f.street > 0.5).sort((a, c) => c.street * c.w - a.street * a.w)[0];
  const measured = new Map<Facet, NonNullable<ReturnType<typeof wallSurvey>>>();
  for (const f of walls) {
    const e = wallSurvey(f);
    if (e) measured.set(f, e);
  }
  // A roof over the shops would go through a board that hangs there.
  if (style.canopy) { const y = style.levels[1]; for (const f of walls) if (f.street > 0.5 && city.around(f.x - 2, f.z - 2, f.x + 2, f.z + 2, f.w).some(t => t.signs.some(g => { const dx = g.x - f.x, dz = g.z - f.z, u = dx * f.tx + dz * f.tz, o = dx * f.nx + dz * f.nz; return u > -1.2 && u < f.w + 1.2 && Math.abs(o) < 1.2 && g.y - g.h / 2 < y + 0.3 && g.y + g.h / 2 > y - 0.25; }))) { style.canopy = 0; break; } }
  // One in some sixty is in repair, and stands in a scaffold.
  const mend = new Dice(q.id, 185), hurt = !measured.size && (style.kind === "zakkyo" || style.kind === "office" || style.kind === "ribbon" || style.kind === "flats") && q.height > 9 && q.height < 48 && !!main && !main.outline && mend.chance(1 / 60) && !walls.some(f => hungOn(city, f).length);
  if (hurt) { style.repair = true; style.plan = { ...style.plan, kind: "none", boxes: 0, stair: undefined }; style.canopy = 0; }
  const was = style.plan.kind; if (style.plan.kind === "gallery" && walls.some(f => f.street > 0.4 && hungOn(city, f).some(g => g[3] > style.levels[style.plan.from]))) style.plan = { ...style.plan, kind: style.kind === "zakkyo" || style.kind === "office" ? "loggia" : "none", rail: style.plan.rail === "rods" ? "bars" : style.plan.rail, d: 1.2 };
  const count = (roof: string) => { if (process.env.PLANS) PLANS.push({ id: q.id, x: q.x, z: q.z, h: q.height, kind: style.kind, order: style.order, was, plan: style.plan.kind, suit: style.dress.suit, wall: style.wall.tint, front: main, stair: style.plan.stair !== undefined, roof: style.repair ? "repair" : style.decked ? "deck" : roof }); };
  let above = "";
  // On the longest face that has room, if none looks on a street.
  const front = main ?? [...walls].sort((a, c) => Math.min(c.gap, 6) * c.w - Math.min(a.gap, 6) * a.w)[0], rooms: Rooms = [], spots = marks();
  const approaches = measured.size>1 ? doorReservations(measured.values()) : undefined;
  for (const v of all) {
    const s = v.role === "core" || v.role === "house" ? { ...style, wall: v.role === "core" ? style.accent : style.wall, foot: v.role === "core" ? style.accent : style.wall } : style;
    for (const f of v.facets) {
      const e = measured.get(f);
      if (e) elevation(b, city, q, f, e, rooms, approaches?.(e));
      else face(b, city, q, flank(q, s, v, f, front), v, f, f === front || (f.street > 0.5 && (f.w > 1.7 || !!f.curved)), f === front, dice, rooms, spots);
    }
    if (!v.facets.some(f => measured.has(f))) mouldings(b, s, v, q);
  }
  const kind: FootKind = style.kind === "house" || style.kind === "hall" || style.kind === "glass" ? style.kind : style.kind === "flats" || style.kind === "hotel" ? "flats" : style.kind === "zakkyo" ? "zakkyo" : style.kind === "tower" ? "glass" : "office";
  const proud = new Map<Volume, number>(); for (const v of all) if (!v.facets.some(f => measured.has(f)) && (v.role === "body" || v.role === "core" || v.role === "top")) proud.set(v, feet(b, city, q, { kind, wall: style.wall, foot: v.role === "core" ? style.accent : style.foot, trim: style.trim, frame: style.frame, pipe: style.pipe, shop: style.shop }, v, spots));
  // Corners: something along them, something at their foot.
  if (style.kind !== "house") for (const v of all) if (v.role === "body" || v.role === "top" || v.role === "core") for (const f of v.facets) {
    const g = f.next; if (!g || measured.has(f) || measured.has(g) || g === f || f.curved || g.curved || f.a1 < 0.35 || f.r1 > 0.6 || Math.max(f.street, g.street) < 0.2 && Math.max(f.gap, g.gap) < 2) continue; if (f.covered.some(c => c[1] > f.w - 0.3) || g.covered.some(c => c[0] < 0.3)) continue;
    const P = post(f, f.w), Q = post(g, 0), y0 = Math.max(P[0], Q[0]), y1 = Math.min(P[1], Q[1]); if (y1 - y0 < 0.6) continue; const body = Math.abs(y0 - q.base) < 1.2, e = f.nx + g.nx, w = f.nz + g.nz, l = Math.hypot(e, w) || 1; angle(b, style.finish, f, g, y0 + (body ? 0.7 : 0.02), y1 + (v.ring ? style.edge * 0.98 : 0), style.window === "win.curtain" || style.window === "win.fin" ? 0.13 : 0.24, v.role === "core" ? style.accent : style.wall, v.role === "core" ? style.accent : style.foot, body ? style.levels[Math.max(1, style.podium)] : y0);
    if (!BARE && style.order === "bands" && v.role !== "core" && [f, g].every(h => h.street > 0.4 || h.gap > 5)) for (let k = Math.max(1, style.podium); k < style.levels.length - 1; k++) { const y = style.levels[k]; if (y > y0 + 0.5 && y < y1 - 0.8) bent(b, f, g, style.band.d + 0.09, y - HEAD + 0.02, y + SILL - 0.02, style.band.d + 0.016, style.finish.metal, 0.004); }
    if (!body || Math.max(f.street, g.street) < 0.4) continue; const y = floor(city, g.x + e / l * 0.45, g.z + w / l * 0.45), d = new Dice(q.id, Math.round(g.x * 4), Math.round(g.z * 4), 193), done = Math.abs(y - y0) < 1.6 && !BARE; b.corners.push({ at: [g.x + e / l * 0.1, y, g.z + w / l * 0.1], done });
    if (done) guard(b, style.finish, f, g, y, d, { foot: proud.get(v) ?? 0, cars: [1.2, 2.2, 3.2].some(o => city.kindAt(g.x + e / l * o, g.z + w / l * o) === ROAD), clear: (h, u, half, a, c) => u - half > 0.03 && u + half < h.w - 0.03 && !spots.holes.get(h)?.some(p => p[0] < u + half + 0.03 && p[1] > u - half - 0.03 && p[2] < c && p[3] > a) });
  }
  roofs(b, city, q, deck(q), dice, style, all); for (const lay of style.later) lay();
  if (style.repair) { const sheet = mend.pick([0xe9ebea, 0xe9ebea, 0xb9c3c9, 0x7f97ad, 0x6d7a70]), open = mend.chance(0.35); for (const v of all) if (v.role === "body") for (const f of v.facets) if (!f.curved && !f.outline && f.w > 2.2 && (f.street > 0.3 || f.gap > 2)) { const from = f.a0 > 0.3 ? 0 : 0.05, to = f.w + (f.a1 > 0.3 ? 1.22 : -0.05); let y = Infinity; for (let u = from; u <= to; u += 1) y = Math.min(y, floor(city, f.x + f.tx * u + f.nx * 0.8, f.z + f.tz * u + f.nz * 0.8)); scaffold(b, { x: f.x + f.tx * from, z: f.z + f.tz * from, tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, to - from, Math.max(y, f.y0 - 1.5) + 0.01, f.y1 + Math.min(1, style.edge), mend, { sheet, open, banner: f === main }); } }
  if (!measured.size && main && style.kind !== "house" && style.kind !== "hall" && q.height > 11) {
    const d = new Dice(q.id, 91), n = style.levels.length - 1, top = main.y1, high = top + style.edge - (style.cornice ? 0.35 : 0.06) - (style.dress.frieze && style.dress.suit === "classic" ? 0.36 : 0), low = Math.abs(top - q.base - q.height) < 0.4 ? top - (style.order === "bands" ? HEAD : style.kind === "glass" || style.kind === "tower" ? -0.1 : 0.4) : top - 0.2, name = nameOf(q, style.fact, d), hung = city.around(main.x - 2, main.z - 2, main.x + 2, main.z + 2, main.w).some(t => t.signs.some(g => { const dx = g.x - main.x, dz = g.z - main.z, u = dx * main.tx + dz * main.tz; return u > -1 && u < main.w + 1 && Math.abs(dx * main.nx + dz * main.nz) < 1.2 && g.y + g.h / 2 > low; }));
    const said = name && city.around(main.x - 30, main.z - 30, main.x + 30, main.z + 30, 10).some(t => t.signs.some(g => g.text && (g.text.includes(name.slice(0, 4)) || name.includes(g.text)) && Math.hypot(g.x - main.x, g.z - main.z) < 45));
    if (name && !said && !hung && !main.outline && n > 2) nameplate(b, main, name, style.wall, low, high, (style.order === "bands" ? 0.01 : 0) + (style.fins ? style.fins.d + 0.02 : style.finish.crown === "blades" ? 0.11 + style.finish.out * 0.8 : 0.065), d);
    if (style.kind !== "flats" && style.kind !== "tower" && q.height > 14 && q.height < 52 && !hung && !style.decked && !style.repair && d.chance(0.22 + style.busy * 0.5) && hoarding(b, city, walls, q.base + q.height, d)) above = "board";
  }
  b.trace?.tag(b.placed, begin, { use: style.kind });
  count(above);
}

/** What is hung on a building from afar: boxes as large as the parts are. Width, height, depth, tint. */
const BOXES: Record<string, [number, number, number, number]> = { "roof.condenser": [1.2, 1.7, 0.75, 0xc9cbc8], "roof.tank": [2.3, 2.5, 2.2, 0xd8d6cc], "roof.cubicle": [2.4, 2.4, 1.7, 0xb9bcb8], "roof.tower": [2.4, 2.4, 2.2, 0xb4b9ba], "roof.vent": [0.5, 0.8, 0.3, 0xb0b3b2], "roof.solar": [1.7, 0.6, 0.95, 0x2c3440] };
const STUFF = new Map<number, number>([[layer.wood, layer.siding], [layer.metal, layer.paint], [layer.sheet, layer.paint], [layer.roofTile, layer.tileBorder]]), CONCRETE = look(0xb4b0a6, layer.concrete, 0.9);
/** The same building from across a street and further: its volumes, with parapets, balconies and what stands on its roof. The windows
 *  are the shader's, who gets the bays, the storeys and the use of every wall in numbers (wall-code.ts). */
export function distant(b: Builder, city: City, q: Building) {
  const dice = new Dice(q.id, 11), view = outlook(q, city), style = choose(q, city, view, dice, told(city, q), commerce(city, q)), all = q.height < 1.8 ? [] : volumes(q, city, style.shape, new Dice(q.id, 23)), roof = deck(q), tiled = cover(q), own = new Dice(q.id, 301);
  const sheet = (ring: Pt[], holes: Pt[][], y: number, m: Look) => b.sheet([ring, ...holes].map(r => Float32Array.from(r.flatMap(([x, z]) => [x, y, z]))), m);
  if (!all.length || !all[0].facets.length) { for (const p of q.polygons) sheet(simplify(p[0]), p.slice(1).map(simplify), q.base + q.height, roof); return; }
  const L = style.levels, n = L.length - 1, storey = n > 1 ? (L[n] - L[1]) / (n - 1) : Math.max(2.4, L[1] - L[0]), body = all.find(v => v.role === "body"), house = style.kind === "house" && !q.surfaces.length && q.polygons.length === 1 && body?.ring?.length === 4;
  const sheer = style.kind === "glass" || style.kind === "tower" || style.window === "win.curtain" || style.window === "win.fin", use = style.kind === "tower" ? "glass" : style.kind, front = all.filter(v => v.role === "body" || v.role === "top").flatMap(v => v.facets).filter(f => f.street > 0.5).sort((a, c) => c.street * c.w - a.street * a.w)[0];
  for (const v of all) {
    const wall = v.role === "core" ? style.accent : style.wall, edge = house && v.role === "body" ? -0.35 : v.role === "body" || v.role === "top" ? style.edge : 0.3, thick = 0.18;
    for (const f of v.facets) {
      const s = v.role === "core" ? style : flank(q, style, v, f, front), P = (u: number, y: number, w = 0): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w], y0 = f.y0 - (v.role === "body" ? 1.5 : 0), top = f.y1 + (f.outline ? 0 : edge);
      const street = f.street > 0.5 || !!f.curved, open = f.gap > 1.2, flats = style.kind === "flats" || style.kind === "hotel", ground = Math.abs(f.y0 - q.base) < 1.6;
      // Homes have the way to their doors on one side and their balconies on the other; behind both there are doors from the floor up.
      const walked = !f.outline && !f.curved && v.role !== "core" && v.role !== "house" && !f.blind && f.w > 4.2 && n > 2 && f.gap > 2 && (style.kind === "flats" ? street || f.w > 7 : style.plan.kind === "gallery" && street), out = !walked ? 0 : style.kind === "flats" ? (street ? 1.15 : 1.0) : style.plan.d;
      const bay = Math.min(8.4, f.w / Math.max(1, Math.round(f.w / (flats && walked ? style.kind === "hotel" ? 3.2 : 3.4 : s.bay)))), along = Math.abs(f.tz) > Math.abs(f.tx), t = Math.abs(along ? f.tz : f.tx), windows = f.blind || v.role === "core" || v.role === "house" || f.w < 1.3 ? "none" : street || sheer || walked ? "all" : open ? "few" : "none";
      const code = encode({ alongZ: along, bay: bay * t, from: along ? f.z : f.x, storey, first: L[Math.min(1, n)], storeys: Math.max(1, n - 1), windows, order: s === style && sheer ? "sheet" : s.order, use, shop: style.shop && street && ground, balcony: walked, stuff: Math.min(15, STUFF.get(wall.layer) ?? wall.layer) });
      const m: Look = { tint: wall.tint, layer: FACADE, rough: code.paint[0], cavity: code.paint[1], edge: code.paint[2], extra: code.paint[3] }, put = (p: V3) => b.vertex(...p, f.nx, 0, f.nz, m, undefined, undefined, ...code.uv);
      if (f.outline && f.outline.length > 2) { const t = earcut(f.outline.flat()), i = f.outline.map(([u, y]) => put(P(u, y <= f.y0 + 0.1 ? y0 : y))); for (let k = 0; k < t.length; k += 3) { const [a, c, e] = [f.outline[t[k]], f.outline[t[k + 1]], f.outline[t[k + 2]]]; if ((c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) > 0) b.tri(i[t[k]], i[t[k + 1]], i[t[k + 2]]); else b.tri(i[t[k]], i[t[k + 2]], i[t[k + 1]]); } }
      else { const [i, j, k, l] = [put(P(0, y0)), put(P(f.w, y0)), put(P(f.w, top)), put(P(0, top))]; b.tri(i, j, k); b.tri(i, k, l); }
      // The parapet has a back and a top.
      if (v.ring && !(house && v.role === "body") && !f.outline && top - f.y1 > 0.15) { const c0 = thick * Math.tan(Math.max(-1.2, Math.min(1.2, f.a0))), c1 = f.w - thick * Math.tan(Math.max(-1.2, Math.min(1.2, f.a1))); if (c1 > c0 + 0.1) { b.quad(P(0, top), P(f.w, top), P(c1, top, -thick), P(c0, top, -thick), COPING); b.quad(P(c1, f.y1 - 0.05, -thick), P(c0, f.y1 - 0.05, -thick), P(c0, top, -thick), P(c1, top, -thick), wall); } }
      if (walked) {
        const solid = style.kind === "flats" ? street ? style.balcony !== "bars" : own.chance(0.7) : style.plan.rail === "solid", rail: Look = solid ? own.chance(0.5) ? wall : { ...wall, tint: wall.tint.map(c => Math.min(235, c * 0.55 + 100)) as [number, number, number] } : look(0x9fb0b4, layer.paint, 0.25), from = style.kind === "flats" ? 1 : style.plan.from, a = 0.12, e = f.w - 0.12;
        for (let k = Math.max(1, from); k < n; k++) { const y = L[k], up = Math.min(1.1, f.y1 - y); if (y < f.y0 + 1 || up < 0.9 || y > f.y1 - 2) continue;
          b.quad(P(a, y - 0.2, out), P(e, y - 0.2, out), P(e, y + (solid ? up : 0), out), P(a, y + (solid ? up : 0), out), solid ? rail : CONCRETE); b.quad(P(a, y - 0.2, 0), P(e, y - 0.2, 0), P(e, y - 0.2, out), P(a, y - 0.2, out), CONCRETE); b.quad(P(a, y, out), P(e, y, out), P(e, y, 0), P(a, y, 0), CONCRETE);
          for (const [u, w] of [[a, -1], [e, 1]]) { const A = P(u, y - 0.2, w < 0 ? 0 : out), B = P(u, y - 0.2, w < 0 ? out : 0), C = P(u, y + up, w < 0 ? out : 0), D = P(u, y + up, w < 0 ? 0 : out); b.quad(A, B, C, D, solid ? rail : CONCRETE); }
          if (solid) { b.quad(P(e, y, out - 0.1), P(a, y, out - 0.1), P(a, y + up, out - 0.1), P(e, y + up, out - 0.1), rail); b.quad(P(a, y + up, out), P(e, y + up, out), P(e, y + up, out - 0.1), P(a, y + up, out - 0.1), COPING); } else for (const [h0, h1] of [[up - 0.05, up], [up * 0.62, up * 0.66], [up * 0.3, up * 0.34]]) { b.quad(P(a, y + h0, out), P(e, y + h0, out), P(e, y + h1, out), P(a, y + h1, out), TRIM); b.quad(P(e, y + h0, out - 0.02), P(a, y + h0, out - 0.02), P(a, y + h1, out - 0.02), P(e, y + h1, out - 0.02), TRIM); }
          // Walls between one home and the next.
          if (style.kind === "flats") for (let i = 2; i * bay < f.w - 1; i += 2) { const u = i * bay, h = Math.min(storey - 0.3, 2.2); b.quad(P(u, y, 0), P(u, y, out - 0.1), P(u, y + h, out - 0.1), P(u, y + h, 0), CONCRETE); b.quad(P(u, y, out - 0.1), P(u, y, 0), P(u, y + h, 0), P(u, y + h, out - 0.1), CONCRETE); }
        }
      }
      // A roof over the shops, and boards one over the other for who is upstairs.
      if (style.shop && street && ground && !f.curved && f.w > 3 && (style.canopy || own.chance(0.45))) { const y = L[1] - 0.45, d = 0.75, c = look(own.pick([0x3b4a42, 0x8a2f2a, 0x2f3f5a, 0xd8d4c8, 0x5a4a3a, 0x1f2224, 0x9aa0a2]), layer.paint, 0.6); b.quad(P(0.2, y - 0.12, d), P(f.w - 0.2, y - 0.12, d), P(f.w - 0.2, y, d), P(0.2, y, d), c); b.quad(P(0.2, y, d), P(f.w - 0.2, y, d), P(f.w - 0.2, y + 0.25, 0), P(0.2, y + 0.25, 0), c); b.quad(P(0.2, y - 0.12, 0), P(f.w - 0.2, y - 0.12, 0), P(f.w - 0.2, y - 0.12, d), P(0.2, y - 0.12, d), c); }
      if (f === front && style.kind === "zakkyo" && n > 2 && f.w > 3.5 && !f.outline && !f.curved) {
        const u = own.chance(0.5) ? 0.45 : f.w - 0.45, h = Math.min(storey, 3), w0 = out + 0.12, w1 = w0 + 0.85; for (let k = 1; k < n; k++) { const y = L[k] + 0.25; if (y + h > f.y1 + 0.4 || own.chance(0.12)) continue; const c: Look = look(own.pick(BOARDS), EMISSIVE, 0.4, 0.35);
          for (const [e, turn] of [[-0.1, false], [0.1, true]] as const) { const A = P(u + e, y, turn ? w1 : w0), B = P(u + e, y, turn ? w0 : w1), C = P(u + e, y + h - 0.12, turn ? w0 : w1), D = P(u + e, y + h - 0.12, turn ? w1 : w0); b.quad(A, B, C, D, c); } b.quad(P(u - 0.1, y, w1), P(u + 0.1, y, w1), P(u + 0.1, y + h - 0.12, w1), P(u - 0.1, y + h - 0.12, w1), TRIM); }
      }
    }
    if (v.ring && !(house && v.role === "body") && (v.role !== "body" || !q.surfaces.length)) sheet(v.ring, v.holes ?? [], v.y1, v.role === "core" || v.role === "bay" ? style.trim : roof);
  }
  if (house) { const p = body!.ring!, c: Pt = [(p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4], y = q.base + q.height - 0.35, l = (i: number) => Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]), o = l(0) + l(2) < l(1) + l(3) ? 1 : 0, w = (l(1 - o) + l(3 - o)) / 2, long = (l(o) + l((2 + o) % 4)) / 2, d: Pt = [(p[(1 + o) % 4][0] - p[o][0]) / l(o), (p[(1 + o) % 4][1] - p[o][1]) / l(o)], half = Math.max(0.1, (long - w * 0.6) / 2), h = w * 0.24, O = [0, 1, 2, 3].map(i => { const [x, z] = p[(i + o) % 4]; return [c[0] + (x - c[0]) * 1.08, y, c[1] + (z - c[1]) * 1.08] as V3; }), A: V3 = [c[0] - d[0] * half, y + h, c[1] - d[1] * half], B: V3 = [c[0] + d[0] * half, y + h, c[1] + d[1] * half];
    for (const f of [[O[0], O[1], B, A], [O[2], O[3], A, B], [O[1], O[2], B], [O[3], O[0], A]]) b.sheet([Float32Array.from(f.flat())], tiled); for (let i = 0; i < 4; i++) { const a = O[i], e = O[(i + 1) % 4], low = (v: V3): V3 => [v[0], v[1] - 0.16, v[2]]; b.quad(low(a), low(e), e, a, TRIM); b.quad(e, a, low(a), low(e), TRIM); }
    b.sheet([Float32Array.from(O.flatMap(([x, y, z]) => [x, y - 0.16, z]))], TRIM, 0, true); }
  for (const r of q.surfaces) if (r.roof) { let lo = Infinity, hi = -Infinity; for (let i = 1; i < r.rings[0].length; i += 3) { lo = Math.min(lo, r.rings[0][i]); hi = Math.max(hi, r.rings[0][i]); } b.sheet(r.rings, hi - lo < 0.25 ? roof : tiled); }
  // What stands on roofs stands where it does from near.
  if (style.kind !== "house" && q.height > 6) {
    const walls = all.flatMap(v => v.role === "body" || v.role === "top" ? v.facets : []), taken = (y: number) => (x: number, z: number) => all.some(v => v.ring && v.y0 > y - 0.5 && v.y1 > y + 0.5 && [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, c]) => inside(v.ring!, x + a, z + c)));
    const some = new Builder(b.ox, b.oz); for (const v of all) if (v.ring && (v.role === "body" || v.role === "top") && (v.role === "top" || !all.some(o => o.role === "top")) && !q.surfaces.length) equip(some, city, q, style, { ring: v.ring, y: v.y1 }, walls, new Dice(q.id, 7), taken(v.y1));
    onSurveyedRoofs(some, city, q, style);
    for (const p of some.placed) { const o = BOXES[p.piece]; if (!o) continue; const [w, h, d, tint] = o, c = Math.cos(p.turn), s = Math.sin(p.turn), at = (u: number, y: number, v: number): V3 => [p.x + b.ox + u * w / 2 * c + v * d / 2 * s, p.y + y * h, p.z + b.oz - u * w / 2 * s + v * d / 2 * c], m = look(tint, layer.paint, 0.55); if (h < 0.7 && p.piece !== "roof.solar") continue;
      for (const [u, v] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const [A, B] = v ? [[-v, v], [v, v]] : [[u, u], [u, -u]]; b.quad(at(A[0], 0, A[1]), at(B[0], 0, B[1]), at(B[0], 1, B[1]), at(A[0], 1, A[1]), m); } b.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), p.piece === "roof.condenser" ? { ...m, tint: [96, 98, 98] } : m); }
  }
}
const BOARDS = [0xe8e4d8, 0xe8e4d8, 0xd8dcdc, 0xc23a2e, 0x1f4f8f, 0xe0b030, 0x2f7d55, 0x222426, 0xd46a2a, 0x7a2f5a];

/** From where to where the upright edge of a wall goes at one of its ends. */
const post = (f: Facet, u: number): Pt => { if (!f.outline) return [f.y0, f.y1]; const at = f.outline.filter(p => Math.abs(p[0] - u) < 0.12).map(p => p[1]); return at.length < 2 ? [0, 0] : [Math.min(...at), Math.max(...at)]; };
/** The narrow sides of a large house are not its front in small: they have the stairs and the ducts, windows as they are needed, and wall between them. */
function flank(q: Building, s: Style, v: Volume, f: Facet, front: Facet | undefined): Style {
  if (!front || f === front || v.role === "core" || v.role === "bay" || f.curved || f.outline || f.w < 2.4 || f.w > 17 || f.w > front.w * 0.72 || /* A second front, where it has shops of its own. */ (f.street > 0.4 && (s.kind !== "glass" || f.w > front.w * 0.6)) || BARE || s.skin || s.podium > 1 || s.plan.kind === "gallery" || !(s.kind === "glass" || s.kind === "ribbon" || s.order === "bands" || s.window === "win.curtain")) return s;
  const d = new Dice(q.id, Math.round(f.x * 2), Math.round(f.z * 2), 195); if (d.chance(f.street > 0.4 ? 0.1 : 0.22)) return s;
  return { ...s, kind: s.kind === "glass" ? "office" : s.kind, fins: undefined, order: "wall", window: d.pick(["win.pane", "win.fixed", "win.casement", "win.slide2"]), bay: d.range(2.1, 3.4), reveal: d.range(0.12, 0.2), dress: { ...s.dress, surround: d.pick(["none", "box", "flat"] as const) } };
}
/** The stone round shops: cut slabs, small or tall, thin strips. */
const SLABS: Cladding[] = ([[0.9, 0.6], [0.6, 0.9], [1.2, 0.45], [0.45, 1.8], [0.75, 0.75]] as const).map(([wide, high]) => ({ how: "grid", out: 0.014, proud: 0.014, gap: 0.009, wide, high, bevel: 0.002, tone: 0.045, second: DARK, ties: false }));
/** How a foot of that stuff is laid: slabs of stone or metal one by one, tiles and plaster in fields between joints that let them move. */
const laid = (m: Look, id: number): Cladding => { const c = SLABS[id % SLABS.length]; if (m.layer === layer.granite) return c; if (m.layer === layer.paint) return { ...c, wide: [0.9, 1.2, 1.5][id % 3], high: 2.6, gap: 0.012, out: 0.02, tone: 0.02 }; if (m.layer === layer.concrete) return { ...c, wide: 1.8, high: 0.9, gap: 0.01, out: 0.012, tone: 0.03, ties: true }; return { ...c, wide: 2.7 + id % 4 * 0.3, high: 3.2, gap: 0.012, tone: 0.015 }; };
// ---- style

function choose(q: Building, city: City, { width, street, corner, lift }: ReturnType<typeof outlook>, dice: Dice, fact: Fact | undefined, busy: number): Style {
  const h = q.height, wide = width > 14, u = q.usage;
  let kind: Kind;
  if (h > 62) kind = dice.weigh([[3, "tower"], [2, "glass"], [1, "office"]] as const);
  else if (u === 411 || (u === 461 && h < 9) || (h < 7.5 && width < 14 && u !== 402)) kind = "house";
  else if (u === 412 || (u === 413 && h > 11 && dice.chance(0.6))) kind = "flats";
  else if (u === 403) kind = "hotel";
  else if (u === 402 || u === 413) kind = wide && h > 20 ? dice.weigh([[2, "ribbon"], [2, "office"], [2, "glass"], [2, "zakkyo"]] as const) : "zakkyo";
  else if (u === 401) kind = wide || h > 26 ? dice.weigh([[3, "office"], [3, "ribbon"], [2, "glass"]] as const) : dice.weigh([[3, "zakkyo"], [2, "office"], [2, "ribbon"]] as const);
  else if (u === 431 || u === 441 || u === 415) kind = "hall";
  else kind = h > 12 ? dice.weigh([[2, "office"], [2, "ribbon"]] as const) : dice.weigh([[2, "office"], [2, "hall"], [1, "zakkyo"]] as const);
  // Where all sell something, small houses do as well.
  if (kind === "house" && street && busy > 0.35 && h > 4.5 && new Dice(q.id, 135).chance(u === 411 ? 0.4 : 0.85)) kind = "zakkyo";
  const near = new Dice(q.id, 133).chance(kind === "flats" ? 0.6 : kind === "hall" ? 0.35 : 0.94) && busy > 0.14 && kind !== "house", shop = street && (near || kind === "zakkyo" || u === 402 || u === 413 || (kind !== "house" && kind !== "flats" && kind !== "hall" && dice.chance(0.5)));
  const tile = dice.weigh([[5, layer.tile45x95], [3, layer.tile45], [2, layer.tileNicho], [1.5, layer.tileBorder]] as const), tinted = (l: string, k: number, r = 0.9) => look(vary(dice.pick(WALLS[l]), dice), k, r);
  const hint = q.hint >>> 31 ? q.hint & 0xffffff : undefined, material = q.hint >>> 24 & 7;
  let wall: Look;
  if (kind === "house") wall = dice.weigh([[4, tinted("siding", layer.siding)], [4, tinted("paint", layer.lithin)], [2, tinted("paint", layer.plaster)], [1, tinted("tile", layer.tileBorder)], [0.7, tinted("siding", layer.wood)]] as const);
  else if (kind === "flats") wall = dice.weigh([[7, tinted("tile", tile)], [3, tinted("paint", layer.lithin)], [1, tinted("paint", layer.concrete)]] as const);
  else if (kind === "hall") wall = dice.weigh([[4, tinted("panel", layer.corrugated, 0.8)], [3, tinted("paint", layer.concrete)], [2, tinted("paint", layer.lithin)]] as const);
  else if (kind === "zakkyo") wall = dice.weigh([[6, tinted("tile", tile)], [3, tinted("paint", layer.lithin)], [2, tinted("panel", layer.paint, 0.7)], [2, tinted("paint", layer.concrete)], [1, tinted("tile", layer.brick)]] as const);
  else wall = dice.weigh([[4, tinted("tile", tile)], [3, tinted("panel", layer.paint, 0.6)], [2, tinted("stone", layer.granite, 0.6)], [2, tinted("paint", layer.concrete)]] as const);
  if (material === 1) wall = { ...wall, layer: tile }; else if (material === 2) wall = { ...wall, layer: layer.concrete }; else if (material === 4) wall = { ...wall, layer: layer.brick };
  // The survey's colour is the mean of an aerial photograph: dark and blue with haze. It leans the wall's, no more.
  // Towers are of glass, metal and pale stone; tiles stop at the height a lift of the seventies reached.
  if (h > 62) { const d = new Dice(q.id, 57), home = u === 412 || u === 413; wall = d.weigh([[home ? 1 : 3, look(vary(d.pick(TOWERS.metal), d), layer.paint, 0.5)], [home ? 3 : 2, look(vary(d.pick(TOWERS.stone), d), d.pick([layer.granite, layer.tile45x95]), 0.6)], [h > 110 && !home ? 3 : 1, look(vary(d.pick(TOWERS.glass), d), layer.paint, 0.35)]] as const); }
  if (hint !== undefined) { const c = [(hint >> 16 & 255) * 1.42, (hint >> 8 & 255) * 1.24, (hint & 255) * 1.14], g = (c[0] + c[1] + c[2]) / 3; wall = { ...wall, tint: wall.tint.map((v, i) => Math.min(238, Math.max(20, (g + (c[i] - g) * 1.7) * 0.22 + v * 0.78))) as [number, number, number] }; }
  // What is blue in it is haze, and what is black mostly shade: such walls are there, but few.
  if (h <= 62) { const d = new Dice(q.id, 181), t = wall.tint, g = t[0] * 0.3 + t[1] * 0.6 + t[2] * 0.1, k = t[2] > t[0] + 3 && !d.chance(0.12) ? 0.8 : 0, low = d.chance(0.16) ? 40 : 96, up = g < low ? (low + (g / low) * 26) / Math.max(1, g) : 1; if (k || up > 1) wall = { ...wall, tint: t.map(v => Math.min(240, (v + (g - v) * k) * up)) as [number, number, number] }; }
  // Below the height of towers the whole of it is chosen together, and against the neighbours: what is known of the material stays.
  const suit = BARE || h > 62 || kind === "house" || kind === "hall" ? undefined : attire(q, city, kind, tile);
  if (suit) { const g = hint === undefined ? 0 : ((hint >> 16 & 255) * 1.42 + (hint >> 8 & 255) * 1.24 + (hint & 255) * 1.14) / 3, t = suit.wall.tint, m = (t[0] + t[1] + t[2]) / 3, k = g ? Math.min(1.12, Math.max(0.86, (m * 0.85 + g * 0.15) / m)) : 1; wall = { ...suit.wall, layer: material === 1 ? tile : material === 2 ? layer.concrete : material === 4 ? layer.brick : suit.wall.layer, tint: t.map(v => Math.min(246, v * k)) as [number, number, number] }; }
  // Who has been there knows better.
  { const c = hexOf(fact?.colour), m = fact?.material ?? "", rgb = c === undefined ? undefined : [c >> 16 & 255, c >> 8 & 255, c & 255] as [number, number, number], warm = rgb ? rgb[0] - rgb[2] : 0;
    if (/brick/.test(m)) wall = { ...wall, layer: layer.brick, tint: rgb ?? vary3(dice.pick([0x8a4a38, 0x7c5a48, 0x9a5b42]), dice) }; else if (/tiles/.test(m)) wall = { ...wall, layer: tile }; else if (/concrete|cement/.test(m)) wall = { ...wall, layer: layer.concrete }; else if (/stone/.test(m)) wall = { ...wall, layer: layer.granite }; else if (/plaster/.test(m)) wall = { ...wall, layer: layer.lithin }; else if (/metal/.test(m)) wall = { ...wall, layer: layer.paint, rough: 128 };
    // Colours in the map are picked from pictures in full sun, and clearer than the wall is.
    if (rgb) { const g = rgb[0] * 0.3 + rgb[1] * 0.6 + rgb[2] * 0.1, much = (Math.max(...rgb) - Math.min(...rgb)) / Math.max(1, ...rgb), k = 0.97 - 0.32 * much; wall = { ...wall, tint: rgb.map(v => Math.min(240, Math.max(24, (g + (v - g) * (1 - 0.45 * much)) * k))) as [number, number, number], layer: !m && warm > 45 ? layer.tileBorder : wall.layer }; }
    if (/glass|mirror/.test(m) && h > 11 && kind !== "house") kind = h > 62 ? "tower" : "glass"; else if (!m && warm > 45 && h > 14 && kind !== "flats") kind = "ribbon"; }
  const known = fact?.levels && h / fact.levels > 2.5 && h / fact.levels < 6.5 ? fact.levels : 0, usual = kind === "house" ? 2.9 : kind === "flats" || kind === "hotel" ? 3.0 : 3.8, told = known || q.storeys && h / q.storeys > 2.5 && h / q.storeys < 6.5, storeys = Math.max(1, known || (told ? q.storeys : Math.round(h / usual))), up = shop ? Math.min(1.6, lift) : 0; let n = Math.max(1, Math.min(storeys, Math.floor(h / 2.5)));
  // A shop stands on the pavement, so its storey is counted from there.
  while (up && n > 1 && h - (n - 1) * 2.6 < 2.9 + up) n--;
  const ground = n === 1 ? h : Math.min(shop ? 3.9 + up : h / n + 0.3, h - (n - 1) * 2.6), each = n > 1 ? (h - ground - (kind === "house" ? 0.4 : 0.25)) / (n - 1) : h, levels = [q.base];
  for (let i = 0; i < n; i++) levels.push(i === 0 ? q.base + ground : levels[i] + each);
  if (n > 1) levels[n] = Math.min(levels[n], q.base + h);
  const window = kind === "house" ? dice.pick(["win.slide", "win.slide2"]) : kind === "zakkyo" ? dice.weigh([[3, "win.pane"], [3, "win.fixed"], [2, "win.ribbon"], [2, "win.slide"]] as const) : kind === "office" ? dice.weigh([[3, "win.fixed"], [3, "win.pane"], [1, "win.slide"]] as const) : kind === "hotel" ? dice.pick(["win.casement", "win.fixed"]) : kind === "ribbon" ? "win.ribbon" : kind === "glass" ? "win.curtain" : kind === "tower" ? dice.pick(["win.fin", "win.curtain"]) : "win.slide2";
  const order = kind === "ribbon" ? "bands" : kind === "office" ? dice.weigh([[4, "grid"], [2, "bands"], [2, "wall"]] as const) : kind === "hotel" ? dice.weigh([[2, "grid"], [3, "wall"]] as const) : kind === "zakkyo" ? dice.weigh([[3, "wall"], [2.4, "grid"], [2.6, "bands"]] as const) : "wall";
  // A second material for what stands out of the front: darker or lighter than the wall, never the same.
  const light = (wall.tint[0] + wall.tint[1] + wall.tint[2]) / 3 > 135, other = dice.pick([look(vary(light ? dice.pick([0x4a4742, 0x5d5148, 0x3d4247, 0x6e5a4c]) : dice.pick([0xcfcabd, 0xb9b4a8, 0xd9d4c6]), dice), dice.pick([layer.granite, layer.tileBorder, layer.concrete]), 0.65), look(vary(light ? 0x50565b : 0xc4c8ca, dice), layer.paint, 0.45, 0), look(vary(light ? 0x8a5a45 : 0xb08a70, dice), dice.pick([layer.tileBorder, layer.brick]), 0.85)]);
  // Where the map gives the wall a colour of its own, the second is the one that is farther from it.
  const lum = (t: readonly number[]) => t[0] * 0.3 + t[1] * 0.6 + t[2] * 0.1, second = suit && Math.abs(lum(suit.second.tint) - lum(wall.tint)) > 45 ? suit.second : other;
  let accent = second;
  const tall = kind !== "house" && kind !== "hall", d = new Dice(q.id, 41);
  const shape: Shape = {
    radius: kind === "house" ? 0.02 : kind === "hall" ? 0.03 : d.weigh([[4, 0.035], [2, 0.09], [1.6, 0.3], [1, 0.55]] as const), corner: !tall || !corner ? "plain" : d.weigh([[4, "round"], [3, "cut"], [1.4, "plain"]] as const), size: d.weigh([[2, 1.1], [3, 1.8], [2, 2.8]] as const) * d.range(0.85, 1.15), levels,
    back: tall && h > 14 && street && kind !== "tower" && kind !== "glass" && d.chance(0.42) ? 1 + d.int(Math.min(3, n - 2)) : 0, step: d.range(1.2, 2.6), front: !tall || h < 9 ? "none" : kind === "glass" || kind === "tower" ? d.weigh([[3, "core"], [2, "none"]] as const) : kind === "flats" || (kind === "ribbon" && d.chance(BARE ? 0.8 : 0.4)) ? "none" : d.weigh([[4, "core"], [2, "bay"], [2, "groove"], [2, "none"]] as const), hut: tall && h > 11 && d.chance(0.8),
  };
  const c = new Dice(q.id, 67), large = tall && n >= 6 && h > 21 && street, grand = !large || kind === "flats" ? 0 : c.chance(kind === "tower" || kind === "glass" ? 0.8 : 0.5) ? Math.min(Math.floor(n / 4) + 1, c.weigh([[2, 1], [3, 2], [2, 3]] as const) + (shop ? 1 : 0), n - 3) : 0, /* Without shops there is a hall behind glass. */ podium = grand || (street && !shop && tall && kind !== "flats" && n > 2 && levels[1] - levels[0] > 3.1 ? 1 : 0);
  const clad = wall.layer === layer.granite || wall.layer === layer.paint || wall.layer === layer.concrete || wall.layer === layer.metal, tiled = [layer.tile45x95, layer.tile45, layer.tileNicho, layer.tileBorder, layer.brick].includes(wall.layer as never);
  const panels: Panels | undefined = !tall ? undefined : clad ? { w: wall.layer === layer.concrete ? c.range(2.4, 3.4) : c.pick([0.9, 1.2, 1.5, 1.8]), h: share(each, wall.layer === layer.concrete ? each : c.pick([0.6, 0.9, 1.2, each / 2])) } : tiled ? { w: c.range(2.8, 3.8), h: each } : undefined;
  const metal = look(c.pick([0xd9dcdd, 0xb4babd, 0x8b9296, 0x4b4f53, 0x9c8a6c, 0xe9e7e0]), layer.paint, 0.4), glassy = kind === "glass" || kind === "tower";
  const blades: Fins | undefined = (glassy && c.chance(0.82)) || (kind === "office" && h > 24 && order === "wall" && c.chance(0.4)) ? { every: c.pick([0.75, 1.5, 1.5, 3]), d: c.pick([0.18, 0.3, 0.45, 0.6]), w: c.pick([0.1, 0.13, 0.18]), look: metal } : undefined;
  const plant: number[] = []; if (h > 52 && n > 12) { const step = 9 + c.int(6); for (let k = step; k < n - 4; k += step) plant.push(k); if (c.chance(0.7)) plant.push(n - 1); } else if (glassy && n > 7 && c.chance(0.4)) plant.push(n - 1);
  const dress = dressed(kind, order, wall, h, n, busy, new Dice(q.id, 131)), classic = dress.suit === "classic", wide0 = new Dice(q.id, 137);
  // Glass is dark by day: where most of a front is glass, a dark wall between it would be lost, and the pale stuff of the two comes to the front.
  const first = scheme(kind, { street, h, storeys: n, shop, width, busy, wall, accent }, new Dice(q.id, 171)).kind, glazed = !!suit && (kind === "glass" || kind === "ribbon" || (first === "portal" && kind !== "hotel") || (first === "gallery" && new Dice(q.id, 173).chance(0.5))); let pale = false;
  if (glazed && lum(wall.tint) < 100) { if (new Dice(q.id, 209).chance(0.65) && lum(accent.tint) > 130) [wall, accent] = [{ ...accent, layer: wall.layer === layer.brick ? tile : wall.layer }, wall]; else pale = true; }
  // The plates between panes are of the frames' metal: that is the colour of the whole front.
  const hexed = (t: readonly number[]) => t.reduce((a, v) => a << 8 | Math.round(v), 0), sash = !suit ? 0 : !glazed ? suit.frame : pale ? 0xc9cccd : new Dice(q.id, 211).weigh([[2.4, hexed(wall.tint)], [2.2, 0xc3c7c9], [1.2, 0xe2e1dc], [1, 0x96805f], [0.9, 0x7f8a90], [0.8, suit.frame]] as [number, number][]);
  const plan = scheme(kind, { street, h, storeys: n, shop, width, busy, wall, accent }, new Dice(q.id, 171)), made = plan.kind; if (made === "gallery" || made === "portal") dress.surround = "none"; if (made === "gallery") { shape.back = 0; if (shape.front !== "none") shape.front = "none"; }
  // From across a street a hand's breadth of relief is not seen. What stands out does so by a foot or more, on two houses in three.
  const bold = suit ? new Dice(q.id, 205).weigh([[1, 1], [1.4, 1.5], [1, 2]] as const) : 1;
  const skin = skinned(kind, h, n, wall, window, new Dice(q.id, 183)); const lattice = made === "deep", open = (made === "portal" && kind !== "hotel") || (made === "gallery" && new Dice(q.id, 173).chance(0.5));
  return {
    behind: behind(q, kind, levels), finish: finish(kind, h, wall, TRIM, dress.stone, new Dice(q.id, 191)), heads: new Map(), plates: cladding(kind, wall, glazed && lum(accent.tint) < 110 ? wall : accent, each, new Dice(q.id, 199)), tops: new Map(), later: [], dress, plan, skin, busy, panels, slabs: { w: c.pick([0.9, 1.2, 1.2, 1.8]), h: c.pick([0.6, 0.6, 0.9, 1.2]) }, podium, fins: blades && glazed && (pale || (lum(blades.look.tint) < 120 && (sash >> 8 & 255) < 120)) ? { ...blades, look: look(0xc4c8ca, layer.paint, 0.4) } : blades, ledge: glassy && c.chance(0.5) ? c.pick([0.08, 0.16, 0.35]) : 0, plant, fact,
    kind, wall, foot: (own => suit && own !== wall ? suit.foot : own)(podium ? look(vary(c.pick([0x8f8a83, 0xb7ada0, 0xcac3b8, 0xa39a8e, 0x6f625a, 0x4b4a4a, 0xbcb8b0]), c), layer.granite, 0.6) : shop || dice.chance(0.5) ? look(dice.pick(WALLS.stone), layer.granite, 0.6) : wall), trim: { ...TRIM, tint: [dice.range(0.85, 1.08), dice.next(), dice.next()].map((_, i, l) => TRIM.tint[i] * l[0]) as [number, number, number] }, accent, order: lattice ? "grid" : open ? "wall" : order, shape,
    pier: (p => lattice ? { ...p, d: plan.d, r: Math.min(p.r, 0.03) } : p)({ w: d.range(0.32, 0.62), d: d.range(0.12, 0.34) * bold, r: d.pick([0.02, 0.05, 0.1]) }), band: { d: order === "wall" ? d.range(0.035, 0.09) * bold : d.range(0.08, 0.26) * bold, r: d.pick([0.025, 0.06, 0.1]), h: d.range(0.12, 0.26) }, cornice: (plain => classic ? dress.brackets ? 0.46 : 0.3 : plain)(kind === "house" || kind === "glass" || kind === "tower" ? 0 : d.weigh([[3, 0], [2, 0.12], [1.4, 0.28]] as const)), edge: (e => classic ? Math.max(0.7, e) : e)(kind === "house" ? 0.12 : kind === "glass" || kind === "tower" ? 1.0 : d.pick([0.35, 0.6, 0.9, 1.1])), joints: tall, canopy: shop && d.chance(0.45) ? d.range(0.45, 1.0) : 0,
    /* No two buildings have quite the same frames, nor the same glass (glassOf). */ frame: tinge((own => suit ? sash : own)(dice.pick(FRAMES)), new Dice(q.id, 251)), pipe: dice.pick(PIPES), reveal: kind === "house" ? 0.06 : (order === "wall" ? dice.range(0.1, 0.2) : dice.range(0.14, 0.26)) * Math.min(1.7, bold), levels, bay: (w => classic && order === "wall" ? wide0.range(2.7, 3.3) : w)(kind === "hotel" ? dice.range(2.2, 2.9) : order === "grid" ? dice.range(2.6, 3.7) : dice.range(2.1, 3.1)), window: open ? "win.curtain" : classic && order === "wall" && window !== "win.casement" ? wide0.pick(["win.pane", "win.fixed"]) : window,
    balcony: dice.weigh([[4, "solid"], [3, "bars"], [3, "panel"]] as const), flat: dice.range(5.4, 7.2), shop, lamps: dice.chance(0.5),
  };
}
const vary3 = (hex: number, dice: Dice): [number, number, number] => { const v = vary(hex, dice); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
const vary = (hex: number, dice: Dice) => { const k = dice.range(0.88, 1.1), w = dice.range(-5, 5), c = (v: number, d: number) => Math.min(250, Math.max(8, Math.round(v * k + d))); return c(hex >> 16 & 255, w) << 16 | c(hex >> 8 & 255, 0) << 8 | c(hex & 255, -w); };

// ---- faces

/** The ground point of a wall `u` along and `w` out, and the way it faces there: walls bend towards their rounded corners. */
function bend(f: Facet, u: number, w: number): [number, number, number, number] {
  for (const [a, r, end] of [[f.a1, f.r1, 1], [f.a0, f.r0, 0]] as const) {
    const t = r * Math.tan(Math.abs(a)), over = end ? u - (f.w - t) : t - u; if (t < 1e-5 || over <= 1e-6) continue;
    const s = Math.sign(a), k = Math.min(1, over / t) * Math.abs(a), c = Math.cos(k), n = Math.sin(k) * s * (end ? 1 : -1), foot = end ? f.w - t : t, nx = f.nx * c + f.tx * n, nz = f.nz * c + f.tz * n;
    return [f.x + f.tx * foot - f.nx * r * s + nx * (r * s + w), f.z + f.tz * foot - f.nz * r * s + nz * (r * s + w), nx, nz];
  }
  return [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w, f.nx, f.nz];
}

/** Half the width and the height of what hangs on walls. */
const HUNG: [string, [number, number]][] = [["pipe.duct", [0.32, 3]], ["pipe", [0.12, 3]], ["ac.", [0.5, 1.1]], ["vent", [0.25, 0.45]], ["stair", [1.7, 3]], ["box", [0.25, 0.8]], ["lamp", [0.2, 0.5]]];
type PutMore = Parameters<Builder["put"]>[5];
type Put = (piece: string, u: number, y: number, w: number, more?: PutMore) => void;
type Open = (piece: string, u: number, y: number, sx: number, sy: number, depth: number, tint?: number, room?: number) => boolean;

function face(b: Builder, city: City, q: Building, s: Style, v: Volume, f: Facet, street: boolean, front: boolean, dice: Dice, rooms: Rooms, spots: Marks) {
  const firstOnWall = b.placed.length, stairs: Stair[] = [];
  const openings: Opening[] = [], turn = Math.atan2(-f.tz, f.tx), tall = f.y1 - f.y0, c0 = f.r0 * Math.tan(Math.abs(f.a0)), c1 = f.r1 * Math.tan(Math.abs(f.a1)), m0 = f.curved ? 0.03 : c0 + 0.1, m1 = f.curved ? 0.03 : c1 + 0.1;
  const at = (u: number, w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w];
  const used: [number, number, number, number][] = [], put: Put = (piece, u, y, w, more = {}) => { const [x, z] = at(u, w); b.put(piece, x, y, z, turn, piece.startsWith("win.") ? { seed: s.behind(x, y, z), ...more } : more); if (w > -0.05) { const [hw, h] = HUNG.find(([n]) => piece.startsWith(n))?.[1] ?? [0, 0]; if (h) used.push([u - hw, u + hw, y - 0.1, y + h * (more?.sy ?? 1)]); } if (y < f.y0 + 0.9 && w > -0.05 && /^(ac|box\.(gas|heater)|prop|stair|pipe\.duct|lamp)/.test(piece)) { const half = piece.startsWith("stair") ? 1.6 : piece.startsWith("box.gas") ? 0.25 : 0.5; mark(spots.taken, f, u - half, u + half); } };
  // Metres free before the wall at a height: what is lower than that does not count.
  const free = (u: number, y: number) => { for (let d = 0.4; d < 3; d += 0.4) { const [x, z] = at(u, d), id = city.buildingAt(x, z); if (id && id !== q.id && city.topAt(x, z) > y) return d; } return 3; };
  /** How high the ground stands against the wall. */
  const earth = (u: number, half: number) => Math.max(floor(city, ...at(u - half, 0.4)), floor(city, ...at(u, 0.4)), floor(city, ...at(u + half, 0.4)));
  const fits = (u0: number, u1: number, y0: number, y1: number) => !f.outline || [[u0, y0], [u1, y0], [u1, y1], [u0, y1], [(u0 + u1) / 2, y0], [(u0 + u1) / 2, y1]].every(([u, y]) => inside(f.outline!, u, y));
  /** The longest stretch of the wall that has a storey's full height, for walls that are no rectangles. */
  const reach = (y0: number, y1: number): [number, number] => { let best: [number, number] = [0, 0], from = -1; const n = Math.max(2, Math.ceil(f.w / 0.2)); for (let i = 0; i <= n; i++) { const u = Math.min(f.w - 0.02, Math.max(0.02, f.w * i / n)), ok = inside(f.outline!, u, y0) && inside(f.outline!, u, y1) && inside(f.outline!, u, (y0 + y1) / 2); if (ok && from < 0) from = u; if ((!ok || i === n) && from >= 0) { const to = ok ? u : u - f.w / n; if (to - from > best[1] - best[0]) best = [from, to]; from = -1; } } return best; };
  const hidden = (u0: number, u1: number, y0: number, y1: number) => f.covered.some(c => u1 > c[0] - 0.06 && u0 < c[1] + 0.06 && y1 > c[2] - 0.06 && y0 < c[3]);
  const open: Open = (piece, u, y, sx, sy, depth, tint = s.frame, room = 0.9) => {
    const [w, h] = kit[piece].size!, u0 = u - w * sx / 2, u1 = u + w * sx / 2, y1 = y + h * sy;
    if (u0 < m0 || u1 > f.w - m1 || y < f.y0 + 0.02 || y1 > f.y1 - 0.12 || hidden(u0, u1, y, y1) || !fits(u0 - 0.05, u1 + 0.05, y - 0.02, y1 + 0.05) || free(u, y + 0.5) < room) return false;
    if (openings.some(p => p.u0 < u1 + 0.02 && p.u1 > u0 - 0.02 && p.y0 < y1 + 0.02 && p.y1 > y - 0.02)) return false;
    openings.push({ u0, u1, y0: y, y1, depth }); put(piece, u, y, -depth, { sx, sy, tint });
    return true;
  };
  const n = s.levels.length - 1, whole = [m0 + (f.curved ? 0 : 0.18), f.w - m1 - (f.curved ? 0 : 0.18)], broad = whole[1] - whole[0], ground = f.y0 < s.levels[0] + 1.2, panes: Pane[] = [], glaze: [number, number, number, number][] = [], signs = hungOn(city, f); let columns: number[] = [], door: number | undefined;
  const reserved = lobbyFront(v.role, ground, f);
  if (v.role === "core") core(b, s, f, openings, open, dice);
  const groove = (f as Facet & { groove?: Pt }).groove;
  if (groove) { const D = 0.62, cu = (groove[0] + groove[1]) / 2, w = groove[1] - groove[0]; openings.push({ u0: groove[0], u1: groove[1], y0: s.levels[1], y1: f.y1 - 0.5, depth: D, back: s.accent }); for (let k = 1; k < n; k++) { const h = s.levels[k + 1] - s.levels[k]; if (s.levels[k + 1] < f.y1 - 0.2) put("win.pane", cu, s.levels[k] + 0.9, -D + 0.01, { sx: (w - 0.24) / kit["win.pane"].size![0], sy: Math.min(1.2, (h - 1.4) / kit["win.pane"].size![1]), tint: s.frame }); } }
  // A stair in a recess at one end.
  let left = 0, right = 0; const plan = s.plan, high = street && !f.curved && !f.outline && !f.blind && (v.role === "body" || v.role === "top"); if (plan.stair !== undefined && front && high && !groove && broad > 10 && v.role === "body" && !f.covered.length && deepEnough(city, q, f, plan.stair ? whole[1] - STAIR : whole[0], plan.stair ? whole[1] : whole[0] + STAIR, 3)) { const a = plan.stair ? whole[1] - STAIR : whole[0]; stairwell(plan, a, s.levels, f.y1, { openings, put, wall: s.wall, frame: s.frame }); if (plan.stair) right = STAIR + 0.3; else left = STAIR + 0.3; }
  // The base, over its storeys at once; above the shops where there are any.
  let based = -1; if (s.podium && f.street > 0.4 && !f.blind && (broad > 1.7 || f.curved) && v.role === "body" && Math.abs(f.y0 - q.base) < 1.2) {
    const from = s.shop && street ? 1 : 0, lo0 = s.levels[from] + (from ? 0.45 : 0.55), hi = s.levels[s.podium] - 0.75; if (s.podium > from && hi - lo0 > 2) { const L0 = whole[0], m = Math.max(1, Math.round(broad / (3.2 + (q.id % 5) * 0.45))), bay = broad / m, w = f.curved ? f.w - 0.12 : Math.max(1.1, bay - 0.75 - (q.id % 3) * 0.25), frame = look([0x3a3128, 0x2c2f32, 0x8d9193][q.id % 3], layer.metal, 0.45, 0.5);
      for (let i = 0; i < m; i++) { const u = L0 + (i + 0.5) * bay, lo = Math.max(lo0, earth(u, w / 2) + 0.35); if (hi - lo < 1.6 || !fits(u - w / 2, u + w / 2, lo, hi) || hidden(u - w / 2, u + w / 2, lo, hi) ) continue; if (front && !from && (m > 1 ? i === m >> 1 : f.w > 5) && door === undefined) { door = u; if (m > 1 && bay > 2.9) continue; } openings.push({ u0: u - w / 2, u1: u + w / 2, y0: lo, y1: hi, depth: 0.42, own: true }); opening(b, f, u - w / 2, u + w / 2, lo, hi, 0.42, frame, s.behind, glassOf(s.frame), s.levels); }
      based = s.podium; }
  }
  const tenant=street && ground && s.shop && v.role==="body" ? fullStore(told(city,q)) : undefined;
  const curtain=tenant && showFloors(b,f,s.levels[1],put,openings,tenant);
  if (!f.blind && broad > 0.45 && tall > 2) for (let k = 0; k < n; k++) {
    const y = s.levels[k], h = s.levels[k + 1] - y;
    if (y < f.y0 - 0.6 || y + h > f.y1 + 0.4 || h < 2.2) continue;
    const [r0, r1] = f.outline ? reach(Math.max(y, f.y0) + 0.1, Math.min(y + h, f.y1) - 0.1) : [0, f.w], L = [Math.max(whole[0] + (k ? left : 0), r0 + 0.18), Math.min(whole[1] - (k ? right : 0), r1 - 0.18)]; let [L0, L1] = L, usable = L1 - L0; if (usable < 0.45) continue;
    // The lobby owns this bay. A shop here would leave two overlapping
    // entrances, signs and goods in front of the lift.
    if (k && curtain)continue;
    if (k === 0 && reserved) continue;
    if (k === 0 && s.shop && street && Math.abs(f.y0 - q.base) < 1.2) {
      let need = y; if (!f.curved) for (let u = 0.3; u < f.w; u += 0.8) need = Math.max(need, floor(city, ...at(u, 0.4)));
      if (f.curved && corner(b, city, q, f, v.facets, y, h, openings, put, dice, rooms, { frame: s.frame, foot: s.foot, trim: s.trim, canopy: !!s.canopy, busy: s.busy })) continue;
      const up = Math.min(need, y + Math.max(0, h - 2.45));
      // Where the street is too far up there is no room for a shop, only for windows.
      if (!f.curved && need < up + 0.12) { shops(b, city, q, s, f, up, y + h - up, openings, put, dice, front, rooms, stairs); continue; }
    }
    if (k === 0 && f.curved && based > 0) continue;
    if (s.plant.includes(k) && h > 2.4) { const a = Math.max(r0 + 0.12, f.curved ? 0.02 : c0 + 0.12), e = Math.min(r1 - 0.12, f.w - (f.curved ? 0.02 : c1 + 0.12)); if (!hidden(a, e, y, y + h)) { openings.push({ u0: a, u1: e, y0: y + 0.2, y1: y + h - 0.25, depth: 0.32, back: DARK }); louvres(b, f, a, e, y + 0.2, y + h - 0.25, q.id); continue; } }
    if (k === 0 && front && !s.shop) entrance(b, city, q, s, f, y, h, open, put, dice, spots, rooms, door);
    if (k < based) continue;
    if (plan.kind === "loggia" && high && k >= plan.from && k > 0 && usable > 2.6 && h > 2.5 && !f.covered.length && y + h < f.y1 + 0.1) {
      const w = plan.part === 1 ? usable : Math.max(2.4, usable * plan.part), a = plan.part === 1 || !plan.end ? L0 : L1 - w; if (deepEnough(city, q, f, a, a + w, plan.d + 2)) { loggia(b, plan, f, a, a + w, y, h, { openings, put, wall: s.wall, frame: s.frame, pipe: s.pipe, flats: s.kind === "flats", parapet: s.order === "bands", d: new Dice(q.id, k, Math.round(f.x * 3), 177) }); if (usable - w < 1.4) continue; if (plan.end) L1 = a - 0.35; else L0 = a + w + 0.35; usable = L1 - L0; }
    }
    if (s.kind === "flats" && plan.kind !== "loggia" && front && k > 0 && f.w > 4.2 && f.gap > 1.8) { balcony(b, s, f, k, y, h, open, put, dice); continue; }
    const cover = street || f.curved || s.kind === "tower" || s.kind === "glass" ? 1 : s.kind === "zakkyo" ? 0.35 : s.kind === "house" ? 0.6 : s.kind === "hall" ? 0.25 : 0.7;
    if (s.window === "win.curtain" || s.window === "win.fin") {
      const pane = s.skin && k >= s.skin.split ? s.skin.upper : s.window, solid = coreOf(s.skin, f), [pw, ph] = kit[pane].size!, a = f.curved ? 0.02 : Math.max(0.15 + left, c0 + 0.02 + left, r0 + 0.06), e = f.curved ? f.w - 0.02 : Math.min(f.w - Math.max(0.15, c1 + 0.02) - right, r1 - 0.06), m = Math.max(1, Math.ceil((e - a) / pw / 1.12 - 0.05)), sx = (e - a) / (m * pw);
      if (cover === 1 && k > 0 && sx < 1.6 && sx > 0.3) { let any = false; if (!f.curved && !hidden(a, e, y, y + h)) { const l = glaze[glaze.length - 1]; if (l && Math.abs(l[3] - y) < 0.02) l[3] = y + h; else glaze.push([a, e, y, y + h]); } for (let i = 0; i < m; i++) { const u = a + (i + 0.5) * pw * sx; if (hidden(u - 0.3, u + 0.3, y, y + h) || free(u, y + 1) < 0.7) continue; if (solid && u > solid[0] && u < solid[1]) { any = true; continue; } const half = pw * sx / 2, shaft = !s.skin && m >= 5 && !f.curved && s.finish.sash.shaft; if (shaft && i === (q.id % 2 ? m - 1 - shaft : shaft)) { openings.push({ u0: u - half + 0.04, u1: u + half - 0.04, y0: y + 0.12, y1: y + h - 0.12, depth: 0.32, back: DARK }); louvres(b, f, u - half + 0.04, u + half - 0.04, y + 0.12, y + h - 0.12, q.id); any = true; continue; } put(pane, u, y, -0.02, { sx, sy: h / ph, tint: s.frame }); if (!s.skin && !f.curved && k < 14) { sash(b, s.finish, f, u - half + 0.05, u + half - 0.03, y + h / ph, y + h - 0.03, -0.05, look(s.frame, layer.metal, 0.45, 0.5), i, { must: m < 4 }); if (f.street > 0.4 && k > 1 && k < 11 && i === Math.min(m - 1, 2)) rescue(b, f, u, y + h / ph + 0.1, 0.09); } openings.push({ u0: u - pw * sx / 2, u1: u + pw * sx / 2, y0: y, y1: y + h, depth: 0.08 }); any = true; } if (solid && s.skin!.core!.slits) for (const c of [0.3, 0.7]) open("win.casement", solid[0] + (solid[1] - solid[0]) * c, y + 0.7, 0.62, Math.min(1.7, (h - 1.2) / kit["win.casement"].size![1]), 0.2); if (any) continue; }
    }
    if (s.order === "bands" && cover > 0.5) {
      // Glass from pier to pier between two bands.
      const lo = y + (k ? SILL : 0.8), wh = Math.min(h - SILL - HEAD, 2.4), m = Math.max(1, Math.round(usable / 1.4)), sx = usable / (m * 1.4);
      if (wh > 0.8 && sx > 0.3 && fits(L0, L1, lo, lo + wh) && free(f.w / 2, y + 1) > 0.9) { let from = -1; const flush = (to: number) => { if (from >= 0) { openings.push({ u0: from, u1: to, y0: lo, y1: lo + wh, depth: s.reveal }); casing(b, f, from + 0.03, to - 0.03, lo + 0.02, lo + wh - 0.03, -s.reveal, look(s.frame, layer.metal, 0.45, 0.5)); } from = -1; }; for (let i = 0; i < m; i++) { const a = L0 + i * 1.4 * sx, e = a + 1.4 * sx; panes.push({ u0: a + 0.05, u1: e - 0.05, y0: lo, y1: lo + wh, k, z: STICKS["win.ribbon"] }); if (hidden(a, e, lo, lo + wh) || earth((a + e) / 2, (e - a) / 2) > lo - 0.3) { flush(a); continue; } if (from < 0) from = a; put("win.ribbon", (a + e) / 2, lo, -s.reveal, { sx, sy: wh / 1.6, tint: s.frame }); } flush(L1); if (k === 2 || k === 3) rescue(b, f, L0 + usable * 0.5, lo, s.reveal); continue; }
    }
    // One window or a pair to a bay.
    const grid = s.order === "grid" && cover === 1, piece = s.window === "win.curtain" || s.window === "win.fin" || s.window === "win.ribbon" ? "win.pane" : cover < 1 && s.kind !== "house" ? dice.pick(["win.slide2", "win.casement", s.window]) : s.window;
    const [pw, ph] = kit[piece].size!, bays = Math.max(1, Math.round(usable / s.bay - 0.2)), bay = usable / bays, suit = s.dress, clear = bay - (grid ? s.pier.w + 0.14 : suit.suit === "classic" ? suit.pilasters ? 1.1 : 0.8 : suit.surround === "none" ? 0.5 : 0.62), pair = grid && clear > pw * 1.55 ? Math.round(clear / pw / 1.1) : !grid && cover === 1 && suit.suit !== "classic" && (s.kind === "zakkyo" || s.kind === "office") && clear > pw * 1.2 ? 2 : 1;
    const sy = grid ? Math.min(1.45, Math.max(0.8, (h - s.band.h - 1.15) / ph)) : Math.min(1.15, Math.max(0.8, (h - 1.5) / ph)), sx = grid || pair > 1 ? Math.min(1.3, clear / pair / pw) : Math.min(1.15, Math.max(0.6, clear / pw));
    if (k && cover > 0.9 && !columns.length && usable > 2) columns = Array.from({ length: bays + 1 }, (_, i) => L0 + i * bay);
    const arched = suit.arches && k === 1 && cover === 1 && !grid && !f.curved;
    for (let i = 0; i < bays; i++) {
      const key = new Dice(q.id, i, Math.round(f.x * 4), Math.round(f.z * 4)), u = L0 + (i + 0.5) * bay, half = pw * sx * pair / 2, level = y + (grid ? 0.82 : Math.max(0.75, h - ph * sy - 0.55)), head = level + ph * sy, lo = Math.max(level, earth(u, half) + 0.72), tall = (head - lo) / ph; if (tall * ph < 0.42) continue;
      if (!key.chance(cover)) { if (k && !street && dice.chance(0.25)) put(dice.pick(["vent.hood", "vent.big", "vent.range"]), u, y + h - 0.7, 0); continue; }
      if (arched) { const [aw, ah] = kit["win.arch"].size!, e = Math.min(1.25, (h - 0.95) / ah), g = Math.min(1.35, clear / aw); if (h > 2.9 && open("win.arch", u, y + 0.62, g, e, 0.0, (([r, g, b]) => r << 16 | g << 8 | b)(suit.stone.tint.map(Math.round) as [number, number, number]))) { sill(b, f, u, y + 0.62, aw * g, 0.09, suit.stone); panes.push({ u0: u - aw * g / 2, u1: u + aw * g / 2, y0: y + 0.62, y1: y + 0.62 + ah * e, k }); continue; } }
      const small = !street && s.kind !== "office" && s.kind !== "ribbon" && key.chance(0.35); let done = false;
      if (small) done = open("win.jalousie", u, Math.max(y + 1.35, lo), 1, 1, s.reveal * 0.6); else for (let j = 0; j < pair; j++) done = open(piece, u + (j - (pair - 1) / 2) * pw * sx * 1.012, lo, sx * 0.995, tall, s.reveal) || done;
      if (done && !small) { const p = { u0: u - half, u1: u + half, y0: lo, y1: head, k, z: STICKS[piece] }; panes.push(p); if (!grid && (street || f.gap > 5 || f.curved) && k) surround(b, f, suit, p, suit.surround !== "box"); if (!grid && (suit.surround !== "box" || !k)) sill(b, f, u, lo, half * 2 + (suit.surround === "none" || !k ? 0 : 0.26), s.kind === "house" ? 0.035 : suit.suit === "classic" ? 0.11 : 0.055, suit.suit === "classic" ? suit.stone : s.trim); }
      if (done && !small && street && (k === 2 || k === 3) && i === bays >> 1 && s.kind !== "house" && s.kind !== "flats") rescue(b, f, u, lo, s.reveal);
      if (done && k === 0 && !small && piece === "win.slide" && dice.chance(0.6)) put("win.grille", u, lo, 0, { sx: pw * sx / 1.3, sy: tall, tint: s.frame });
      if (done && !street && free(u, y + 0.5) > 1.0) {
        if ((s.kind === "zakkyo" || s.kind === "office" || s.kind === "house") && dice.chance(k ? 0.4 : 0.5)) { if (k) put("ac.wall", u + bay * 0.3, y + 0.35, 0); else { const g = floor(city, ...at(u, 0.4)); put(dice.pick(["ac.unit", "ac.small"]), u, g + 0.13, 0.08); put("foot.feet", u, g + 0.033, 0.06); } if (k) put("pipe.slim", u + bay * 0.3 + 0.48, y + 0.6, 0, { sy: h / 3, tint: s.pipe }); }
        if (dice.chance(0.3)) put(dice.pick(["vent.hood", "vent.big"]), u - bay * 0.36, y + h - 0.6, 0);
      }
      if (done && s.kind === "house" && k && street && dice.chance(0.35)) put("win.grille", u, y + 0.75 - 0.02, 0.02, { sx: 1.35, sy: 0.55, tint: s.frame });
    }
    if (grid && k > 0 && !f.outline) for (let i = 0; i <= bays; i++) { const u = L0 + i * bay, half = s.pier.w / 2; if (!hidden(u - half, u + half, y, y + h) && u - half > c0 - 0.02 && u + half < f.w - c1 + 0.02) { pier(b, f, u, s.pier.w, s.pier.d, s.pier.r, y, Math.min(y + h, f.y1), s.wall); if (f.street > 0.3 || f.gap > 3) rings(b, f, u, s.pier.w, s.pier.d, y, Math.min(y + h, f.y1), Math.min(h / 2, 1.8)); } }
  }
  for (const [a, e, y0, y1] of glaze) casing(b, f, a, e, y0 + 0.03, Math.min(y1, f.y1) - 0.05, 0, look(s.frame, layer.metal, 0.45, 0.5), s.levels, 0.08, 0.075);
  if (s.fins && (f.street > 0.4 || f.gap > 5) && !f.blind && v.role !== "core" && broad > 2) { const a = f.curved ? 0.02 : Math.max(0.15, c0 + 0.02), e = f.w - (f.curved ? 0.02 : Math.max(0.15, c1 + 0.02)), y0 = Math.max(f.y0, s.levels[Math.max(1, s.podium)]) + 0.02, y1 = f.y1 + (v.role === "body" || v.role === "top" ? s.edge * 0.9 : 0); if (y1 - y0 > 4) (s.skin ? (g: (u: number, p: number, r: number) => number) => fins(b, f, s.fins!, a, e, y0, y1, g) : (g: (u: number, p: number, r: number) => number) => finned(b, f, s.fins!, a, e, y0, y1, s.levels, g, new Dice(q.id, Math.round(f.w), 197)))((u, p, r) => { if (hidden(u - 0.1, u + 0.1, p, r)) return 0; if (!f.outline) return r; let t = Math.min(r, f.y1 - 0.05); while (t > p + 1 && !inside(f.outline, u, t)) t -= 0.3; return inside(f.outline, u, p + 0.3) ? t : 0; }); }
  if (s.skin && !f.blind && !f.curved && v.role !== "core" && f.w > 5 && (f.street > 0.4 || f.gap > 5) && !f.covered.length) strong(b, s.skin, f, s.levels, Math.max(f.y0, s.levels[Math.max(1, s.podium)]) + 0.05, f.y1, (p, r) => f.outline ? reach(Math.max(p, f.y0 + 0.02), Math.min(r, f.y1 - 0.02)) : [0, f.w], (u, p, r) => { if (!f.outline) return r + (r >= f.y1 - 0.1 ? s.edge * 0.9 : 0); let t = Math.min(r, f.y1 - 0.05); while (t > p + 1 && !inside(f.outline, u, t)) t -= 0.3; return inside(f.outline, u, p + 0.3) ? t : 0; }, f.y1 > q.base + q.height * 0.9);
  if (v.role !== "house" && v.role !== "core") services(b, city, q, s, f, street || f.street > 0.35 || (!!f.curved && f.gap > 3), put, free, dice, (u, half, y0, y1) => !openings.some(p => p.u0 < u + half && p.u1 > u - half && p.y0 < y1 && p.y1 > y0));
  const proud = high && v.role === "body" ? plan.kind === "gallery" ? plan.d : plan.kind === "portal" && front ? plan.d : 0 : 0;
  if (front && street && !s.repair && s.kind === "zakkyo" && n > 2 && f.w > 3.5 && !f.outline && !f.covered.length) { const u = dice.chance(0.5) ? c0 + 0.3 : f.w - c1 - 0.3; tenants(b, f.x + f.tx * u + f.nx * proud, f.z + f.tz * u + f.nz * proud, f.nx, f.nz, s.levels.filter(y => y > f.y0 - 1.2 && y < f.y1 + 0.3), dice); }
  if (v.role === "core" && !s.repair && f.street > 0.5 && n > 2) { const u = dice.chance(0.5) ? c0 + 0.22 : f.w - c1 - 0.22; if (s.kind === "zakkyo" || dice.chance(0.4)) tenants(b, f.x + f.tx * u + f.nx * proud, f.z + f.tz * u + f.nz * proud, f.nx, f.nz, s.levels.filter(y => y > f.y0 - 1.2 && y < f.y1 + 0.3), dice); }
  s.heads.set(f, Math.max(f.y0, ...openings.filter(p => !p.back || p.own).map(p => p.y1)));
  // The frame round the front, and the boxes of who is on which floor.
  let framed = 0; if (plan.kind === "portal" && front && high && !f.covered.length) { const own = v.role === "body" || v.role === "top", y0 = s.levels[Math.max(plan.from, based, 1)] + (s.shop ? 0.02 : -0.2); if (portal(b, plan, f, f.a0 > 0.1 ? c0 + 0.1 : 0.03, f.w - (f.a1 > 0.1 ? c1 + 0.1 : 0.03), y0, f.y1 + (own ? s.edge + 0.12 : 0), (a, c) => !signs.some(g => g[0] < c && g[1] > a))) framed = plan.d; }
  const before = plan.kind === "gallery" ? plan.d : s.order === "grid" ? s.pier.d * 0.75 : s.band.d + 0.01;
  if (plan.boxes && front && high && !f.covered.length && v.role === "body") boxes(b, plan, f, whole[0] + left + framed * 0.6, whole[1] - right - framed * 0.6, s.levels.filter(y => y < f.y1 + 0.3), k => plan.kind === "gallery" && k < plan.from ? 0.01 : before, signs, new Dice(q.id, 179));
  // What the building wears, and what tenants stick on their panes.
  const taken: { u0: number; u1: number; y0: number; y1: number }[] = openings, own = v.role === "body" || v.role === "top", F: Front = { f, panes, columns, openings: taken, levels: s.levels, low: Math.max(f.y0, s.levels[Math.min(n, Math.max(1, based, s.podium))] ?? f.y0) + (v.role === "core" ? 0.25 : 0), high: f.y1, top: f.y1 + (own && !f.outline ? s.edge : 0), from: whole[0] - 0.16, to: whole[1] + 0.16, turn, used, decor: s.kind === "house" ? undefined : [], clear: (u0, u1, y0, y1) => !hidden(u0, u1, y0, y1) && (f.outline ? fits(u0, u1, y0, y1) : u0 > -0.4 && u1 < f.w + 0.4) && !signs.some(g => g[0] < u1 && g[1] > u0 && g[2] < y1 && g[3] > y0) && !taken.some(p => p.u0 < u1 - 0.01 && p.u1 > u0 + 0.01 && p.y0 < y1 - 0.01 && p.y1 > y0 + 0.01) };
  if (ground && s.kind !== "house" && v.role !== "house" && v.role !== "core" && v.role !== "bay" && !f.blind && !f.outline && (f.street > 0.35 || f.gap > 5)) wayside(b, F, s.dress, openings, put, { id: q.id, busy: s.busy, kind: s.kind, wall: s.wall, top: Math.min(s.levels[1], f.y1) - 0.25, earth });
  if (reserved) { const first = b.placed.length; const way = lobby(b, f, openings, put, { id: q.id, top: s.levels[1], levels: n, trim: s.dress.suit === "classic" ? s.dress.stone : s.trim, earth, clear: F.clear, free: (x, z) => within(q, x, z), rooms }); b.trace?.tag(b.placed, first, { location: "lobby" }); if (way) spots.doors.push({ f, u: way.u, w: way.w + 0.5, out: 1.2 }); }
  if (ground && street && s.shop && !s.repair && v.role==="body" && s.busy>.18)
    arcade(b,city,f,{id:q.id,kind:s.kind,levels:s.levels,first:firstOnWall,left:c0+left,right:c1+right,
      stand:Math.max(proud,before,framed),signs,used,spots,ground:earth,clear:F.clear,free,fits,stairs});
  for (const p of openings) if (!p.back && p.y0 < f.y0 + 6) { const g = earth((p.u0 + p.u1) / 2, (p.u1 - p.u0) / 2); if (p.y0 < g + 0.5 && p.y1 > g + 1.3) mark(spots.gaps, f, p.u0, p.u1); if (p.y0 < g + 2) { const l = spots.holes.get(f), o: [number, number, number, number] = [p.u0, p.u1, p.y0, p.y1]; if (l) l.push(o); else spots.holes.set(f, [o]); } }
  {
    if (v.role !== "house") adorn(b, F, s.dress, { order: s.order === "grid" && !(street || f.curved) ? "wall" : s.order, band: s.band, pier: s.pier, sill: SILL, head: HEAD, street, front, core: v.role === "core", cornice: s.cornice, seed: dice, out: plan.kind === "gallery" ? plan.d + 0.02 : undefined });
    if (s.dress.letters && street) stuck(b, f, panes, s, q, front);
    if (v.role !== "house" && v.role !== "core" && s.kind !== "house" && !s.skin && !(s.fins && (f.street > 0.35 || f.gap > 5)) && !(plan.kind === "gallery" && f.street > 0.35)) fill(b, F, s.dress, { street: f.street > 0.35, busy: s.busy, id: q.id, machines: (s.kind === "zakkyo" || s.kind === "office" || s.kind === "ribbon") && s.busy > 0.05, wall: s.wall, base: q.base });
  }
  // The wall in pieces, once it is known where its top begins.
  if (s.kind !== "house" && v.role !== "house" && !f.curved && f.w > 0.9 && tall > 1.6 && (f.street > 0.2 || f.gap > 0.9)) {
    const decor = F.decor!, hang = [...used], shopped = !reserved && ground && s.shop && street, ground0 = ground ? Math.max(f.y0, earth(f.w / 2, f.w / 2 - 0.2)) : f.y0, foot = shopped ? s.levels[1] + 0.03 : ground ? Math.max(f.y0, earth(f.w / 2, f.w / 2 - 0.2)) + 0.8 : f.y0 + 0.03, bent = (a: number, c: number, r: number) => c + (r > ROUND ? 0.03 : a > 0.35 ? s.finish.corner === "stone" ? 0.25 : s.finish.corner === "angle" ? 0.092 : 0.012 : a < -0.2 ? 0.02 : 0.03), belts = s.order === "bands" && (f.street > 0.4 || f.gap > 5) && v.role !== "core";
    const u0 = bent(f.a0, c0, f.r0), u1 = f.w - bent(f.a1, c1, f.r1), wallOf = v.role === "core" ? s.accent : f.look ?? s.wall, holes = (): Rect[] => [...openings.map((p): Rect => [p.u0 - 0.015, p.u1 + 0.015, p.y0 - 0.015, p.y1 + 0.015]), ...decor, ...f.covered.map((c): Rect => [c[0], c[1], c[2], c[3]])];
    s.later.push(() => {
      const top = Math.min(s.tops.get(f) ?? f.y1 - 0.05, f.y1); if (shopped && s.levels[1] > ground0 + 1.5) clad(b, f, laid(s.foot, q.id), s.foot, { u0, u1, levels: [], near: hang as Rect[], fits: f.outline ? fits : undefined, plain: false, base: q.base, y0: ground0 + 0.42, y1: s.levels[1] - 0.05, holes: holes(), w: 0 });
      const at = { u0, u1, levels: s.levels, near: hang as Rect[], fits: f.outline ? fits : undefined, plain: f.street < 0.2 && f.gap < 3.5, base: q.base }, H = holes();
      // The base is of another stone, up to where the wall begins.
      const base = ground && v.role !== "core" ? Math.min(top, s.levels[Math.max(1, based)]) : foot; if (base > foot + 0.5) clad(b, f, laid(s.foot, q.id >> 2), s.foot, { ...at, y0: foot, y1: base - 0.02, holes: H, w: 0 });
      const from = Math.max(foot, base + 0.02); if (!belts) { clad(b, f, s.plates, wallOf, { ...at, y0: from, y1: top, holes: H, w: 0 }); return; }
      // Under the belts there is nothing to lay; the belts themselves are made of pieces.
      const y = s.levels, B: Rect[] = []; for (let k = 1; k < y.length - 1; k++) if (y[k] > f.y0 + 0.5 && y[k] < f.y1 - 0.8 && k >= s.podium) { B.push([u0, u1, y[k] - HEAD, y[k] + SILL]); if (!f.outline) clad(b, f, { ...s.plates, how: "grid", out: 0.012, high: 9 }, s.wall, { ...at, levels: [], y0: y[k] - HEAD + 0.05, y1: y[k] + SILL - 0.05, holes: decor.filter(r => r[2] < y[k] + SILL && r[3] > y[k] - HEAD), w: s.band.d }); }
      clad(b, f, s.plates, wallOf, { ...at, y0: from, y1: top, holes: [...H, ...B], w: 0 });
    });
  }
  wall(b, f, openings, s, s.levels[Math.max(1, based)], ground && v.role !== "bay" && v.role !== "house", whole[0], broad, dice);
}
/** Letters and pictures on the panes of the upper floors: who is there, and what they have to say. */
/** Where the glass of a window is, less four millimetres (kit/facade.ts); of two sashes the outer one's. */
const STICKS: Record<string, number> = { "win.ribbon": 0.039, "win.pane": 0.026, "win.fixed": 0.018 };
function stuck(b: Builder, f: Facet, panes: Pane[], s: Style, q: Building, front: boolean) {
  const floors = new Map<number, Pane[]>(); for (const p of panes) if (p.k > 0 && p.k < 8) { const l = floors.get(p.k); if (l) l.push(p); else floors.set(p.k, [p]); }
  for (const [k, list] of floors) {
    const d = new Dice(q.id, k, Math.round(f.x), 139), w = -s.reveal - Math.min(...list.map(p => p.z ?? 0.013)), how = d.weigh([[front ? 4 : 2.4, "word"], [1.6 + s.busy * 2, "picture"], [5 - s.busy * 2.5, ""]] as const); if (!how) continue;
    const plane = { o: [f.x + f.nx * w, 0, f.z + f.nz * w] as V3, tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, P = (u: number, y: number): V3 => [plane.o[0] + f.tx * u, y, plane.o[2] + f.tz * u];
    if (how === "word") {
      const { name } = trading(d), ink = look(d.pick([0xf4f2ec, 0xf4f2ec, 0xe9c33a, 0xd8372c, 0x2f63b5, 0x2f8a57, 0xe8752a]), layer.paint, 0.5), font = fontFor(name, d), letters = [...name], each = letters.length <= list.length && letters.length > 1 && !/^[\x00-\x7f]+$/.test(name), from = each ? d.int(list.length - letters.length + 1) : 0;
      list.forEach((p, i) => { const W = p.u1 - p.u0, H = p.y1 - p.y0; if (W < 0.5) return; if (each) { const c = letters[i - from]; if (c) write(b, plane, c, (p.u0 + p.u1) / 2, p.y0 + H * 0.52, W * 0.62, Math.min(0.62, H * 0.42), { font, look: ink, raise: 0.002 }); } else if (list.length < 4 || i % 2 === k % 2) write(b, plane, name, (p.u0 + p.u1) / 2, p.y0 + H * 0.42, W * 0.74, Math.min(0.42, H * 0.3), { font, look: ink, raise: 0.002 }); });
    } else {
      // Film from edge to edge: who rents the rooms has some panes that lie side by side, and somebody one here and there.
      const pic = CALM + d.int(POSTERS - CALM), run = 1 + d.int(Math.min(4, list.length)), start = d.int(Math.max(1, list.length - run + 1)), more = d.range(0.03, 0.14), tone = look(d.pick([0xe7e5df, 0xc8362b, 0x1f4f97, 0xe8b72c, 0x2b2d30, 0xd9dde0]), layer.paint, 0.5);
      list.forEach((p, i) => { const W = p.u1 - p.u0 - 0.1, H = p.y1 - p.y0 - 0.12, u = (p.u0 + p.u1) / 2, y = p.y0 + 0.06; const lone = d.next() < more; if (W < 0.5 || (!lone && (i < start || i >= start + run))) return; const r = W / H, cu = r < 1 ? (1 - r) / 2 : 0, cv = r > 1 ? (1 - 1 / r) / 2 : 0; if (r > 0.45) b.quad(P(u - W / 2, y), P(u + W / 2, y), P(u + W / 2, y + H), P(u - W / 2, y + H), pictured(pic, 0.12), pic, [cu, cv, 1 - cu, 1 - cv]); else b.quad(P(u - W / 2, y), P(u + W / 2, y), P(u + W / 2, y + H * 0.45), P(u - W / 2, y + H * 0.45), tone); });
    }
  }
}
const SILL = 0.85, HEAD = 0.42;
/** Whether the building goes on behind a stretch of its wall for so many metres. */
const deepEnough = (city: City, q: Building, f: Facet, a: number, e: number, d: number) => [a + 0.2, (a + e) / 2, e - 0.2].every(u => city.buildingAt(f.x + f.tx * u - f.nx * d, f.z + f.tz * u - f.nz * d) === q.id);
/** The red triangle on the window by which firemen come in. */
function rescue(b: Builder, f: Facet, u: number, y: number, depth: number) { const w = -depth + 0.05, p = (a: number, v: number): V3 => [f.x + f.tx * (u + a) + f.nx * w, y + 0.32 + v, f.z + f.tz * (u + a) + f.nz * w], i = [p(-0.1, 0.17), p(0, 0), p(0.1, 0.17)].map(c => b.vertex(...c, f.nx, 0, f.nz, RESCUE)); b.tri(i[0], i[1], i[2]); }
const RESCUE = look(0xc22a22, layer.paint, 0.4);

/** Stairs and lifts behind a plain face: a slit of windows, seams, nothing else. */
function core(b: Builder, s: Style, f: Facet, openings: Opening[], open: Open, d: Dice) {
  if (f.street < 0.5) return; const n = s.levels.length - 1, slit = d.chance(0.6), u = f.w * d.range(0.4, 0.6); void b; void openings;
  for (let k = 1; k < n; k++) { const h = s.levels[k + 1] - s.levels[k]; if (slit) open("win.casement", u, s.levels[k] + 0.7, 0.7, Math.min(1.5, (h - 0.9) / kit["win.casement"].size![1]), 0.16); else if (d.chance(0.3)) open("win.jalousie", u, s.levels[k] + 1.3, 1, 1, 0.1); }
}
/** The ledge under a window: it leans outwards and throws the rain off. */
function sill(b: Builder, f: Facet, u: number, y: number, w: number, out: number, m: Look) {
  const p = (a: number): Pt => [f.x + f.tx * (u + a), f.z + f.tz * (u + a)]; b.sweep(rail([p(-w / 2 - 0.04), p(w / 2 + 0.04)]), rail([[-0.06, 0.012], [out, -0.004], [out, -0.042], [-0.06, -0.042]], { closed: true, radius: i => i === 1 || i === 2 ? 0.009 : 0 }), m, { at: raise(y), caps: true });
}
/** A pier with rounded edges. */
function pier(b: Builder, f: Facet, u: number, w: number, out: number, r: number, y0: number, y1: number, m: Look) {
  const p = (a: number, o: number): Pt => [f.x + f.tx * (u + a) + f.nx * o, f.z + f.tz * (u + a) + f.nz * o];
  b.sweep(rail([p(-w / 2, -0.02), p(-w / 2, out), p(w / 2, out), p(w / 2, -0.02)], { radius: r, tolerance: 0.003 }), rail([[0, y1], [0, y0]]), m);
}

/** What runs round the whole body: bands or courses at the storeys, a plinth, the edge of the roof. */
function mouldings(b: Builder, s: Style, v: Volume, q: Building) {
  const n = s.levels.length - 1, seen = (f: Facet) => f.gap > 0.5, belt = (y: number, section: Pt[], r: number, m: Look, who = seen, cavity?: number) => { const line = rail(section, { radius: r, tolerance: 0.002 }); for (const { path } of runs(v.facets, y, who)) b.sweep(path, line, m, { at: raise(y), cavity }); };
  if (v.role !== "house") for (let k = 1; k < n; k++) {
    const y = s.levels[k]; if (y < v.y0 + 0.5 || y > v.y1 - 0.8 || v.role === "core") continue;
    const { d, r, h } = s.band; if (k < s.podium) continue;
    if (k === s.podium) belt(y, [[-0.02, 0.3], [0.1, 0.26], [0.1, -0.34], [0.05, -0.38], [-0.02, -0.38]], 0.02, s.foot, f => seen(f) && f.street > 0.4);
    if (s.ledge) belt(y, [[-0.02, 0.09], [s.ledge, 0.09], [s.ledge, -0.09], [-0.02, -0.09]], 0.015, s.fins?.look ?? s.trim);
    if (s.plan.kind === "gallery" && k >= s.plan.from) gallery(b, s.plan, runs(v.facets, y, f => seen(f) && (f.street > 0.4 || (!!f.curved && f.gap > 3))), y, s.wall);
    if (s.order === "bands") belt(y, [[-0.03, SILL - 0.01], [d, SILL - 0.01], [d, -HEAD + 0.01], [-0.03, -HEAD + 0.01]], Math.min(r, d * 0.8), s.wall, f => seen(f) && (f.street > 0.4 || !!f.curved || f.gap > 5));
    else if (s.order === "grid") belt(y, [[-0.02, 0.3], [s.pier.d * 0.75, 0.3], [s.pier.d * 0.75, 0.3 - Math.max(0.45, h * 2.4)], [-0.02, 0.3 - Math.max(0.45, h * 2.4)]], Math.min(r, s.pier.d * 0.5), s.wall, f => seen(f) && f.street > 0.4);
    else if (s.kind !== "glass" && s.kind !== "tower" && s.kind !== "house" && (k === 1 || k % 2 === q.id % 2)) belt(y, [[-0.01, h / 2], [d, h / 2 - 0.02], [d, -h / 2 + 0.05], [d * 0.4, -h / 2], [-0.01, -h / 2 - 0.02]], 0.014, s.trim);
  }
  if (v.role === "bay") { const p = v.ring!, lo: number[] = p.flat(), t = earcut(lo), i = p.map(([x, z]) => b.vertex(x, v.y0, z, 0, -1, 0, s.trim, 60)); for (let k = 0; k < t.length; k += 3) { const [a, c, e] = [p[t[k]], p[t[k + 1]], p[t[k + 2]]], up = (c[1] - a[1]) * (e[0] - a[0]) - (c[0] - a[0]) * (e[1] - a[1]); if (up < 0) b.tri(i[t[k]], i[t[k + 1]], i[t[k + 2]]); else b.tri(i[t[k]], i[t[k + 2]], i[t[k + 1]]); } belt(v.y0 + 0.001, [[0.0, 0.16], [0.035, 0.14], [0.035, 0], [-0.1, 0]], 0.012, s.trim); }
  // A roof over the shops that runs with the pavement.
  if (s.canopy && v.role === "body") { const D = s.canopy; belt(s.levels[1] - 0.02, [[-0.02, 0.2], [D, 0.13], [D, -0.1], [D * 0.86, -0.13], [-0.02, -0.05]], 0.045, sheet(s.accent), f => f.street > 0.5); }
}

/** The wall itself: a grid through every opening's edges, so that neighbours share their corners, bent round its ends.
 *  Openings have a worn edge; under them the wall is stained. */
function wall(b: Builder, f: Facet, openings: Opening[], s: Style, first: number, ground: boolean, from: number, usable: number, dice: Dice) {
  const foot = f.y0 - (ground ? 1.2 : 0), us = [0, f.w], ys = [foot, f.y1], stained = s.wall.layer !== layer.paint && s.wall.layer !== layer.metal, base = f.look ?? s.wall;
  for (const [a, r, end] of [[f.a0, f.r0, 0], [f.a1, f.r1, 1]] as const) { const t = r * Math.tan(Math.abs(a)); if (t > 1e-4) { const n = Math.max(1, Math.ceil(Math.abs(a) / 0.3)); for (let i = 1; i <= n; i++) us.push(end ? f.w - t * i / n : t * i / n); } }
  splitCovers(f,foot,us,ys);
  for (const p of openings) { us.push(p.u0, p.u1); ys.push(p.y0, p.y1); if (stained && !p.back && p.u1 - p.u0 < 6) ys.push(Math.max(foot + 0.01, p.y0 - 0.95)); }
  if (stained) for (const d of [0.4, 1.4, 3]) if (f.y1 - d > ys[0] + 1) ys.push(f.y1 - d);
  if (first > ys[0] + 0.5 && first < f.y1 - 0.5) ys.push(first);
  if (ground) for (const h of [0.12, 0.32, 0.62, 1.15]) if (f.y0 + h < f.y1 - 0.3 && !ys.some(y => Math.abs(y - f.y0 - h) < 0.04)) ys.push(f.y0 + h);
  // How long it has not been washed.
  const age = 0.25 + 0.6 * (Math.abs(Math.round(s.levels[0] * 97 + s.levels.length * 31 + s.bay * 1000)) % 100) / 100;
  // Seams of soft sealant: at the storeys and every few metres.
  const seamU: number[] = [], seamY: number[] = [], SEAM = 0.007;
  if (s.joints && !s.panels && !f.outline && f.gap > 0.6 && s.order !== "bands") { const k = Math.max(1, Math.round(usable / 3.4)); if (!f.curved) for (let i = 0; i <= k; i++) { const u = from + usable * i / k; if (u > 0.3 && u < f.w - 0.3 && !openings.some(p => u > p.u0 - 0.04 && u < p.u1 + 0.04)) seamU.push(u); } for (const y of s.levels.slice(1, -1)) if (y > f.y0 + 1 && y < f.y1 - 0.5 && !openings.some(p => y > p.y0 - 0.03 && y < p.y1 + 0.03)) seamY.push(y - 0.16); }
  for (const u of seamU) us.push(u - SEAM, u + SEAM); for (const y of seamY) ys.push(y - SEAM, y + SEAM);
  const clean = (v: number[]) => { v.sort((a, c) => a - c); return v.filter((x, i) => !i || x - v[i - 1] > 0.004); };
  const U = clean(us), Y = clean(ys), P = (u: number, y: number, w = 0): V3 => { const p = bend(f, u, w); return [p[0], y, p[1]]; }, ids = new Map<string, number>(), seam: Look = { ...look(0x3a3937, layer.paint, 0.9), cavity: 120, far: base };
  const drip = (u: number, y: number) => !stained ? 0 : Math.round(age * (openings.some(p => !p.back && Math.abs(y - p.y0) < 0.005 && u > p.u0 - 0.01 && u < p.u1 + 0.01) ? 190 : Math.max(0, 150 * (1 - (f.y1 - y) / 3) ** 1.5) || 0));
  // Cladding: as wide as goes into a bay, joints where the windows' edges are.
  const bays = Math.max(1, Math.round(usable / s.bay - 0.2)), joined = s.panels && !f.curved && f.gap > 0.6, up = s.levels[1], own = joined ? panelled(b, f, { w: s.order === "grid" || s.order === "wall" ? share(usable / bays, s.panels!.w) : s.panels!.w, h: s.panels!.h }, from, up) : undefined, low = s.slabs && s.foot.layer === layer.granite && !f.curved ? panelled(b, f, s.slabs, from, f.y0) : undefined, c0 = f.r0 * Math.tan(Math.abs(f.a0)), c1 = f.w - f.r1 * Math.tan(Math.abs(f.a1));
  const id = (u: number, y: number, m: Look, uv?: [number, number]) => { const k = `${u}|${y}|${m.layer}|${m.tint}|${uv ? 1 : 0}`; let i = ids.get(k); if (i === undefined) { const [x, z, nx, nz] = bend(f, u, 0); ids.set(k, i = b.vertex(x, y, z, nx, 0, nz, m === seam || !stained ? m : { ...m, extra: drip(u, y) }, ground ? Math.max(10, splash((y - f.y0 - 0.1) * 0.55)) : 10, undefined, uv?.[0], uv?.[1])); } return i; };
  const tri = f.outline && earcut(f.outline.flat());
  for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i + 1 < U.length; i++) {
    const u0 = U[i], u1 = U[i + 1], y0 = Y[j], y1 = Y[j + 1], cu = (u0 + u1) / 2, cy = (y0 + y1) / 2;
    if (openings.some(p => cu > p.u0 && cu < p.u1 && cy > p.y0 && cy < p.y1) || f.covered.some(c => cu > c[0] && cu < c[1] && cy > c[2] && cy < c[3])) continue;
    const m = (u1 - u0 < SEAM * 2.2 && seamU.some(u => Math.abs(u - cu) < SEAM)) || (y1 - y0 < SEAM * 2.2 && seamY.some(y => Math.abs(y - cy) < SEAM)) ? seam : cy < first && ground ? s.foot : base;
    if (!tri || f.outline!.length < 3) { const p = u0 > c0 - 1e-4 && u1 < c1 + 1e-4 ? m === s.foot ? low : m === base ? own : undefined : undefined, [a, c, d, e] = [id(u0, y0, m, p), id(u1, y0, m, p), id(u1, y1, m, p), id(u0, y1, m, p)]; b.idx.push(a, c, d, a, d, e); continue; }
    for (let t = 0; t < tri.length; t += 3) {
      let p = [tri[t], tri[t + 1], tri[t + 2]].map(k => f.outline![k]);
      if ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) < 0) p.reverse();
      for (const [axis, v, side] of [[0, u0, 1], [0, u1, -1], [1, Math.max(y0, f.y0), 1], [1, y1, -1]] as const) { const r: Pt[] = []; for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], da = (a[axis] - v) * side, dc = (c[axis] - v) * side; if (da >= 0) r.push(a); if (da > 0 !== dc > 0 && da !== 0 && dc !== 0) { const g = da / (da - dc); r.push([a[0] + (c[0] - a[0]) * g, a[1] + (c[1] - a[1]) * g]); } } p = r; if (p.length < 3) break; }
      if (p.length < 3) continue;
      const at = m === s.foot ? low : m === base ? own : undefined, v = p.map(([u, y]) => id(Math.round(u * 1000) / 1000, Math.round(y * 1000) / 1000, m, at));
      for (let k = 1; k + 1 < v.length; k++) if (v[0] !== v[k] && v[k] !== v[k + 1] && v[0] !== v[k + 1]) b.tri(v[0], v[k], v[k + 1]);
    }
    if (y0 < f.y0 && ground && y1 > f.y0) { const bottom = f.outline!.filter(p => p[1] < f.y0 + 0.1).map(p => p[0]); if (bottom.length > 1) { const a = Math.max(u0, Math.min(...bottom)), c = Math.min(u1, Math.max(...bottom)); if (c > a) b.quad(P(a, foot), P(c, foot), P(c, f.y0), P(a, f.y0), m); } }
  }
  void dice;
  for (const p of openings) {
    // The edge is worn round, then the wall goes in.
    const d = p.depth + 0.05, m: Look = { ...(p.y0 < first && ground ? s.foot : base), extra: 0 }, e = Math.min(0.014, d * 0.2), N: V3 = [f.nx, 0, f.nz];
    for (const [u0, y0, u1, y1, su, sy] of [[p.u0, p.y0, p.u0, p.y1, 1, 0], [p.u1, p.y1, p.u1, p.y0, -1, 0], [p.u0, p.y1, p.u1, p.y1, 0, -1], [p.u1, p.y0, p.u0, p.y0, 0, 1]] as const) {
      const S: V3 = [f.tx * su, sy, f.tz * su], k = sy > 0 ? { ...s.trim, extra: 0 } : m, v = (u: number, y: number, w: number, q: V3, c: number) => b.vertex(...P(u, y, w), ...q, k, c);
      const a = [v(u0, y0, 0, N, 20), v(u1, y1, 0, N, 20), v(u1 + su * e, y1 + sy * e, -e, S, 40), v(u0 + su * e, y0 + sy * e, -e, S, 40), v(u1 + su * e, y1 + sy * e, -d, S, 130), v(u0 + su * e, y0 + sy * e, -d, S, 130)];
      b.idx.push(a[0], a[2], a[1], a[0], a[3], a[2], a[3], a[4], a[2], a[3], a[5], a[4]);
    }
    if (p.back) b.quad(P(p.u0, p.y0, -p.depth), P(p.u1, p.y0, -p.depth), P(p.u1, p.y1, -p.depth), P(p.u0, p.y1, -p.depth), p.back);
  }
}

function entrance(b: Builder, city: City, q: Building, s: Style, f: Facet, y: number, h: number, open: Open, put: Put, dice: Dice, spots: Marks, rooms: Rooms, door?: number) {
  const some = dice.range(0.3, 0.7) * f.w, u = door ?? some, at = (w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w], g = Math.max(y, floor(city, ...at(0.6)));
  let deep = 0; while (deep < 2.4 && !city.buildingAt(...at(deep + 0.6)) && city.kindAt(...at(deep + 0.35)) === LOT) deep += 0.2;
  // A little roof over the door.
  const hood = (w: number, top: number) => { const p = (a: number, o: number): Pt => [f.x + f.tx * (u + a) + f.nx * o, f.z + f.tz * (u + a) + f.nz * o]; b.sweep(rail([p(-w / 2, -0.02), p(-w / 2, 0.85), p(w / 2, 0.85), p(w / 2, -0.02)], { radius: 0.08, tolerance: 0.003 }), rail([[-0.86, 0.1], [0, 0.07], [0, -0.03], [-0.86, -0.03]], { radius: 0.018 }), sheet(s.accent), { at: raise(top) }); }, tile = look(dice.pick([0x8c857b, 0x6e6a66, 0x9c7f6b, 0x4f4c4a, 0xa59b8a]), dice.pick([layer.paverSlab, layer.tileNicho, layer.stonePave]), 0.8);
  if (s.kind === "house") {
    const steps = deep > 1.5 && h > 2.75 ? 2 : 1, sill = g + (steps === 2 ? 0.27 : 0.14), sy = Math.min(1, (y + h - sill - 0.25) / kit["door.steel"].size![1]); if (sy < 0.8 || !open("door.steel", u, sill + 0.01, 1, sy, 0.08, dice.pick([0x5a4433, 0x3b3d40, 0x7b5a40, 0x8a8c8c]))) return;
    const out = Math.max(0.32, Math.min(0.95, deep - 0.35)), w = dice.range(1.4, 1.9); porch(b, city, f, u, w, out, sill, tile); spots.doors.push({ f, u, w: Math.max(w + 0.3, 1.6), out: out + 0.3 });
    if (dice.chance(0.6)) hood(w, sill + 2.33 * sy); if (dice.chance(0.8)) put("box.intercom", u + 0.75, sill + 1.25, 0); if (dice.chance(0.6)) put("lamp.wall", u - 0.72, sill + 1.85, 0);
    if (dice.chance(0.6)) put("foot.mat", u, sill + 0.002, 0.3, { sx: 0.95, sz: Math.min(1, out / 0.6), tint: dice.pick([0x6b5a45, 0x4d5b4a, 0x7a3a30, 0x55585c]) }); if (out > 0.5 && dice.chance(0.5)) put("foot.umbrellas", u - w / 2 + 0.18, sill, 0.04, { tint: dice.pick([0x2f4a7a, 0x8a2f34, 0xb9b2a4]) });
  } else if (f.w > 5 && open("door.auto", u, g + 0.05, 1, 1, 0.15)) {
    doorDecals(b,{...f, o:[f.x,0,f.z]},u,g+0.05,-0.15);
    // The hall behind it, and a frame of stone round it.
    room(b, f, shopPlan(f, u-1.7, u+1.7, (x,z) => within(q,x,z), rooms), g + 0.06, 2.8, "office", new Dice(q.id, 141), rooms);
    b.sweep(rail([[u - 1.12, g - 0.1], [u - 1.12, g + 2.88], [u + 1.12, g + 2.88], [u + 1.12, g - 0.1]]), rail([[0, -0.02], [0, 0.1], [0.05, 0.13], [0.26, 0.13], [0.3, 0.09], [0.3, -0.01]], { radius: i => i > 0 && i < 5 ? 0.012 : 0 }), s.dress.suit === "classic" ? s.dress.stone : s.accent, { at: { o: [f.x, 0, f.z], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] } });
    for (const e of [-1, 1]) put("glass.pane", u + e * 0.475, g + 0.05 + 1.07, -0.185, { sx: 0.89, sy: 2.02 }); put("glass.pane", u, g + 0.05 + 2.46, -0.2, { sx: 1.92, sy: 0.36 });
    const out = Math.max(0.3, Math.min(1.3, deep - 0.2)); porch(b, city, f, u, 2.7, out, g + 0.055, tile); spots.doors.push({ f, u, w: 3, out: 1.4 }); hood(3, g + 2.95); if (dice.chance(0.7)) put("box.mail", u + 1.75, g + 0.75, 0); put("lamp.wall", u + 1.25, g + 2.2, 0); if (out > 0.45) put("foot.mat", u, g + 0.057, Math.min(0.4, out / 2), { sx: 1.9, sz: Math.min(1.3, (out - 0.1) / 0.46), tint: 0x4a4c4e });
  }
}

function balcony(b: Builder, s: Style, f: Facet, k: number, y: number, h: number, open: Open, put: Put, dice: Dice) {
  const D = 1.25, u0 = 0.15, u1 = f.w - 0.15, L = u1 - u0, flats = Math.max(1, Math.round(L / s.flat)), fw = L / flats, side = Math.atan2(-f.tz, f.tx), p = (u: number, o: number): Pt => [f.x + f.tx * u + f.nx * o, f.z + f.tz * u + f.nz * o], R = s.shape.radius > 0.2 ? 0.45 : 0.05;
  // Slab and parapet go round the corners of the balcony in one piece.
  const rim = rail([p(u0, -0.03), p(u0, D), p(u1, D), p(u1, -0.03)], { radius: R, tolerance: 0.003 });
  b.sweep(rim, rail([[-D - 0.02, 0], [0, 0], [0, -0.17], [-D - 0.02, -0.17]], { radius: 0.012 }), s.trim, { at: raise(y) });
  if (s.balcony === "solid") { b.sweep(rim, rail([[-0.13, 0], [-0.13, 1.08], [0, 1.08], [0, -0.02]]), s.wall, { at: raise(y) }); b.sweep(rim, rail([[-0.155, 1.07], [-0.155, 1.125], [0.022, 1.125], [0.022, 1.07]], { radius: 0.012 }), COPING, { at: raise(y) }); }
  else {
    const piece = s.balcony === "bars" ? "balcony.bars" : "balcony.panel", m = Math.max(1, Math.round(L / 1.8)), sx = L / (m * 1.8);
    for (let i = 0; i < m; i++) put(piece, u0 + (i + 0.5) * 1.8 * sx, y, D - 0.05, { sx, tint: s.frame });
    for (const u of [u0 + 0.03, u1 - 0.03]) { const [x, z] = p(u, D / 2); b.put(piece, x, y, z, side + Math.PI / 2, { sx: (D - 0.08) / 1.8, tint: s.frame }); }
  }
  for (let i = 0; i < flats; i++) {
    const a = u0 + i * fw, key = new Dice(k, i, Math.round(f.x * 3), Math.round(f.z * 3));
    if (i) { put("balcony.partition", a, y, 0, { sy: Math.min(1.25, (h - 0.25) / 1.93), sz: 1.15, tint: s.frame }); put("pipe.down", a + 0.14, y, 0.02, { sy: h / 3, tint: s.pipe }); }
    open("win.sweep", a + fw * 0.32, y + 0.08, Math.min(1.1, fw * 0.5 / 1.75), Math.min(1.1, (h - 0.55) / 2), 0.09, undefined, 0.5);
    if (fw > 4.6) open(key.chance(0.5) ? "win.sweep" : "win.slide", a + fw * 0.74, y + (key.chance(0.5) ? 0.08 : 0.85), 0.95, Math.min(1, (h - 1.2) / 1.1), 0.09, undefined, 0.5);
    if (key.chance(0.75)) put("ac.small", a + fw * 0.52, y + 0.01, 0.02);
    if (key.chance(0.22)) put("balcony.laundry", a + fw * 0.34, y, 0.05, { tint: dice.pick([0x4a6a94, 0xa84a4a, 0xd9c9a0, 0x6f8f78, 0x2f3340]), sy: Math.min(1, (h - 0.2) / 2.45) });
    if (key.chance(0.3)) { put("leaf.mound1", a + fw * 0.6 + 0.6, y + 0.21, D - 0.4, { s: 0.5 }); put("prop.pot", a + fw * 0.6 + 0.6, y, D - 0.4, { s: 0.8, tint: dice.pick([0x8a4a33, 0x5b5a58, 0xb9b2a4]) }); }
    put("vent.hood", a + fw * 0.52, y + h - 0.45, 0);
  }
}

const named = new WeakMap<Builder, Set<string>>();
/** What a tenant puts over the wall of the house: boards, tiles, plaster, sheet metal. */
const facing = (d: Dice): Look => { const [hue, on, rough] = d.weigh([
  [2.4, [d.pick([0x7a5638, 0x4f3524, 0x9a744c, 0x2f2620]), layer.wood, 0.6]], [2, [d.pick([0x8a3a2a, 0xb9a88c, 0x5d6a6e, 0x2f4d44, 0xd9d3c6, 0x3a3c40]), layer.tileNicho, 0.45]], [2.4, [d.pick([0xe2ddd0, 0xc9bda6, 0xb98f5c, 0x7d3b30, 0x54606a, 0x8b8f7c]), layer.plaster, 0.85]],
  [2.4, [d.pick([0x26282b, 0x4a2622, 0x24384c, 0x2f463a, 0xd6d4cc, 0x8c8f90]), layer.paint, 0.45]], [1, [d.pick([0x8a4a38, 0x6e4032, 0xa89a86]), layer.brick, 0.8]]] as [number, [number, number, number]][]); return look(hue, on, rough); };

function shops(b: Builder, city: City, q: Building, s: Style, f: Facet, y: number, h: number, openings: Opening[], put: Put, dice: Dice, front: boolean, rooms: Rooms, stairs: Stair[]) {
  const base: V3 = [f.x, y, f.z], head = h - (s.canopy ? 0.32 : 0.12), most = Math.min(2.75, Math.max(2.1, head - 0.62)); let top = most;
  // Where another front with shops meets this one, both keep clear of the corner.
  const clear = (a: number, g?: Facet) => a > 0.3 && g && !g.curved && g.street > 0.5 && g.w > 1.7 ? a > 0.55 ? 0.38 : 0.2 : a < -0.3 ? 0.4 : 0.22;
  let u = Math.max(clear(f.a0, f.prev), f.r0 * Math.tan(Math.abs(f.a0)) + 0.1), end = f.w - Math.max(clear(f.a1, f.next), f.r1 * Math.tan(Math.abs(f.a1)) + 0.1);
  for (const c of f.covered) if (c[2] < y + 1) { if (c[0] + c[1] < f.w) u = Math.max(u, c[1] + 0.12); else end = Math.min(end, c[0] - 0.12); }
  const cut = (u0: number, u1: number, d: number, t = top) => openings.push({ u0, u1, y0: y + 0.04, y1: y + 0.04 + t, depth: d });
  if (end - u < 1.1) return;
  /** Height of the paving before the shop, which on a slope is not that of its floor. */
  const paved = (u: number, w: number) => floor(city, f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w) + 0.035;
  const fx = f.x + f.tx * f.w, fz = f.z + f.tz * f.w;
  const boards = city.around(Math.min(f.x, fx), Math.min(f.z, fz), Math.max(f.x, fx), Math.max(f.z, fz), 5).flatMap(t => t.signs);
  const layout = dice;
  const unit=broadShop(boards,f,u,end,y,h), start=u;
  const chain=fullStore(told(city,q)), sign=chain && tenantSign(boards,f,u,end,y,h);
  const store=chain && (!sign || sign.text===chain.caption) ? chain : undefined;
  const adjacent=[f.prev,f.next].filter((g):g is Facet=>!!g && !g.curved && g.street>.5);
  const reserved=signedReturns(boards,f,adjacent,y,h);
  // Stairs up to the other floors.
  if (!unit && !store && front && s.levels.length > 2 && f.w > 4.2 && y - paved(u + 0.73, 0.4) < 0.3) { const w = 1.5, sy = Math.min(1, (top - 0.1) / 2.12); stairs.push({u:u+.73, y:y+.04, top, sy}); cut(u + 0.25, u + 0.25 + 0.96, 0.35, 2.12 * sy); put("door.service", u + 0.73, y + 0.04, -0.35, { sy, tint: dice.pick([0x6a6d70, 0x4a3b30, 0x9a9b98]) }); if (dice.chance(0.6)) put("box.intercom", u + 1.36, y + 1.35, 0); u += w; }
  let lastBrand="",windowOrder=0;
  while (end - u > 1.1) {
    let dice = layout;
    const first = b.placed.length;
    // Each was fitted out by somebody else: how high its front is, what it is faced with, what board it could pay for.
    const fit = new Dice(q.id, Math.round(u * 10), 327), faced = f.w > 6 && fit.chance(0.55) ? facing(fit) : undefined; top = Math.max(2.1, most - fit.weigh([[5, 0], [2, 0.14], [2, 0.28], [1, 0.45]] as const));
    const lease = u===start ? unit : undefined;
    const left = end - u, w = lease ? lease.v-u+.16 : store || left < 6.6 ? left : Math.min(left - 2.6, fit.weigh([[3, 3.2], [4, 4.3], [3, 5.6], [1.4, 7.4]] as const) * dice.range(0.86, 1.14)), v = u + w - 0.16, high = y - Math.min(paved(u + 0.5, 0.4), paved(v - 0.5, 0.4)) > 0.3;
    // Where the street falls away before a shop there are only windows.
    const drawn = dice.weigh([[f.gap > 11 ? 8 : 5, "glass"], [(f.gap > 11 ? 0.5 : 1.5) * (1 - 0.6 * s.busy), "shutter"], [f.gap > 11 ? 1.6 : 2.4, "pub"], [1.2 - s.busy * 0.8, "panel"]] as const);
    let type = high && drawn !== "panel" ? "glass" : drawn;
    if (store) type="glass";
    if (lease || store) top=most;
    // A board of the survey hangs here already: the shop is what it says.
    const hung = lease?.sign ?? tenantSign(boards, f, u, v, y, h);
    const tenant=hung?.tenant;
    const showroom=hung&&storeFinish(hung.text,tenant);
    if(showroom)top=most;
    const brand=showroom&&hung?hung.text:"";
    windowOrder=brand&&brand===lastBrand?windowOrder+1:0;
    lastBrand=brand;
    // Decide the original bay and its entrance before fitting a tenant.
    // Supplying a name must not move the entrance to the other end.
    let { trade, name: say } = trading(layout, type === "pub" ? "food" : undefined);
    let there = named.get(b);
    if (!there) named.set(b, there = new Set());
    if (hung) {
      trade = tradeOf(hung.text) ?? trade;
      say = hung.text;
    } else if(store){
      say=store.caption; trade=tradeOf(say)??trade;
    } else {
      for (let k = 0; k < 9 && there.has(say); k++) ({ trade, name: say } = trading(fit, trade));
    }
    there.add(say);
    // A surveyed shop that has room for a window should not be randomly
    // boarded up. Put the window under the name and the door alongside it.
    const preferLeft = type === "shutter" && hung
      ? (hung.x-f.x)*f.tx + (hung.z-f.z)*f.tz > (u+v)/2 : type !== "shutter" && layout.chance(0.5);
    if (hung) dice = new Dice(q.id, f.x, f.z, u, 714);
    if (hung && (type === "shutter" || trade === "goods" || lease) && !high) type = "glass";
    if (type === "pub" && trade !== "food") type = "panel";
    // Keep the bay's profile and the opening width when refitting a shop.
    const openingTrade=trade;
    if(tenant)trade=tenantTrade(tenant);
    let display = high;
    let notch:Notch|undefined;
    if (type === "shutter") {
      shopFittings(b, f, base, { left: u, right: v, top, door: u, width: 0, trade, shutter: true, awning: false, frame: s.frame, busy: s.busy });
      const m = Math.max(1, Math.round((v-u) / 2.6)), pitch = (w - 0.2) / m;
      const tint = dice.pick([0xb9bdbd, 0x9fa6a4, 0xc9c4b4, 0x7d8a92, 0xa8a08e]);
      for (let i = 0; i < m; i++) {
        const x = (u+v)/2 + (i-(m-1)/2)*pitch;
        put("shop.shutter", x, y + 0.04, -0.06, { sx: pitch/2.6, sy: top/2.6, tint });
        shutterFittings(b,{...f,o:base},x,0.04,-0.06,pitch,top);
      }
      cut(u, v, 0.1);
    }
    else {
      const free = (x:number,z:number)=>within(q,x,z) && city.ground(x,z)+.1<y+.05;
      const limits=hung || !reserved.length ? rooms : [...rooms,...reserved];
      const covered=(centre:number)=>occludedApproach(f,centre,(x,z)=>within(q,x,z));
      const neighbour=(centre:number)=>occludedApproach(f,centre,(x,z)=>{
        const owner=city.buildingAt(x,z);
        return owner!==0 && owner!==q.id;
      });
      const hidden=!hung && !store && covered((u+v)*.5) && covered(u+.51) && covered(v-.51);
      const measured=hidden?undefined:shopPlan(f,u-.06,v+.06,free,limits);
      const initial=measured && !hung && !store ?
        protectShopReturn(f,measured,adjacent) : measured;
      const split=limits!==rooms && initial && !high && type==="pub" ?
        cornerPassage(f,u,v,free,limits,initial,1,preferLeft) : undefined;
      const plan=split?.plan ?? initial;
      const centered = lease && plan && plan.depth>=1.45 && !high &&
        (u+v-lease.door)/2>=plan.left && (u+v+lease.door)/2<=plan.right ? lease.door : 0;
      const coffee=trade==="food" && !cuisine(say,tenant) && cafeKind(say,tenant);
      const displayCase=(trade==="food" && (!!cuisine(say,tenant)||tenant==="diner"||tenant==="sushi"||tenant==="burgers")) || (trade==="clothes" && footwear(say,tenant));
      const narrow=type==="glass" && hung && openingTrade==="goods" && w>2.54 && w<=3;
      const width = centered || (type === "glass" && w > 3 ? 2 : narrow ? 1.46 : 1);
      const trimmed=plan && initial!==measured;
      let access = high ? undefined : centered ? (u+v-width)/2 : split?.at ?? shopAccess(plan,u,v,width,preferLeft);
      const reservedDoor=access;
      const blocked=(at:number)=>covered(at+width*.5)||neighbour(at+width*.5);
      let enclosed=false;
      if(access!==undefined && !split && !centered && blocked(access)){
        const other=shopAccess(plan,u,v,width,!preferLeft);
        if(other!==undefined && !blocked(other))access=other;
        else if(!hung && !store && neighbour(access+width*.5)){
          // A neighbouring building can close both ends of a bay.
          // Keep its window, leave this wedge free of street furniture.
          access=undefined;
          enclosed=true;
        }
      }
      display = access === undefined;
      if (display && !enclosed) type = "glass";
      const door = display ? 0 : width, side = access === u, bay=(v-u-door)/(centered?2:1);
      const panes=Math.max(1,Math.round(bay/1.6)), sx=bay/(panes*1.6), sy=top/2.7;
      const d0=access ?? u, p0=side?u+door:u, scale=door/2;
      const jamb = type === "pub" ? 0x3a2a20 : dice.pick(FRAMES);
      const dark=showroom?.frame??jamb;
      const sliding=door>1.4 || (door===1&&!!showroom);
      if (sliding) doorDecals(b,{...f, o:base},d0+scale,0.04,-0.2,scale,sy);
      const single=!sliding && door===1 && tenant!=="basement" && tenant!=="vacant" && trade!=="office";
      const joinery=single?new Dice(q.id,f.x,f.z,u,716).int(120):0;
      const kitchen=trade==="food"&&!coffee?smallKitchen(say,tenant):undefined;
      const face={...f,o:base};
      if(sliding)put("door.auto",d0+scale,y+.04,-.2,{sx:scale,sy,tint:dark});
      else if(!display){
        const tint=single ? doorFinish(trade,!!coffee,joinery,kitchen) : type==="pub" ? 0x5a3d29 : 0x5d6163;
        put("door.service",d0+.5,y+.04,-.2,{sy:Math.min(1.15,top/2.12),tint});
        if(single)shopDoor(b,face,d0+.5,top,trade,!!coffee,joinery,!!(hung||store),kitchen);
      }
      const tint = b.walkLighting && !hung && !store && trade==="food" && dumplingShop(say) ? DINING_GLASS :
        displayCase || coffee || kitchen || tenant==="jewels" || tenant==="optics" || tenant==="treats" || tenant==="bakery" ? DISPLAY_GLASS : storefrontGlass(trade);
      const pane = (u: number, v: number, w: number, h: number, d = -0.245) =>
        put("glass.pane", u, y + 0.04 + v * sy, d, { sx: w, sy: h * sy, tint });
      if (sx > 0.3) for (const begin of centered ? [u,d0+door] : [p0]) for (let i = 0; i < panes; i++) { const c = begin + (i + 0.5) * 1.6 * sx; put("shop.pane", c, y + 0.04, -0.2, { sx, sy, tint: dark }); pane(c, 1.47, 1.52 * sx, 2.38); }
      // Windows that do not go down to the ground.
      if (sx > 0.3 && !display && !displayCase && trade !== "clothes" && trade !== "goods" && fit.chance(faced ? 0.6 : 0.3)) { const height = fit.pick([0.34, 0.5, 0.66, 0.8]), sill=coffee||kitchen?Math.min(.34,height):height, e = p0 + panes * 1.6 * sx; b.slab(base, f.tx, f.tz, p0, e, 0.03, sill, -0.28, -0.07, faced ?? s.foot, { bevel: 0.008, skip: "bd" }); b.slab(base, f.tx, f.tz, p0, e, sill, sill + 0.03, -0.28, -0.045, look(dark, layer.metal, 0.45, 0.4), { bevel: 0.005, skip: "bd" }); }
      if (display) { /* window */ } else if (sliding) { for (const s of [-1, 1]) pane(d0 + scale*(1+s*.475), 1.07, .89*scale, 2.02, -.235); pane(d0+scale, 2.46, 1.92*scale, .36); } else b.slab(base, f.tx, f.tz, d0, d0 + 1, 0.04 + 2.12 * Math.min(1.15, top / 2.12), 0.06 + top, -0.27, -0.2, look(type === "pub" ? 0x5a3d29 : 0x5d6163, layer.paint, 0.5), { skip: "b" });
      const recess=centered && plan ? rearAisle(f,plan,[d0,d0+door],free,rooms) : undefined;
      if (trimmed && plan) {
        // The divider returns behind the corner pane, clear of its frame.
        for (const [a,c] of [[u-.065,plan.left+.012],[plan.right-.012,v+.065]]) {
          if(c-a>.055)b.slab(base,f.tx,f.tz,a,c,.033,top+.10,-.402,-.29,s.foot,{bevel:.006});
        }
      }
      const shopWindow:ShopWindow={ name: say, tenant, order:windowOrder, surveyed:!!(hung||store), passage: display ? undefined : [d0, d0 + door], recess,
          panes:trade==="salon" || trade==="clothes" || coffee || kitchen ? (centered ? [u,d0+door]:[p0]).map(start=>({start,pitch:1.6*sx,count:panes})) : undefined,
          leaseWidth:trimmed && measured ? measured.right-measured.left : undefined };
      room(b, f, plan, y + 0.05, top + 0.12, trade, dice, rooms, 1,shopWindow);
      if(split)room(b,f,split.wing,y+.05,top+.12,trade,new Dice(q.id,f.x,f.z,u,715),rooms,.87,{name:say,tenant,surveyed:!!(hung||store)});
      cut(u, v, 0.22);
      const aperture=openings[openings.length-1];
      if (type === "pub" && trade==="food" && tenant!=="burgers") {
        const fabric=dice.pick([0x1f2f55, 0x7a1f1c, 0x2c2a28, 0x5a2a52, 0xb9a27a]);
        const cloth=single && !coffee && !store && tenant!=="pasta" && !/\bBAR\b|パスタ|ピザ|イタリアン/i.test(say);
        if(cloth)noren(b,face,d0+.5,top,say,tenant,fabric,joinery);
        const lanterns=2+dice.int(3);
        if(!hung)for(let i=0;i<lanterns;i++){
          const tint=dice.pick([0xd4281c,0xe8d9b8,0xd4281c]);
          const at=side?u+1.38+i*.62:v-1.38-i*.62;
          if(cloth && at>=u+.235 && at<=v-.235)put("shop.lantern",at,y+top+.2,.04,{s:.9,tint});
        }
        if(dice.chance(.5)){
          const at=side?v-.4:u+.4,tint=dice.pick([0xc9a022,0xa52a20,0x2f5fa0]);
          if(!enclosed&&!coffee&&kitchen!=="curry"&&kitchen!=="sushi")put("prop.crates",at,paved(at,.3),.3,{tint});
        }
      }
      const awning = !store && type === "glass" && dice.chance(0.28) && top >= 2.54;
      if (awning) { const m = Math.max(1, Math.round((v - u) / 2)), tint = dice.pick([0x2f5a46, 0x8a2f28, 0xd8cdb4, 0x2a3f66, 0x3b3b3c]); if (!hung) for (let i = 0; i < m; i++) put("shop.awning", u + (i + 0.5) * (v - u) / m, y + top - 0.44, 0.01, { sx: (v - u) / m / 2, tint }); }
      const title = hung?.text || say;
      if(!store && tenant!=="vacant" && tenant!=="basement")windowNotice(b,f,y,{ tenant, start:p0, span:1.6*sx, panes, trade, name:title, surveyed:!!hung?.text,
        byLeft:side, entrance:!display, top });
      // Preserve the stock order on this run, even if the display
      // is inaccessible. A party wall must not re-roll later tenants.
      const at=enclosed?reservedDoor:access;
      const place = goods(b, city, f, u, v, at===undefined ? [0, 0] : [at,at+width],
        trade,s.busy,dice,put,paved,title,tenant,enclosed||!!showroom,
        trade==="clothes"&&plan&&!hung?adWindow(plan,shopWindow,face,top):undefined);
      if (!store && dice.chance(0.35)) {
        const a = u + dice.range(0.4, Math.max(0.41, w - 0.6)), o = dice.range(0.5, 0.9);
        const board = boardOf(trade, title,tenant);
        if (board && !display) place(a, 0.34, o, (at,y) => put(board,at,y,o));
      }
      if (dice.chance(0.3) && !displayCase && tenant!=="vacant") {
        const a = display ? u + 0.34 : d0 + (side ? door + 0.37 : -0.37);
        const s = dice.range(0.46,0.62), tint = dice.pick([0xffffff,0xe6ecd0,0xf4e8d8]);
        const pot = dice.pick([0x8a4a33,0x4b4a48,0xb9b2a4]);
        place(a, 0.255, 0.35, (at,y) => {
          put("leaf.mound1",at,y+0.27,0.35,{ s,tint }); put("prop.pot",at,y,0.35,{ tint:pot });
        });
      }
      const stock=door&&plan&&!enclosed&&!showroom?cargo(trade,title,tenant):undefined;
      if(stock)receiving(b,face,u,v,[d0,d0+door],stock);
      const steps=door?shopSteps(b,face,city,d0+scale,door):undefined;
      if(steps?.inset){
        notch={x:d0+scale,half:steps.half,drop:steps.drop};
        aperture.y0-=steps.drop+.035;
      }
      shopFittings(b, f, base, { left:u, right:v, top, door:d0, width:door, sliding, trade, shutter:false, awning:awning && !hung, frame:dark, busy:s.busy,inset:steps?.inset });
    }
    if(showroom){
      fitPortal(b,{...f,o:base},showroom,u,v,top,head);
    } else if (lease || store) {
      // A continuous rolled metal fascia between the full-height lintel
      // and the sign track. Do not leave the brick infill on a broad shop.
      const sill=look(store?.background??0x909596,layer.metal,.38,.46);
      b.slab(base,f.tx,f.tz,u-.01,v+.01,top+.04,Math.max(top+.08,head),-.01,.065,sill,{bevel:.009,skip:"b"});
    } else if (faced) {
      // Its own facing over the opening.
      if (head - top > 0.1) b.slab(base, f.tx, f.tz, u - 0.01, v + 0.01, top + 0.03, head, -0.02, 0.045, faced, { bevel: 0.006, skip: "b" });
    }
    // It stands on a sill of stone.
    graniteBase(b,base,f.tx,f.tz,u-.02,v+.02,look(dice.pick([0x55514d,0x76716b,0x3f3d3b,0x8a837a]),layer.granite,.6),notch);
    // The board over the shop, where its name goes.
    const lit = dice.pick([0x26282a, 0xe4e0d6, 0x7a2320, 0x27425f, 0x2f4a3a, 0xb8892f, 0x5a4636, 0xd9d9d6]);
    let hung0 = u, hung1 = v, above = Math.min(head, top + 0.98);
    if (head - top > 0.42) {
      // As wide as the shop and as high as there is room, or a low one, or a short one at one end of its front.
      const room = head - top - 0.14, how = fit.weigh([[4, "full"], [room > 0.62 ? 2.4 : 0, "low"], [w > 3.4 ? 2.6 : 0, "short"]] as const), high = how === "full" ? Math.min(room, fit.range(0.7, 1.2)) : how === "low" ? fit.range(0.38, 0.5) : Math.min(room, fit.range(0.5, 0.85)), lo = top + 0.14 + (room - high) * fit.pick([0, 0.5, 0.5, 1]), hi = lo + high, long = how === "short" ? (v - u) * fit.range(0.42, 0.74) : v - u - (faced ? 0.16 : 0), mid = (u + v) / 2 + (how === "short" ? (v - u - long - 0.16) / 2 * fit.pick([-1, 0, 1]) : 0); hung0 = mid - long / 2; hung1 = mid + long / 2; above = Math.min(head, hi + 0.03);
      if (!hung && store) {
        const p={o:[base[0]+f.nx*.068,base[1],base[2]+f.nz*.068] as V3,tx:f.tx,tz:f.tz,nx:f.nx,nz:f.nz};
        const hi=Math.min(head,top+.94),low=top+.133;
        b.slab(p.o,p.tx,p.tz,u+.014,v-.014,low,hi,-.015,.072,look(store.background,layer.metal,.46,.23),{skip:"b",bevel:.006});
        write(b,{...p,o:[p.o[0]+p.nx*.075,p.o[1],p.o[2]+p.nz*.075]},store.format,(u+v)/2,(low+hi)/2,
          Math.min(3.5,v-u-.136),(hi-low)*.46,{font:3,look:look(store.ink,EMISSIVE,.37,.4),raise:.023});
      } else if (!hung && dice.chance(type === "shutter" ? 0.7 : 1)) board(b, { o: faced ? [base[0] + f.nx * 0.045, base[1], base[2] + f.nz * 0.045] : base, tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, mid, (lo + hi) / 2, long, hi - lo, how === "low" ? 0.07 : 0.12, say, colours(dice), fontFor(say, dice), false, how === "low" ? "panel" : formFor(dice));
      else if (!hung) b.plate({ o: base, x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] }, (u + v) / 2, (lo + hi) / 2, v - u, hi - lo, 0, 0.1, 0.05, 0.012, look(lit, layer.paint, 0.5));
    }
    if (dice.chance(0.3) && !showroom) { const n = Math.max(1, Math.round((hung1 - hung0) / fit.range(1.3, 2.4))); for (let i = 0; i < n; i++) put("lamp.sign", hung0 + (i + 0.5) * (hung1 - hung0) / n, y + above, 0.02); }
    if (dice.chance(0.25)) put("box.camera", v - 0.1, y + top + 0.05, 0.01);
    // A flag or two over one shop and none over the next, and a post between two of them.
    if (s.dress.flags && !hung && !store && !s.canopy) { const own = new Dice(q.id, Math.round(u * 10), 253), m = own.weigh([[5, 0], [3, 1], [1.4, 2]] as const), tint = own.pick([0xc8302a, 0xf2efe8, 0x1f3f73, 0xd8a92a, 0x2c5a41, 0x3b3a3a, 0xe9e4da]); for (let i = 0; i < m; i++) put("flag.wall", u + (m === 1 ? own.range(0.12, 0.88) * w : own.range(0.08, 0.2) * w + i * w * 0.64), y + h + 0.5, 0, { tint }); }
    b.trace?.tag(b.placed, first, { tenant: {
      trade, name: hung?.text || say, sign: hung?.text || store ? "survey" : "generated", front: display && type !== "shutter" ? "display" : type,
    } });
    u += w; if (end - u > 1.1) b.slab(base, f.tx, f.tz, u - 0.17, u + 0.01, -0.3, head, -0.02, 0.07, s.dress.suit === "classic" ? s.dress.stone : s.foot, { bevel: 0.012, skip: "b" });
  }
  // One ledge over all of them.
  if (!s.canopy) { const a = f.r0 * Math.tan(Math.abs(f.a0)) + 0.02, e = f.w - f.r1 * Math.tan(Math.abs(f.a1)) - 0.02, P = (u: number): Pt => [f.x + f.tx * u, f.z + f.tz * u], cuts = f.covered.filter(c => c[2] < y + 1); if (!cuts.length && e - a > 1) b.sweep(rail([P(a), P(e)]), rail([[-0.02, 0.09], [0.17, 0.06], [0.17, 0.0], [0.13, -0.03], [0.08, -0.05], [-0.02, -0.05]], { radius: i => i > 0 && i < 5 ? 0.01 : 0 }), s.dress.suit === "classic" ? s.dress.stone : s.trim, { at: raise(y + h), caps: true }); }
}

/** Pipes, cables, meters and stairs: thick at the back, thin on the street. */
function services(b: Builder, city: City, q: Building, s: Style, f: Facet, street: boolean, put: Put, free: (u: number, y: number) => number, dice: Dice, /** No window there. */ wall: (u: number, half: number, y0: number, y1: number) => boolean) {
  if (f.w < 1.6 || f.y1 - f.y0 < 2.6 || s.kind === "glass" || s.kind === "tower") return;
  const n = s.levels.length - 1, base = Math.abs(f.y0 - q.base) < 1.2, run = (piece: string, at: number, tint?: number, from = 0) => { const half = piece === "pipe.duct" ? 0.25 : 0.07, u = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].map(o => at + o).find(u => u > half && u < f.w - half && wall(u, half, f.y0, f.y1) && /* From the ground to the roof, or not at all. */ s.levels.every((y, k) => k < from || k >= n || y < f.y0 - 0.5 || s.levels[k + 1] > f.y1 + 0.5 || free(u, y + 0.5) > 0.7)); if (u === undefined) return; let low = Infinity, high = -Infinity; for (let k = from; k < n; k++) { const h = s.levels[k + 1] - s.levels[k]; if (s.levels[k] < f.y0 - 0.5 || s.levels[k + 1] > f.y1 + 0.5) continue; if (free(u, s.levels[k] + 0.5) > 0.7) { put(piece, u, s.levels[k], 0, { sy: h / 3, tint }); low = Math.min(low, s.levels[k]); high = s.levels[k + 1]; const px = f.x + f.tx * u + f.nx * 0.3, pz = f.z + f.tz * u + f.nz * 0.3; if (k === 0 && piece === "pipe.down" && city.kindAt(px, pz) === LOT) put("foot.basin", u, floor(city, px, pz) + 0.02, 0.01, { tint }); } } if (piece === "pipe.down" && high > low) { const end = f.y1 - 0.42; if (end - high > 0.12) put(piece, u, high, 0, { sy: (end - high) / 3, tint }); hopper(b, f, u, Math.max(high, end), tint ?? 0xb9b4a8); }
    if (piece === "pipe.duct" && high > low) cowl(b, f, u, low, high, f.y1 - high < 1.2 ? Math.max(high, f.y1 + 0.9) : high); };
  if (dice.chance(0.8)) run("pipe.down", 0.16, s.pipe);
  if (f.w > 9 && dice.chance(0.6) && /* The next wall has its own just round the corner. */ f.a1 < 0.3) run("pipe.down", f.w - 0.16, s.pipe);
  if (street) return;
  const u = dice.range(0.5, f.w - 0.5);
  if (dice.chance(0.5)) run("pipe.cables", u);
  if (dice.chance(0.4) && s.kind !== "house") run("pipe.conduit", Math.min(f.w - 0.3, u + 0.5));
  if (s.kind === "zakkyo" && f.gap > 1.4 && dice.chance(0.5)) run("pipe.duct", Math.max(0.5, u - 0.7), undefined, 0);
  if (!base || f.gap < 1) return;
  const y = city.ground(f.x + f.tx * f.w / 2 + f.nx * 0.3, f.z + f.tz * f.w / 2 + f.nz * 0.3) + 0.1;
  if (dice.chance(0.7)) for (let i = 0; i < (s.kind === "house" ? 1 : 2 + dice.int(3)); i++) if (0.6 + i * 0.5 < f.w && wall(0.6 + i * 0.5, 0.2, y + 0.2, y + 0.8)) put("box.gas", 0.6 + i * 0.5, y + 0.25, 0);
  if (dice.chance(0.7)) for (let i = 0; i < (s.kind === "house" ? 1 : 2 + dice.int(3)); i++) if (f.w - 0.6 - i * 0.26 > 0.5 && wall(f.w - 0.6 - i * 0.26, 0.13, y + 1.5, y + 2.1)) put("box.power", f.w - 0.6 - i * 0.26, y + 1.6, 0);
  if (s.kind === "house" && dice.chance(0.7)) { if (wall(f.w * 0.62, 0.25, y + 0.5, y + 1.3)) put("box.heater", f.w * 0.62, y + 0.6, 0); put("ac.unit", f.w * 0.35, y + 0.13, 0.08); put("foot.feet", f.w * 0.35, y + 0.033, 0.06); }
  if (s.kind === "zakkyo" && f.gap > 2.4 && f.w > 5.5 && n > 2 && dice.chance(0.6)) for (let k = 0; k < n - 1; k++) put("stair.steel", f.w / 2, s.levels[k], 0.08, { sy: (s.levels[k + 1] - s.levels[k]) / 3, tint: dice.pick([0x8a8f90, 0x8a8f90, 0x5e6b62]) });
  if (dice.chance(0.3)) { const what = dice.pick(["prop.bags", "prop.cartons", "prop.crates"]); put(what, dice.range(1, f.w - 0.8), y, 0.55, { tint: dice.pick(what === "prop.bags" ? BAGS : [0x3b5f8a, 0xd8d8d4, 0x8a7a30]) }); }
}

// ---- roofs

function roofs(b: Builder, city: City, q: Building, look0: Look, dice: Dice, s: Style | undefined, all: Volume[]) {
  const top = q.base + q.height, tiled = cover(q), sheet = (ring: Pt[], holes: Pt[][], y: number, m: Look) => { const lift = (p: Pt[]) => Float32Array.from(p.flatMap(([x, z]) => [x, y, z])); b.sheet([lift(ring), ...holes.map(lift)], m); };
  const flat: { ring: Pt[]; y: number }[] = [];
  if (q.surfaces.some(r => r.roof)) for (const r of q.surfaces) { if (!r.roof) continue; let lo = Infinity, hi = -Infinity; for (let i = 1; i < r.rings[0].length; i += 3) { lo = Math.min(lo, r.rings[0][i]); hi = Math.max(hi, r.rings[0][i]); } const level = hi - lo < 0.25, ring: Pt[] = []; for (let i = 0; i < r.rings[0].length; i += 3) ring.push([r.rings[0][i], r.rings[0][i + 2]]); b.sheet(r.rings, level ? look0 : tiled, level ? 0 : -0.012); if (!level && tiled.layer === layer.metal) b.sheet(r.rings, look(0xa89a86, layer.wood, 0.7), -0.4, true); if (level) flat.push({ ring, y: hi }); else if (r.rings.length === 1 && tiled.layer !== layer.metal) { const v: V3[] = []; for (let i = 0; i < r.rings[0].length; i += 3) v.push([r.rings[0][i], r.rings[0][i + 1], r.rings[0][i + 2]]); lay(b, v, tiled.layer === layer.roofTile ? "tile" : "slate", { ...tiled, layer: layer.concrete }, dice); } }
  else if (!all.length) { for (const p of q.polygons) sheet(simplify(p[0]), p.slice(1).map(simplify), top, look0); return; }
  if (!s) return;
  const own = all.find(v => v.role === "body")?.ring;
  if (!q.surfaces.length && s.kind === "house" && own && q.polygons.length === 1 && own.length === 4 && pitched(b, own, top, dice, tiled, s.wall)) return;
  for (const v of all) if (v.ring) { if (v.role !== "body" || !q.surfaces.length) sheet(v.ring, v.holes ?? [], v.y1, v.role === "bay" || v.role === "core" ? s.trim : look0); if (v.role === "body" || v.role === "top") flat.push({ ring: v.ring, y: v.y1 }); }
  // Parapets run round, with their coping, on the walls that end at a flat roof.
  for (const v of all) {
    const heights = [...new Set(v.facets.filter(f => !f.outline).map(f => Math.round(f.y1 * 20) / 20))], e = v.role === "house" ? 0.22 : v.role === "bay" ? 0.05 : v.role === "core" ? 0.3 : s.edge, wall = v.role === "core" ? s.accent : s.wall, thick = v.role === "house" ? 0.1 : 0.16;
    for (const y of heights) {
      const ringed = !!v.ring || flat.some(r => Math.abs(r.y - y) < 0.3), top0 = y + (ringed ? e : 0), wide = (f: Facet) => f.street > 0.35 || (!!f.curved && f.gap > 3) || f.gap > 5;
      if (v.role !== "house" && s.kind !== "house" && v.role !== "bay" && !(s.cornice && s.dress.suit === "classic") && !(s.skin?.crown && y > top - 3)) for (const street of [true, false]) for (const r of runs(v.facets.filter(f => Math.abs(f.y1 - y) < 0.06), y - 0.02, f => f.gap > 0.5 && wide(f) === street)) {
        const head = Math.max(...r.list.map(f => s.heads.get(f) ?? f.y0)), hung = r.list.some(f => hungOn(city, f).some(g => g[3] > y - 2)), low = crown(b, s.finish, r, top0, head, wall, { street, closed: ringed, thick, covered: hung || !!s.fins || !!s.skin || v.role === "core", open: !!s.fins || !!s.skin || v.role === "core" }); for (const f of r.list) s.tops.set(f, low);
      }
      if (!ringed) continue;
      const slope = v.role === "body" && y < top - 1 && !q.surfaces.length;
      for (const { path } of runs(v.facets.filter(f => Math.abs(f.y1 - y) < 0.06), y - 0.02, () => true)) {
        const at = raise(y); b.sweep(path, rail([[0, e], [0, 0]]), wall, { at }); b.sweep(path, rail([[-thick, 0], [-thick, e]]), { ...wall, cavity: 60 }, { at });
        if (s.cornice && v.role !== "house" && v.role !== "bay") { const c = s.cornice; b.sweep(path, rail([[-0.02, e + 0.005], [c, e], [c, e - 0.09], [c * 0.72, e - 0.13], [c * 0.4, e - 0.24], [c * 0.16, e - 0.27], [-0.02, e - 0.36]], { radius: 0.022, tolerance: 0.002 }), s.trim, { at }); }
        const o = (s.cornice && v.role !== "house" && v.role !== "bay" ? s.cornice : 0) + 0.03; b.sweep(path, rail([[-thick - 0.03, e - 0.03], [-thick - 0.03, e + 0.035], [o, e + 0.05], [o, e - 0.03], [o - 0.02, e - 0.03]], { radius: 0.01 }), COPING, { at });
      }
      if ((slope || (e < 0.7 && q.height > 9 && dice.chance(0.5))) && v.role !== "house" && v.role !== "core" && v.role !== "bay" && s.kind !== "house") for (const f of v.facets) { if (f.outline || f.w < 2 || Math.abs(f.y1 - y) > 0.06) continue; const n = Math.max(1, Math.round((f.w - 0.9) / 2)), sx = (f.w - 0.9) / (n * 2); for (let i = 0; i < n; i++) { const u = 0.45 + (i + 0.5) * 2 * sx; b.put("roof.rail", f.x + f.tx * u - f.nx * 0.45, f.y1, f.z + f.tz * u - f.nz * 0.45, Math.atan2(-f.tz, f.tx), { sx }); } }
    }
  }
  for (const v of all) if (v.role === "body" || v.role === "top") for (const f of v.facets) if (f.outline && f.outline.length > 3 && f.gap > 0.5) ridges(b, s.finish, f, (u, y) => inside(f.outline!, u, y));
  if (s.kind === "house") { if (dice.chance(0.4) && flat.length) { const r = flat[0].ring; b.put("roof.antenna", r[0][0] * 0.6 + r[2][0] * 0.4, flat[0].y, r[0][1] * 0.6 + r[2][1] * 0.4, dice.range(0, 6)); } return; }
  for (const r of flat) equip(b, city, q, s, r, all.flatMap(v => v.role === "body" || v.role === "top" ? v.facets : []), dice, (x, z) => all.some(v => v.ring && v.y0 > r.y - 0.5 && v.y1 > r.y + 0.5 && [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([a, c]) => inside(v.ring!, x + a, z + c))));
  const hut = all.find(v => v.role === "house"); if (hut) { const g = hut.facets.filter(f => f.w > 1.4).sort((a, c) => a.w - c.w)[0]; if (g && hut.y1 - hut.y0 > 2) rungs(b, g, g.w * 0.5, hut.y0 + 0.1, hut.y1 + 0.9, 0.16, ZINC, false); const f = [...hut.facets].sort((a, c) => c.w - a.w)[0]; b.put("door.steel", f.x + f.tx * f.w * 0.5 + f.nx * 0.01, hut.y0 + 0.07, f.z + f.tz * f.w * 0.5 + f.nz * 0.01, Math.atan2(-f.tz, f.tx), { tint: 0x8d9294 }); }
}
// Share placement with the distant boxes, including the survey's individual
// roof heights. A replacement casing has to fit precisely over its proxy.
function onSurveyedRoofs(some: Builder, city: City, q: Building, style: Style) {
  for (const r of q.surfaces) if (r.roof && r.rings[0].length >= 12) { const R = r.rings[0], ring: Pt[] = []; let lo = Infinity, hi = -Infinity; for (let i = 0; i < R.length; i += 3) { ring.push([R[i], R[i + 2]]); lo = Math.min(lo, R[i + 1]); hi = Math.max(hi, R[i + 1]); } if (hi - lo < 0.25 && Math.abs(areaOf(ring)) > 60) equip(some, city, q, style, { ring, y: hi }, [], new Dice(q.id, Math.round(hi * 3), 7), () => false); }
}
export function measuredRoofEquipment(city: City, q: Building) {
  // Above 62 m the equipment layout depends on the building ID, not the
  // street outlook. The small station pack does not need a city-wide raster.
  if (q.height <= 62) return [];
  const style = choose(q, city, { width: 16, street: false, corner: false, lift: 0 }, new Dice(q.id, 11), undefined, 0);
  const some = new Builder(0, 0);
  onSurveyedRoofs(some, city, q, style);
  return some.placed.flatMap(({ x, y, z, turn, piece }) => {
    const box = BOXES[piece];
    if (!box || y < q.base + 12) return [];
    const [width, height, depth] = box;
    return [{ x, y, z, turn, piece, width, height, depth }];
  });
}

function equip(b: Builder, city: City, q: Building, s: Style, r: { ring: Pt[]; y: number }, walls: Facet[], dice: Dice, taken0: (x: number, z: number) => boolean) {
  const p = r.ring;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, area = 0, best = 0, tx = 1, tz = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); area += (a[0] * c[1] - a[1] * c[0]) / 2; if (l > best) { best = l; tx = (c[0] - a[0]) / l; tz = (c[1] - a[1]) / l; } x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); }
  area = Math.abs(area);
  if (area < 22) return;
  const turn = Math.atan2(-tz, tx), taken: [number, number, number][] = [];
  const room = (x: number, z: number, rad: number) => { if (!inside(p, x, z) || taken0(x, z) || taken0(x + rad, z) || taken0(x - rad, z) || taken0(x, z + rad) || taken0(x, z - rad) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad)) return false; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], dx = c[0] - a[0], dz = c[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < rad + 0.4) return false; } return true; };
  const find = (rad: number): [number, number] | undefined => { for (let i = 0; i < 14; i++) { const x = dice.range(x0, x1), z = dice.range(z0, z1); if (room(x, z, rad)) { taken.push([x, z, rad]); return [x, z]; } } return undefined; };
  const set = (piece: string, rad: number, chance: number, more = {}) => { if (!dice.chance(chance)) return; const at = find(rad); if (at) b.put(piece, at[0], r.y, at[1], turn + dice.int(4) * Math.PI / 2, more); };
  const big = s.kind !== "flats" && s.kind !== "hotel";
  // Over the front, where one sees it from below: a deck with the greatest of the machines behind its blades.
  const e = new Dice(q.id, Math.round(r.y * 2), 187), m = steelOf(e), local = (x: number, z: number): Pt => [x * tx + z * tz, z * tx - x * tz], world = (u: number, w: number): Pt => [u * tx - w * tz, u * tz + w * tx];
  if (big && s.kind !== "house" && s.kind !== "tower" && s.kind !== "glass" && area > 62 && q.height > 10 && e.chance(area > 110 ? 0.55 : 0.42)) for (const f of walls.filter(f => f.street > 0.5 && !f.curved && !f.outline && f.w > 5.4 && f.y1 - r.y > -0.3 && /* The survey's walls go up to the edge of the parapet. */ f.y1 - r.y < 2.2 && city.buildingAt(f.x + f.tx * f.w / 2 - f.nx * 2, f.z + f.tz * f.w / 2 - f.nz * 2) === q.id).sort((a, c) => c.w - a.w).slice(0, 2)) {
    const w = Math.min(f.w - 1.6, e.range(5, 10.5)), dep = area > 110 ? e.range(3, 4) : e.range(2.2, 2.8), up = Math.max(0, f.y1 - r.y) + e.weigh([[2, 0.5], [2, 1.4], [2, 2.4]] as const), u = f.w / 2 + e.range(-1, 1) * (f.w - 1.6 - w) / 2, back = 0.75 + dep / 2, c: Pt = [f.x + f.tx * u - f.nx * back, f.z + f.tz * u - f.nz * back]; let ok = true;
    for (let i = 0; ok && i <= 4; i++) for (const o of [-dep / 2 - 0.1, 0, dep / 2 + 0.3]) { const a = (i / 4 - 0.5) * (w + 0.4), x = c[0] + f.tx * a + f.nx * o, z = c[1] + f.tz * a + f.nz * o; if (!inside(p, x, z) || taken0(x, z)) ok = false; } if (!ok) continue;
    platform(b, { x: c[0], z: c[1], tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, w, dep, r.y, up, e.chance(0.62) ? e.range(1.5, 2.3) : 0, m, e); s.decked = true;
    const n = Math.floor((w - 0.6) / 1.45), turn = Math.atan2(-f.tz, f.tx); for (let i = 0; i < n; i++) if (e.chance(0.88)) { const a = (i - (n - 1) / 2) * 1.45; b.put("roof.condenser", c[0] + f.tx * a - f.nx * 0.35, r.y + up + 0.01, c[1] + f.tz * a - f.nz * 0.35, turn); }
    for (let i = 0; i <= 3; i++) taken.push([c[0] + f.tx * (i / 3 - 0.5) * w * 0.8, c[1] + f.tz * (i / 3 - 0.5) * w * 0.8, dep / 2 + 0.5]); break;
  }
  const rows = big ? Math.min(9, Math.floor(area / 55)) : 0, down = rows ? find(1) : undefined, H = down && local(...down); if (down) hutch(b, down[0], down[1], r.y, tx, tz, s.wall);
  for (let k = 0; k < rows; k++) { const at = find(2.3); if (!at) break; const n = 2 + dice.int(3); for (let i = 0; i < n; i++) b.put("roof.condenser", at[0] + tx * (i - (n - 1) / 2) * 1.35, r.y, at[1] + tz * (i - (n - 1) / 2) * 1.35, turn);
    // Their pipes run behind them, then across to where they go down.
    if (!H) continue; const [a, c] = local(...at), side = H[1] > c ? 1 : -1, v = c + side * 0.62, far = Math.abs(H[1] - v) > 0.9, line = (far ? [[a - Math.sign(H[0] - a || 1) * (n - 1) * 0.67, v], [H[0] + (k % 3 - 1) * 0.3, v], [H[0] + (k % 3 - 1) * 0.3, H[1] - side * 0.3]] : [[a, v], [H[0] - Math.sign(H[0] - a) * 0.5, v]]) as Pt[], pts = line.map(q => world(...q)); let ok = true;
    for (let i = 1; ok && i < pts.length; i++) for (let t = 0; t <= 1; t += 0.1) { const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; if (!inside(p, x, z) || taken0(x, z) || taken.some(o => o !== taken[0] && Math.hypot(o[0] - x, o[1] - z) < o[2] - 1.2 && Math.hypot(o[0] - at[0], o[1] - at[1]) > 0.1 && o[2] > 1)) { ok = false; break; } }
    if (ok && Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) > 0.5) pipes(b, pts, r.y, 1 + n, e.pick([0.045, 0.06, 0.08]), PIPE); }
  set("roof.tank", 1.9, q.height > 12 ? 0.55 : 0.15); set("roof.cubicle", 1.9, big && area > 120 ? 0.7 : 0.15); if (big && area > 350) { set("roof.tower", 1.6, 0.6); set("roof.tower", 1.6, 0.4); }
  set("roof.antenna", 0.6, 0.6); set("roof.dish", 0.6, 0.35); set("roof.solar", 1.3, 0.15); for (let k = 0; k < Math.min(6, area / 40); k++) set("roof.vent", 0.3, 0.6);
}

