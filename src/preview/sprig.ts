import { leafCutout, LEAF_TILE } from "../foliage.ts";

/** One texture for the entire foliage pass. Grasses and shrubs use the red
 * channel in world space. On shaped crowns, green is a cutout and blue
 * holds the variation in light across each leaflet. */
export function sprigAtlas() {
  const n = LEAF_TILE / 2, data = new Uint8Array(LEAF_TILE * LEAF_TILE * 4);
  leafCutout().forEach((v, i) => { data[4 * i] = v; data[4 * i + 2] = 128; data[4 * i + 3] = 255; });
  for (let tile = 0; tile < 4; tile++) {
    const column = (tile & 1) * n, row = (tile >> 1) * n;
    const blade = (x: number, y: number, u: number, v: number, width: number, bend: number, tone: number) => {
      const dx = u - x, dy = v - y, length = Math.hypot(dx, dy);
      const min = (t: number) => Math.max(0, Math.floor((t - width) * n));
      const max = (t: number) => Math.min(n, Math.ceil((t + width) * n));
      const right = max(Math.max(x, u)), top = max(Math.max(y, v)), left = min(Math.min(x, u));
      for (let j = min(Math.min(y, v)); j < top; j++) for (let i = left; i < right; i++) {
        const a = (i + 0.5) / n - x, b = (j + 0.5) / n - y;
        const t = (dx * a + dy * b) / (length * length);
        if (t <= 0 || t >= 1) continue;
        const h = (dx * b - dy * a) / length - bend * t * (1 - t);
        const half = width * Math.pow(t * (1 - t), 0.60) * (1.08 + 0.16 * t) * (1 + 0.042 * Math.cos(49 * t));
        if (Math.abs(h) > half) continue;
        const at = 4 * ((row + j) * LEAF_TILE + column + i);
        data[at + 1] = 255;
        const ridge = Math.abs(h) < 0.004 ? 19 : h > 0 ? 11 : -11;
        data[at + 2] = Math.round(tone + 29 * t + ridge);
      }
    };
    const lean = (tile & 1) ? 1 : -1;
    blade(0.5, 0.018, 0.5, 0.859, 0.032, lean * 0.104, 76);
    const pairs = tile < 2 ? 4 : 3;
    for (let k = 0; k < pairs; k++) for (const side of [-1, 1]) {
      const r = k / (pairs - 1), jitter = Math.sin(13.37 * k + 8.2 * tile + side * 12.16);
      const y = 0.067 + 0.473 * r + 0.036 * side * lean;
      const reach = 0.395 - 0.075 * r ** 3 + 0.033 * jitter;
      const y2 = y + 0.107 + 0.057 * Math.cos(5 * r + tile + side);
      const x = 0.5 - 0.019 * lean;
      const tone = 113 + Math.sin(16.8 * k + 3.1 * tile + side) * 28;
      const tilt = side * (0.05 + 0.11 * jitter);
      blade(x, y, 0.5 + side * reach, y2, 0.448 / pairs, tilt, tone);
      const ox = x + side * (0.113 + 0.038 * jitter);
      blade(ox, (y + y2) * 0.5, ox + side * (0.095 - jitter * 0.066), y2 + 0.173, 0.455 / pairs, -tilt, 227 - tone);
    }
    blade(0.5 - 0.018 * lean, 0.52, 0.5 + lean * 0.075, 0.93, 0.175, lean * 0.21, 125);
    blade(0.5, 0.66, 0.5 - lean * 0.22, 0.837, 0.129, lean * 0.12, 96);
  }
  return data;
}
