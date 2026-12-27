// Railways over streets: what one sees of them from below. Girders and cross-beams under each track, pipes and lamps between
// them, the walls that they rest on, columns along the kerbs, and along both sides a fascia: near a station boards against the
// noise with its name on them, elsewhere the plates of a girder or a parapet of concrete.
import { noise } from "@threert/sculpt";
import { EMISSIVE, layer } from "../layers.ts";
import { fraction, look, type Builder, type Look, type V3 } from "./build.ts";
import { RUST, SOOT, STEEL_PAINT, bolt, coated, folded, girder, ramp, spread, streaks, stuck, uneven, written, type Place } from "./craft.ts";
import { Dice, ISLAND, ROAD, WALK, type City } from "./data.ts";
import { write } from "./text.ts";

/** A place on a track, as rail.ts has them. */
export type Post = { x: number; y: number; z: number; rx: number; rz: number; s: number; left: number; right: number; openL: boolean; openR: boolean; ground: number; over: boolean };
/** A run of posts from wall to wall over a street. */
export type Span = { from: number; to: number; /** Metres. */ length: number; seed: number; kind: "boards" | "plates" | "concrete"; text: string; steel: Look; walls: "ribs" | "tiles" | "cast" };
/** Top of the deck's steel and underside of the girders, from the top of the rails. */
export const DECK = -0.62, LOW = -1.95;
const LETTERS = look(0x1f6b46, layer.paint, 0.5), BAND: [number, number, number] = [96, 158, 132];

type Station = { name: string; by: string; subway: boolean; x: number; z: number };
const known = new WeakMap<City, Station[]>(), stations = (city: City): Station[] => { let l = known.get(city); if (!l) known.set(city, l = city.read("facts.json").flatMap(f => f.stations as Station[])); return l; };

const JR = /東日本旅客|^JR|JR東/, /** Lines that are JR's: their bridges bear the names of its stations. */ OWN = /山手|中央|総武|京浜東北|東海道|東北|埼京|常磐|湘南|横須賀|新幹線|緩行|快速|貨物|JR/;
/** The bridges of a track. Tracks side by side get the same kind, as they were built together. */
export function spans(city: City, posts: Post[], bridge: boolean, line: string): Span[] {
  const out: Span[] = []; let from = -1;
  for (let i = 0; i <= posts.length; i++) {
    const is = i < posts.length && (bridge || posts[i].over) && posts[i].y - posts[i].ground > 3.2; if (is && from < 0) from = i; if (is || from < 0) continue;
    const a = posts[from], c = posts[i - 1], length = c.s - a.s, m = posts[(from + i - 1) >> 1]; if (length > 5) {
      const place = [Math.round(m.x / 45), Math.round(m.z / 45)], seed = place[0] * 131 + place[1] * 17, d = new Dice(...place, 5), near = stations(city).filter(s => !s.subway).map(s => ({ s, far: Math.hypot(s.x - m.x, s.z - m.z) })).filter(o => o.far < 420 && (!OWN.test(line) || JR.test(o.s.by))).sort((p, q) => p.far - q.far)[0]?.s, jr = near && JR.test(near.by);
      const kind = near ? "boards" : d.weigh([[5, "plates"], [2, "concrete"]] as const); out.push({ from, to: i - 1, length, seed, kind, text: near ? `${jr ? "JR" : ""}${near.name.replace(/[(（].*$/, "")}駅` : line, steel: d.pick(STEEL_PAINT), walls: d.weigh([[near ? 5 : 1, "ribs"], [2, "tiles"], [3, "cast"]] as const) });
    }
    from = -1;
  }
  return out;
}
/** What the tubes under a bridge give together, some 70 lx on the road. */
const TUBES = look(0xf3f6ff, EMISSIVE, 0.5, 0.15);
const CREAM = look(0xb1b4ab, layer.paint, 0.55), CAP = look(0xa9adab, layer.metal, 0.5, 0.35), RIB = look(0x9fa4a2, layer.metal, 0.5, 0.4), SKIRT = look(0xa8adab, layer.paint, 0.55), CAST = look(0x9c988e, layer.concreteWorn, 0.92), PIPE = look(0x83867f, layer.metal, 0.6, 0.4), LAMP = look(0xf4f7ff, EMISSIVE, 0.4, 1), CASE = look(0xc9ccc8, layer.paint, 0.5), DARK = look(0x3c3a37, layer.tileBorder, 0.7), TILE = look(0xb7b4a6, layer.tile45, 0.4), RIBBED = look(0xb0ada0, layer.paint, 0.6);

