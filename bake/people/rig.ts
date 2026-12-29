// A walker's glTF: skin, bones and one walk, posed at any moment of it, and in what the walk itself does not have:
// standing, looking at a phone, holding an umbrella. The model faces +z, its left hand is at +x.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import * as THREE from "three";

export const glb = (file: string) => { const b = readFileSync(file), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) }; };
export function accessor({ json, bin }: ReturnType<typeof glb>, i: number): any {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], k = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as Record<string, number>)[a.type], T: any = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType as 5126], e = T.BYTES_PER_ELEMENT, stride = v.byteStride ?? k * e, at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new T(a.count * k);
  if (stride === k * e && !(at % e)) out.set(new T(bin.buffer, at, a.count * k));
  else for (let q = 0; q < a.count; q++) out.set(new T(bin.buffer.slice(at + q * stride, at + q * stride + k * e)), q * k);
  return a.normalized ? Float32Array.from(out, (x: number) => x / (e === 1 ? 255 : 65535)) : out;
}
export const image = ({ json, bin }: ReturnType<typeof glb>, t: number) => { const v = json.bufferViews[json.images[json.textures[t].source].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };

type V3 = [number, number, number];
type Local = { t: THREE.Vector3; r: THREE.Quaternion; s: THREE.Vector3; m?: number[] };
export type Gesture = "walk" | "stand" | "phone" | "umbrella" | "shelter";
/** What a body does in a set of poses, how many of them there are, and the seconds that they take: those of the walk if 0. */
export const SETS: { name: Gesture; count: number; seconds: number }[] = [{ name: "walk", count: 24, seconds: 0 }, { name: "umbrella", count: 24, seconds: 0 }, { name: "stand", count: 8, seconds: 5 }, { name: "phone", count: 8, seconds: 6 }, { name: "shelter", count: 8, seconds: 5 }];

export class Rig {
  readonly name: string; readonly position: Float32Array; readonly normal: Float32Array; readonly uv: Float32Array; readonly joints: ArrayLike<number>; readonly weights: Float32Array; readonly index: Uint32Array; readonly seconds: number; height = 0; speed = 0;
  readonly bones: string[]; private readonly nodes: any[]; private readonly parent = new Map<number, number>(); private readonly skin: number[]; private readonly inverse: Float32Array; private readonly tracks: { node: number; path: string; t: Float32Array; v: Float32Array }[]; private readonly rest: THREE.Quaternion[];
  constructor(file: string) {
    const g = glb(file), { json } = g, p = json.meshes[0].primitives[0], skin = json.skins[0], anim = json.animations.find((a: any) => /walk/i.test(a.name)) ?? json.animations[0];
    this.name = basename(file, ".glb").replace(/^jp_ped_|_walk$/g, ""); this.nodes = json.nodes; this.nodes.forEach((o, i) => o.children?.forEach((c: number) => this.parent.set(c, i)));
    this.position = accessor(g, p.attributes.POSITION); this.normal = accessor(g, p.attributes.NORMAL); this.uv = accessor(g, p.attributes.TEXCOORD_0); this.joints = accessor(g, p.attributes.JOINTS_0); this.weights = accessor(g, p.attributes.WEIGHTS_0); this.index = Uint32Array.from(accessor(g, p.indices));
    this.skin = skin.joints; this.bones = this.skin.map(i => this.nodes[i].name); this.inverse = accessor(g, skin.inverseBindMatrices);
    this.tracks = anim.channels.map((c: any) => ({ node: c.target.node, path: c.target.path, t: accessor(g, anim.samplers[c.sampler].input), v: accessor(g, anim.samplers[c.sampler].output) })); this.seconds = Math.max(...this.tracks.map(t => t.t[t.t.length - 1]));
    // The middle of the walk is how the body stands: the legs under it, the arms hanging.
    const all = Array.from({ length: 24 }, (_, k) => this.at(this.seconds * k / 24)); this.rest = this.nodes.map((_, i) => { const q = all[0][i].r.clone(), s = new THREE.Vector4(0, 0, 0, 0); for (const l of all) { const r = l[i].r, e = r.dot(q) < 0 ? -1 : 1; s.add(new THREE.Vector4(r.x * e, r.y * e, r.z * e, r.w * e)); } return new THREE.Quaternion(s.x, s.y, s.z, s.w).normalize(); });
    { const q = this.shape(this.matrices(this.at(0))).position; for (let i = 1; i < q.length; i += 3) this.height = Math.max(this.height, q[i]); }
    // The speed at which the lowest point goes backwards is that of the walk.
    let last: Float32Array | undefined; const v: number[] = []; for (let k = 0; k <= 24; k++) { const q = this.shape(this.matrices(this.at(this.seconds * k / 24))).position; if (last) { let low = Infinity, at = 0; for (let i = 0; i < q.length; i += 3) if (q[i + 1] + last[i + 1] < low) { low = q[i + 1] + last[i + 1]; at = i; } v.push((last[at + 2] - q[at + 2]) / (this.seconds / 24)); } last = q; } this.speed = v.sort((a, b) => a - b)[12];
  }
  private at(time: number): Local[] {
    const local = this.nodes.map((o): Local => ({ t: new THREE.Vector3(...(o.translation ?? [0, 0, 0])), r: new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1])), s: new THREE.Vector3(...(o.scale ?? [1, 1, 1])), m: o.matrix }));
    for (const c of this.tracks) {
      let i = 0; while (i + 2 < c.t.length && c.t[i + 1] < time) i++; const f = Math.min(1, Math.max(0, (time - c.t[i]) / (c.t[i + 1] - c.t[i] || 1))), k = c.path === "rotation" ? 4 : 3, a = c.v.subarray(i * k, i * k + k), d = c.v.subarray((i + 1) * k, (i + 1) * k + k), l = local[c.node];
      if (k === 4) l.r.fromArray(a).slerp(new THREE.Quaternion().fromArray(d), f); else (c.path === "scale" ? l.s : l.t).fromArray(a).lerp(new THREE.Vector3().fromArray(d), f);
    }
    return local;
  }
  private world(local: Local[], i: number): THREE.Matrix4 { const l = local[i], m = l.m ? new THREE.Matrix4().fromArray(l.m) : new THREE.Matrix4().compose(l.t, l.r, l.s), p = this.parent.get(i); return p === undefined ? m : m.premultiply(this.world(local, p)); }
  private bone(name: string) { return this.nodes.findIndex(n => n.name === name); }
  private spot(local: Local[], name: string) { return new THREE.Vector3().setFromMatrixPosition(this.world(local, this.bone(name))); }
  /** Turns a bone, in the world's axes. */
  private turn(local: Local[], name: string, q: THREE.Quaternion) {
    const i = this.bone(name), own = new THREE.Quaternion(), above = new THREE.Quaternion(), junk = new THREE.Vector3(), two = new THREE.Vector3(); this.world(local, i).decompose(junk, own, two); const p = this.parent.get(i); if (p !== undefined) this.world(local, p).decompose(junk, above, two);
    local[i].r.copy(above.invert().multiply(q).multiply(own)).normalize();
  }
  /** Points the bone `from`, whose end is `to`, at a place. */
  private reach(local: Local[], from: string, to: string, at: THREE.Vector3) { const a = this.spot(local, from), now = this.spot(local, to).sub(a).normalize(); this.turn(local, from, new THREE.Quaternion().setFromUnitVectors(now, at.clone().sub(a).normalize())); }
  private arm(local: Local[], side: "Left" | "Right", elbow: V3, hand: V3) { const e = side === "Left" ? 1 : -1, p = this.spot(local, side + "Arm"), to = (v: V3) => new THREE.Vector3(p.x + v[0] * e, p.y + v[1], p.z + v[2]); this.reach(local, side + "Arm", side + "ForeArm", to(elbow)); this.reach(local, side + "ForeArm", side + "Hand", to(hand)); }
  private matrices(local: Local[]) { return this.skin.map((q, i) => this.world(local, q).multiply(new THREE.Matrix4().fromArray(this.inverse, i * 16))); }

  private shape(m: THREE.Matrix4[]) {
    const n = this.position.length / 3, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), v = new THREE.Vector3(), w = new THREE.Vector3(), nm = m.map(x => new THREE.Matrix3().getNormalMatrix(x));
    for (let i = 0; i < n; i++) { const p = [0, 0, 0], q = [0, 0, 0]; for (let k = 0; k < 4; k++) { const a = this.weights[i * 4 + k]; if (!a) continue; const j = this.joints[i * 4 + k]; v.fromArray(this.position, i * 3).applyMatrix4(m[j]); w.fromArray(this.normal, i * 3).applyMatrix3(nm[j]).normalize(); p[0] += v.x * a; p[1] += v.y * a; p[2] += v.z * a; q[0] += w.x * a; q[1] += w.y * a; q[2] += w.z * a; } position.set(p, i * 3); const l = Math.hypot(...q) || 1; normal.set(q.map(x => x / l), i * 3); }
    return { position, normal };
  }
  // The knuckles form the hinge. Resolve its axis in the current hand
  // frame so that the fingers fold into the palm on either arm, even
  // when the wrist swings through a large angle. No shoulder IK changes.
  private grasp(local:Local[],side:"Left"|"Right") {
    const sign=side==="Right"?1:-1, f=side+"Finger";
    for(const i of ["0","01","02","1","2","3","4","11","12","21","22","31","32","41","42"])
      if(this.bone(f+i)<0)return;
    const joint=(i:number)=>this.spot(local,f+i);
    const middle=joint(2).lerp(joint(3),.42);
    const hinge=joint(1).sub(joint(4)).normalize().multiplyScalar(sign);
    const down=middle.clone().sub(this.spot(local,side+"Hand")).normalize();
    const palm=hinge.clone().cross(down).normalize();
    if(hinge.lengthSq()<.9 || palm.lengthSq()<.9)return;
    const pivot=middle.clone().addScaledVector(palm,.022).addScaledVector(down,.007);
    for(let i=1;i<=4;i++){
      const finger=f+i;
      const bend=(suffix:string,a:number)=>this.turn(local,finger+suffix,
        new THREE.Quaternion().setFromAxisAngle(hinge,a));
      bend("",.69+.035*i);
      bend("1",1.07+.026*i);
      bend("2",.55);
    }
    // The thumb crosses the index finger, retaining the loop.
    this.reach(local,f+"01",f+"02",pivot.clone().addScaledVector(palm,.017).addScaledVector(hinge,sign*.012));
    return pivot;
  }

  /** The body in a gesture, `phase` (0 to 1) of its time: feet on the ground, body over the origin. `hold`: where an
   *  umbrella or a phone is held, and the way it points. */
  pose(gesture: Gesture, phase: number, withGrip=false): { position: Float32Array; normal: Float32Array; hold?: number[]; grips?:number[]; closed?:Float32Array } {
    const walks = gesture === "walk" || gesture === "umbrella", local = this.at(walks ? this.seconds * phase : 0), wave = (k: number, at = 0) => Math.sin((phase * k + at) * 2 * Math.PI), about = (x: number, y: number, z: number, a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), a);
    if (!walks) {
      const mean = (i: number, path: string) => { const t = this.tracks.find(t => t.node === i && t.path === path); if (!t) return undefined; const n = t.v.length / 3, s = new THREE.Vector3(); for (let k = 0; k < n; k++) s.x += t.v[k * 3] / n, s.y += t.v[k * 3 + 1] / n, s.z += t.v[k * 3 + 2] / n; return s; };
      local.forEach((l, i) => { l.r.copy(this.rest[i]); const t = mean(i, "translation"); if (t) l.t.copy(t); });
      // Breath, and the weight that goes from one leg to the other.
      this.turn(local, "Spine02", about(0, 0, 1, 0.012 * wave(1))); this.turn(local, "Spine01", about(1, 0, 0, 0.008 * wave(2, 0.2)));
      if (gesture !== "phone") this.turn(local, "neck", about(0, 1, 0, 0.14 * wave(1, 0.1)));
    }
    let hold: number[] | undefined;
    if (gesture === "umbrella" || gesture === "shelter") {
      this.arm(local, "Left", [0.05, -0.29, 0.06], [0.02, -0.13, 0.27]); const hand = this.spot(local, "LeftHand"), head = this.spot(local, "Head"), up = new THREE.Vector3(head.x * 0.7 + hand.x * 0.3, hand.y + 0.95, head.z + 0.12).sub(hand).normalize(); hold = [hand.x, hand.y, hand.z, up.x, up.y, up.z];
    } else if (gesture === "phone") {
      this.arm(local, "Right", [0.05, -0.28, 0.08], [-0.1, -0.14, 0.3]); this.turn(local, "neck", about(1, 0, 0, 0.22)); this.turn(local, "Head", about(1, 0, 0, 0.26));
      const hand = this.spot(local, "RightHand"), elbow = this.spot(local, "RightForeArm"), way = hand.clone().sub(elbow).normalize(), at = hand.clone().addScaledVector(way, 0.09), head = this.spot(local, "Head").add(new THREE.Vector3(0, 0.08, 0.08)), up = head.sub(at).normalize(); hold = [at.x, at.y + 0.025, at.z, up.x, up.y, up.z];
    }
    const p = this.shape(this.matrices(local)), n = p.position.length / 3; let low = Infinity, sz = 0; for (let i = 0; i < n; i++) { low = Math.min(low, p.position[i * 3 + 1]); sz += p.position[i * 3 + 2] / n; } for (let i = 0; i < n; i++) { p.position[i * 3 + 1] -= low; p.position[i * 3 + 2] -= sz; }
    if (hold) { hold[1] -= low; hold[2] -= sz; hold = hold.map(v => Math.round(v * 1e4) / 1e4); }
    // A bag hangs at the first joints of the fingers, below the wrist.
    // Subtract exactly the same floor and travel as the skinned vertices.
    const grips:number[]=[];
    for(const side of ["Left","Right"]){
      const a=side+"Finger1", c=side+"Finger3";
      if(this.bone(a)<0 || this.bone(c)<0)return {...p,hold};
      const hand=this.spot(local,a).lerp(this.spot(local,c),.5);
      for(const t of [hand.x,hand.y-low,hand.z-sz])grips.push(Math.round(t*1e4)/1e4);
    }
    if(!withGrip)return {...p,hold,grips};
    for(const side of ["Left","Right"] as const){
      const free=side==="Left"?gesture!=="umbrella"&&gesture!=="shelter":gesture!=="phone";
      const point=free?this.grasp(local,side):this.spot(local,side+"Hand");
      if(!point)return {...p,hold,grips:grips.slice(0,6)};
      for(const t of [point.x,point.y-low,point.z-sz])grips.push(Math.round(t*1e4)/1e4);
    }
    const closed=this.shape(this.matrices(local)).position;
    for(let i=0;i<n;i++){
      closed[i*3+1]-=low;
      closed[i*3+2]-=sz;
    }
    return { ...p,hold,grips,closed };
  }
  /** Of each vertex: how far it belongs to the chest and arms, to the legs, to the head and to the feet. */
  regions(of = (bone: string) => /neck|Head|head/.test(bone) ? 2 : /ToeBase|Foot/.test(bone) ? 3 : /Leg$|Hips/.test(bone) ? 1 : 0): Uint8Array {
    const part = this.bones.map(of), n = this.position.length / 3, out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const s = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) s[part[this.joints[i * 4 + k]]] += this.weights[i * 4 + k]; for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(Math.min(1, s[k]) * 255); }
    return out;
  }
}
