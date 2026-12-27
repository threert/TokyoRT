// Areas of the map cut into small convex pieces, so that what lies on the ground can follow it.
import earcut from "earcut";
import clipping from "polygon-clipping";

export type Pt = [number, number];
export type Multi = Pt[][][];
/** Size and origin of the grid that the ground is cut by. */
export type Grid = [number, number, number];
export const snap = (v: number) => Math.round(v * 500) / 500;

/** How often the library gave up, was helped, and stayed without an answer. */
export const clips = { asked: 0, helped: 0, lost: 0 };
// Where edges of two areas all but lie on one another the library finds no way through and throws. Moved by less than a millimetre
// they cross or part; and what cannot be done with all of them at once can be done one after the other. An area that is left as
// it was would lie on the same height as what was to be cut out of it, and the two would show through each other.
const NUDGE: Pt[] = [[0, 0], [0.0007, 0.0003], [-0.0005, 0.0008], [0.0011, -0.0013], [-0.0021, -0.0009], [0.0031, 0.0027]];
const moved = (m: Multi, [dx, dz]: Pt): Multi => dx || dz ? m.map(p => p.map(r => r.map(([x, z]): Pt => [x + dx, z + dz]))) : m;
const attempt = (op: "union" | "difference" | "intersection", a: Multi, b: Multi): Multi | undefined => { for (const n of NUDGE) try { return clipping[op](a as any, moved(b, n) as any) as Multi; } catch { /* the next */ } return undefined; };
/** Two areas together, what is left of the first without the others, or what they have in common. */
export function clip(op: "union" | "difference" | "intersection", a: Multi, ...more: Multi[]): Multi {
  const list = more.filter(m => m.length); if (op === "intersection" && list.length < more.length) return []; if (!list.length) return a; if (!a.length) return op === "union" ? clip(op, list[0], ...list.slice(1)) : a;
  clips.asked++; try { return clipping[op](a as any, ...list as any) as Multi; } catch { clips.helped++; }
  let out = a; for (const b of list) {
    const all = attempt(op, out, b); if (all) { out = all; continue; }
    if (op === "intersection") { out = out.flatMap(p => attempt(op, [p], b) ?? (clips.lost++, [])); continue; }
    for (const p of b) { const r = attempt(op, out, [p]); if (r) out = r; else if (op === "difference") out = out.flatMap(q => attempt(op, [q], [p]) ?? (clips.lost++, [])); else { clips.lost++; out = [...out, p]; } }
  }
  return out;
}

/** The convex pieces of an area, one or more to each square of the grid; `gx`, `gz`: which square. */
export function cut(area: Multi, [G, ox, oz]: Grid, each: (piece: Pt[], gx: number, gz: number) => void) {
  for (const poly of area) {
    const flat: number[] = [], holes: number[] = [];
    for (const [r, ring] of poly.entries()) { if (r) holes.push(flat.length / 2); const n = ring.length - (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0); for (let i = 0; i < n; i++) flat.push(ring[i][0], ring[i][1]); }
    const t = earcut(flat, holes);
    for (let i = 0; i < t.length; i += 3) {
      const tri: Pt[] = [t[i], t[i + 1], t[i + 2]].map(k => [flat[k * 2], flat[k * 2 + 1]]), xs = tri.map(p => p[0]), zs = tri.map(p => p[1]);
      for (let gx = Math.floor((Math.min(...xs) - ox) / G); ox + gx * G < Math.max(...xs); gx++) for (let gz = Math.floor((Math.min(...zs) - oz) / G); oz + gz * G < Math.max(...zs); gz++) {
        let p = tri;
        p = half(p, 0, ox + gx * G, 1); p = half(p, 0, ox + (gx + 1) * G, -1); p = half(p, 1, oz + gz * G, 1); p = half(p, 1, oz + (gz + 1) * G, -1);
        p = p.map(([x, z]): Pt => [snap(x), snap(z)]).filter((q, i, l) => { const r = l[(i + 1) % l.length]; return q[0] !== r[0] || q[1] !== r[1]; });
        if (p.length >= 3) each(p, gx, gz);
      }
    }
  }
}
function half(p: Pt[], axis: 0 | 1, at: number, side: 1 | -1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length], da = (a[axis] - at) * side, dc = (c[axis] - at) * side;
    if (da >= 0) out.push(a);
    if (da > 0 !== dc > 0 && da !== dc && da !== 0 && dc !== 0) { const t = da / (da - dc), q: Pt = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; q[axis] = at; out.push(q); }
  }
  return out;
}
/** Which way round a piece goes: more than 0 if its corners, in order, face up. */
export const turns = (p: Pt[]) => p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[1] * r[0] - q[0] * r[1]; }, 0);
