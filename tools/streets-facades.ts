// Inspect the same pieces of a wall across fixed-camera captures. Boxes are
// in output pixels. Omit sky, moving objects and intentional light sources.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

export type Region = [left: number, top: number, width: number, height: number];
type Image = { data: Uint8Array; width: number; height: number };
const percentile = (sorted: number[], p: number) => sorted[Math.floor(p * (sorted.length - 1))];
const percent = (n: number, total: number) => +(100 * n / total).toFixed(2);

export function facadeSignal({ data, width, height }: Image, box: Region, tile = 16) {
  const [x, y, w, h] = box;
  if (box.length !== 4 || ![...box, tile, width, height].every(Number.isSafeInteger) ||
      tile < 4 || x < 0 || y < 0 || w < tile || h < tile || x+w > width || y+h > height ||
      w % tile || h % tile || data.length !== width * height * 3)
    throw new Error("Use a complete grid of tiles inside the RGB image");

  // Luma of the displayed 8-bit picture. This is measured after metering,
  // local tone mapping, reconstruction and grain. It is not scene luminance.
  const values: number[] = [], ranges: number[] = [];
  let clippedWhite = 0, clippedAny = 0, flat = 0, paleFlat = 0;
  for (let j = y; j < y+h; j += tile) for (let i = x; i < x+w; i += tile) {
    const patch = [];
    for (let v = j; v < j+tile; v++) for (let u = i; u < i+tile; u++) {
      const k = 3 * (v * width + u), r = data[k], g = data[k+1], b = data[k+2];
      if (Math.min(r,g,b) === 255) clippedWhite++;
      if (Math.max(r,g,b) === 255) clippedAny++;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      values.push(luma); patch.push(luma);
    }
    patch.sort((a, b) => a - b);
    const span = percentile(patch, 0.9) - percentile(patch, 0.1);
    ranges.push(span);
    if (span < 10) {
      flat++;
      if (percentile(patch, 0.5) >= 235) paleFlat++;
    }
  }
  ranges.sort((a, b) => a - b); values.sort((a, b) => a - b);
  return {
    box, tile, tiles: ranges.length, pixels: values.length,
    lumaP50: +percentile(values, 0.5).toFixed(2), medianSpan: +percentile(ranges, 0.5).toFixed(2),
    lowContrastPct: percent(flat, ranges.length), brightLowContrastPct: percent(paleFlat, ranges.length),
    white255Pct: percent(clippedWhite, values.length), any255Pct: percent(clippedAny, values.length),
  };
}

/** Scale at the centre of a flat surface facing a level perspective camera.
 *  For photos use a known width in the same plane after rectification. */
export function pixelsPerMetre(imageHeight: number, verticalFov: number, distance: number) {
  if (!(imageHeight>0 && verticalFov>0 && verticalFov<180 && distance>0) ||
      ![imageHeight, verticalFov, distance].every(Number.isFinite))
    throw new Error("Expected image height, vertical field of view in degrees and depth in metres");
  return imageHeight / (2 * Math.tan(verticalFov * Math.PI/360) * distance);
}

/** Two opposing half-window means, along and across. A larger patch
 *  averages out the fine grain. Compare the distribution for each support
 *  against a matched reference, never add the values into a 'realism' score. */
export function scaleSignal({ data, width, height }: Image, box: Region, pxPerM: number,
    spans = [0.05, 0.10, 0.20, 0.40, 0.80, 1, 1.6]) {
  const [x, y, w, h] = box;
  if (box.length !== 4 || ![...box,width,height].every(Number.isSafeInteger) || !(pxPerM > 0 && Number.isFinite(pxPerM)) ||
      w<=0 || h<=0 || x<0 || y<0 || x+w>width || y+h>height || data.length!==3*width*height)
    throw new Error("Mark a surface and give its calibrated pixels per metre");
  const stride = w+1, table = new Float64Array(stride*(h+1));
  for (let j = 0; j < h; j++) {
    let row = 0;
    for (let i = 0; i < w; i++) {
      const k = 3*((y+j)*width+x+i);
      row += 0.2126*data[k] + 0.7152*data[k+1] + 0.0722*data[k+2];
      table[(j+1)*stride+i+1] = table[j*stride+i+1] + row;
    }
  }
  // Integrate fractional edge pixels. At 50 px/m, rounding a 10 cm window
  // to the nearest even number of pixels would shift its span by 20%.
  const sum = (u: number, v: number) => {
    const i = Math.min(w-1, Math.floor(u)), j = Math.min(h-1, Math.floor(v));
    const k = i+j*stride, s = u-i, t = v-j;
    return (1-t) * ((1-s)*table[k] + s*table[k+1]) +
      t * ((1-s)*table[k+stride] + s*table[k+stride+1]);
  };
  return spans.map(metres => {
    if (!Number.isFinite(metres) || metres<=0) throw new Error("Expected a positive span in metres");
    const px = metres*pxPerM, half = px/2, step = px/4;
    // The sampling grid must resolve both halves. No synthetic padding.
    if (px<4 || px>w || px>h) return { metres, px, samples: 0, p50: null, p90: null, visiblePct: null };
    const contrast: number[] = [];
    // Centre the sample lattice. A change of resolution keeps the same
    // physical windows, including the single sample of a small crop.
    const nx = Math.floor((w-px)/step + 1e-9), ny = Math.floor((h-px)/step + 1e-9);
    for (let row = 0; row <= ny; row++) for (let col = 0; col <= nx; col++) {
      const i = Math.max(0, (w-px)/2 + (col-nx/2)*step);
      const j = Math.max(0, (h-px)/2 + (row-ny/2)*step);
      const a = i+px, b = j+px;
      const ul = sum(i,j), ur = sum(a,j), ll = sum(i,b), lr = sum(a,b);
      const left = sum(i+half,b) - sum(i+half,j) - ll + ul;
      const top = sum(a,j+half) - sum(i,j+half) - ur + ul;
      const both = lr - ll - ur + ul;
      contrast.push(Math.hypot(2*left-both, 2*top-both)/(px*half));
    }
    contrast.sort((a,b) => a-b);
    return { metres, px, samples: contrast.length, p50: +percentile(contrast,0.5).toFixed(2),
      p90: +percentile(contrast,0.9).toFixed(2), visiblePct: percent(contrast.filter(v => v>=10).length,contrast.length) };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [path, ...files] = process.argv.slice(2);
  if (!path || !files.length) throw new Error("node tools/streets-facades.ts regions.json frame.png [same-view.png …]");
  const spec: { width: number; height: number; tile?: number; boxes: Record<string, Region>; pixelsPerMetre?: Record<string, number> } = JSON.parse(readFileSync(path, "utf8"));
  if (!Object.keys(spec.boxes).length) throw new Error("Mark the surfaces to inspect");
  const results = [];
  for (const file of files) {
    const { data, info: { width, height } } = await sharp(file).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (width !== spec.width || height !== spec.height) throw new Error("Inconsistent dimensions for " + file);
    const image = { data, width, height };
    const regions = Object.fromEntries(Object.entries(spec.boxes).map(([name, box]) => {
      const calibration = spec.pixelsPerMetre?.[name];
      return [name, { ...facadeSignal(image, box, spec.tile), pixelsPerMetre: calibration,
        scales: calibration === undefined ? undefined : scaleSignal(image, box, calibration) }];
    }));
    results.push({ file, regions });
  }
  console.log(JSON.stringify(results, null, 2));
}