/** The piece between two posts of a bridge: what is under it, and its fascia on the sides that are open. */
/** A wall that was cast against boards: their joints, the holes of the ties that held them, a groove every few metres; water has run down from its
 *  top and out of its drains, the foot is dark, and here and there somebody has painted over what others had sprayed. `off`: metres along the whole wall. */
export function cast(b: Builder, P: Place, L: number, foot: (u: number) => number, crest: (u: number) => number, off: number, seed: number, flip: boolean, /** Heights of the drains over the foot. */ drain = 0.55) {
  const J = 1.8, K = 0.9, G = 9, low = Math.min(foot(0), foot(L)) - 0.5, top = Math.max(crest(0), crest(L)), us = spread(0, L, 0.3, Array.from({ length: Math.ceil(L / J) + 2 }, (_, k) => (Math.ceil(off / J) + k) * J - off).flatMap(u => [u - 0.012, u - 0.004, u + 0.004, u + 0.012]).filter(u => u > 0.001 && u < L - 0.001)), rows = [low, ...Array.from({ length: Math.ceil((top - low) / 0.3) - 1 }, (_, k) => low + (k + 1) * 0.3), top], span = top - low, h = (u: number, v: number) => { const t = (v - low) / span; return low + (crest(u) - low) * t; };
  const shade = (u: number, v: number): Look => {
    const o = u + off, down = crest(u) - v, up = v - foot(u), f = fraction(o / J), luck = (n: number) => fraction(Math.sin(n * 12.9 + seed * 3.7) * 437.5), panel = luck(Math.floor(o / J) * 7 + Math.floor(v / K)), P2 = Math.floor(o / 2.7), joint = Math.min(f, 1 - f) * J < 0.006 ? 1 : 0, run = streaks(o, down, seed, 2.6), wet = ramp(0.8, 0.02, up) * (0.5 + 0.5 * noise(o * 2.1, 0, seed + 8)), hole = Math.abs(fraction(o / 3 + 0.5) - 0.5) * 3, leak = up < drain ? ramp(0.13, 0.02, hole + 0.05 * (noise(o * 9, v * 2, seed + 3) - 0.5)) : 0, patch = luck(P2 + 0.5) > 0.7 && fraction(o / 2.7) > 0.12 && fraction(o / 2.7) < 0.5 + 0.4 * luck(P2 + 0.25) && up > 0.3 + 0.3 * luck(P2 + 0.75) && up < 1.3 + 0.8 * luck(P2 + 0.125) ? 1 : 0;
    const by = (0.94 + 0.16 * (panel - 0.5) * 2) * uneven(o * 0.3, v * 0.5, seed, 0.1) * (1 - 0.34 * run - 0.16 * wet - 0.3 * leak) * (patch ? 1.13 : 1);
    return coated(CAST, by, 0.08 + 0.55 * run * (patch ? 0.3 : 1) + 0.5 * wet + 0.4 * leak + 0.8 * joint, SOOT, 0.22 * Math.max(run, leak));
  };
  // Each row of boards ends in a line of its own.
  folded(b, (u, v, w) => P(u, h(u, v), w), us, rows.map((v): [number, number] => [v, 0]), (u, v) => shade(u, h(u, v)), flip);
  const dark = coated(CAST, 0.42, 0.9), lip = coated(CAST, 0.7, 0.5), strip = (u0: number, u1: number, v0: number, v1: number, w: number, m: Look) => { const q = [P(u0, v0, w), P(u1, v0, w), P(u1, v1, w), P(u0, v1, w)] as const; if (flip) b.quad(q[1], q[0], q[3], q[2], m); else b.quad(q[0], q[1], q[2], q[3], m); }, disc = (u: number, v: number, r: number, w: number, m: Look) => { const N = 8, q = Array.from({ length: N }, (_, i) => P(u + Math.cos(i / N * 6.2832) * r, v + Math.sin(i / N * 6.2832) * r, w)); for (let i = 1; i + 2 < N; i += 2) if (flip) b.quad(q[0], q[i + 2], q[i + 1], q[i], m); else b.quad(q[0], q[i], q[i + 1], q[i + 2], m); if (N % 2 === 0) { const [x, y, z] = [q[0], q[N - 2], q[N - 1]]; if (flip) b.quad(x, z, y, x, m); else b.quad(x, y, z, x, m); } };
  for (let k = Math.ceil((low - 0) / K); k * K < top; k++) { const v = k * K; for (let i = 0; i + 1 < us.length; i++) if (v > foot(us[i]) - 0.05 && v < crest(us[i]) - 0.04 && us[i + 1] - us[i] > 0.02) strip(us[i], us[i + 1], v - 0.0035, v + 0.0035, 0.0012, lip); for (let i = Math.ceil(off / 0.6 - 0.5); (i + 0.5) * 0.6 - off < L; i++) { const u = (i + 0.5) * 0.6 - off; for (const e of [0.22, 0.68]) if (u > 0.03 && v + e > foot(u) + 0.1 && v + e < crest(u) - 0.12) disc(u, v + e, 0.0135, 0.0014, dark); } }
  for (let k = Math.ceil(off / G); k * G - off < L; k++) { const u = k * G - off; if (u > 0.02) strip(u - 0.011, u + 0.011, foot(u) - 0.2, crest(u) - 0.01, 0.0018, dark); }
}
export function overhead(b: Builder, city: City, posts: Post[], i: number, span: Span) {
  const p = posts[i], q = posts[i + 1], L = q.s - p.s, s0 = p.s - posts[span.from].s, steel = span.steel, d = new Dice(span.seed, i, 3), mid = span.length / 2;
  const at = (u: number, f: number, v: number): V3 => [p.x + (q.x - p.x) * f + (p.rx + (q.rx - p.rx) * f) * u, p.y + (q.y - p.y) * f + v, p.z + (q.z - p.z) * f + (p.rz + (q.rz - p.rz) * f) * u];
  // Two girders under the rails, their webs stiffened; what they have been through shows below each joint.
  const age = (m: Look, u: number, v: number, seed: number): Look => { const run = streaks(u, Math.max(0, -v - 0.1), seed, 1.1), rust = ramp(0.35, 0.75, noise(u * 1.7, v * 3.1, seed + 9)) * ramp(-1.25, -1.8, v); return coated(m, uneven(u * 0.4, v, seed, 0.12) * (1 - 0.35 * run), 0.2 + 0.55 * run + 0.25 * ramp(-1.2, -1.85, v), RUST, rust * 0.15); };
  for (const u of [-0.86, 0.86]) {
    girder(b, at(u, 0, DECK), at(u, 1, DECK), 0.38, DECK - LOW, 0.045, (s, v, side) => age(steel, s0 + s, v + DECK, span.seed + side + u * 7), 0.5);
    for (let k = Math.ceil(s0 / 1.25 - 1e-6); k * 1.25 < s0 + L - 1e-6; k++) { const f = (k * 1.25 - s0) / L, o = at(u, f, LOW + 0.05), tx = (q.x - p.x) / L, tz = (q.z - p.z) / L; b.slab(o, tx, tz, -0.007, 0.007, 0, DECK - LOW - 0.1, -0.17, 0.17, coated(steel, 0.92, 0.35), { bevel: 0, skip: "td" });
      if (k % 6 === 3) for (const e of [-1, 1]) { const P: Place = (a, v, w) => { const c = at(u + e * (0.022 + w), f + a / L, v); return c; }; folded(b, P, [-0.42, 0.42], [[LOW + 0.1, 0.012], [DECK - 0.12, 0.012]], () => coated(steel, 0.95, 0.3), e < 0); for (const a of [-0.34, -0.26, 0.26, 0.34]) for (let v = LOW + 0.2; v < DECK - 0.15; v += 0.11) bolt(b, P, a, v, 0.012, 0.016, coated(steel, 0.85, 0.4, RUST, 0.3)); } }
  }
  // Cross-beams and the deck that lies on them.
  for (let k = Math.ceil(s0 / 2.4 - 1e-6); k * 2.4 < s0 + L - 1e-6; k++) { const f = (k * 2.4 - s0) / L; girder(b, at(-p.left, f, DECK - 0.02), at(p.right, f, DECK - 0.02), 0.2, 0.42, 0.02, (_, v) => coated(steel, 0.8, 0.45 - v * 0.2), 1.5); }
  { const row = spread(-p.left - (p.openL ? 0.1 : 0), p.right + (p.openR ? 0.1 : 0), 0.7), n = row.length; for (let k = 0; k + 1 < n; k++) b.quad(at(row[k + 1], 0, DECK), at(row[k], 0, DECK), at(row[k], 1, DECK), at(row[k + 1], 1, DECK), coated(look(0x67645c, layer.concreteWorn, 0.95), uneven(s0, row[k], span.seed, 0.25)), 150); }
  // Pipes that run along, hung from the cross-beams, and tubes of light between the tracks.
  if (!p.openR || !p.openL) { const u = p.openR ? -p.left + 0.35 : p.right - 0.35; b.bar([at(u, 0, DECK - 0.62), at(u, 1, DECK - 0.62)], 0.055, coated(PIPE, 1, 0.4), 9); b.bar([at(u - 0.17, 0, DECK - 0.58), at(u - 0.17, 1, DECK - 0.58)], 0.03, coated(PIPE, 0.8, 0.4), 7); }
  for (let k = 0; k < Math.max(2, Math.round(span.length / 5.5)); k++) { const s = (k + 0.5) * span.length / Math.max(2, Math.round(span.length / 5.5)); if (s < s0 || s >= s0 + L) continue; const f = (s - s0) / L, tx = p.rx, tz = p.rz, o = at(p.openR ? -p.left : p.right, f, LOW + 0.12); b.slab(o, tx, tz, -0.66, 0.66, 0, 0.09, -0.09, 0.09, CASE, { bevel: 0.008, skip: "d" }); b.slab(o, tx, tz, -0.6, 0.6, -0.034, 0, -0.02, 0.02, LAMP, { bevel: 0.006, skip: "t" }); /* A tube is too thin for a ray to find: for those the deck over it shines as much. Lower down such a field would stand in the way of the light from the road. */ { const r = 1.2 / L, y = DECK - 0.03; b.glows.quad(at(p.right - 0.2, f - r, y), at(0.2 - p.left, f - r, y), at(0.2 - p.left, f + r, y), at(p.right - 0.2, f + r, y), TUBES); } for (const u of [-0.45, 0.45]) b.bar([[o[0] + tx * u, o[1] + 0.09, o[2] + tz * u], [o[0] + tx * u, p.y + DECK, o[2] + tz * u]], 0.008, PIPE, 5); }
  for (const s of [-1, 1]) {
    if (!(s < 0 ? p.openL : p.openR)) continue; const e0 = Math.max(2.3, s < 0 ? p.left : p.right) + 0.22, e1 = Math.max(2.3, s < 0 ? q.left : q.right) + 0.22;
    const P: Place = (u, v, w) => { const f = u / L; return at(s * (e0 + (e1 - e0) * f + w), f, v); }; fascia(b, P, s, L, s0, mid, span, d);
  }
}

