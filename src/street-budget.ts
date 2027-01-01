/** Radii in metres for detailed cells and the three parent levels. A parent
 * that opens needs the roots of all its children, even those behind the eye.
 * Leave space in the same pool for surfaces and moving objects to refine. */
const windows = [
  // Pool MiB, street, block, quarter, district
  [170, 20, 26, 44, 110],
  [341, 44, 108, 255, 630],
  [682, 60, 200, 465, 1380],
  [1365, 72, 380, 800, 2600],
] as const;

type Radii = { near?: number; open?: [number, number, number] };

/** A binding limit only describes one buffer. A full city also needs its
 * survey grids, texture arrays, queue and driver allocations at the same
 * time. Choose once before opening any blocks, never while walking. */
export function cityBudget(requestMiB: number, limits: { maxBufferSize: number; maxStorageBufferBindingSize: number },
                           available?: number | null, availableGpu?: number | null) {
  const MiB = 2 ** 20;
  const room = Math.floor(Math.min(limits.maxBufferSize, limits.maxStorageBufferBindingSize) / MiB / 0.75);
  const limited = [available, availableGpu].some(n => n != null && Number.isFinite(n) && n >= 0 && n < 2304 * MiB);
  return {
    limited,
    poolMiB: Math.min(requestMiB, room || Infinity, limited ? 341 : Infinity),
    // The optional occlusion history of the full survey is about 245 MiB.
    occlusionCulling: !limited && limits.maxBufferSize > 256 * MiB
  };
}

/** A GPU without desktop texture formats that reads the city over a line can
 * have a large buffer and still wait long for what fills it. Open no more at
 * once than a small pool would, and keep the full pool for nearby detail. */
export function openingPool(poolMiB: number, line: boolean, desktopTextures: boolean) {
  return line && !desktopTextures ? Math.min(poolMiB, 341) : poolMiB;
}

export function streetWindow(poolMiB: number, options: Radii = {}): Radii {
  if (!(poolMiB > 0)) throw new RangeError("The street geometry pool must be positive");
  const last = windows[windows.length - 1];
  if (poolMiB >= last[0]) return { near: options.near, open: options.open };
  const i = windows.findIndex((row, i) => i > 0 && row[0] >= poolMiB);
  const a = windows[i - 1], b = windows[i];
  const t = Math.max(0, (poolMiB - a[0]) / (b[0] - a[0]));
  const metres = (j: 1 | 2 | 3 | 4) => Math.round(a[j] + (b[j] - a[j]) * t);
  return { near: options.near ?? metres(1), open: options.open ?? [metres(2), metres(3), metres(4)] };
}

/** A district's first mesh can be nearly flat. While climbing, keep drawing
 * its quarters until the replacement can resolve a small city block. Relax
 * that bound with distance. Beyond three district widths, release the
 * quarters even if a slow connection has not caught up with the flight. */
export function districtReady(width: number, distance: number, error: number, finest: number) {
  if (!Number.isFinite(error)) return false;
  return distance >= 3 * width || error <= Math.max(width / 56, distance / 32, finest);
}

/** Range for the combined tree mesh of a cell or a block. The store permits
 * an error of distance × tolerance metres. Once that exceeds the width of a
 * spray of leaves, a single triangle can span a branch or even a whole crown.
 * Prioritise visible trees up to that target, subject to the same pool budget. */
export function canopyDistance(metres: number, tolerance: number, kind: "cell" | "block") {
  if (!(tolerance > 0) || !(metres > 0) || metres >= 320) return metres;
  // Full priority out to 176 m, taper to normal beyond five 64 m cells.
  const fade = Math.min(1, (320 - metres) / 144);
  const weight = 1 + (kind === "block" ? 2 : 6) * fade;
  const target = kind === "block" ? 0.86 : 0.54;
  return Math.min(metres, Math.max(metres / weight, target / tolerance));
}

/** A car may arrive close to the camera before its next refinement. Hold the
 * first usable shape for each shared body and wheel, measured in model metres. */
export function vehicleMinimum(name: string, steps: readonly { error: number }[]) {
  const error = /^(body|car)\./.test(name) ? 0.03 : name.startsWith("wheel.") ? 0.012 : undefined;
  if (error === undefined) return 1;
  const i = steps.findIndex(s => s.error <= error);
  return i === -1 ? steps.length : i + 1;
}

/** Keep the same geometry floor even in a dense block with a small pool.
 * Several paint jobs (and cabs) can share a single shape. */
export function streetFleet<T extends { piece: string }>(available: T[], poolMiB: number) {
  if (poolMiB >= 224) return available;
  const mixed = available.filter(k => ["nv", "march", "swift", "eclass", "truck"].includes(k.piece));
  return mixed.length ? mixed : available.slice(0, 1);
}

/** For small raster pools, share a parked model within a class. Keep the
 * original transforms, paint and spacing. A custom kit can omit any model. */
export function streetPieces(pieces: readonly string[], poolMiB: number) {
  return pieces.map((piece, i) => {
    if (poolMiB >= 480 || !piece.startsWith("car.") || piece === "car.lamp" || piece === "car.carry") return i;
    const kind = piece.slice(4);
    const model = /^(truck|canter)$/.test(kind) ? "truck"
      : kind === "bus" ? "bus"
      : /^(van|nv|minivan|suv|cx)$/.test(kind) ? "nv"
      : /^(march|swift|hatch|kei|fit)$/.test(kind) ? "march" : "eclass";
    const id = pieces.indexOf("car." + model);
    return id < 0 ? i : id;
  });
}
