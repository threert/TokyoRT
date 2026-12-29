// Convert the open Microsoft Rocketbox adults and walk cycles to the same
// single-material, +Z glTF input used by Rig. No DCC or browser is needed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { TGALoader } from "three/addons/loaders/TGALoader.js";

export const revision = "0943055db6ec570bcef9f2c8b41c9e5467c808f9";
export const origin = "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/" + revision;
export const outfits = [
  ["Female_Adult_04", "f004", "jacket_f", ""],
  ["Male_Adult_07", "m013", "denim_m", ""],
  ["Female_Adult_11", "f011", "boots_f", "_01"],
  ["Business_Male_02", "m008", "suit_m", "_01"],
  ["Business_Female_03", "f016", "suit_f", "_02"],
  ["Male_Adult_10", "m024", "track_m", "_02"],
  ["Female_Adult_14", "f017", "shirt_f", ""],
  ["Male_Adult_03", "m004", "coat_m", "_01"]
] as const;
export type Outfit = typeof outfits[number];

/** Only the pinned walkers use this close-up policy. User-provided
 * models can have much larger meshes or different material layouts. */
export function keepWalkPose(file: string, walking: boolean) {
  if (!walking) return false;
  const key = "/" + file.replaceAll("\\", "/");
  return outfits.some(([, , name]) => key.endsWith("/rocketbox/" + revision + "/" + name + ".glb"));
}

export function sources([name, id, , take]: Outfit) {
  const kind = name.startsWith("Business") ? "Professions" : "Adults";
  const dir = `Assets/Avatars/${kind}/${name}`;
  return [
    `${dir}/Export/${name}.fbx`, `Assets/Animations/all_animations_max_motextr_xy/${id[0]}_walk_neutral${take}.max.fbx`,
    ...["body_color", "body_normal", "head_color", "head_normal", "opacity_color"].map(key => `${dir}/Textures/${id}_${key}.tga`)
  ];
}

// FBX references texture files with absolute paths on the author's computer.
// Read only the assets in the pinned manifest, never those external references.
class Placeholder extends THREE.Loader {
  override load() { return new THREE.Texture(); }
}
function fbx(file: string) {
  const manager = new THREE.LoadingManager();
  manager.addHandler(/./, new Placeholder(manager));
  const scene = new FBXLoader(manager).parse(Uint8Array.from(readFileSync(file)).buffer, "");
  scene.updateMatrixWorld(true);
  return scene;
}

