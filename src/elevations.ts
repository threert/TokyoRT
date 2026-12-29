import { elevations, type Elevation } from "./survey/elevations.ts";

export type WallSurvey = Elevation & { tx: number; tz: number; width: number };
export const walls: WallSurvey[] = elevations.map(e => {
  const dx = e.to[0] - e.from[0], dz = e.to[1] - e.from[1], width = Math.hypot(dx, dz);
  return { ...e, width, tx: dx / width, tz: dz / width };
});
const cell = (x: number, z: number) => (Math.floor(x / 64) + 16384) * 32768 + Math.floor(z / 64);
const nearby = new Map<number, WallSurvey[]>();
for (const w of walls) {
  const [x, z] = w.from, [a, b] = w.to;
  for (let i = Math.min(x, a) - 6; i <= Math.max(x, a) + 70; i += 64)
    for (let j = Math.min(z, b) - 6; j <= Math.max(z, b) + 70; j += 64) {
      const k = cell(i, j), list = nearby.get(k);
      if (list) list.push(w); else nearby.set(k, [w]);
    }
}

/** Use the chord of the wall. Ordinal building IDs depend on the order of imported wards. */
export function wallSurvey(f: { x: number; z: number; tx: number; tz: number; w: number; y0: number; y1: number }) {
  return nearby.get(cell(f.x, f.z))?.find(e => Math.abs(e.base - f.y0) < 1.6 && f.y1 - f.y0 > 7 &&
    Math.hypot(f.x - e.from[0], f.z - e.from[1]) < 0.48 &&
    Math.hypot(f.x + f.tx * f.w - e.to[0], f.z + f.tz * f.w - e.to[1]) < 0.48);
}

/** Remove the map's guesses only on an observed wall, including its roof sign. */
export function onObservedWall(x: number, z: number, nx: number, nz: number) {
  return nearby.get(cell(x, z))?.find(w => {
    if (nz * w.tx - nx * w.tz < 0.93) return false;
    const a = x - w.from[0], b = z - w.from[1], u = a * w.tx + b * w.tz;
    return u >= -0.25 && u <= w.width + 0.25 && Math.abs(b * w.tx - a * w.tz) < 1.15;
  });
}

/** A direction and a place on a wall, including signs turned to face a second street. */
export function mount(w: WallSurvey, u: number, v: number, depth: number, yaw = 0) {
  const angle = Math.atan2(w.tz, w.tx) + yaw * Math.PI / 180, tx = Math.cos(angle), tz = Math.sin(angle);
  return { x: w.from[0] + w.tx * u - w.tz * depth, y: w.base + v, z: w.from[1] + w.tz * u + w.tx * depth,
    tx, tz, nx: -tz, nz: tx };
}

export type Screen = [x: number, y: number, z: number, nx: number, nz: number, w: number, h: number,
  kind: number, seed: number, bow?: number, grid?: number, program?: string];

/** Match legacy generated rows to observed buildings. Do not add anything in an
 * unrelated city pack, and never install more than one copy of a display. */
export function replaceDisplays(rows: Screen[]): Screen[] {
  if (rows.some(r => r.length > 9)) return rows;
  const selected = new Set<string>();
  const kept = rows.filter(([x, , z, nx, nz]) => {
    const w = onObservedWall(x, z, nx, nz);
    if (w) selected.add(w.building);
    return !w;
  });
  for (const w of walls) if (selected.has(w.building)) for (const display of w.displays ?? []) {
    const { at, size, depth, yaw, bow = 0, seed, still, grid } = display;
    const pose = mount(w, ...at, depth - bow - (still ? 0.46 : 0.69), yaw);
    kept.push([pose.x, pose.y, pose.z, pose.nx, pose.nz, ...size, still ? 1 : 0, seed, bow, grid ?? 0, display.program]);
  }
  return kept;
}
