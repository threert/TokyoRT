// The camera sequence is an estimate in survey coordinates. t0 and t2 share a
// single tripod. The others check the facades from the middle of the street.
// Source times and instructions for supplying the reference in docs/streets.md.
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import type { Region } from "./streets-facades.ts";

const poses = [
  { name: "t0", eye: [17.025, 1.691, 3357.808], look: [6.52059, 4.76799, 3319.21192], fov: 51.716 },
  { name: "t2", eye: [17.025, 1.691, 3357.808], look: [-1.82286, 3.98555, 3322.52687], fov: 51.716 },
  { name: "t12", eye: [7.48431, 1.66446, 3347.26194], look: [-10.62483, 6.48772, 3311.59601], fov: 51.20218 },
  { name: "t16", eye: [-3.69491, 1.68959, 3349.28028], look: [7.8548, 7.32761, 3310.98401], fov: 50.2052 },
  { name: "t33", eye: [-0.89259, 1.69903, 3346.63943], look: [-33.32231, 10.64014, 3323.22333], fov: 51.47491 },
  { name: "t37", eye: [-1.7972, 1.68785, 3346.13896], look: [-4.97403, 20.03808, 3306.26531], fov: 51.76727 },
];
export const crossingCameras = poses.map(p => ({
  ...p, sun: [0.24, 0.44] as [number, number], own: [-0.294, 0.008] as [number, number], exposure: 0.851
}));

/** The moving test uses the same first position as the east-facing
 * comparison. A single dolly and pan keeps the entire crossing in view. */
export function crossingReview(folder: string, traffic: boolean, clip: boolean) {
  const move = { cars: 220, people: 1000, reach: 120 };
  const settings = { memoryMiB: 4820, audit: true, programTime: 0 };
  if (clip) return {
    cameras: crossingCameras.filter(p => p.name === "t16"),
    settings: { ...settings, move, walkAt: [0.4], run: [65], clear: 0, carClear: 0,
      clip: { fps: 24, frames: 288, prefix: join(folder, "frame-"),
        eye: [-6.71, 1.664, 3342.89], look: [-27.56, 9.71, 3308.96] } }
  };
  return {
    cameras: crossingCameras,
    settings: traffic ? { ...settings, move, walkAt: [null, null, 2.1, 6.1, 9.3, 12.7],
      run: [54, 1, 17, 0, 0, 0], clear: 4.4, carClear: 2.5 } : settings
  };
}

// Rectangles are in a 1600x900 image. Exclude most traffic, sky and people.
// Compare surfaces and footprints, never the lettering or art in a changing ad.
export const crossingAreas: Record<string, Record<string, Region>> = {
  t0: { glass: [464,202,320,224], left: [16,126,208,336], wing: [802,128,192,312], road: [20,634,1136,248] },
  t2: { glass: [696,200,288,216], left: [155,145,312,304], wing: [996,178,208,256], road: [65,604,1352,256] },
  t12: { glass: [702,166,384,304], left: [12,146,424,296], entrance: [752,474,392,56] },
  t16: { glass: [62,142,544,312], right: [1020,148,416,336], entrance: [113,470,504,72] },
  t33: { left: [645,190,320,312], return: [1210,92,352,352], corner: [136,345,240,216] },
  t37: { glass: [566,404,368,280], left: [4,54,104,400], entrance: [514,700,440,112] }
};

const W = 1600, H = 900;
async function read(dir: string, name: string) {
  const file = ["png", "jpg", "jpeg"].map(ext => join(dir, name + "." + ext)).find(p => existsSync(p));
  if (!file) throw new Error("Missing " + name + " in " + dir);
  const meta = await sharp(file).metadata();
  if (!meta.width || !meta.height || Math.abs(meta.width / meta.height - W / H) > 0.002)
    throw new Error("Expected an uncropped 16:9 frame, got " + file);
  return sharp(file).removeAlpha().toColourspace("srgb").resize(W, H).raw().toBuffer();
}

export function difference(reference: Uint8Array, frame: Uint8Array, [x0,z0,w,h]: Region) {
  if (reference.length !== W * H * 3 || reference.length !== frame.length ||
      ![x0, z0, w, h].every(Number.isSafeInteger) || w % 8 || h % 8 ||
      w < 8 || h < 8 || x0 < 0 || z0 < 0 || x0 + w > W || z0 + h > H) throw new Error("Invalid comparison rectangle");
  const block = 8, cols = Math.floor(w / block), rows = Math.floor(h / block);
  let light = 0, tone = 0, edge = 0, count = 0, bias = 0, pale = 0;
  const previous = new Float64Array(cols);
  for (let v = 0; v < rows; v++) {
    let left = 0;
    for (let u = 0; u < cols; u++) {
      const x = x0 + u * block, z = z0 + v * block;
      let r = 0, g = 0, b = 0, luma = 0;
      for (let i = z; i < z + block; i++) for (let j = x; j < x + block; j++) {
        const k = (i * W + j) * 3;
        r += frame[k] - reference[k];
        g += frame[k + 1] - reference[k + 1];
        b += frame[k + 2] - reference[k + 2];
        luma += 0.2126 * frame[k] + 0.7152 * frame[k + 1] + 0.0722 * frame[k + 2];
      }
      const area = block * block, delta = (0.2126 * r + 0.7152 * g + 0.0722 * b) / area;
      tone += (Math.abs(r) + Math.abs(g) + Math.abs(b)) / (3 * area);
      light += Math.abs(delta);
      bias += delta;
      if (luma / area >= 205) pale++;
      if (u > 0) { edge += Math.abs(delta - left); count++; }
      if (v > 0) { edge += Math.abs(delta - previous[u]); count++; }
      left = previous[u] = delta;
    }
  }
  const n = rows * cols;
  return { rgb: tone / n, luma: light / n, bias: bias / n, edge: count ? edge / count : 0, pale: pale / n };
}

export async function compare(reference: string, folders: string[]) {
  if (!reference || !folders.length) throw new Error("Supply a reference folder and one or more capture folders");
  const report = [];
  for (const folder of folders) {
    const areas = [], byView: { name: string; rgb: number; luma: number; edge: number }[] = [];
    for (const { name } of crossingCameras) {
      const a = await read(reference, name), b = await read(folder, name);
      const batch = Object.entries(crossingAreas[name]).map(([area, box]) => ({ name, area, ...difference(a, b, box) }));
      areas.push(...batch);
      const mean = (k: "rgb" | "luma" | "edge") => batch.reduce((s, m) => s + m[k], 0) / batch.length;
      byView.push({ name, rgb: mean("rgb"), luma: mean("luma"), edge: mean("edge") });
    }
    const mean = (k: "rgb" | "luma" | "edge") => byView.reduce((s, m) => s + m[k], 0) / byView.length;
    const result = { rgb: mean("rgb"), luma: mean("luma"), edge: mean("edge"), byView, areas };
    writeFileSync(join(folder, "differences.json"), JSON.stringify(result, null, 2) + "\n");
    report.push({ folder, rgb: result.rgb, luma: result.luma, edge: result.edge });
  }
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename)
  console.table(await compare(process.argv[2], process.argv.slice(3)));
