// Tracks of the survey joined end to end where a train can go on: polylines of x, y, z.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Rail } from "./city/data.ts";

export type Line = { name: string; pts: number[] };
export function lines(tiles: string): Line[] {
  const all: Rail[] = tiles.split("+").flatMap(dir => {
    const file = join(dir, "rails.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Rail[] : [];
  });
  const key = (r: Rail, end: 0 | 1) => { const i = end ? r.pts.length - 3 : 0; return `${Math.round(r.pts[i] * 4)},${Math.round(r.pts[i + 2] * 4)}`; };
  /** The way out of the track at one of its ends. */
  const out = (r: Rail, end: 0 | 1) => { const p = r.pts, n = p.length, [x, z] = end ? [p[n - 3] - p[n - 6], p[n - 1] - p[n - 4]] : [p[0] - p[3], p[2] - p[5]], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const at = new Map<string, [number, 0 | 1][]>(); all.forEach((r, i) => { if (r.pts.length < 6) return; for (const e of [0, 1] as const) { const k = key(r, e), l = at.get(k); if (l) l.push([i, e]); else at.set(k, [[i, e]]); } });
  const next = new Map<string, [number, 0 | 1]>();
  for (const l of at.values()) { const pairs: [number, [number, 0 | 1], [number, 0 | 1]][] = []; for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const p = out(all[l[a][0]], l[a][1]), q = out(all[l[b][0]], l[b][1]), d = -(p[0] * q[0] + p[1] * q[1]); if (d > 0.96) pairs.push([d + (all[l[a][0]].name && all[l[a][0]].name === all[l[b][0]].name ? 0.02 : 0), l[a], l[b]]); } pairs.sort((a, b) => b[0] - a[0]); const used = new Set<string>(); for (const [, a, b] of pairs) { if (used.has(a.join()) || used.has(b.join())) continue; used.add(a.join()); used.add(b.join()); next.set(a.join(), b); next.set(b.join(), a); } }
  const done = new Set<number>(), found: Line[] = [];
  for (let i = 0; i < all.length; i++) {
    if (done.has(i) || all[i].pts.length < 6) continue; let start: [number, 0 | 1] = [i, 0], seen = new Set([i]); for (let n = next.get(start.join()); n && !seen.has(n[0]); n = next.get(start.join())) { seen.add(n[0]); start = [n[0], n[1] ? 0 : 1]; }
    const pts: number[] = [], names = new Map<string, number>(); let [k, e] = start; for (;;) { done.add(k); const p = all[k].pts, n = p.length / 3; for (let q = pts.length ? 1 : 0; q < n; q++) { const o = (e ? n - 1 - q : q) * 3; pts.push(p[o], p[o + 1], p[o + 2]); } names.set(all[k].name, (names.get(all[k].name) ?? 0) + n); const f = next.get([k, e ? 0 : 1].join()); if (!f || done.has(f[0])) break; k = f[0]; e = f[1]; }
    found.push({ name: [...names].filter(n => n[0]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "", pts: pts.map(v => Math.round(v * 100) / 100) });
  }
  return found;
}
