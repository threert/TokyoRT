// A wide road is often wider than its lanes: a bay for buses, a lay-by, the run-out before a junction. That ground is
// drawn as road and has no lane, and is no street to stroll in for all that.
type Edge = { wide: number; lanes: number; pts: number[] };
/** Metres beside the lanes that still belong to them, and on each side of a narrow street's middle that are its own. */
const REACH = 12, OWN = 5;
/** Half of what the lanes of a wide road take, in metres. */
export const lanesHalf = (e: Edge) => Math.max(3.2, e.lanes * 1.6) + 1.5;

/** Takes those strips out of a map by the metre of where people walk, in which `shared` stands for a street that they
 *  share with cars. Returns how many cells there were. */
export function verges(map: Uint8Array, { x0, z0, w, h }: { x0: number; z0: number; w: number; h: number }, edges: readonly Edge[], shared: number): number {
  const LANE = 1, NARROW = 2, of = new Uint8Array(w * h);
  for (const e of edges) {
    const half = e.wide ? lanesHalf(e) : OWN;
    for (let i = 0; i + 5 < e.pts.length; i += 3) {
      const [ax, , az, bx, , bz] = e.pts.slice(i, i + 6), L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let s = 0; s <= L; s += 0.7) for (let o = -half; o <= half; o += 0.7) {
        const x = Math.floor(ax + dx * s - dz * o - x0), z = Math.floor(az + dz * s + dx * o - z0);
        if (x >= 0 && z >= 0 && x < w && z < h) of[z * w + x] |= e.wide ? LANE : NARROW;
      }
    }
  }
  // From the lanes outwards, cell by cell, as far as there is road.
  const loose = (c: number) => c >= 0 && c < map.length && map[c] === shared && !(of[c] & NARROW), round = (c: number) => [c - 1, c + 1, c - w, c + w].filter(loose);
  let front: number[] = [], gone = 0; for (let c = 0; c < of.length; c++) if (of[c] & LANE && (loose(c - 1) || loose(c + 1) || loose(c - w) || loose(c + w))) front.push(c);
  for (let step = 0; step < REACH && front.length; step++) front = front.flatMap(c => round(c).map(q => { map[q] = 0; gone++; return q; }));
  return gone;
}
