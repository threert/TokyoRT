// Optional full-resolution texture set for a native publication.
// Run after native:pack. Only the publisher needs the astcenc command.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, linkSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import sharp from "sharp";
import { unpack } from "../bake/bc7.ts";
import { ASTC, atlasBytes, atlasPart, validAstc, type AstcParts } from "../src/atlas.ts";

const [city, archive, encoder = "astcenc"] = process.argv.slice(2);
if (!archive) throw new Error("Usage: node tools/web-astc.ts <city> <native-folder> [astcenc]");
const path = (key: string) => join(archive, key);
const list = JSON.parse(readFileSync(path("list.json"), "utf8"));
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const parts: AstcParts = { span: 8 * 2 ** 20, sizes: {}, source: {}, digest: {} };
if (list[ASTC] || existsSync(path(ASTC))) throw new Error("Choose an unpublished archive without an ASTC set");
const dir = mkdtempSync(path(".tokyo-textures-"));
const pending: string[] = [];

function store(key: string, data: Uint8Array) {
  assert.ok(!list[key] && !existsSync(path(key)), "Existing texture part " + key);
  const br = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 7, [constants.BROTLI_PARAM_LGWIN]: 24 } });
  writeFileSync(join(dir, key), br, { flag: "wx" });
  pending.push(key);
  list[key] = { bytes: data.length, stored: br.length, type: key.endsWith(".json") ? "application/json" : "application/octet-stream", br: true };
}

/** Stack whole, block-aligned layers. A 4 by 4 block cannot touch two
 * different layers. Decode the result to catch orientation, alpha and
 * channel mistakes before writing an archive. */
async function encode(rgba: Uint8Array, width: number, height: number) {
  const src = join(dir, "in.png"), raw = join(dir, "map.astc"), test = join(dir, "out.png");
  await sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toFile(src);
  execFileSync(encoder, ["-cl", src, raw, "4x4", "-medium", "-silent"]);
  const bytes = readFileSync(raw);
  assert.equal(bytes.length, width * height + 16);
  assert.equal(bytes.readUInt32LE(), 0x5ca1ab13);
  assert.deepEqual([...bytes.subarray(4, 7)], [4, 4, 1]);
  assert.deepEqual([7, 10, 13].map(i => bytes.readUIntLE(i, 3)), [width, height, 1]);
  execFileSync(encoder, ["-dl", raw, test, "-silent"]);
  const pixels = await sharp(test).ensureAlpha().raw().toBuffer();
  assert.equal(pixels.length, rgba.length);
  let error = 0;
  for (let i = 0; i < rgba.length; i++) error += (pixels[i] - rgba[i]) ** 2;
  const db = 10 * Math.log10(255 ** 2 * rgba.length / error);
  assert.ok(db >= 28, `Check texture data and channel order (${db.toFixed(2)} dB)`);
  return { data: bytes.subarray(16), db };
}

async function make(name: string, metadata: string) {
  const desc = JSON.parse(brotliDecompressSync(readFileSync(path(metadata))).toString());
  const size: number = desc.size, count: number = Array.isArray(desc.layers) ? desc.layers.length : desc.layers;
  assert.ok(Number.isSafeInteger(size) && size >= 4 && size <= 8192 && !(size & (size - 1)));
  assert.ok(Number.isSafeInteger(count) && count > 0);
  assert.ok(Number.isSafeInteger(desc.parts.span) && desc.parts.span > 0);
  const src = name + ".bc7", key = name + "-astc.bin";
  const data = readFileSync(join(city, src)), wanted = atlasBytes(size, count, true);
  assert.equal(data.length, wanted);
  assert.equal(desc.parts.sizes[src], wanted);
  for (let i = 0; i * desc.parts.span < wanted; i++) {
    const stored = brotliDecompressSync(readFileSync(path(atlasPart(src, i))));
    assert.ok(stored.equals(data.subarray(i * desc.parts.span, (i + 1) * desc.parts.span)), "Native source differs from " + src);
  }
  const blocks = Buffer.alloc(wanted);
  let at = 0;
  for (let side = size; side >= 4; side /= 2) {
    let lowest = Infinity;
    for (let layer = 0; layer < count;) {
      const n = Math.min(count - layer, Math.max(1, Math.floor(8192 / side)));
      const bytes = side * side * n;
      const pixels = unpack(data.subarray(at, at + bytes), side, n);
      const part = await encode(pixels, side, side * n);
      lowest = Math.min(lowest, part.db);
      part.data.copy(blocks, at);
      at += bytes;
      layer += n;
    }
    console.log(name, side, count, "layers. Lowest batch PSNR", lowest.toFixed(2), "dB");
  }
  assert.equal(at, wanted);
  parts.sizes[key] = wanted;
  parts.source[key] = sha(data);
  parts.digest[key] = sha(blocks);
  for (let i = 0; i * parts.span < wanted; i++)
    store(atlasPart(key, i), blocks.subarray(i * parts.span, (i + 1) * parts.span));
}

const added: string[] = [];
try {
  await make("layers-a", "layers.json");
  await make("signs", "signs.json");
  assert.ok(validAstc(parts));
  store(ASTC, Buffer.from(JSON.stringify(parts)));
  writeFileSync(join(dir, "list.json"), JSON.stringify(list, null, 1), { flag: "wx" });
  // Stage on the destination volume. Never overwrite an existing part or
  // modify the archive index if an encoder, decoder or validation step fails.
  for (const key of pending) {
    linkSync(join(dir, key), path(key));
    added.push(key);
  }
  renameSync(join(dir, "list.json"), path("list.json"));
} catch (error) {
  for (const key of added) rmSync(path(key), { force: true });
  throw error;
} finally { rmSync(dir, { recursive: true, force: true }); }
