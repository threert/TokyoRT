import sharp from "sharp";
import { buildVirtualMesh, ready } from "@threert/three/virtual/build";
import { axles, bodies, wheels } from "./kit/cars.ts";
import { pieceMesh, ready as pieces } from "./kit/piece.ts";
import { Rig, glb, image, type Gesture } from "./people/rig.ts";
import { handShape } from "./people/grasp.ts";
import { planted, soles } from "./people/stride.ts";
import { sedan, tesla } from "./people/tesla.ts";
import { phone, umbrella } from "./people/umbrella.ts";

export type Job = { piece: string; file?: string; /** Its picture's. */ layer?: number } | { file: string; layer: number; gesture: Gesture; k: number; count: number; keepPose?: boolean };
/** How far a vertex can have come from the pose before, in metres along each axis: a byte of `paint` for each. */
export const REACH = 0.2;
const own = { ...bodies, ...wheels }, rigs = new Map<string, { rig: Rig; colour: Uint8Array }>(), S = 512;
export default async () => {
  await ready; await pieces;
  return async (job: Job) => {
    if ("piece" in job) {
      const { piece: name } = job; if (job.layer !== undefined) { const S = 1024, g = glb(job.file!), c = await sharp(image(g, g.json.materials[0].pbrMetallicRoughness.baseColorTexture.index)).resize(S, S).removeAlpha().raw().toBuffer(); return { built: buildVirtualMesh(sedan(job.file!, name.startsWith("body") ? "body" : "wheel", job.layer, c, S), { name, detail: 2, finest: 0.001, weights: { normal: 0.02, uv: 0.8, surf: 0, paint: 0 } }) }; }
      const m = name === "umbrella" ? umbrella() : name === "phone" ? phone() : job.file ? tesla(job.file, name.startsWith("body") ? "body" : "wheel") : await (own[name].load?.() ?? pieceMesh(own[name]));
      /* Lacquer mirrors the street: where the normals of a coarser level are off, what it shows breaks into pieces long before the shape does. */
      return { axles: await axles(name), built: buildVirtualMesh(m, { name, detail: 2, finest: 0.001, sloppy: true, weights: { normal: name.startsWith("body.") ? 0.15 : 0.03, surf: 0.02, paint: 0.004 } }) };
    }
    let r = rigs.get(job.file);
    if (!r) {
      if (PLAIN.test(job.file)) { const rig = new Rig(job.file); rigs.set(job.file, r = { rig, colour: await painted(rig, job.file, job.layer) }); } else {
      const rig = new Rig(job.file), g = glb(job.file), pixels = await sharp(image(g, g.json.materials[0].pbrMetallicRoughness.baseColorTexture.index)).resize(S, S).removeAlpha().raw().toBuffer(), n = rig.position.length / 3, colour = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { const x = Math.min(S - 1, Math.max(0, Math.floor((rig.uv[i * 2] % 1 + 1) % 1 * S))), y = Math.min(S - 1, Math.max(0, Math.floor((rig.uv[i * 2 + 1] % 1 + 1) % 1 * S))), o = (y * S + x) * 3; colour.set([pixels[o], pixels[o + 1], pixels[o + 2], job.layer], i * 4); }
      rigs.set(job.file, r = { rig, colour }); }
    }
    const plain = PLAIN.test(job.file);
    // Truncating each pose at 4.5 mm collapses different eyelid and lip
    // edges at each step. Retain the input mesh at the finest level for
    // nearby walkers. The ordinary coarser steps remain available.
    const finest = plain ? .002 : job.keepPose ? 0 : .0045;
    const p = r.rig.pose(job.gesture, job.k / job.count, !plain);
    const old = r.rig.pose(job.gesture, (job.k + job.count - 1) % job.count / job.count, !!p.closed);
    const from = old.position, came = new Uint8Array(p.position.length / 3 * 4);
    for (let i = 0; i < came.length / 4; i++) for (let a = 0; a < 3; a++) came[i * 4 + a] = 128 + Math.max(-127, Math.min(127, Math.round((from[i * 3 + a] - p.position[i * 3 + a]) / REACH * 127)));
    const surf = p.closed && old.closed ?
      handShape(r.colour,came,p.position,p.closed,from,old.closed) : r.colour;
    return { rig: { name: r.rig.name, height: r.rig.height, speed: r.rig.speed, seconds: r.rig.seconds, ...(plain && { plain }) }, hold: p.hold, grips:p.grips, feet: soles(r.rig, p.position),
      plant: job.gesture === "walk" || job.gesture === "umbrella" ? planted(from, p.position) : undefined,
      built: buildVirtualMesh({ position: p.position, normal: p.normal, ...(!plain && { uv: r.rig.uv }), surf, paint: came, index: r.rig.index }, { name: `${r.rig.name}.${job.gesture}.${job.k}`, finest, weights: plain ? { normal: 0.006, surf: 0.1, paint: 0 } : { normal: 0.006, uv: 0.05, surf: 0, paint: 0 } }) };
  };
};

/** Models of so many triangles that their colours fit on the corners: no picture, so none that is cut into scraps and torn when they are simplified. */
export const PLAIN = /marine/;
/** The picture's colour round each corner, the same for all that share its place. Lamps here are warm enough: what was painted cream is white. */
async function painted(rig: Rig, file: string, layer: number): Promise<Uint8Array> {
  const g = glb(file), { data, info } = await sharp(image(g, g.json.materials[0].pbrMetallicRoughness.baseColorTexture.index)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = info, { position: P, uv, index } = rig, n = P.length / 3, place = new Int32Array(n), seen = new Map<string, number>();
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let v = seen.get(k); if (v === undefined) seen.set(k, v = i); place[i] = v; }
  const sum = new Float64Array(n * 4), wrap = (v: number, S: number) => Math.min(S - 1, Math.floor((v % 1 + 1) % 1 * S));
  // Inside of the triangles, never on their edges: there the neighbouring scrap shines through.
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) for (const [a, b] of [[0.7, 0.15], [0.5, 0.25], [0.6, 0.3], [0.6, 0.1]]) {
    const v = [index[t + k], index[t + (k + 1) % 3], index[t + (k + 2) % 3]], c = 1 - a - b, x = wrap(uv[v[0] * 2] * a + uv[v[1] * 2] * b + uv[v[2] * 2] * c, W), y = wrap(uv[v[0] * 2 + 1] * a + uv[v[1] * 2 + 1] * b + uv[v[2] * 2 + 1] * c, H), o = (y * W + x) * 3, q = place[v[0]] * 4;
    for (let e = 0; e < 3; e++) sum[q + e] += (data[o + e] / 255) ** 2.2; sum[q + 3]++;
  }
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const q = place[i] * 4, c = [0, 1, 2].map(e => sum[q + e] / Math.max(1, sum[q + 3])), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, much = (Math.max(...c) - Math.min(...c)) / Math.max(1e-4, ...c), keep = much > 0.6 && l > 0.05 ? 1 : 0.3; out.set([...c.map(v => Math.round(Math.min(1, (l + (v - l) * keep) * (l > 0.3 ? 1.12 : 1)) ** (1 / 2.2) * 255)), layer], i * 4); }
  return out;
}
