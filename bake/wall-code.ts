// Walls that are drawn from their numbers. A block of the city has no windows of its own: each of its walls says how it is
// divided, and the shader (src/facade.ts) opens the windows, sets the storeys apart and lights the rooms. All that it needs fits
// in what a vertex has anyway: 32 bits of texture coordinates and the 32 bits of `paint`, the same at every corner of a wall.
//
// Bays are counted along the world's x or z, whichever the wall runs along more, and storeys along y. So the pattern hangs on the
// place and not on the triangle: it stays where it is however far a mesh is simplified, and in every level of detail alike.

/** Of `uv`: how many metres one of its 65535 steps is. The mesh format keeps it over -4 to 4 in 16 bits. */
export const UV_STEP = 4 / 32767, UV_MIDDLE = 32767;
/** Width of a bay along the axis, height of a storey, height of the first floor over the sea: least, and one step, in metres. */
export const BAY = [0.4, 0.002] as const, STOREY = [1.5, 0.0015] as const, FIRST = [-6, 0.02] as const;
export const WINDOWS = ["none", "few", "all"] as const, ORDERS = ["wall", "grid", "bands", "sheet"] as const, USES = ["house", "flats", "office", "hotel", "zakkyo", "hall", "glass", "ribbon"] as const;
export type Wall = {
  /** Whether it runs along z more than along x. */ alongZ: boolean;
  /** Metres of the axis for a bay, and where one begins. */ bay: number; from: number;
  /** Height of a storey, and of the floor over the ground floor. */ storey: number; first: number;
  /** How many storeys there are over the ground floor. */ storeys: number;
  windows: (typeof WINDOWS)[number]; order: (typeof ORDERS)[number]; use: (typeof USES)[number]; shop: boolean;
  /** Something to stand on runs before its windows, which are doors then. */ balcony: boolean;
  /** Which of the first sixteen layers it is made of. */ stuff: number;
};
const steps = (v: number, [least, step]: readonly [number, number], most: number) => Math.min(most, Math.max(0, Math.round((v - least) / step)));
/** What the vertices of a wall carry. */
export function encode(w: Wall): { uv: [number, number]; paint: [number, number, number, number] } {
  const p = steps(w.bay, BAY, 4095), h = steps(w.storey, STOREY, 4094), bay = BAY[0] + p * BAY[1], y = steps(w.first, FIRST, 4095), use = USES.indexOf(w.use), turns = -w.from / bay, phase = Math.round((turns - Math.floor(turns)) * 256) % 256;
  const u = p * 16 + (w.alongZ ? 1 : 0) + WINDOWS.indexOf(w.windows) * 2 + (w.shop ? 8 : 0), v = h * 16 + ORDERS.indexOf(w.order) + (use >> 2) * 4 + (w.balcony ? 8 : 0);
  return { uv: [(Math.min(u, 65534) - UV_MIDDLE) * UV_STEP, (Math.min(v, 65534) - UV_MIDDLE) * UV_STEP], paint: [phase, y & 255, y >> 8 | w.stuff << 4, Math.min(63, w.storeys) | (use & 3) << 6] };
}
export function decode(uv: ArrayLike<number>, paint: ArrayLike<number>): Wall {
  const u = Math.round(uv[0] / UV_STEP) + UV_MIDDLE, v = Math.round(uv[1] / UV_STEP) + UV_MIDDLE, bay = BAY[0] + (u >> 4) * BAY[1];
  return { bay, alongZ: !!(u & 1), windows: WINDOWS[u >> 1 & 3], shop: !!(u & 8), storey: STOREY[0] + (v >> 4) * STOREY[1], order: ORDERS[v & 3], use: USES[(v >> 2 & 1) << 2 | paint[3] >> 6], balcony: !!(v & 8), from: -paint[0] / 256 * bay, first: FIRST[0] + (paint[1] | (paint[2] & 15) << 8) * FIRST[1], stuff: paint[2] >> 4, storeys: paint[3] & 63 };
}
/** The share of a wall that is glass, by and large: for what is too far off or too coarse to have windows. */
export const glazed = (w: Wall): number => { const wide = { wall: 0.56, grid: 0.72, bands: 0.96, sheet: 0.95 }[w.order], tall = { wall: 0.45, grid: 0.52, bands: 0.5, sheet: 0.88 }[w.order]; return wide * tall * { none: 0, few: 0.5, all: 1 }[w.windows]; };
