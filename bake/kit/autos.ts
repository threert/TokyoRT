// Vehicles that others have modelled, under licences that allow it (models/README.md), brought into the city's materials by one set of
// rules: +x is forward, y up, z to the right, on the road, as long as the real one. They come with the wheel on the left: here
// they are seen in the mirror. What cannot be seen from outside stays away. Wheels are parts of their own; pictures on the
// skin become colours of its corners, on triangles as small as the picture needs.
import { existsSync } from "node:fs"; import { join } from "node:path"; import sharp from "sharp"; import * as THREE from "three";
import type { MeshData } from "@threert/three/virtual";
import { fair, type Middles } from "./fair.ts"; import { matOf, P, type Mat } from "../mats.ts"; import { layer } from "../layers.ts"; import { accessor, glb, image } from "../people/rig.ts";

const DIR = process.env.MODELS ?? "models";
/** What a material is: one of the city's, `tyre` (rubber, and where the wheels are), the picture on it, its own plain colour, or nothing. */
type Stuff = keyof typeof P | "tyre" | "picture" | "lamps" | "plain" | "drop";
export type Auto = {
  /** Where neither a material nor a picture says what is what: by the colour of a triangle's corner (0 to 1), its middle in metres and its node. */ tell?: (c: number[], at: [x: number, y: number, z: number], node: string, n: number[]) => Stuff; /** Windows were left open in this node: its holes above the belt get glass. */ glaze?: string;
  file: string; /** The way it looks in its file. */ front: "+x" | "-x" | "+z" | "-z" | /** degrees from +x towards +z */ number; long: number; /** By the material's name, the first that fits; "@…" looks at the node's. */ stuff: [RegExp, Stuff][];
  /** Metres: how high the plates' middles are, front and back. */ plates: [number, number]; /** Metres to the right that the back one is off the middle. */ aside?: number; /** Private, small, for hire (numbers.ts). */ plate: 0 | 1 | 2;
  /** Whether it has its wheel on the right as it is. */ right?: boolean; /** A share of the picture's own colours: the rest is grey of the same brightness. */ hue?: number; /** Nodes that are no part of it. */ without?: RegExp; /** Nodes that are writing: in the mirror they are turned back, each about its own middle. */ letters?: RegExp;
  /** It stands too high on wheels too large or turned: their radius, how far the body goes down; the back ones are taken for all. */ settle?: { r: number; drop: number };
  /** In a car of one picture: whatever has the colour that most of it has is its paint. */ painted?: boolean | [number, number, number]; /** How bright the picture is taken. */ dim?: number;
  /** Some were drawn too wide. */ slim?: number;
  /** Where no material tells: its wheels. */ wheels?: Wheels;
  /** Wheels are turned round their place: none of theirs reaches further than this times the tyre's radius. */ hub?: number;
};
export const AUTOS: Record<string, Auto> = {
  nv: { file: "nv200.glb", front: "+z", long: 4.4, slim: 0.86, plates: [0.42, 0.84], aside: -0.22, plate: 0, stuff: [[/@cristal puerta/i, "carGlass"], [/material\.010/i, "headlamp"], [/carroceria|cajuela|cofre|puertas/i, "carPaint"], [/crist|material\.00[69]$/i, "carGlass"], [/rim_tyre/i, "tyre"], [/stainless|brushed/i, "stainless"], [/material\.002/i, "headlamp"], [/.*/, "plain"]], /* Its letters would be read in the mirror. */ without: /^(text|3d-model)/i },
  carry: { file: "carry.glb", letters: /^Object_(137|141)$/, front: 135.25, long: 3.4, settle: { r: 0.268, drop: 0.13 }, plates: [0.4, 0.55], plate: 1, stuff: [[/zemin/i, "drop"], [/boya/i, "carPaint"], [/material_326/i, "carGlass"], [/tires/i, "tyre"], [/chrome|mirror/i, "stainless"], [/rims$/i, "galvanised"], [/signal|stop|lights/i, "lamps"], [/.*/, "plain"]] },
  saloon: { file: "saloon.glb", front: "-x", long: 4.62, plates: [0.42, 0.88], plate: 0, stuff: [[/_body/i, "carPaint"], [/glass$/i, "carGlass"], [/tier/i, "tyre"], [/headlights/i, "lamps"], [/bottom/i, "picture"], [/void/i, "black"], [/rim$/i, "black"], [/.*/, "plain"]], /* Smoked glass over lamps that are lit from behind: here it would hide them. */ without: /^(stoplights|headlight_\w+?)_solar_glass/i },
  hatch: { file: "hatch.glb", front: "-x", long: 4.0, painted: true, plates: [0.42, 0.85], plate: 0, stuff: [[/glass/i, "carGlass"], [/.*/, "picture"]], without: /^headlights_glass/i },
  suv: { file: "suv.glb", front: "-x", long: 4.3, plates: [0.55, 0.8], plate: 0, stuff: [[/_body/i, "carPaint"], [/glass$/i, "carGlass"], [/tier/i, "tyre"], [/headlights/i, "lamps"], [/bottom/i, "picture"], [/void|rim$/i, "black"], [/.*/, "plain"]] },
  citybus: { file: "citybus.glb", front: "+x", long: 11.4, plates: [0.55, 0.75], plate: 2, stuff: [[/edge_color000/i, "drop"], [/color_f06|edge_color/i, "carPaint"], [/glass|color_002_1|material_14/i, "carGlass"], [/.*/, "plain"]], wheels: { x: [3.1, -2.5], z: 1.088, r: 0.445, w: 0.33 } },
  // Finely made ones: every seam, lamp and handle is there.
  eclass: { file: "eclass.glb", front: "-z", long: 4.88, plates: [0.42, 0.86], plate: 0, stuff: [[/_body/i, "carPaint"], [/_lights_glass2/i, "tailLamp"], [/_lights_glass$/i, "lamps"], [/_glass$/i, "carGlass"], [/_lights$/i, "lamps"], [/tires/i, "tyre"], [/chrome/i, "stainless"], [/rubber/i, "rubber"], [/salon|leather|inside/i, "drop"], [/.*/, "picture"]] },
  march: { file: "march.glb", front: "-x", long: 3.8, plates: [0.42, 0.72], plate: 0, stuff: [[/ground|interior/i, "drop"], [/^material$/i, "carPaint"], [/LightGlassRed/i, "tailLamp"], [/LightGlass/i, "drop"], [/^glass/i, "carGlass"], [/@tire_group/i, "tyre"], [/chrome|^alloy$/i, "stainless"], [/^lights$|light_chev/i, "headlamp"], [/light_orange/i, "orange"], [/.*/, "plain"]] },
  swift: { file: "swift.glb", front: "+z", long: 3.86, plates: [0.4, 0.5], plate: 0, stuff: [[/license/i, "drop"], [/Pearl_Ablaze/i, "carPaint"], [/HEADLIGHT_GLASS|DEFOGER/i, "drop"], [/PARTS_GLASS/i, "carGlass"], [/READ_?GLASS|RED_REFL|BREAKLIGHT/i, "tailLamp"], [/BULB|HALOGEN|LED_MAT/i, "headlamp"], [/WHEEL(?!.*BREAKS)/i, "galvanised"], [/CHROME|MIRROR/i, "stainless"], [/.*/, "plain"]], wheels: { x: [1.14, -1.331], z: 0.755, r: 0.331, w: 0.21 } },
  axela: { file: "axela.glb", front: "-x", long: 4.46, plates: [0.45, 0.82], plate: 0, stuff: [[/\.05[34]$|\.047$/i, "drop"], [/\.023$/, "carPaint"], [/\.040$/, "carGlass"], [/\.02[89]$/, "tyre"], [/\.03[0137]$/, "galvanised"], [/\.024$|\.055$/, "stainless"], [/\.039$|\.050$/, "tailLamp"], [/\.041$/, "drop"], [/\.045$/, "headlamp"], [/.*/, "plain"]] },
  cx: { file: "cx.glb", front: "+z", long: 4.55, plates: [0.6, 0.9], plate: 0, stuff: [[/^main$/i, "carPaint"], [/^glass$/i, "carGlass"], [/protectors/i, "tyre"], [/lights/i, "lamps"], [/^wheels$/i, "galvanised"], [/^dark$/i, "black"], [/.*/, "plain"]] },
  audi: { file: "audi.glb", front: "+z", long: 4.46, plates: [0.42, 0.78], plate: 0, stuff: [[/main_body/i, "carPaint"], [/rear_glass/i, "tailLamp"], [/dark_glass/i, "carGlass"], [/^tires$/i, "tyre"], [/^wheels$/i, "galvanised"], [/chrome/i, "stainless"], [/^lights$|white_accents/i, "headlamp"], [/gloss_black/i, "black"], [/.*/, "rubber"]] },
  fit: { file: "fit.glb", front: "-z", long: 3.96, painted: [2, 12, 148], plates: [0.36, 0.84], plate: 0, stuff: [[/.*/, "picture"]] },
  canter: { file: "canter.glb", front: "+x", long: 6.4, right: true, plates: [0.55, 0.7], plate: 2, stuff: [], glaze: "Object_8", tell: (_c, _at, node) => ({ Object_4: "black", Object_5: "tyre", Object_7: "black", Object_8: "carPaint", Object_9: "tailLamp", Object_10: "stainless", Object_11: "headlamp", Object_12: "black", Object_13: "rubber", Object_14: "white" } as Record<string, Stuff>)[node] ?? "black" },
  eighties: { file: "eighties.glb", front: "-x", long: 4.69, plates: [0.4, 0.62], plate: 2, stuff: [[/^body/i, "carPaint"], [/^glass$/i, "carGlass"], [/tier/i, "tyre"], [/headlights/i, "lamps"], [/bottom/i, "picture"], [/void/i, "black"], [/.*/, "plain"]] },
};

