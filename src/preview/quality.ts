import type { FrameSample } from "@threert/three/preview/render";

/** A sanity check for the four street-level entry views. Look for horizontal
 * detail below the skyline, even at night. The caller excludes the distant
 * outline layer, which alone can look busy despite a missing street pass. */
export function streetVisible({ width, height, pixels }: FrameSample) {
  const top = Math.floor(height * 4 / 9);
  if (width < 2 || height < 1 || pixels.length !== width * height * 4) return false;
  let edges = 0;
  for (let y = top; y < height; y++) for (let x = 1; x < width; x++) {
    const g = (y * width + x) * 4 + 1;
    if (Math.abs(pixels[g] - pixels[g - 4]) > 20) edges++;
  }
  return edges >= (width - 1) * (height - top) * 0.02;
}