const SIZE = 1024;
type Region = [x: number, y: number, w: number, h: number];
const regions: Record<string, Region> = { body: [0, 0, 672, 1024], head: [672, 0, 352, 576], opacity: [672, 576, 352, 448] };
async function pictures(dir: string, id: string) {
  const color = Buffer.alloc(SIZE * SIZE * 3), normals = Buffer.alloc(color.byteLength);
  // No metallic component in a garment. Specular highlights come from the
  // material in the renderer, using this channel for the roughness.
  const cloth = Buffer.alloc(color.byteLength);
  const alpha = new Uint8Array(SIZE * SIZE);
  for (const [part, [x, y, width, height]] of Object.entries(regions)) {
    const read = async (kind: string) => {
      const bytes = Uint8Array.from(readFileSync(join(dir, `${id}_${part}_${kind}.tga`)));
      const image = new TGALoader().parse(bytes.buffer);
      if (!image.width || !image.height || !image.data) throw new Error("Empty TGA " + part);
      const raw = { width: image.width, height: image.height, channels: 4 as const };
      return sharp(image.data, { raw }).resize(width, height, { fit: "fill" }).raw().toBuffer();
    };
    const c = await read("color"), n = part === "opacity" ? undefined : await read("normal");
    for (let i = 0; i < width * height; i++) {
      const j = (y + Math.floor(i / width)) * SIZE + x + i % width;
      alpha[j] = c[i * 4 + 3];
      for (let k = 0; k < 3; k++) color[j * 3 + k] = c[i * 4 + k];
      normals[j * 3] = n ? n[i * 4] : 128;
      normals[j * 3 + 1] = n ? 255 - n[i * 4 + 1] : 128;
      normals[j * 3 + 2] = n ? n[i * 4 + 2] : 255;
      cloth[j * 3 + 1] = part === "body" ? 187 : 144;
    }
  }
  const png = (data: Buffer) => sharp(data, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png({ compressionLevel: 3 }).toBuffer();
  return { alpha, data: await Promise.all([png(color), png(normals), png(cloth)]) };
}

export function joint(name: string) {
  const bone = name.replace(/^Bip01_/, "");
  const spine: Record<string, string> = { Neck: "neck", Pelvis: "Hips", Spine1: "Spine01", Spine2: "Spine02" };
  if (spine[bone]) return spine[bone];
  const part = /^(L|R)_(.*)/.exec(bone);
  if (!part) return bone;
  const limbs: Record<string, string> = { UpperArm: "Arm", Forearm: "ForeArm", Thigh: "UpLeg", Calf: "Leg", Toe0: "ToeBase" };
  return (part[1] === "L" ? "Left" : "Right") + (limbs[part[2]] ?? part[2]);
}

export function treadmill(values: ArrayLike<number>, times: ArrayLike<number>) {
  const n = times.length - 1, xyz = Float32Array.from(values, v => v * 0.01);
  if (n < 1 || values.length !== times.length * 3 || times[n] <= times[0]) throw new Error("Invalid walk interval");
  // Remove horizontal travel at constant speed, retaining the lateral shift
  // from heel strike to toe-off and the vertical motion of the pelvis.
  for (const axis of [0, 2]) {
    const a = xyz[axis], velocity = (xyz[3 * n + axis] - a) / (times[n] - times[0]);
    for (let i = 0; i <= n; i++) xyz[3 * i + axis] -= a + velocity * (times[i] - times[0]);
  }
  return xyz;
}

function body(mesh: THREE.SkinnedMesh, alpha: Uint8Array) {
  const g = mesh.geometry, materials = [mesh.material].flat();
  if (!g.groups.length || g.index) throw new Error("Expected separate material groups on a triangle list");
  const { position, normal, uv, skinIndex, skinWeight } = g.attributes;
  const toWorld = mesh.bindMatrix, p = new THREE.Vector3(), n = new THREE.Vector3();
  const vertices: number[] = [], normals: number[] = [], tex: number[] = [], joints: number[] = [], weights: number[] = [], indices: number[] = [];
  const seam = new Map<string, number>();
  for (const group of g.groups) {
    const name = materials[group.materialIndex ?? 0].name.toLowerCase();
    const part = Object.keys(regions).find(k => name.includes(k));
    if (!part) throw new Error("Unknown material " + name);
    const [x, y, w, h] = regions[part];
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const U = (i: number) => x + 1.5 + (w - 3) * clamp(uv.getX(i));
    const V = (i: number) => y + 1.5 + (h - 3) * clamp(1 - uv.getY(i));
    for (let a = group.start; a < group.start + group.count; a += 3) {
      if (part === "opacity") {
        // Hair cards use a separate alpha texture. Keep the covered triangles
        // in the opaque crowd atlas. Do not turn empty areas into black cards.
        const u = Math.floor((U(a) + U(a + 1) + U(a + 2)) / 3);
        const v = Math.floor((V(a) + V(a + 1) + V(a + 2)) / 3);
        if (alpha[v * SIZE + u] < 122) continue;
      }
      for (let i = a; i < a + 3; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(toWorld).multiplyScalar(0.01);
        n.fromBufferAttribute(normal, i).transformDirection(toWorld);
        const u = U(i) / SIZE, v = V(i) / SIZE;
        const key = [p.x, p.y, p.z, n.x, n.y, n.z, u, v].join(",");
        const old = seam.get(key);
        if (old !== undefined) { indices.push(old); continue; }
        const k = vertices.length / 3;
        seam.set(key, k); indices.push(k);
        vertices.push(p.x, p.y, p.z); normals.push(n.x, n.y, n.z); tex.push(u, v);
        const j = new THREE.Vector4(skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i));
        const w = new THREE.Vector4(skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i));
        w.divideScalar(w.x + w.y + w.z + w.w || 1);
        joints.push(j.x, j.y, j.z, j.w); weights.push(w.x, w.y, w.z, w.w);
      }
    }
  }
  return { vertices, normals, tex, joints, weights, indices };
}

