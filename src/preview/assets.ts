import * as THREE from "three/webgpu";
import { type Preparation, readBundle } from "@threert/three/preview";
import { unpackSlice } from "@threert/three/virtual/slice";
import type { Pack } from "../fleet.ts";
import type { Shelf } from "../packed.ts";
import type { Fleet, MapInfo } from "./data.ts";

// Decode a single strip at a time. Holding an extra uncompressed copy of the
// entire sign atlas here would overlap the largest GPU allocation on first use.
export async function texture(bytes: Uint8Array, map: MapInfo, work: Preparation) {
  const { columns, layers, size, alpha } = map;
  const width = columns * size, height = Math.ceil(layers / columns) * size;
  const source = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "image/webp" }));
  try {
    if (source.width !== width || source.height !== height * (alpha ? 2 : 1)) throw new Error("Incomplete street atlas");
    const sheet = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(width, size) : Object.assign(document.createElement("canvas"), { width, height: size });
    const ctx = sheet.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) throw new Error("No image decoder");
    const data = new Uint8Array(size * size * layers * 4);
    for (let r = 0; r * size < height; r++) {
      const strip = (top: number) => {
        ctx.drawImage(source, 0, r * size + top, width, size, 0, 0, width, size);
        return ctx.getImageData(0, 0, width, size).data;
      };
      const colour = strip(0), fourth = alpha && strip(height);
      for (let x = 0; x < columns && r * columns + x < layers; x++) {
        let at = (r * columns + x) * size * size * 4;
        for (let y = 0; y < size; y++) {
          const from = (y * width + x * size) * 4;
          data.set(colour.subarray(from, from + size * 4), at);
          if (fourth) for (let t = 0; t < size * 4; t += 4) data[at + t + 3] = fourth[from + t];
          at += size * 4;
        }
      }
      await work.yield();
    }
    const t = new THREE.DataArrayTexture(data, size, size, layers);
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    if (alpha) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  } finally { source.close(); }
}

// Adapt the finite, validated fleet to the same physical and material model as
// the open city. No URL, fallback request or out-of-district vehicle is available.
export function fleet(bytes: Uint8Array) {
  const { meta, get } = readBundle<Fleet>(bytes);
  const sources = new Map<number, Uint8Array>();
  let offset = 0;
  const meshes = meta.meshes.map(({ record, key }) => {
    const m = { ...record, offset };
    sources.set(offset, unpackSlice({ record, data: get(key) }));
    offset += m.bytes;
    return m;
  });
  const pack: Pack = {
    index: { version: 1, file: "", meshes, user: { cars: meta.cars, people: [], sets: [], size: 4 } },
    read: (at, n) => {
      const data = sources.get(at);
      if (!data || data.length !== n) throw new RangeError("Missing resident vehicle");
      return data;
    }
  };
  const shelf: Shelf = { base: "", open: () => pack.read, pack: async () => pack, leave: () => sources.clear() };
  return shelf;
}
