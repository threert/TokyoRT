// A capsule between the two measured patches of a shoe. The height at
// each end lets the shadow loosen at toe-off. Positions use the same
// matrix and morph weight as the visible mesh, including a swinging arm's
// effect on the centre of the baked pose.
export const FOOT_LIMIT = 16;
export const FOOT_RADIUS = 8;

type Budget = { readonly limit: number; readonly radius: number; readonly fade: number; readonly reservePair: boolean };
const ordinary: Budget = { limit: FOOT_LIMIT, radius: FOOT_RADIUS, fade: 1.45, reservePair: false };
export const walkingFeet: Budget = { limit: 32, radius: 21, fade: 3.5, reservePair: true };

/** Keep both feet at full priority until the body is outside the view
 * with room for a stride. Demote it continuously as the eye turns. */
export function shoeRank(distance: number, along: number, edge: number) {
  return distance + 4 * Math.max(0, distance * edge - along - .8);
}
type Foot = { distance: number; x: number; z: number; dx: number; dz: number; floor: number; heel: number; toe: number };
type Vector = { set(x: number, y: number, z: number, w: number): unknown };

export function footContacts(out: Foot[], distance: number, m: ArrayLike<number>, current: number[], previous: number[], left: number, budget: Budget = ordinary) {
  if (distance >= budget.radius) return;
  const at = (i: number) => current[i] + (previous[i] - current[i]) * left;
  for (const j of [0,6]) {
    const heel = at(j+1) * m[5], toe = at(j+4) * m[5];
    // With two reserved slots a lifted foot cannot briefly change the
    // cutoff for the rest of the crowd. The shader fades it out by height.
    if (!budget.reservePair && Math.min(heel, toe) > .195) continue;
    const a = at(j), b = at(j+2), c = at(j+3) - a, d = at(j+5) - b;
    out.push({ distance, x: m[12] + m[0]*a + m[8]*b, z: m[14] + m[2]*a + m[10]*b,
      dx: m[0]*c + m[8]*d, dz: m[2]*c + m[10]*d, floor: m[13], heel, toe });
  }
}

export class Footprints {
  readonly list: Foot[] = [];
  /** Taper at the distance of the first omitted pair, so exchanging
   * places in a dense crowd will not turn a dark patch on and off. */
  finish(slots: Vector[], budget: Budget = ordinary): number {
    const a = this.list.sort((p,q) => p.distance - q.distance);
    const cutoff = a[budget.limit]?.distance ?? budget.radius;
    let n = 0;
    for (let i = 0; i < Math.min(budget.limit, a.length); i++) {
      const p = a[i], w = Math.min(1, (cutoff - p.distance) / budget.fade);
      if (w <= 0) continue;
      slots[2*n].set(p.x, p.z, p.dx, p.dz);
      slots[2*n+1].set(p.floor, p.heel, p.toe, w);
      n++;
    }
    this.list.length = 0;
    return n;
  }
}
