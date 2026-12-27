// The Model Y of EdinburghRT in the city's materials: +x is forward, y up, z to its right. The glTF looks along +z.
// Model by BloxBloger (CC BY-NC 4.0), see README.
import type { MeshData } from "@threert/three/virtual";
import { matOf, P } from "../mats.ts";
import sharp from "sharp";
import { accessor, glb, image } from "./rig.ts";

const STUFF: Record<string, number> = {
  roof: P.carGlass, paint: P.carPaint, window: P.carGlass, projector: P.headlamp, trim: P.rubber, gloss: P.black, caliper: P.red, reflector: P.lampOff, running: P.runningLamp, recess: P.tailLamp, tail: P.tailLamp, stop: P.tailLamp,
  badge: P.stainless, mirror: P.stainless, rotor: P.steel, rim: P.rimDark, rubber: P.rubber, insert: P.black,
};
/** Axles from the middle of the car, and half of what is between the wheels. */
export const TESLA = { x: [1.48295, -1.42471] as [number, number], z: 0.80428, r: 0.37, w: 0.3 };
export function tesla(file: string, part: "body" | "wheel"): MeshData {
  const g = glb(file), position: number[] = [], normal: number[] = [], surf: number[] = [], paint: number[] = [], index: number[] = [], { nodes, meshes, materials } = g.json;
  const add = (i: number) => {
    const p = meshes[nodes[i].mesh].primitives[0], name = materials[p.material].name, m = STUFF[name] ? matOf(STUFF[name]) : undefined; if (!m) return; const a = accessor(g, p.attributes.POSITION), n = accessor(g, p.attributes.NORMAL), c = p.attributes.COLOR_0 === undefined ? undefined : accessor(g, p.attributes.COLOR_0), first = position.length / 3;
    for (let v = 0; v < a.length / 3; v++) { position.push(a[v * 3 + 2], a[v * 3 + 1], -a[v * 3]); normal.push(n[v * 3 + 2], n[v * 3 + 1], -n[v * 3]); surf.push(...m.tint, m.layer); paint.push(m.rough, c ? Math.round((1 - c[v * 4]) * 200) : 0, 0, m.extra); }
    for (const v of accessor(g, p.indices)) index.push(first + v);
  };
  const find = (n: string) => nodes.findIndex((o: any) => o.name === n);
  // The right wheel's outside is at +z here.
  if (part === "wheel") for (const i of nodes[find("frontRight")].children) add(i);
  else {
    nodes.forEach((o: any, i: number) => { if (o.mesh !== undefined && /^body-/.test(o.name)) add(i); });
    // Number plates as they are here: 330 by 165 mm.
    for (const e of [1, -1]) for (const [w, h, d, y, stuff] of [[0.165, 0.0825, 0, 0, P.white], [0.1, 0.028, 0.002, -0.022, P.green], [0.06, 0.009, 0.002, 0.05, P.green]] as const) { const m = matOf(stuff), x = e * (e > 0 ? 2.392 + d : 2.372 + d), y0 = (e > 0 ? 0.52 : 0.6) + y, first = position.length / 3; for (const [a, b] of [[-w, -h], [w, -h], [w, h], [-w, h]]) { position.push(x, y0 + b, -e * a); normal.push(e, 0, 0); surf.push(...m.tint, m.layer); paint.push(m.rough, 0, 0, m.extra); } index.push(first, first + 1, first + 2, first, first + 2, first + 3); }
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), surf: Uint8Array.from(surf), paint: Uint8Array.from(paint), index: Uint32Array.from(index) };
}

/** The sedan of walk street: one skin with a picture. +x is forward after it is turned; its wheels are cut out of it. */
export const SEDAN = { x: [1.575, -1.325] as [number, number], z: 0.765, r: 0.335, w: 0.27 };
const LONG = 4.88;
export function sedan(file: string, part: "body" | "wheel", layer: number, colour: Buffer, S: number): MeshData {
  const g = glb(file), p = g.json.meshes[0].primitives[0], a = accessor(g, p.attributes.POSITION), n = accessor(g, p.attributes.NORMAL), t = accessor(g, p.attributes.TEXCOORD_0), index = accessor(g, p.indices), { min, max } = g.json.accessors[p.attributes.POSITION], k = LONG / (max[0] - min[0]), N = a.length / 3;
  const position = new Float32Array(N * 3), normal = new Float32Array(N * 3), surf = new Uint8Array(N * 4), keep: number[] = [];
  for (let i = 0; i < N; i++) { position.set([-(a[i * 3] - (min[0] + max[0]) / 2) * k, (a[i * 3 + 1] - min[1]) * k, -a[i * 3 + 2] * k], i * 3); normal.set([-n[i * 3], n[i * 3 + 1], -n[i * 3 + 2]], i * 3); const o = (Math.min(S - 1, Math.floor(t[i * 2 + 1] * S)) * S + Math.min(S - 1, Math.floor(t[i * 2] * S))) * 3; surf.set([colour[o], colour[o + 1], colour[o + 2], layer], i * 4); }
  // A triangle that lies in the drum of a wheel is the wheel's.
  for (let q = 0; q < index.length; q += 3) { const v = [index[q], index[q + 1], index[q + 2]], c = [0, 1, 2].map(e => v.reduce((s, i) => s + position[i * 3 + e], 0) / 3), front = c[0] > 0, dx = c[0] - SEDAN.x[front ? 0 : 1], inside = Math.hypot(dx, c[1] - SEDAN.r) < SEDAN.r * 1.015 && Math.abs(c[2]) > SEDAN.z - 0.16 && v.every(i => Math.hypot(position[i * 3] - SEDAN.x[front ? 0 : 1], position[i * 3 + 1] - SEDAN.r) < SEDAN.r * 1.09); if (part === "body" ? !inside : inside && front && c[2] > 0) keep.push(...v); }
  if (part === "wheel") for (let i = 0; i < N; i++) { position[i * 3] -= SEDAN.x[0]; position[i * 3 + 1] -= SEDAN.r; position[i * 3 + 2] -= SEDAN.z; }
  return { position, normal, uv: t, surf, paint: new Uint8Array(N * 4), index: Uint32Array.from(keep) };
}
/** Its picture: white is paint, which takes the colour of the instance; red lenses and clear ones give light. */
export async function sedanPicture(file: string, S: number): Promise<{ a: Buffer; b: Buffer; mean: [number, number] }> {
  const g = glb(file), m = g.json.materials[0], raw = (t: number) => sharp(image(g, t)).resize(S, S).removeAlpha().raw().toBuffer(), [c, n, o] = await Promise.all([raw(m.pbrMetallicRoughness.baseColorTexture.index), raw(m.normalTexture.index), raw(m.pbrMetallicRoughness.metallicRoughnessTexture.index)]), a = Buffer.alloc(S * S * 4), b = Buffer.alloc(S * S * 4);
  let sum = 0, count = 0; for (let i = 0; i < S * S; i++) { const [r, y, l] = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]], /* The grey at the edge of a gap is paint in its shadow, not a line of its own. */ white = Math.max(0, Math.min(1, (Math.min(r, y, l) - 58) / 40)) * Math.max(0, Math.min(1, (56 - Math.max(r, y, l) + Math.min(r, y, l)) / 20)); if (white > 0.9 && Math.min(r, y, l) > 165) { sum += (y / 255) ** 2.2; count++; } a.set([r, y, l, 0], i * 4); b.set([n[i * 3], n[i * 3 + 1], o[i * 3 + 1], Math.round(white * 255)], i * 4); }
  return { a, b, mean: [sum / Math.max(1, count), 0.05] };
}