// The glTF writer is restricted to a single skin, atlas and walk. Offsets and
// lengths refer to the padded binary chunk. The image spans omit their padding.
class Model {
  bytes = 0;
  chunks: Buffer[] = [];
  views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  accessors: { bufferView: number; count: number; componentType: number; type: string; min?: number[]; max?: number[] }[] = [];
  store(data: NodeJS.ArrayBufferView) {
    const src = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const n = this.views.push({ buffer: 0, byteOffset: this.bytes, byteLength: src.length }) - 1;
    const pad = (4 - src.length % 4) % 4;
    this.chunks.push(src, Buffer.alloc(pad)); this.bytes += src.length + pad;
    return n;
  }
  add(data: Float32Array | Uint16Array | Uint32Array, type: "SCALAR" | "VEC2" | "VEC3" | "VEC4" | "MAT4", bounds = false) {
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type], count = data.length / size;
    const componentType = data instanceof Float32Array ? 5126 : data instanceof Uint16Array ? 5123 : 5125;
    if (!count || !Number.isInteger(count)) throw new Error("Invalid accessor");
    const min = Array<number>(size).fill(Infinity), max = Array<number>(size).fill(-Infinity);
    for (let i = 0; i < data.length; i++) {
      if (!Number.isFinite(data[i])) throw new Error("Non-finite vertex or animation");
      if (bounds) { min[i % size] = Math.min(min[i % size], data[i]); max[i % size] = Math.max(max[i % size], data[i]); }
    }
    return this.accessors.push({ bufferView: this.store(data), componentType, count, type, ...(bounds ? { min, max } : {}) }) - 1;
  }
  file(content: object) {
    const json = Buffer.from(JSON.stringify({
      asset: { version: "2.0", generator: "TokyoRT", copyright: "Copyright (c) 2020 Microsoft. MIT License" },
      ...content, accessors: this.accessors, buffers: [{ byteLength: this.bytes }], bufferViews: this.views
    }));
    const pad = Buffer.alloc((4 - json.length % 4) % 4, 32), n = json.length + pad.length;
    const words = (...values: number[]) => { const b = Buffer.alloc(values.length * 4); values.forEach((v, i) => b.writeUInt32LE(v, 4 * i)); return b; };
    return Buffer.concat([words(0x46546c67, 2, 28 + n + this.bytes, n, 0x4e4f534a), json, pad, words(this.bytes, 0x004e4942), ...this.chunks]);
  }
}

export async function convert(dir: string, spec: Outfit) {
  const [name, id, label] = spec;
  const scene = fbx(join(dir, name + ".fbx"));
  const walk = fbx(join(dir, sources(spec)[1].split("/").at(-1)!)).animations[0];
  const meshes: THREE.SkinnedMesh[] = [], bones: THREE.Bone[] = [];
  scene.traverse(obj => {
    if ((obj as THREE.Bone).isBone) bones.push(obj as THREE.Bone);
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(obj as THREE.SkinnedMesh);
  });
  if (meshes.length !== 1 || !walk || !bones.length) throw new Error("Unexpected Rocketbox data " + label);
  const mesh = meshes[0], atlas = await pictures(dir, id), m = new Model();
  const { vertices, normals, tex, joints, weights, indices } = body(mesh, atlas.alpha);
  const attributes = {
    POSITION: m.add(Float32Array.from(vertices), "VEC3", true),
    NORMAL: m.add(Float32Array.from(normals), "VEC3"),
    TEXCOORD_0: m.add(Float32Array.from(tex), "VEC2"),
    JOINTS_0: m.add(Uint16Array.from(joints), "VEC4"),
    WEIGHTS_0: m.add(Float32Array.from(weights), "VEC4")
  };
  const primitive = { attributes, indices: m.add(Uint32Array.from(indices), "SCALAR"), material: 0 };
  const nodes: object[] = bones.map(bone => {
    const children = bone.children.map(x => bones.indexOf(x as THREE.Bone)).filter(v => v >= 0);
    return { name: joint(bone.name), ...(children.length && { children }), translation: bone.position.toArray().map(v => v * 0.01),
      rotation: bone.quaternion.toArray(), scale: bone.scale.toArray() };
  });
  nodes.push({ name: label, mesh: 0, skin: 0 });
  const root = bones.findIndex(b => b.name === "Bip01"), skin = mesh.skeleton.bones.map(b => bones.indexOf(b));
  if (root < 0 || skin.includes(-1)) throw new Error("Invalid skeleton " + label);
  const matrices = mesh.skeleton.boneInverses.flatMap(a => a.elements.map((v, k) => k >= 12 && k < 15 ? v * 0.01 : v));
  const inverseBindMatrices = m.add(Float32Array.from(matrices), "MAT4");
  const animation = { name: "walk", channels: [] as object[], samplers: [] as object[] };
  for (const t of walk.tracks) {
    const [part, kind] = t.name.split("."), i = bones.findIndex(b => b.name === part);
    if (i < 0 || kind === "scale" || t.times.length < 2) continue;
    const move = kind === "position";
    const data = move ? i === root ? treadmill(t.values, t.times) : Float32Array.from(t.values, v => v * 0.01) : Float32Array.from(t.values);
    const input = m.add(Float32Array.from(t.times), "SCALAR", true), output = m.add(data, move ? "VEC3" : "VEC4");
    animation.channels.push({ target: { node: i, path: move ? "translation" : "rotation" }, sampler: animation.samplers.length });
    animation.samplers.push({ input, output, interpolation: "LINEAR" });
  }
  return m.file({
    scene: 0, scenes: [{ nodes: [root, bones.length] }], nodes, skins: [{ joints: skin, inverseBindMatrices, skeleton: root }],
    animations: [animation], meshes: [{ primitives: [primitive] }],
    images: atlas.data.map(data => ({ mimeType: "image/png", bufferView: m.store(data) })),
    textures: atlas.data.map((_, source) => ({ source })),
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } }, normalTexture: { index: 1 } }]
  });
}