/** One side of the bridge between two posts; `P` runs along with the track, the outside to its front. */
function fascia(b: Builder, P: Place, side: number, L: number, s0: number, mid: number, span: Span, d: Dice) {
  const flip = side < 0, seed = span.seed + side * 13, { kind } = span, TOP = kind === "boards" ? 1.02 : 0.42, bay = span.length / Math.max(1, Math.round(span.length / 2.45)), ribs: number[] = []; for (let k = Math.ceil(s0 / bay - 1e-6); k * bay < s0 + L - 1e-6; k++) ribs.push(k * bay - s0);
  // Inside of it, seen from the trains and from upstairs.
  folded(b, (u, v, w) => P(u, v, -0.16 - w), [0, L], [[-0.5, 0], [TOP, 0]], () => coated(kind === "concrete" ? CAST : CREAM, 0.9, 0.25), !flip);
  if (kind === "boards") {
    // Slats against the noise over a plain foot, a band in the colour of the railway along them, the name of the station.
    const sense = side > 0 ? 1 : -1, PITCH = 0.196, foot = -1.52, folds: [number, number][] = [[LOW - 0.06, 0], [foot, 0]], n = Math.round((TOP - 0.06 - foot) / PITCH);
    for (let k = 0; k < n; k++) { const v = foot + k * PITCH; folds.push([v + 0.012, -0.035], [v + 0.03, 0.045], [v + 0.13, 0.03], [v + PITCH - 0.018, -0.012], [v + PITCH, -0.035]); }
    const writes = span.length > 17 && Math.abs(s0 + L / 2 - mid) < written(span.text, 1.12, 2.72) + L, us = spread(0, L, 0.11, ribs.flatMap(r => [r - 0.045, r + 0.045]));
    folded(b, P, us, folds, (u, v) => {
      const k = v <= foot ? 0 : 1, on = Math.floor((s0 + u) / bay), slot = fraction((v - foot) / PITCH), under = k && (slot > 0.88 || slot < 0.03) ? 0.22 : 0, band = v > foot + 0.02 && v < foot + 0.5, top = TOP - v, seam = Math.min(...ribs.map(r => Math.abs(r - u)), 9);
      const run = Math.max(streaks(s0 + u, top, seed, 1.5), streaks((s0 + u) * 1.7, Math.max(0, foot - v), seed + 5, 0.4) * (v < foot ? 1 : 0)), by = ramp(0.35, 0.03, seam) * 0.5, m = k === 0 ? SKIRT : CREAM, shade = uneven((s0 + u) * 0.35, v * 0.5, seed, 0.1) * (0.94 + 0.1 * fraction(Math.sin(on * 91.7 + seed) * 437.5));
      const c = band ? coated(m, 1, 0, BAND, 0.92) : m; return coated(c, shade * (1 - 0.2 * run), 0.1 + 0.42 * run + 0.3 * by + under + 0.2 * ramp(-1.2, -2, v), k === 0 ? RUST : SOOT, k === 0 ? 0.35 * ramp(0.4, 0.8, noise((s0 + u) * 2.3, v * 5, seed + 2)) : 0.12 * run);
    }, flip);
    if (writes) stuck(b, P, span.text, 1, 1.12, 2.72, mid - s0, -0.02, folds, (u, v) => coated(LETTERS, uneven((s0 + u) * 0.35, v * 0.5, seed, 0.12), 0.1 + 0.45 * streaks(s0 + u, TOP - v, seed, 1.5)), { from: 0, to: L, sense });
  } else if (kind === "plates") {
    // The web of a plate girder in the colour of its paint, a stiffener in the middle and at the end of each bay, bolts along the flanges.
    const us = spread(0, L, 0.16), m = span.steel, coat = (u: number, v: number): Look => { const run = streaks(s0 + u, TOP - 0.06 - v, seed, 1.3), rust = ramp(0.5, 0.85, noise((s0 + u) * 1.3, v * 2.1, seed + 4)) * ramp(-0.9, -1.7, v); return coated(m, uneven((s0 + u) * 0.3, v * 0.6, seed, 0.12) * (1.04 - 0.28 * run), 0.1 + 0.6 * run + 0.25 * ramp(-1.3, -1.85, v) + 0.3 * rust, RUST, rust * 0.12); };
    folded(b, P, us, [[LOW - 0.045, -0.1], [LOW - 0.045, 0.15], [LOW, 0.15], [LOW + 0.004, 0], [TOP - 0.045, 0], [TOP - 0.041, 0.15], [TOP, 0.15], [TOP, -0.1]], coat, flip);
    for (const r of [...ribs, ...ribs.map(r => r + bay / 2)]) if (r >= 0 && r < L) { const w = 0.012; folded(b, P, [r - w, r + w], [[LOW, 0.125], [TOP - 0.045, 0.125]], coat, flip); for (const e of [-1, 1]) folded(b, (u, v, o) => P(r + e * (w + o), v, u), [0, 0.125], [[LOW, 0], [TOP - 0.045, 0]], (u, v) => coated(coat(r, v), 0.96, 0.2 * (1 - u / 0.125)), (e > 0) !== flip); }
    for (let u = (0.14 - s0 % 0.14) % 0.14; u < L; u += 0.14) for (const v of [LOW + 0.05, TOP - 0.1]) bolt(b, P, u, v, 0, 0.017, coated(m, 0.86, 0.3, RUST, 0.25));
  } else {
    // Cast in panels, with the holes of its ties, a nose for the water to drip from, and what runs down where the joints are.
    const us = spread(0, L, 0.14, ribs.flatMap(r => [r - 0.008, r + 0.008]));
    folded(b, P, us, [[LOW - 0.1, -0.14], [LOW - 0.1, 0.02], [LOW - 0.06, 0.05], [LOW + 0.34, 0.05], [LOW + 0.4, 0], ...spread(LOW + 0.5, TOP - 0.18, 0.25).map((v): [number, number] => [v, 0]), [TOP - 0.16, 0.05], [TOP, 0.05], [TOP + 0.015, -0.16]], (u, v) => { const run = streaks(s0 + u, TOP - 0.17 - v, seed, 1.4), low = streaks(s0 + u, LOW + 0.42 - v, seed + 3, 0.3), by = Math.min(...ribs.map(r => Math.abs(r - u)), 9) < 0.01 ? 1 : 0; return coated(CAST, uneven((s0 + u) * 0.4, v * 0.7, seed, 0.14) * (1 - 0.3 * run), 0.14 + 0.65 * Math.max(run, low) + by, SOOT, 0.15 * run); }, flip);
    for (const r of ribs) for (const f of [0.25, 0.75]) for (const v of [LOW + 0.72, (LOW + TOP) / 2 + 0.2, TOP - 0.42]) { const u = r + bay * f, q = Array.from({ length: 8 }, (_, i) => P(u + Math.cos(i * 0.785) * 0.014, v + Math.sin(i * 0.785) * 0.014, 0.0015)), m = coated(CAST, 0.45, 0.8); if (u < 0.02 || u > L - 0.02) continue; for (const i of [1, 3, 5]) if (flip) b.quad(q[0], q[i + 2], q[i + 1], q[i], m); else b.quad(q[0], q[i], q[i + 1], q[i + 2], m); }
  }
  if (kind === "boards") for (const r of ribs) {
    // Posts of angle steel, bolted to the foot, that carry the boards; a cap along the top.
    const w = 0.042, c = coated(RIB, 1, 0.12); for (const [u0, u1, w0, w1] of [[r - w, r + w, 0.05, 0.066], [r - 0.007, r + 0.007, 0.066, 0.125]]) { folded(b, P, [u0, u1], [[LOW - 0.3, w1], [TOP + 0.02, w1]], (_, v) => coated(RIB, 1, 0.1 + 0.5 * ramp(-1.2, -2.2, v), RUST, 0.5 * ramp(-1.7, -2.2, v)), flip); for (const e of [-1, 1]) folded(b, (u, v, o) => P((e > 0 ? u1 : u0) + e * o, v, u), [w0 - 0.05, w1], [[LOW - 0.3, 0], [TOP + 0.02, 0]], () => c, (e > 0) !== flip); }
    for (const v of [LOW - 0.2, LOW - 0.1, LOW + 0.1, LOW + 0.26]) for (const e of [-0.026, 0.026]) bolt(b, P, r + e, v, 0.066, 0.011, coated(RIB, 0.7, 0.3, RUST, 0.5));
  }
  if (kind !== "concrete") folded(b, P, [0, L], [[TOP - 0.07, kind === "boards" ? 0.1 : 0.17], [TOP + 0.03, kind === "boards" ? 0.1 : 0.17], [TOP + 0.045, -0.2], [TOP - 0.05, -0.2]], (_, v) => coated(CAP, 1, 0.1 + (v < TOP ? 0.2 : 0)), flip);
  void d;
}

