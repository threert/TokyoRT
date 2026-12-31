// A closed set of meshes for one visit. The same materials, surveyed placements,
// shadow pass, signage and road network as CityStream. Nothing can request a neighbour.
import * as THREE from "three/webgpu";
import { type Preparation, readBundle } from "@threert/three/preview";
import { VirtualBatch, type VirtualCopies, type VirtualStore } from "@threert/three/virtual";
import { unpackSlice } from "@threert/three/virtual/slice";
import { cityMaterial, glassMaterial, type Layers, setGround } from "../material.ts";
import { Net } from "../net.ts";
import { screenGroup } from "../screens.ts";
import { Shells, RAYS } from "../shade.ts";
import { Panes, stood, type StreetObjects, STUB } from "../stream.ts";
import { PLACED_BYTES, parkedContact, streetBoxes, type Contact } from "../placement.ts";
import { Walls } from "../walls.ts";
import { canopyShadow } from "../foliage.ts";
import { sprigAtlas } from "./sprig.ts";
import type { Block, Scene, Surface } from "./data.ts";
import { skyline } from "./skyline.ts";

type Lamp = [number, number, number, number, number];
const channel = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
const sizes = [32, 64, 128, 256, 512, 1024, 2048, 4096, 8192];

function once(data: Uint8Array | undefined) {
  return (at: number, n: number) => {
    const b = data;
    if (!b || at !== 0 || b.length !== n) throw new Error("Invalid district mesh read");
    data = undefined;
    return b;
  };
}