type Tri = { p: number[]; n: number[]; t: number[]; /** For `tell`: the colour and the node of each triangle. */ c?: number[][]; of?: string[] };
type Load = { stuff: string; mat: number; tris: Tri }[];
/** Everything that is drawn, in the car's own space but for its size. */
function load(a: Auto): { parts: Load; g: ReturnType<typeof glb> } {
  const g = glb(join(DIR, a.file)), { json } = g, by = new Map<string, Load[number]>(), f = a.front, along = typeof f === "number" ? new THREE.Vector3(Math.cos(f / 180 * Math.PI), 0, Math.sin(f / 180 * Math.PI)) : new THREE.Vector3(f === "+x" ? 1 : f === "-x" ? -1 : 0, 0, f === "+z" ? 1 : f === "-z" ? -1 : 0), right = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)), flip = a.right ? 1 : -1;
  const turn = (v: THREE.Vector3): [number, number, number] => [v.dot(along), v.y, v.dot(right) * flip], v = new THREE.Vector3();
  const walk = (i: number, up: THREE.Matrix4) => {
    const o = json.nodes[i]; if (a.without?.test(o.name ?? "")) return; const m = new THREE.Matrix4(); if (o.matrix) m.fromArray(o.matrix); else m.compose(new THREE.Vector3(...(o.translation ?? [0, 0, 0]) as [number, number, number]), new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1]) as [number, number, number, number]), new THREE.Vector3(...(o.scale ?? [1, 1, 1]) as [number, number, number])); m.premultiply(up);
    if (o.mesh !== undefined) for (const p of json.meshes[o.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) continue; const name = json.materials?.[p.material]?.name ?? "", stuff = a.stuff.find(([r]) => r.test(r.source[0] === "@" ? "@" + (o.name ?? "") : name))?.[1] ?? "plain"; if (stuff === "drop") continue;
      const P0 = accessor(g, p.attributes.POSITION), N0 = p.attributes.NORMAL === undefined ? undefined : accessor(g, p.attributes.NORMAL), T0 = p.attributes.TEXCOORD_0 === undefined ? undefined : accessor(g, p.attributes.TEXCOORD_0), I = p.indices === undefined ? Array.from({ length: P0.length / 3 }, (_, k) => k) : accessor(g, p.indices), key = `${stuff}|${p.material}`, C0 = !a.tell || p.attributes.COLOR_0 === undefined ? undefined : accessor(g, p.attributes.COLOR_0), wide = json.accessors[p.attributes.COLOR_0]?.type === "VEC3" ? 3 : 4, nm = new THREE.Matrix3().getNormalMatrix(m), odd = (m.determinant() < 0) !== (flip < 0);
      let e = by.get(key); if (!e) by.set(key, e = { stuff, mat: p.material ?? -1, tris: { p: [], n: [], t: [] } });
      const back = flip < 0 && a.letters?.test(o.name ?? ""); let middle = 0; if (back) { let lo = Infinity, hi = -Infinity; for (let q = 0; q < P0.length; q += 3) { const z = turn(v.fromArray(P0, q).applyMatrix4(m))[2]; lo = Math.min(lo, z); hi = Math.max(hi, z); } middle = lo + hi; }
      const first = e.tris.p.length; for (let t = 0; t + 2 < I.length; t += 3) for (const k of odd !== !!back ? [0, 2, 1] : [0, 1, 2]) { const q = I[t + k]; e.tris.p.push(...turn(v.fromArray(P0, q * 3).applyMatrix4(m))); if (N0) e.tris.n.push(...turn(v.fromArray(N0, q * 3).applyMatrix3(nm).normalize())); else e.tris.n.push(0, 0, 0); e.tris.t.push(T0 ? T0[q * 2] : 0, T0 ? T0[q * 2 + 1] : 0); if (a.tell && k === 0) { (e.tris.c ??= []).push(C0 ? [0, 1, 2].map(i => C0[q * wide + i]) : [0.5, 0.5, 0.5]); (e.tris.of ??= []).push(o.name ?? ""); } }
      if (back) for (let q = first + 2; q < e.tris.p.length; q += 3) { e.tris.p[q] = middle - e.tris.p[q]; e.tris.n[q] *= -1; }
    }
    for (const c of o.children ?? []) walk(c, m);
  };
  for (const i of json.scenes[json.scene ?? 0].nodes) walk(i, new THREE.Matrix4());
  for (const { tris: { p, n } } of by.values()) for (let t = 0; t < p.length; t += 9) if (!n[t] && !n[t + 1] && !n[t + 2]) { const e = [3, 4, 5, 6, 7, 8].map(k => p[t + k] - p[t + k % 3]), c = [e[1] * e[5] - e[2] * e[4], e[2] * e[3] - e[0] * e[5], e[0] * e[4] - e[1] * e[3]], l = Math.hypot(...c) || 1; for (let k = 0; k < 9; k++) n[t + k] = c[k % 3] / l; }
  return { parts: [...by.values()], g };
}
/** The corners of its painted sheets as they are in the file, to find out which way it stands. */
export const plan = (a: Auto) => load({ ...a, front: "+x", right: true }).parts.filter(p => p.stuff === "carPaint").flatMap(p => p.tris.p);
export const tyresOf = (a: Auto) => { const l = load(a).parts, b = [1e9, 1e9, -1e9, -1e9]; for (const q of l.filter(p => p.stuff === "carPaint")) for (let i = 0; i < q.tris.p.length; i += 3) { b[0] = Math.min(b[0], q.tris.p[i]); b[2] = Math.max(b[2], q.tris.p[i]); b[1] = Math.min(b[1], q.tris.p[i + 2]); b[3] = Math.max(b[3], q.tris.p[i + 2]); } return l.map(p => ({ name: p.stuff + p.mat, p: p.tris.p, mx: (b[0] + b[2]) / 2, mz: (b[1] + b[3]) / 2, k: a.long / (b[2] - b[0]) })); };
export type Wheels = { x: [number, number]; z: number; r: number; w: number };
type Placed = [x: number, y: number, way: 1 | -1, z: number];
type Ready = { body: MeshData & { plates: Placed[] }; wheel: MeshData; at: Wheels; /** For src/cabin.ts. */ room: number[] };
const done = new Map<string, Promise<Ready>>();
export const has = (name: string) => existsSync(join(DIR, AUTOS[name].file));
export const auto = (name: string) => { let r = done.get(name); if (!r) done.set(name, r = build(AUTOS[name])); return r; };

