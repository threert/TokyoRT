import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { unpack } from "./bc7.ts";
import type { MapInfo } from "../src/preview/data.ts";

export type Sheet = "layers-a" | "layers-b" | "signs";
export function sheetInfo(name: Sheet, layers: number): MapInfo {
  return { size: name === "signs" ? 256 : 224, layers, columns: Math.ceil(Math.sqrt(layers)), alpha: name !== "signs" };
}

/** A preview bake can discard the native atlases immediately. Use exactly the same conversion
 * as a publisher working from a full city, including the baked mip level of the signs. */
export async function writeSheet(out: string, name: Sheet, size: number, layers: number, bytes: Uint8Array) {
  const meta = sheetInfo(name, layers);
  const sheet = await encodeSheet(meta, size, name === "signs", (offset, n) => bytes.subarray(offset, offset + n));
  writeFileSync(join(out, name + ".webp"), sheet);
}

// A texture array as one picture. Put the fourth (material data) channel in its own
// greyscale sheet so a browser never premultiplies the normal or the surface colour.
export async function encodeSheet(
  { size: side, layers: n, columns, alpha }: MapInfo, size: number,
  packed: boolean, read: (offset: number, bytes: number) => Uint8Array
) {
  const width = columns * side, height = Math.ceil(n / columns) * side;
  const pixels = Buffer.alloc(width * height * 3 * (alpha ? 2 : 1));
  let scale = size, offset = 0;
  if (packed) while (scale / 2 >= side) { offset += scale * scale * n; scale /= 2; }
  for (let i = 0; i < n; i++) {
    const rgba = packed ? unpack(read(offset + i * scale * scale, scale * scale), scale, 1) : read(i * size * size * 4, size * size * 4);
    const tile = await sharp(rgba, { raw: { width: scale, height: scale, channels: 4 } })
      .removeAlpha().resize(side, side).raw().toBuffer();
    const fourth = alpha ? await sharp(rgba, { raw: { width: scale, height: scale, channels: 4 } })
      .extractChannel(3).resize(side, side).raw().toBuffer() : undefined;
    for (let y = 0; y < side; y++) {
      const start = (Math.floor(i / columns) * side + y) * width + i % columns * side;
      tile.copy(pixels, start * 3, y * side * 3, (y + 1) * side * 3);
      if (fourth) for (let x = 0; x < side; x++) {
        const k = (width * height + start + x) * 3, v = fourth[y * side + x];
        pixels[k] = pixels[k + 1] = pixels[k + 2] = v;
      }
    }
  }
  const webp = await sharp(pixels, { raw: { width, height: height * (alpha ? 2 : 1), channels: 3 } }).webp({ quality: alpha ? 85 : 89, effort: 4, smartSubsample: true }).toBuffer();
  return webp;
}