export async function district(scene: Scene, bytes: Uint8Array, store: VirtualStore, layers: Layers, signs: THREE.DataArrayTexture, work: Preparation) {
  const { meta, get } = readBundle<Block>(bytes);
  const buffer = (key: string) => get(key).slice().buffer;
  const net = Net.from(meta.net, buffer("terrain"), buffer("walk"), buffer("tops"));
  setGround(buffer("ground"));
  const walls = new Walls((x, z) => net.height(x, z)), group = new THREE.Group(), shadows = new Shells();
  const userData = { threeRTTraced: false }, instanced = { piece: 4 };
  const tiles = new VirtualBatch(cityMaterial(layers, { signs }), { userData, sizes: [1024, 4096, 16384, 65536] });
  const pieces = new VirtualBatch(cityMaterial(layers, { instanced: true, signs }), { userData, instanced, sizes });
  const sprigs = new Set(meta.kit.filter(m => m.sprigs && m.record.name.startsWith("leaf.")).map(m => m.record.name));
  const leaves = new VirtualBatch(cityMaterial(layers, { instanced: true, leaves: true, sprigs: sprigs.size ? sprigAtlas : undefined }), { userData, instanced, sizes });
  const panes = new Panes(glassMaterial(), meta.counts[meta.pieces.indexOf("glass.pane")] || 1);
  const backdrop = skyline(scene, new Int16Array(buffer("skyline")), net);
  group.add(tiles, pieces, leaves, panes.mesh, shadows, screenGroup(meta.screens, signs), backdrop.group);

  // The bucket counts are known at publication. Allocate them once before compiling.
  const pieceBatch = (s: Surface) => s.record.name.startsWith("leaf") ? leaves : pieces;
  for (const batch of [tiles, pieces, leaves]) {
    const rooms = new Map<number, number>();
    const reserve = ({ record }: Surface, count: number) => {
      const n = batch.sizeFor(record.steps[0].clusters);
      rooms.set(n, (rooms.get(n) ?? 0) + count);
    };
    if (batch === tiles) for (const c of meta.cells) reserve(c.surface, 1);
    else for (const s of meta.kit) if (pieceBatch(s) === batch) reserve(s, meta.counts[meta.pieces.indexOf(s.record.name)]);
    batch.material.userData.threeRTRoom = (n: number) => rooms.get(n);
  }

  const kinds: (Panes | VirtualCopies)[] = meta.pieces.map(() => panes);
  const casting = new Map<number, THREE.InstancedMesh>();
  const shadowMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const layout = new Map<string, Lamp[]>();
  const parked: Contact[] = [];
  const objects: StreetObjects = {
    loaded: meta.cells.length,
    parked: visit => parked.forEach(visit),
    each(key, f) { for (const values of layout.get(key) ?? []) f(...values); }
  };
  let done = 0;
  const total = [...meta.kit, ...meta.cells.map(c => c.surface)].reduce((n, { record }) => n + record.bytes, 0);
  const mesh = ({ key, record }: Surface, use?: (g: THREE.BufferGeometry) => void) => {
    const raw = unpackSlice({ record, data: get(key) }, use && ((positions, index) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      g.setIndex(new THREE.BufferAttribute(record.name.startsWith("leaf.") ? canopyShadow(index) : index, 1));
      use(g);
    }));
    done += raw.length;
    return store.geometry(record, once(raw), STUB);
  };
  for (const s of meta.kit) {
    const i = meta.pieces.indexOf(s.record.name);
    if (i === -1 || !meta.counts[i]) throw new Error("Missing district piece " + s.key);
    const cast = (g: THREE.BufferGeometry) => {
      const m = new THREE.InstancedMesh(g, shadowMaterial, meta.counts[i]);
      m.castShadow = true;
      m.layers.set(RAYS);
      m.count = 0;
      casting.set(i, m);
      group.add(m);
    };
    const copies = pieceBatch(s).copies(mesh(s, /^(leaf|tree|car|lamp|roof|shelter|sign|awning|pole)/.test(s.record.name) ? cast : undefined));
    kinds[i] = copies;
    store.add(copies, () => 1);
    if (i % 8 === 0) { work.report(done, total, "bytes"); await work.yield(); }
  }

  const m = new Float32Array(16), tint = new Float32Array(4);
  const boxes = streetBoxes(meta.pieces, meta.kit.map(m => m.record));
  for (const { x, z, surface, placements } of meta.cells) {
    const origin = new THREE.Vector3(x, 0, z), matrix = new THREE.Matrix4().setPosition(origin);
    const list = get(placements), v = new DataView(list.buffer, list.byteOffset, list.byteLength);
    const geometry = mesh(surface, g => {
      shadows.place(g, matrix).met = true;
      walls.add(surface.key, [g], x, z, { placed: v, pieces: meta.pieces, boxes });
    });
    const part = tiles.place(geometry, matrix);
    part.visible = true;
    store.add(part);
    for (let o = 0; o < v.byteLength; o += PLACED_BYTES) {
      const i = v.getUint16(o + 32, true), name = meta.pieces[i], c = v.getUint32(o + 28, true);
      const transform = stood(v, o, origin);
      m.set(transform.elements);
      const box = boxes[i];
      if (box && name.startsWith("car.")) parked.push(parkedContact(box, m));
      const at = kinds[i].place(m, 0);
      if (at < 0) throw new RangeError("No slots for " + name);
      tint[0] = channel[c >> 16 & 255];
      tint[1] = channel[c >> 8 & 255];
      tint[2] = channel[c & 255];
      // The leaf shader takes its tint from RGB. A negative fourth component
      // marks folded sprays, leaving unlabelled meshes on the world projection.
      tint[3] = sprigs.has(name) ? -1 : v.getUint16(o + 34, true) / 65535.5 + (c >>> 24 & 1);
      kinds[i].value(at, "piece", tint, 0);
      const shadow = casting.get(i);
      if (shadow) shadow.setMatrixAt(shadow.count++, transform);
      if (!layout.has(name)) layout.set(name, []);
      layout.get(name)!.push([m[12], m[13], m[14], v.getFloat32(o + 12, true), v.getFloat32(o + 16, true)]);
    }
    work.report(done, total, "bytes");
    await work.yield();
  }
  return {
    group, net, walls, objects, shadows, backdrop,
    show() { tiles.update(); pieces.update(); leaves.update(); panes.update(); }
  };
}
