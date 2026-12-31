// Bodies for what moves: parts of a batch for the picture, and compact lists of simple meshes for rays.
import * as THREE from "three/webgpu";
import { type VirtualBatch, type VirtualGeometry, type VirtualPart, type VirtualStore, createDecoded, cutMesh, decodeStep, loadPack, type MeshRecord } from "@threert/three/virtual";
import { RAYS } from "./shade.ts";
import { vehicleMinimum } from "./street-budget.ts";

export type Pack = Awaited<ReturnType<typeof loadPack>>;
/** A mesh that some of the movers wear. The store asks how near the nearest of them is. */
export class Shape {
  readonly geometry: VirtualGeometry; readonly clusters: number; readonly record: MeshRecord; near = Infinity;
  readonly nearest = new THREE.Matrix4();
  private constructor(geometry: VirtualGeometry, record: MeshRecord) { this.geometry = geometry; this.record = record; this.clusters = record.steps[record.steps.length - 1].clusters; }
  /** `errorScale`: what the errors of its meshes count for. */
  static async load(store: VirtualStore, pack: Pack, name: string, near?: () => number, errorScale = 1): Promise<Shape> {
    const r = pack.index.meshes.find(m => m.name === name); if (!r) throw new Error(`No mesh ${name}`); const d = createDecoded(r, 1); decodeStep(r, 0, await pack.read(r.offset, r.steps[0].bytes), d);
    const minimumSteps = vehicleMinimum(name, r.steps);
    const s = new Shape(store.geometry(r, pack.read, cutMesh(d, r.steps[0].error), { errorScale, minimumSteps }), r);
    const reach = Math.hypot(...r.center) + r.radius;
    store.add({ geometry: s.geometry, matrixWorld: s.nearest }, () => Math.max(0.05, (near ? near() : s.near) - reach));
    return s;
  }
}
/** One of the movers' parts: it has a place in the batch from when it is first worn. */
export class Worn {
  private part?: VirtualPart; private readonly batch: VirtualBatch; private readonly room: number;
  constructor(batch: VirtualBatch, room = 0) { this.batch = batch; this.room = room; }
  /** `fresh`: it is somebody else now. */
  wear(shape: Shape, m: ArrayLike<number>, distance: number, fresh = false): boolean {
    let p = this.part, made = false;
    // Let the store measure on-screen importance at the same instance as
    // distance. An identity transform would rank a passing vehicle at (0,0,0).
    if (distance <= shape.near) {
      shape.near = distance;
      shape.nearest.fromArray(m as number[]);
    }
    if (p && (fresh || p.geometry !== shape.geometry)) { if (this.room >= shape.clusters) this.batch.show(p, shape.geometry); else { p.visible = false; this.batch.withdraw(p); p = undefined; } }
    if (!p) { p = this.part = this.batch.place(shape.geometry, new THREE.Matrix4().fromArray(m as number[]), this.room); made = true; } else this.batch.move(p, m); p.visible = true; return made;
  }
  value(name: string, v: ArrayLike<number>) { if (this.part) this.batch.value(this.part, name, v); }
  hide() { if (this.part) this.part.visible = false; }
}
/** Simple bodies that only rays meet, as many as there are at the moment. */
export class Shades {
  readonly mesh: THREE.InstancedMesh; private n = 0; private readonly max: number;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, max: number) {
    this.max = max; const m = this.mesh = new THREE.InstancedMesh(geometry, material, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); m.frustumCulled = m.matrixAutoUpdate = m.receiveShadow = m.visible = false; m.castShadow = true; m.userData.threeRTTraced = "only"; m.layers.set(RAYS); m.count = 0;
  }
  begin() { this.n = 0; }
  add(m: ArrayLike<number>, tint?: readonly number[]) { if (this.n >= this.max) return; (this.mesh.instanceMatrix.array as Float32Array).set(m, this.n * 16); (this.mesh.instanceColor!.array as Float32Array).set(tint ?? [1, 1, 1], this.n * 3); this.n++; }
  end() { const { mesh, n } = this; if (n || mesh.count) { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true; } }
}
/** A body drawn in by `by` metres. With few triangles it stands out over the real one here and there, and would throw its shadow on it. */
function drawnIn(from: Float32Array, index: Uint32Array, by: number): Float32Array {
  const P = from.slice(), ids = new Map<string, number>(), of = new Uint32Array(P.length / 3), out: number[] = [];
  for (let i = 0; i < of.length; i++) { const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`; let j = ids.get(k); if (j === undefined) { ids.set(k, j = out.length / 3); out.push(0, 0, 0); } of[i] = j; }
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], u = [0, 1, 2].map(k => from[b + k] - from[a + k]), v = [0, 1, 2].map(k => from[c + k] - from[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [index[t], index[t + 1], index[t + 2]]) for (let k = 0; k < 3; k++) out[of[q] * 3 + k] += n[k]; }
  for (let i = 0; i < of.length; i++) { const j = of[i] * 3, l = Math.hypot(out[j], out[j + 1], out[j + 2]); if (l > 1e-9) for (let k = 0; k < 3; k++) P[i * 3 + k] -= out[j + k] / l * by; } return P;
}
/** A mesh cut at `error`, as rays see it: plain colours, lamps that give light. `people`: their colours are on the vertices. */
export async function plain(pack: Pack, name: string, error: number, people = false): Promise<THREE.BufferGeometry> {
  const r = pack.index.meshes.find(m => m.name === name)!, d = createDecoded(r, r.steps.length); for (let k = 0; k < r.steps.length; k++) { decodeStep(r, k, await pack.read(r.offset + r.steps[k].offset, r.steps[k].bytes), d); if (r.steps[k].error <= error) break; }
  const m = cutMesh(d, error), n = m.position.length / 3, color = new Float32Array(n * 3), glow = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const l = m.surf![i * 4 + 3] & 127, c = [0, 1, 2].map(k => (m.surf![i * 4 + k] / 255) ** 2.2); color.set(!people && (l === 40 || l === 43) ? [0.05, 0.05, 0.05] : c, i * 3); if (!people && l === 41) glow[i * 2] = (m.paint![i * 4 + 3] / 255) ** 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(drawnIn(m.position, m.index, Math.min(0.06, error * 0.7)), 3)); g.setAttribute("normal", new THREE.BufferAttribute(m.normal.slice(), 3)); g.setAttribute("color", new THREE.BufferAttribute(color, 3)); g.setAttribute("uv", new THREE.BufferAttribute(glow, 2)); g.setIndex(new THREE.BufferAttribute(m.index.slice(), 1)); g.computeBoundingSphere(); return g;
}