async function build(a: Auto): Promise<Ready> {
  const { parts, g } = load(a), box = (l: number[][]) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const p of l) for (let i = 0; i < p.length; i++) { const c = i % 3; if (p[i] < b[c]) b[c] = p[i]; if (p[i] > b[c + 3]) b[c + 3] = p[i]; } return b; };
  // As long as it is from bumper to bumper, on its tyres, its middle at 0.
  const skin = box((a.tell ? parts : parts.filter(p => p.stuff === "carPaint" || p.stuff === "picture")).map(p => p.tris.p)), k = a.long / (skin[3] - skin[0]), low = box(parts.map(p => p.tris.p))[1], mx = (skin[0] + skin[3]) / 2, mz = (skin[2] + skin[5]) / 2;
  for (const { tris: { p } } of parts) for (let i = 0; i < p.length; i += 3) { p[i] = (p[i] - mx) * k; p[i + 1] = (p[i + 1] - low) * k; p[i + 2] = (p[i + 2] - mz) * k * (a.slim ?? 1); }
  if (a.glaze) glaze(parts, a.glaze, floorOf(parts));
  if (a.tell) for (const q of parts.splice(0)) { const by = new Map<string, Load[number]>(), { p, n, t, c, of } = q.tris; for (let i = 0; i < p.length / 9; i++) { const j = i * 9, at = [0, 1, 2].map(e => (p[j + e] + p[j + 3 + e] + p[j + 6 + e]) / 3) as [number, number, number], s = of![i] === "glaze" ? "carGlass" : a.tell(c![i], at, of![i], n.slice(j, j + 3)); if (s === "drop") continue; let e = by.get(s); if (!e) by.set(s, e = { stuff: s, mat: q.mat, tris: { p: [], n: [], t: [] } }); e.tris.p.push(...p.slice(j, j + 9)); e.tris.n.push(...n.slice(j, j + 9)); e.tris.t.push(...t.slice(i * 6, i * 6 + 6)); } parts.push(...by.values()); }
  // What lies about in the file besides it.
  for (const { tris } of parts) { const o: Tri = { p: [], n: [], t: [] }; for (let t = 0; t < tris.p.length / 9; t++) { const c = [0, 1, 2].map(v => (tris.p[t * 9 + v] + tris.p[t * 9 + 3 + v] + tris.p[t * 9 + 6 + v]) / 3), W = (skin[5] - skin[2]) / 2 * k * (a.slim ?? 1); if (Math.abs(c[0]) > a.long / 2 + 0.12 || Math.abs(c[2]) > W + 0.24) continue; o.p.push(...tris.p.slice(t * 9, t * 9 + 9)); o.n.push(...tris.n.slice(t * 9, t * 9 + 9)); o.t.push(...tris.t.slice(t * 6, t * 6 + 6)); } tris.p = o.p; tris.n = o.n; tris.t = o.t; }
  const tyres = parts.filter(p => p.stuff === "tyre"), floor = box(tyres.length ? tyres.map(p => p.tris.p) : parts.map(p => p.tris.p))[1]; for (const { tris: { p } } of parts) for (let i = 1; i < p.length; i += 3) p[i] -= floor;
  // Glass no part of which is as high as a window covers a lamp: without it one sees what is in there.
  for (const { stuff, tris } of parts) if (stuff === "carGlass") {
    const ids = new Map<string, number>(), up: number[] = [], top: number[] = [], root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, id = (i: number) => { const k = [0, 1, 2].map(c => Math.round(tris.p[i + c] * 2e3)).join(); let v = ids.get(k); if (v === undefined) { ids.set(k, v = up.length); up.push(v); top.push(tris.p[i + 1]); } return v; }, of: number[] = [];
    for (let t = 0; t < tris.p.length; t += 9) { const [a, b, c] = [id(t), id(t + 3), id(t + 6)].map(root); up[b] = a; up[root(c)] = root(a); of.push(a); } const high = new Map<number, number>(); top.forEach((y, i) => { const q = root(i); high.set(q, Math.max(high.get(q) ?? 0, y)); });
    const o: Tri = { p: [], n: [], t: [] }; of.forEach((a, t) => { if (high.get(root(a))! < 0.98) return; o.p.push(...tris.p.slice(t * 9, t * 9 + 9)); o.n.push(...tris.n.slice(t * 9, t * 9 + 9)); o.t.push(...tris.t.slice(t * 6, t * 6 + 6)); }); tris.p = o.p; tris.n = o.n; tris.t = o.t;
  }
  // Where the tyres are; in a car of one picture, what is round and low is told by its place alone.
  const four: number[][] = [[], [], [], []]; for (const { tris: { p } } of tyres) for (let t = 0; t < p.length; t += 9) { const x = p[t], z = p[t + 2]; if (p[t + 1] < 0.8) four[(x > 0 ? 0 : 1) + (z > 0 ? 0 : 2)].push(...p.slice(t, t + 9)); }
  let at: Wheels; if (a.wheels) at = { ...a.wheels }; else if (tyres.length) { const b = four.map(q => box([q])), mean = (f: (q: number[]) => number, l: number[][]) => l.reduce((s, q) => s + f(q), 0) / l.length; at = { x: [mean(q => (q[0] + q[3]) / 2, [b[0], b[2]]), mean(q => (q[0] + q[3]) / 2, [b[1], b[3]])], z: mean(q => Math.abs(q[2] + q[5]) / 2, b), r: mean(q => (q[4] - q[1]) / 2, b), w: mean(q => q[5] - q[2], b) }; } else at = round(parts); const rear = !!a.settle; if (rear) { const b = [four[1], four[3]].map(q => box([q])); at.z = (Math.abs(b[0][2] + b[0][5]) + Math.abs(b[1][2] + b[1][5])) / 4; at.r = (b[0][4] - b[0][1]) / 2; at.w = b[0][5] - b[0][2]; }
  const hub = (a.hub ?? 1.03) * at.r, inWheel = (p: number[], t: number) => { const e = p[t] > 0 ? 0 : 1; for (let v = 0; v < 9; v += 3) if (Math.hypot(p[t + v] - at.x[e], p[t + v + 1] - at.r) > hub || Math.abs(Math.abs(p[t + v + 2]) - at.z) > at.w * 0.5 + (rear && !e ? 0.16 : 0.035)) return false; return true; }, from = rear ? -1 : 1, X = at.x[rear ? 1 : 0];
  const seen = visible(parts.map(p => p.tris.p)), body = out(), wheel = out(), mids: Middles = new Map(); let room = [Infinity, -Infinity, Infinity, -Infinity, 0];
  for (const [i, { stuff, mat, tris }] of parts.entries()) {
    const G = new Float32Array(tris.p.length / 3), P = tris.p; for (let t = 0; t < P.length; t += 9) { const a = [P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]], b = [P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]]; G.set([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], t / 3); }
    const keep = (want: boolean): Tri => { const o: Tri = { p: [], n: [], t: [] }; for (let t = 0; t < tris.p.length / 9; t++) { const side = seen[i][t]; if (!side || inWheel(tris.p, t * 9) !== want) continue; if (want && !(tris.p[t * 9] * from > 0 && tris.p[t * 9 + 2] > 0)) continue; for (const v of side === 2 ? [0, 2, 1] : [0, 1, 2]) { const q = (t * 3 + v) * 3, u = (t * 3 + v) * 2; o.p.push(tris.p[q], tris.p[q + 1], tris.p[q + 2]); o.t.push(tris.t[u], tris.t[u + 1]); const N = [tris.n[q], tris.n[q + 1], tris.n[q + 2]], w = N[0] * G[t * 3] + N[1] * G[t * 3 + 1] + N[2] * G[t * 3 + 2] < 0 !== (side === 2) ? -1 : 1; o.n.push(N[0] * w, N[1] * w, N[2] * w); } } return o; };
    if (stuff === "carGlass") for (let v = 0; v < tris.p.length; v += 3) { room = [Math.min(room[0], tris.p[v]), Math.max(room[1], tris.p[v]), Math.min(room[2], tris.p[v + 1]), Math.max(room[3], tris.p[v + 1]), Math.max(room[4], Math.abs(tris.p[v + 2]))]; }
    for (let [o, t] of [[body, keep(false)], [wheel, keep(true)]] as [Out, Tri][]) { if (!t.p.length) continue; if (o === body && (stuff === "carPaint" || stuff === "carGlass" || (stuff === "picture" && a.painted))) t = fair(t, mids); if (o === wheel) for (let v = 0; v < t.p.length; v += 3) { t.p[v] -= X; t.p[v + 1] -= at.r; t.p[v + 2] -= at.z; } await lay(o, t, stuff, mat, g, a); }
  }
  if (a.settle) { const { r, drop } = a.settle, f = r / at.r; for (let i = 0; i < wheel.position.length; i++) wheel.position[i] *= f; for (let i = 1; i < body.position.length; i += 3) body.position[i] -= drop; at.r = r; at.w *= f; room[2] -= drop; room[3] -= drop; }
  // What lies deep between the spokes gets little light and much dust off the brakes; alloy is a grey metal, whatever white its picture has.
  { let face = 0; const P = wheel.position; for (let i = 2; i < P.length; i += 3) face = Math.max(face, P[i]); for (let v = 0; v < P.length / 3; v++) { const r = Math.hypot(P[v * 3], P[v * 3 + 1]) / at.r;
    // What touches the road is rubber, whatever the model has there: its tread is worn grey, and dust lies on its side.
    if (r > 0.82) { const l = (wheel.surf[v * 4] + wheel.surf[v * 4 + 1] + wheel.surf[v * 4 + 2]) / 3; if (l > 52 || wheel.surf[v * 4 + 3] === layer.metal) { const t = r > 0.965 ? 46 : 36; [t, t, t + 1, layer.paint].forEach((c, q) => { wheel.surf[v * 4 + q] = c; }); wheel.paint[v * 4] = byte(0.85 * 255); wheel.paint[v * 4 + 3] = 0; } }
    if (r > 0.72) continue; const e = Math.min(1, Math.max(0, (face - 0.015 - P[v * 3 + 2]) / 0.11)), most = Math.max(wheel.surf[v * 4], wheel.surf[v * 4 + 1], wheel.surf[v * 4 + 2]), k = (1 - 0.82 * e * e * (3 - 2 * e)) * (1 - 0.25 * r) * Math.min(1, 125 / Math.max(most, 1)); for (let q = 0; q < 3; q++) wheel.surf[v * 4 + q] = byte(wheel.surf[v * 4 + q] * k); /* None is polished: it has the dust of its brakes on it. */ if (wheel.surf[v * 4 + 3] === layer.metal) { wheel.paint[v * 4] = Math.max(wheel.paint[v * 4], 122); wheel.paint[v * 4 + 3] = Math.min(wheel.paint[v * 4 + 3], 90); } } }
  beneath(body, at);
  // Number plates, on whatever is behind them at their height.
  for (const [e, y] of [[1, a.plates[0]], [-1, a.plates[1]]] as const) {
    let x = 0; const p = body.position, I = body.index;
    for (let t = 0; t < I.length; t += 3) for (const [h, o] of SPOTS(y)) {
      const z = o + (e < 0 ? a.aside ?? 0 : 0);
      const [i, j, k] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], y1 = p[j + 1] - p[i + 1], z1 = p[j + 2] - p[i + 2], y2 = p[k + 1] - p[i + 1], z2 = p[k + 2] - p[i + 2], D = y1 * z2 - y2 * z1; if (Math.abs(D) < 1e-9) continue;
      const u = ((h - p[i + 1]) * z2 - (z - p[i + 2]) * y2) / D, v = ((z - p[i + 2]) * y1 - (h - p[i + 1]) * z1) / D; if (u < 0 || v < 0 || u + v > 1) continue; x = Math.max(x, (p[i] + u * (p[j] - p[i]) + v * (p[k] - p[i])) * e);
    }
    plates.push([(x + 0.012) * e, y, e, e < 0 ? a.aside ?? 0 : 0]);
  }
  const list = plates.splice(0); body.plates = list;
  return { body: { ...mesh(body), plates: list }, wheel: mesh(wheel), at, room: [room[1], room[0], room[2], room[3], room[4]] };
}
const floorOf = (parts: Load) => { let y = Infinity; for (const { tris: { p } } of parts) for (let i = 1; i < p.length; i += 3) y = Math.min(y, p[i]); return y; };
/** Panes in the holes of a node that lie wholly above the belt of a car and are as large as a window: a fan round the middle of each edge. */
function glaze(parts: Load, node: string, floor: number) {
  const at: number[][] = [], ids = new Map<string, number>(), edges = new Map<string, [number, number, number]>(), id = (p: number[]) => { const k = p.map(v => Math.round(v * 400)).join(); let i = ids.get(k); if (i === undefined) { ids.set(k, i = at.length); at.push(p); } return i; };
  for (const { tris: { p, of } } of parts) for (let t = 0; t < p.length / 9; t++) { if (of![t] !== node) continue; const v = [0, 1, 2].map(k => id(p.slice(t * 9 + k * 3, t * 9 + k * 3 + 3))); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const x = Math.min(v[a], v[b]), y = Math.max(v[a], v[b]), e = edges.get(`${x},${y}`); if (x === y) continue; if (e) e[2]++; else edges.set(`${x},${y}`, [x, y, 1]); } }
  const next = new Map<number, number[]>(), put = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }; for (const [x, y, n] of edges.values()) if (n === 1) { put(x, y); put(y, x); }
  const seen = new Set<number>(), pane: Tri = { p: [], n: [], t: [], c: [], of: [] };
  for (const s of next.keys()) {
    if (seen.has(s)) continue; const loop = [s]; seen.add(s); for (let q = s; ;) { const w = next.get(q)!.find(v => !seen.has(v)); if (w === undefined) break; seen.add(w); loop.push(q = w); }
    const P = loop.map(i => at[i]), lo = [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...P.map(p => p[k]))); if (loop.length < 8 || lo[1] - floor < 1.05 || hi[1] - lo[1] < 0.4 || Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) < 0.6) continue;
    const m = [0, 1, 2].map(k => P.reduce((e, p) => e + p[k], 0) / P.length); let n = [0, 0, 0]; P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = p.map((v, k) => v - m[k]), b = q.map((v, k) => v - m[k]); n = [n[0] + a[1] * b[2] - a[2] * b[1], n[1] + a[2] * b[0] - a[0] * b[2], n[2] + a[0] * b[1] - a[1] * b[0]]; }); const l = Math.hypot(...n), out = (n[0] * (Math.abs(n[0]) > Math.abs(n[2]) ? 1 : 0) + n[2] * (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : m[2])) < 0 ? -1 : 1; n = n.map(v => v / l * out);
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; pane.p.push(...m, ...(out > 0 ? [...p, ...q] : [...q, ...p])); pane.n.push(...n, ...n, ...n); pane.t.push(0, 0, 0, 0, 0, 0); pane.c!.push([0, 0, 0]); pane.of!.push("glaze"); });
  }
  parts.push({ stuff: "carGlass", mat: -1, tris: pane });
}
/** Models seldom have a floor, or it was not seen from anywhere. Without it and the boxes round the wheels light falls through the car: its
 *  shadow has holes, the ground under it is bright, and the arches are windows. */
