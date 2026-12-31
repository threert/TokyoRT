/** A small, repeatable cutout for clusters of leaves. Coordinates wrap at both
 * edges. Building the tile once avoids evaluating trigonometry per fragment. */
export const LEAF_TILE = 256;
export const LEAF_METRES = 0.93;

/** A raster shadow does not sample the cutout. Use a fixed, evenly spaced
 * selection from the independent leaf triangles for dappled shade. The
 * colour pass keeps every triangle. */
export function canopyShadow(index: Uint32Array) {
  const n = index.length / 3;
  if (n <= 9000) return index;
  const count = Math.max(9000, Math.round(n * 0.3));
  const selected = new Uint32Array(count * 3);
  for (let j = 0; j < count; j++) {
    const i = Math.floor((j + 0.5) * n / count) * 3;
    selected[j * 3] = index[i];
    selected[j * 3 + 1] = index[i + 1];
    selected[j * 3 + 2] = index[i + 2];
  }
  return selected;
}

export function leafCutout() {
  const n = LEAF_TILE, data = new Uint8Array(n * n);
  let seed = 92773;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // Two offset layers of tapered blades. Break up the grid without leaving
  // large bare patches on a sparse crown. The tile is shared across the city.
  for (let k = 0; k < 2; k++) for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
    const x = (i + k * 0.5 + random() * 0.54) * n / 11;
    const y = (j + k * 0.5 + random() * 0.54) * n / 11;
    const angle = random() * 2 * Math.PI, c = Math.cos(angle), s = Math.sin(angle);
    const l = 9 + 6 * random(), w = l * (0.275 + 0.18 * random());
    for (let a = Math.floor(x - l); a <= x + l; a++) for (let b = Math.floor(y - l); b <= y + l; b++) {
      const u = ((a - x) * c + (b - y) * s) / l, v = (b - y) * c - (a - x) * s;
      if (Math.abs(u) > 1) continue;
      const edge = w * Math.sqrt(1 - u * u) * (1 - 0.25 * u) * (0.94 + 0.06 * Math.cos(28 * u));
      if (Math.abs(v - 0.9 * u * u) <= edge) data[(b & (n - 1)) * n + (a & (n - 1))] = 255;
    }
  }
  return data;
}