/** The walls at the two ends of a bridge, and the columns along its kerbs. */
export function footings(b: Builder, city: City, posts: Post[], span: Span, here: (x: number, z: number) => boolean) {
  const { from, to, seed, walls } = span;
  for (const [i, way] of [[from, 1], [to, -1]] as const) {
    const p = posts[i]; if (!here(p.x, p.z)) continue; const n = posts[i + way], l = Math.hypot(n.x - p.x, n.z - p.z), tx = (n.x - p.x) / l, tz = (n.z - p.z) / l, L0 = -p.left - (p.openL ? 0.35 : 0), R0 = p.right + (p.openR ? 0.35 : 0);
    // `u` along the wall with the reader's right, `w` out into the street.
    const right = way < 0 ? -1 : 1, P: Place = (u, v, w) => [p.x - p.rx * u * right + tx * w, v, p.z - p.rz * u * right + tz * w], a = right > 0 ? -R0 : L0, c = right > 0 ? -L0 : R0, floor = (u: number) => { const o = P(u, 0, 0.1); return city.ground(o[0], o[2]); }, low = Math.min(floor(a), floor(c), floor((a + c) / 2)) - 0.3, top = p.y + LOW - 0.1, off = Math.round(p.x * 7 + p.z * 13), flip = false;
    const dirt = (u: number, v: number) => { const g = floor(u), r = streaks(u + off, top - v, seed + way, 1.8); return { run: r, wet: ramp(0.75, 0.02, v - g) * (0.55 + 0.45 * noise(u * 2.3, 0, seed + 8)), by: uneven((u + off) * 0.35, v * 0.4, seed, 0.12) }; };
    const wall = (us: number[], folds: [number, number][], m: Look | ((v: number) => Look)) => folded(b, P, us, folds, (u, v) => { const { run, wet, by } = dirt(u, v); return coated(typeof m === "function" ? m(v) : m, by * (1 - 0.3 * run - 0.2 * wet), 0.1 + 0.55 * run + 0.6 * wet, SOOT, 0.2 * Math.max(run, wet)); }, flip);
    const DADO = low + 0.3 + 1.05, ups = (v0: number, v1: number): [number, number][] => spread(v0, v1, 0.35).map(v => [v, 0]);
    if (walls === "ribs") {
      // Folded sheet from the dado up, tiles below it.
      const M = 0.24, ridge = (u: number) => { const f = fraction((u + off) / M); return f < 0.42 ? 0 : f < 0.5 ? (f - 0.42) / 0.08 : f < 0.92 ? 1 : (1 - f) / 0.08; }, us = spread(a, c, 9, Array.from({ length: Math.ceil((c - a) / M) * 4 + 8 }, (_, k) => (Math.floor((a + off) / M) + Math.floor(k / 4) + [0, 0.42, 0.5, 0.92][k % 4]) * M - off)), rows = spread(DADO, top, 0.3);
      for (let k = 0; k + 1 < us.length; k++) for (let j = 0; j + 1 < rows.length; j++) { const u0 = us[k], u1 = us[k + 1], w0 = ridge(u0 + 1e-4) * 0.045, w1 = ridge(u1 - 1e-4) * 0.045, len = Math.hypot(u1 - u0, w1 - w0), nu = -(w1 - w0) / len, nw = (u1 - u0) / len, o = P(0, 0, 0), X = P(1, 0, 0), Z = P(0, 0, 1), N: V3 = [(X[0] - o[0]) * nu + (Z[0] - o[0]) * nw, 0, (X[2] - o[2]) * nu + (Z[2] - o[2]) * nw], c4 = ([[u0, rows[j], w0], [u1, rows[j], w1], [u1, rows[j + 1], w1], [u0, rows[j + 1], w0]] as const).map(([u, v, w]) => { const { run, wet, by } = dirt(u, v); return b.vertex(...P(u, v, w), ...N, coated(RIBBED, by * (1 - 0.25 * run), 0.08 + 0.5 * run + 0.5 * wet + (w < 0.02 ? 0.18 : 0), SOOT, 0.15 * run)); }); b.tri(c4[0], c4[1], c4[2]); b.tri(c4[0], c4[2], c4[3]); }
      wall(spread(a, c, 0.4), [...ups(low, DADO - 0.02).map(([v]): [number, number] => [v, 0.07]), [DADO, 0.06], [DADO + 0.01, 0]], DARK);
    } else if (walls === "tiles") wall(spread(a, c, 0.3), [...ups(low, DADO - 0.02).map(([v]): [number, number] => [v, 0.04]), [DADO, 0], ...ups(DADO + 0.01, top)], v => v < DADO ? DARK : TILE);
    else { const J = 1.8, us = spread(a, c, 0.3, Array.from({ length: 12 }, (_, k) => (Math.ceil((a + off) / J) + k) * J - off).flatMap(u => [u - 0.01, u, u + 0.01])); folded(b, P, us, ups(low, top), (u, v) => { const { run, wet, by } = dirt(u, v), f = fraction((u + off) / J), joint = Math.min(f, 1 - f) * J < 0.006 || Math.abs(fraction((v - low) / 1.2) - 0.02) < 0.006 ? 0.9 : 0; return coated(CAST, by * (1 - 0.32 * run), 0.12 + 0.6 * run + 0.5 * wet + joint, SOOT, 0.2 * run); }, flip); }
    // The shelf that the girders rest on, their bearings, and the wall behind them.
    folded(b, P, spread(a, c, 1), [[top - 0.12, 0], [top - 0.12, 0.08], [top, 0.08], [top + 0.01, -0.7], [p.y + DECK, -0.7]], () => coated(CAST, 0.9, 0.4), flip);
    for (const u of [-0.86, 0.86]) { const o = P(-u * right, top + 0.02, -0.28); b.slab(o, p.rx, p.rz, -0.24, 0.24, 0, 0.09, -0.2, 0.2, coated(span.steel, 0.6, 0.5, RUST, 0.5), { bevel: 0.01 }); }
    // Its cheeks: a neighbour's wall may stand further back.
    for (const [u, e] of [[a, -1], [c, 1]] as const) folded(b, (w, v, o) => P(u + e * (o - /* The line has a wall of its own where nobody stands beside it. */ (((right > 0) === (e > 0) ? p.openL : p.openR) ? 0.6 : 0)), v, -w), spread(0, 14, 0.7), [...ups(low, top), [p.y + DECK, 0]], (w, v) => { const run = streaks(w + off, p.y + DECK - v, seed + 2, 1.8); return coated(CAST, uneven((w + off) * 0.4, v * 0.6, seed, 0.14) * (1 - 0.3 * run), 0.15 + 0.6 * run); }, e < 0);
    // Lamps under the shelf.
    for (let u = a + 1.4; u < c - 0.6; u += 3.1) { const o = P(u, top - 0.42, 0.13); b.slab(o, -p.rx * right, -p.rz * right, -0.64, 0.64, 0, 0.08, -0.07, 0.07, CASE, { bevel: 0.008, skip: "d" }); b.slab(o, -p.rx * right, -p.rz * right, -0.6, 0.6, -0.03, 0, -0.02, 0.02, LAMP, { bevel: 0.005, skip: "t" }); }
  }
  // Columns where the carriageway ends, if it is far from wall to wall.
  if (span.length > 24) for (let i = from + 1; i < to; i++) {
    const p = posts[i], k0 = city.kindAt(posts[i - 1].x, posts[i - 1].z), k1 = city.kindAt(p.x, p.z), on = (k: number) => k === WALK || k === ISLAND; if (!(k0 === ROAD && on(k1) || on(k0) && k1 === ROAD)) continue;
    const q = on(k1) ? p : posts[i - 1], e = on(k1) ? 1 : -1, n = posts[on(k1) ? i - 1 : i], l = Math.hypot(q.x - n.x, q.z - n.z) || 1; if (!here(q.x, q.z)) continue;
    const x = q.x + (q.x - n.x) / l * 0.2, z = q.z + (q.z - n.z) / l * 0.2, g = city.ground(x, z); if (city.kindAt(x, z) === ROAD || q.y - g < 4) continue; void e;
    const r = 0.23, H = q.y + LOW - g, N = 24, rows = spread(-0.1, H - 0.3, 0.3, [1.19, 1.21, 0.26, 0.28]), band = new Dice(seed, 9).chance(0.6), rings = rows.map(v => Array.from({ length: N + 1 }, (_, k) => { const a = k / N * 6.2832, run = streaks(k / N * 4, H - v, seed + i, 1.8), stripe = span.steel, R = v < 0.27 ? r + 0.05 : r; return b.vertex(x + Math.cos(a) * R, g + v, z + Math.sin(a) * R, Math.cos(a), 0, Math.sin(a), coated(stripe, uneven(k * 0.3, v, seed, 0.12) * (1 - 0.25 * run), 0.12 + 0.5 * run + 0.5 * ramp(0.5, 0, v), RUST, 0.6 * ramp(0.35, 0, v) * (0.5 + 0.5 * noise(k * 0.7, v * 6, seed)))); }));
    for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < N; k++) { b.tri(rings[j][k], rings[j + 1][k], rings[j + 1][k + 1]); b.tri(rings[j][k], rings[j + 1][k + 1], rings[j][k + 1]); }
    // Yellow and black against bumps: a sheet round its foot, cut where the colours meet.
    if (band) for (let k = 0; k < N; k++) for (let j = -8; j < 8; j++) { const lo = 0.29, hi = 1.17, h = 0.2, v = (e: number, o: number) => Math.min(hi, Math.max(lo, (j + o) * h + lo + 4 * h * 2 * e / N)), A = [v(k, 0), v(k + 1, 0), v(k + 1, 1), v(k, 1)]; if (A[2] - A[1] < 1e-3 && A[3] - A[0] < 1e-3) continue; const m = coated(look(j & 1 ? 0xd9a714 : 0x1d1d1e, layer.paint, 0.5), 1, 0.25), P = (e: number, up: number) => { const a = e / N * 6.2832; return b.vertex(x + Math.cos(a) * (r + 0.004), g + up, z + Math.sin(a) * (r + 0.004), Math.cos(a), 0, Math.sin(a), m); }, c = [P(k, A[0]), P(k + 1, A[1]), P(k + 1, A[2]), P(k, A[3])]; b.tri(c[0], c[2], c[1]); b.tri(c[0], c[3], c[2]); }
    b.slab([x, g + H - 0.3, z], q.rx, q.rz, -1.2, 1.2, 0, 0.3, -0.2, 0.2, coated(span.steel, 0.92, 0.3), { bevel: 0.012 }); b.slab([x, g + H - 0.55, z], q.rx, q.rz, -0.42, 0.42, 0, 0.25, -0.16, 0.16, coated(span.steel, 0.86, 0.35), { bevel: 0.012, skip: "t" });
  }
  void write;
}