function beneath(o: Out, at: Wheels) {
  const m: Mat = { ...matOf(P.rubber), tint: [22, 22, 23] }, p = o.position, half = (x0: number, x1: number, lo: number, hi: number) => { let w = 0; for (let i = 0; i < p.length; i += 3) if (p[i] > x0 && p[i] < x1 && p[i + 1] > lo && p[i + 1] < hi) w = Math.max(w, Math.abs(p[i + 2])); return w; };
  const a = at.x[1] + at.r + 0.12, b = at.x[0] - at.r - 0.12; let sill = 1, x0 = 0, x1 = 0; for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); } const W = half(a, b, 0.2, 1);
  { const low = new Float32Array(12).fill(1); for (let i = 0; i < p.length; i += 3) if (p[i] > a && p[i] < b && Math.abs(p[i + 2]) > W - 0.22) { const k = Math.min(11, Math.floor((p[i] - a) / (b - a) * 12)); low[k] = Math.min(low[k], p[i + 1]); } sill = [...low].sort((q, r) => q - r)[6]; } sill = Math.min(0.42, Math.max(0.12, sill)) + 0.015;
  const quad = (q: number[][], n: number[]) => { for (const i of [0, 1, 2, 0, 2, 3]) put(o, q[i], n, m); }, R = at.r + 0.06, inner = at.z - at.w / 2 - 0.07, outer = Math.min(W - 0.03, at.z + at.w / 2 - 0.05), S = 14;
  // The floor, in strips between the wheels and beside them.
  const wide = (u: number, v: number) => Math.max(0.3, half(u, v, sill, sill + 0.35) - 0.05), floor = (u: number, v: number, z0: number, z1: number) => { if (v - u > 0.02 && z1 > z0) quad([[u, sill, z0], [v, sill, z0], [v, sill, z1], [u, sill, z1]], [0, -1, 0]); }, [f, r] = at.x;
  const ends = [x0 + 0.32, r - R, r + R, f - R, f + R, x1 - 0.32], cut = (u: number, v: number, n: number) => Array.from({ length: n }, (_, k): [number, number] => [u + (v - u) * k / n, u + (v - u) * (k + 1) / n]);
  for (const [i, n] of [[0, 3], [2, 2], [4, 3]]) if (ends[i + 1] > ends[i]) for (const [u, v] of cut(ends[i], ends[i + 1], n)) { const w = Math.min(wide(u, v), wide(u - 0.1, u + 0.1), wide(v - 0.1, v + 0.1)); floor(u, v, -w, w); }
  // A well is half a drum over the wheel, open to the road and to the side.
  for (const x of at.x) { floor(x - R, x + R, -inner, inner); for (const s of [1, -1]) {
    const z = (v: number) => v * s, turn = (q: number[][]) => s > 0 ? q : [...q].reverse(), P = (k: number): [number, number] => { const a = Math.PI * (1.16 - 1.32 * k / S); return [x + Math.cos(a) * R, Math.max(sill, at.r + Math.sin(a) * R)]; };
    for (let k = 0; k < S; k++) { const [a, b] = P(k), [c, d] = P(k + 1); if (Math.hypot(c - a, d - b) < 1e-3) continue; const l = Math.hypot(x - (a + c) / 2, at.r - (b + d) / 2); quad(turn([[a, b, z(inner)], [c, d, z(inner)], [c, d, z(outer)], [a, b, z(outer)]]), [(x - (a + c) / 2) / l, (at.r - (b + d) / 2) / l, 0]); if (d > sill || b > sill) quad(turn([[a, sill, z(inner)], [c, sill, z(inner)], [c, d, z(inner)], [a, b, z(inner)]]), [0, 0, s]); }
  } }
}
const plates: Placed[] = [], SPOTS = (y: number) => [-0.08, -0.05, -0.025, 0, 0.025, 0.05, 0.08].flatMap(h => [-0.15, -0.08, 0, 0.08, 0.15].map((z): [number, number] => [y + h, z]));
type Out = { position: number[]; normal: number[]; surf: number[]; paint: number[]; index: number[]; ids: Map<string, number>; plates?: Placed[] };
const out = (): Out => ({ position: [], normal: [], surf: [], paint: [], index: [], ids: new Map() }), mesh = (o: Out): MeshData => ({ position: Float32Array.from(o.position), normal: Float32Array.from(o.normal), surf: Uint8Array.from(o.surf), paint: Uint8Array.from(o.paint), index: Uint32Array.from(o.index) });
function put(o: Out, p: ArrayLike<number>, n: ArrayLike<number>, m: Mat) {
  const key = `${[p[0], p[1], p[2]].map(v => Math.round(v * 2e4))}|${[n[0], n[1], n[2]].map(v => Math.round(v * 60))}|${m.tint}|${m.layer}|${m.rough}|${m.extra}`; let i = o.ids.get(key);
  if (i === undefined) { o.ids.set(key, i = o.position.length / 3); o.position.push(p[0], p[1], p[2]); o.normal.push(n[0], n[1], n[2]); o.surf.push(...m.tint, m.layer); o.paint.push(m.rough, 0, 0, m.extra); } o.index.push(i);
}
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v))), srgb = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
async function lay(o: Out, t: Tri, stuff: string, mat: number, g: ReturnType<typeof glb>, a: Auto) {
  const m = g.json.materials?.[mat] ?? {}, old = m.extensions?.KHR_materials_pbrSpecularGlossiness, r = old ? { baseColorTexture: old.diffuseTexture, baseColorFactor: old.diffuseFactor, metallicFactor: Math.max(...(old.specularFactor ?? [1])) > 0.5 && Math.max(...(old.diffuseFactor ?? [1])) < 0.1 && (old.glossinessFactor ?? 1) > 0.95 ? 1 : 0, roughnessFactor: 1 - (old.glossinessFactor ?? 1) } : m.pbrMetallicRoughness ?? {}, tex = r.baseColorTexture?.index;
  if (stuff === "tyre") stuff = tex === undefined ? "rubber" : "picture";
  if (stuff in P) { const s = matOf(P[stuff as keyof typeof P]); for (let i = 0; i < t.p.length; i += 3) put(o, t.p.slice(i, i + 3), t.n.slice(i, i + 3), s); return; }
  const c = (r.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3).map(srgb), metal = r.metallicFactor ?? 0, rough = stuff === "lamps" ? 0.12 : Math.max(0.24, r.roughnessFactor ?? 0.6);
  if (tex === undefined || stuff === "plain") { const s: Mat = { tint: c.map((v: number) => byte(Math.max(v, 18))) as Mat["tint"], layer: metal > 0.5 ? layer.metal : layer.paint, rough: byte(rough * 255), extra: byte(metal * 255) }; for (let i = 0; i < t.p.length; i += 3) put(o, t.p.slice(i, i + 3), t.n.slice(i, i + 3), s); return; }
  const { data, info: { width: W, height: H } } = await sharp(image(g, tex)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), alpha = m.alphaMode === "BLEND" && (await sharp(image(g, tex)).metadata()).hasAlpha ? await sharp(image(g, tex)).extractChannel(3).raw().toBuffer() : undefined;
  const at = (u: number, v: number, e: number): number[] => { const s = [0, 0, 0]; let n = 0; for (const du of [-0.5, 0, 0.5]) for (const dv of [-0.5, 0, 0.5]) { const x = Math.min(W - 1, Math.floor(((u + du * e) % 1 + 1) % 1 * W)), y = Math.min(H - 1, Math.floor(((v + dv * e) % 1 + 1) % 1 * H)), q = (y * W + x) * 3; for (let k = 0; k < 3; k++) s[k] += data[q + k]; n++; } return s.map(v => v / n); };
  const hued = Array.isArray(a.painted), usual = Array.isArray(a.painted) ? a.painted : a.painted ? common(data) : undefined;
  // An edge is halved while the picture changes along it and its halves are not shorter than what a pixel sees from two metres.
  type V = { p: number[]; n: number[]; t: number[] }; const memo = new Map<string, V | null>();
  const key = (x: V) => x.p.map(v => Math.round(v * 1e5)).join() + x.t.map(v => Math.round(v * 1e5)).join(), mid = (x: V, y: V): V | null => {
    const kx = key(x), ky = key(y), k = kx < ky ? kx + "/" + ky : ky + "/" + kx, had = memo.get(k); if (had !== undefined) return had; const l = Math.hypot(x.p[0] - y.p[0], x.p[1] - y.p[1], x.p[2] - y.p[2]); let split = l > 0.12;
    if (!split && l > 0.009) { const e = Math.hypot((x.t[0] - y.t[0]), (x.t[1] - y.t[1])) / 8, lo = [255, 255, 255], hi = [0, 0, 0]; for (let i = 0; i <= 8; i++) { const c = at(x.t[0] + (y.t[0] - x.t[0]) * i / 8, x.t[1] + (y.t[1] - x.t[1]) * i / 8, e); for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], c[q]); hi[q] = Math.max(hi[q], c[q]); } } split = Math.max(...hi.map((v, q) => v - lo[q])) > 26; }
    const v = split ? { p: x.p.map((v, i) => (v + y.p[i]) / 2), n: x.n.map((v, i) => (v + y.n[i]) / 2), t: x.t.map((v, i) => (v + y.t[i]) / 2) } : null; memo.set(k, v); return v; };
  /** How much of the paint's own hue a colour has: what is mixed of it and something else, as at a seam, keeps none of it. */
  const blue = (q: number[]) => { const u = a.painted as number[], m = (u[0] + u[1] + u[2]) / 3, w = u.map(v => v - m), e = Math.hypot(...w); return (q[0] * w[0] + q[1] * w[1] + q[2] * w[2]) / e; };
  const corner = (x: V) => { let c = at(x.t[0], x.t[1], 0.0015); if (hued && blue(c) > 8 && blue(c) <= 40) c = [Math.min(...c), Math.min(...c), Math.min(...c)]; if (a.dim) c = c.map(v => v * a.dim!); if (a.hue !== undefined) { const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; c = c.map(v => l + (v - l) * a.hue!); } return c; };
  /** How much of it hides what is behind, 0 to 255. */
  const cover = (q: V[]) => { const u = q.reduce((s, v) => s + v.t[0], 0) / 3, w = q.reduce((s, v) => s + v.t[1], 0) / 3; return alpha![Math.min(H - 1, Math.floor((w % 1 + 1) % 1 * H)) * W + Math.min(W - 1, Math.floor((u % 1 + 1) % 1 * W))]; };
  const draw = (x: V, y: V, z: V, deep: number) => {
    const a1 = deep < 9 ? mid(x, y) : null, b1 = deep < 9 ? mid(y, z) : null, c1 = deep < 9 ? mid(z, x) : null, n = +!!a1 + +!!b1 + +!!c1;
    if (n === 3) { draw(x, a1!, c1!, deep + 1); draw(a1!, y, b1!, deep + 1); draw(c1!, b1!, z, deep + 1); draw(a1!, b1!, c1!, deep + 1); return; }
    if (n) { const [p, q, s, m1, m2] = a1 ? b1 ? [y, z, x, b1, a1] : c1 ? [x, y, z, a1, c1] : [x, y, z, a1, null] : b1 ? c1 ? [z, x, y, c1, b1] : [y, z, x, b1, null] : [z, x, y, c1!, null]; if (m2) { draw(p, m1!, m2, deep + 1); draw(m1!, q, s, deep + 1); draw(m1!, s, m2, deep + 1); } else { draw(p, m1!, s, deep + 1); draw(m1!, q, s, deep + 1); } return; }
    // What one sees through is a window in the picture of a whole car, and nothing at all before a lamp.
    if (alpha) { const c = cover([x, y, z]); if (stuff === "lamps" && c < 140) return; if (usual && c < 215) { if (Math.max(x.p[1], y.p[1], z.p[1]) < 0.98) return; for (const v of [x, y, z]) { const l = Math.hypot(...v.n) || 1; put(o, v.p, v.n.map(e => e / l), matOf(P.carGlass)); } return; } }
    // A lens: red ones brake, clear ones shine; what is dark between them is its housing.
    const cs = [x, y, z].map(corner), mean = [0, 1, 2].map(k => (cs[0][k] + cs[1][k] + cs[2][k]) / 3), red = mean[0] > 70 && mean[0] > mean[1] * 1.9, clear = Math.min(...mean) > 120, beam = stuff === "lamps" && (red || clear), lay = beam ? layerOf(P.tailLamp) : layer.paint;
    // The same colour with a shade or a light of the picture's own on it is paint as well.
    const painted = (q: number[]) => { if (hued) return blue(q) > 40; const u = usual!, k = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2]); return Math.hypot(q[0] - u[0], q[1] - u[1], q[2] - u[2]) < 58 || (k > 0.42 && k < 1.5 && Math.max(...q) > 84 && Math.hypot(q[0] - u[0] * k, q[1] - u[1] * k, q[2] - u[2] * k) < 20); };
    if (usual && mean[0] > 130 && mean[2] < 90 && mean[0] > mean[1] * 1.6) { for (const v of [x, y, z]) { const l = Math.hypot(...v.n) || 1; put(o, v.p, v.n.map(e => e / l), matOf(v.p[0] < 0 ? P.tailLamp : P.orange)); } return; }
    if (usual && cs.every(painted)) { for (const v of [x, y, z]) { const l = Math.hypot(...v.n) || 1; put(o, v.p, v.n.map(e => e / l), matOf(P.carPaint)); } return; }
    [x, y, z].forEach((v, i) => { const l = Math.hypot(...v.n) || 1; put(o, v.p, v.n.map(e => e / l), { tint: cs[i].map(v => /* Not 256: a byte makes it 0. */ Math.min(255, byte(Math.max(v, 14) / 4) * 4)) as Mat["tint"], layer: lay, rough: byte((beam ? 0.1 : rough) * 255), extra: beam ? byte(red ? 128 : 242) : 0 }); });
  };
  for (let i = 0; i < t.p.length / 9; i++) { const v = [0, 1, 2].map((k): V => ({ p: t.p.slice(i * 9 + k * 3, i * 9 + k * 3 + 3), n: t.n.slice(i * 9 + k * 3, i * 9 + k * 3 + 3), t: t.t.slice(i * 6 + k * 2, i * 6 + k * 2 + 2) })); draw(v[0], v[1], v[2], 0); }
}
/** The colour that most of a picture has, in steps of 16. */
function common(data: Buffer): number[] { const n = new Map<number, number>(); for (let i = 0; i < data.length; i += 21) { const o = i - i % 3, k = (data[o] >> 4) << 8 | (data[o + 1] >> 4) << 4 | data[o + 2] >> 4; if (data[o + 1] > 90) n.set(k, (n.get(k) ?? 0) + 1); } const k = [...n].sort((a, b) => b[1] - a[1])[0][0]; return [k >> 8, k >> 4 & 15, k & 15].map(v => v * 16 + 8); }
const layerOf = (p: number) => matOf(p).layer;
/** The wheels of a car that has no tyres by name: four rounds that touch the ground. */
function round(parts: Load): Wheels {
  const low: number[][] = []; for (const { tris: { p } } of parts) for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 0.03) low.push([p[i], p[i + 2]]); const f = low.filter(q => q[0] > 0), b = low.filter(q => q[0] <= 0), mean = (l: number[][]) => (Math.min(...l.map(q => q[0])) + Math.max(...l.map(q => q[0]))) / 2, z = low.map(q => Math.abs(q[1])), z0 = Math.min(...z), z1 = Math.max(...z);
  return { x: [mean(f), mean(b)], z: (z0 + z1) / 2, r: 0.3, w: z1 - z0 + 0.03 };
}
/** Which triangles are seen from some way off: a depth picture from each of many directions, none from far below. */
function visible(lists: number[][]): Uint8Array[] {
  const S = 760, D = new Float32Array(S * S), ways: number[][] = [], out = lists.map(l => new Uint8Array(l.length / 9)), front = lists.map(l => new Uint8Array(l.length / 9)), back = lists.map(l => new Uint8Array(l.length / 9)); let R = 0; const c = [0, 0.8, 0]; for (const l of lists) for (let i = 0; i < l.length; i += 3) R = Math.max(R, Math.hypot(l[i] - c[0], l[i + 1] - c[1], l[i + 2] - c[2]));
  for (let i = 0; i < 64; i++) { const y = 1 - i / 63 * 1.16, r = Math.sqrt(Math.max(0, 1 - y * y)), f = i * 2.39996; ways.push([Math.cos(f) * r, y, Math.sin(f) * r]); }
  const k = S / 2 / R * 0.99;
  for (const w of ways) {
    const s = Math.hypot(w[0], w[2]) < 0.01 ? [1, 0, 0] : [-w[2] / Math.hypot(w[0], w[2]), 0, w[0] / Math.hypot(w[0], w[2])], u = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]], at = (l: number[], i: number): [number, number, number] => { const x = l[i] - c[0], y = l[i + 1] - c[1], z = l[i + 2] - c[2]; return [(x * s[0] + y * s[1] + z * s[2]) * k + S / 2, (x * u[0] + y * u[1] + z * u[2]) * k + S / 2, x * w[0] + y * w[1] + z * w[2]]; };
    D.fill(-Infinity);
    for (const l of lists) for (let t = 0; t < l.length; t += 9) {
      const [ax, ay, ad] = at(l, t), [bx, by, bd] = at(l, t + 3), [cx, cy, cd] = at(l, t + 6), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(S - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(S - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, e = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, f = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, h = 1 - e - f; if (e < 0 || f < 0 || h < 0) continue; const d = e * ad + f * bd + h * cd, i = y * S + x; if (d > D[i]) D[i] = d; }
    }
    lists.forEach((l, j) => { for (let t = 0; t < l.length; t += 9) { const a = at(l, t), b = at(l, t + 3), q = at(l, t + 6), turn = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]); for (const [e, f, h] of [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]]) { const x = Math.floor(a[0] * e + b[0] * f + q[0] * h), y = Math.floor(a[1] * e + b[1] * f + q[1] * h); if (x < 0 || y < 0 || x >= S || y >= S) continue; if (a[2] * e + b[2] * f + q[2] * h > D[y * S + x] - 0.02) { (turn > 0 ? front : back)[j][t / 9]++; break; } } } });
  }
  // A sheet that is there twice, once for each side, has no border that a simplifier could see, and is eaten from its edge: one of the two
  // stays, the one that is looked at; and what is seen from behind is turned round.
  const place = new Map<string, number>(), id = (l: number[], i: number) => { const k = `${Math.round(l[i] * 5e3)},${Math.round(l[i + 1] * 5e3)},${Math.round(l[i + 2] * 5e3)}`; let v = place.get(k); if (v === undefined) place.set(k, v = place.size); return v; }, there = new Set<string>();
  lists.forEach((l, j) => { for (let t = 0; t < l.length; t += 9) { const f = front[j][t / 9], b = back[j][t / 9]; if (!f && !b) continue; const key = [id(l, t), id(l, t + 3), id(l, t + 6)].sort((x, y) => x - y).join(); if (there.has(key)) continue; there.add(key); out[j][t / 9] = b > f ? 2 : 1; } });
  // A flat panel is seen as a whole: one of its faces that no look fell on goes with those beside it.
  {
    const by = new Map<string, [j: number, t: number][]>(), edge = (l: number[], t: number, q: number) => { const x = id(l, t + q * 3), y = id(l, t + (q + 1) % 3 * 3); return x < y ? `${x},${y}` : `${y},${x}`; }, queue: [number, number][] = [];
    const looks = (l: number[], t: number) => { const a = [0, 1, 2].map(k => l[t + 3 + k] - l[t + k]), b = [0, 1, 2].map(k => l[t + 6 + k] - l[t + k]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], h = Math.hypot(...n) || 1; return n.map(v => v / h); };
    lists.forEach((l, j) => { for (let t = 0; t < l.length; t += 9) { if (out[j][t / 9]) { queue.push([j, t]); continue; } for (let q = 0; q < 3; q++) { const k = edge(l, t, q), e = by.get(k); if (e) e.push([j, t]); else by.set(k, [[j, t]]); } } });
    for (let s = 0; s < queue.length; s++) { const [j, t] = queue[s], n = looks(lists[j], t); for (let q = 0; q < 3; q++) for (const [k, u] of by.get(edge(lists[j], t, q)) ?? []) { const l = lists[k]; if (out[k][u / 9]) continue; const m = looks(l, u); if (Math.abs(n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) < 0.985) continue; const key = [id(l, u), id(l, u + 3), id(l, u + 6)].sort((x, y) => x - y).join(); if (there.has(key)) continue; there.add(key); out[k][u / 9] = 1; queue.push([k, u]); } }
  }
  // Faces that share an edge look the same way: all that hang together are turned as most of what is seen of them wants it. A sheet
  // whose faces point here and there has an edge at every corner, and no simplifier gets it any coarser.
  const faces: { j: number; t: number; v: number[]; vote: number; area: number }[] = [], edges = new Map<string, [face: number, up: boolean][]>();
  lists.forEach((l, j) => { for (let t = 0; t < l.length; t += 9) if (out[j][t / 9]) {
    const v = [id(l, t), id(l, t + 3), id(l, t + 6)], a = [l[t + 3] - l[t], l[t + 4] - l[t + 1], l[t + 5] - l[t + 2]], b = [l[t + 6] - l[t], l[t + 7] - l[t + 1], l[t + 8] - l[t + 2]];
    for (let q = 0; q < 3; q++) { const x = v[q], y = v[(q + 1) % 3], k = x < y ? `${x},${y}` : `${y},${x}`, e = edges.get(k); if (e) e.push([faces.length, x < y]); else edges.set(k, [[faces.length, x < y]]); }
    const area = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2; faces.push({ j, t: t / 9, v, vote: (front[j][t / 9] - back[j][t / 9]) * area, area });
  } });
  const way = new Int8Array(faces.length);
  for (let s = 0; s < faces.length; s++) {
    if (way[s]) continue; const all = [s]; way[s] = 1; let sum = 0;
    for (let q = 0; q < all.length; q++) { const f = faces[all[q]]; sum += f.vote * way[all[q]]; for (let e = 0; e < 3; e++) { const x = f.v[e], y = f.v[(e + 1) % 3], two = edges.get(x < y ? `${x},${y}` : `${y},${x}`)!; if (two.length !== 2) continue; const [me, other] = two[0][0] === all[q] ? two : [two[1], two[0]]; if (way[other[0]]) continue; way[other[0]] = me[1] === other[1] ? -way[all[q]] : way[all[q]]; all.push(other[0]); } }
    // A patch of it as large as a hand that is only ever seen from its back was put in the wrong way round; single faces of that kind are chance.
    const w = sum < 0 ? -1 : 1, wrong = new Set(all.filter(q => { const { j, t } = faces[q], f = front[j][t], b = back[j][t]; return way[q] * w > 0 ? b > f * 6 + 1 : f > b * 6 + 1; }));
    for (const q of all) way[q] = way[q] * w as 1 | -1;
    for (const s of wrong) {
      wrong.delete(s); const patch = [s]; let area = 0;
      for (let q = 0; q < patch.length; q++) { const f = faces[patch[q]]; area += f.area; for (let e = 0; e < 3; e++) { const x = f.v[e], y = f.v[(e + 1) % 3]; for (const [o] of edges.get(x < y ? `${x},${y}` : `${y},${x}`)!) if (wrong.delete(o)) patch.push(o); } }
      if (area > 0.02) for (const q of patch) way[q] = -way[q] as 1 | -1;
    }
    for (const q of all) out[faces[q].j][faces[q].t] = way[q] > 0 ? 1 : 2;
  }
  return out;
}
