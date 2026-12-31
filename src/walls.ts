// What a walker runs into: the houses' shells cut at knee and chest height, as lines on the ground plan.
import type * as THREE from "three/webgpu";
import { barriers, type Placements } from "./placement.ts";
import type { Traffic } from "./traffic.ts";

export class Walls {
  private readonly cells = new Map<string, Map<number, number[]>>(); private readonly height: (x: number, z: number) => number;
  constructor(height: (x: number, z: number) => number) { this.height = height; }
  has(key: string) { return this.cells.has(key); }
  retain(nearby: ReadonlySet<string>) {
    for (const key of this.cells.keys()) if (!nearby.has(key)) this.cells.delete(key);
  }
  /** Lines where the triangles of a shell cross 0.55 m and 1.3 m over the ground, by the metre. */
  add(key: string, shells: readonly THREE.BufferGeometry[], ox: number, oz: number, parts?: Placements) {
    const grid = new Map<number, number[]>();
    this.cells.set(key, grid);
    for (const g of shells) this.cut(grid, g, ox, oz);
    if (parts) barriers(parts, ox, oz, this.height, (a, b, c, d, r) => this.line(grid, a, b, c, d, r));
  }
  private line(grid: Map<number, number[]>, x0: number, z0: number, x1: number, z1: number, radius: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2));
    let last = NaN;
    for (let k = 0; k <= n; k++) {
      const q = this.key(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n);
      if (q === last) continue;
      last = q;
      const l = grid.get(q);
      if (l) l.push(x0, z0, x1, z1, radius);
      else grid.set(q, [x0, z0, x1, z1, radius]);
    }
  }
  private cut(grid: Map<number, number[]>, g: THREE.BufferGeometry, ox: number, oz: number) {
    const p = g.getAttribute("position").array, index = g.index!.array;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, lo = Math.min(p[a + 1], p[b + 1], p[c + 1]), hi = Math.max(p[a + 1], p[b + 1], p[c + 1]); if (hi - lo < 0.02) continue;
      const mx = (p[a] + p[b] + p[c]) / 3 + ox, mz = (p[a + 2] + p[b + 2] + p[c + 2]) / 3 + oz, floor = this.height(mx, mz); if (hi < floor + 0.55 || lo > floor + 1.3) continue;
      for (const h of [floor + 0.55, floor + 1.3]) {
        if (hi <= h || lo >= h) continue; const cut: number[] = [];
        for (const [i, j] of [[a, b], [b, c], [c, a]]) if (p[i + 1] < h !== p[j + 1] < h) { const k = (h - p[i + 1]) / (p[j + 1] - p[i + 1]); cut.push(p[i] + (p[j] - p[i]) * k + ox, p[i + 2] + (p[j + 2] - p[i + 2]) * k + oz); }
        if (cut.length === 4) this.line(grid, cut[0], cut[1], cut[2], cut[3], 0);
      }
    }
  }
  private key(x: number, z: number) { return (Math.floor(x) + 20000) * 40009 + Math.floor(z) + 20000; }
  /** Keep even a slow frame's travel shorter than the walker's radius. */
  move(at: { x: number; z: number }, dx: number, dz: number, traffic?: Traffic) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15));
    for (let i = 0; i < steps; i++) {
      at.x += dx / steps;
      at.z += dz / steps;
      this.push(at, 0.3, traffic);
    }
  }
  /** The original starting point can now be in a queue. Try a nearby
   * gap if two opposing doors keep pushing the walker back and forth. */
  returnTo(x: number, z: number, traffic: Traffic) {
    const at = { x, z };
    if (this.push(at, 0.3, traffic)) return at;
    for (let d = 1; d <= 3; d++) for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const other = { x: x + d * Math.cos(angle), z: z + d * Math.sin(angle) };
      if (this.push(other, 0.3, traffic)) return other;
    }
    return at;
  }
  /** Moves a round body of radius `r` out of the walls; a few passes, so that it slides into corners and stops. */
  push(at: { x: number; z: number }, r = 0.3, traffic?: Traffic) {
    for (let pass = 0; pass < 4; pass++) {
      const moved = traffic?.pushWalker(at, r);
      let deep = 0, nx = 0, nz = 0;
      for (const grid of this.cells.values()) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const l = grid.get(this.key(at.x + i, at.z + j)); if (!l) continue;
        for (let k = 0; k < l.length; k += 5) {
          const dx = l[k + 2] - l[k], dz = l[k + 3] - l[k + 1];
          const u = at.x - l[k], v = at.z - l[k + 1];
          const e = Math.max(0, Math.min(1, (u * dx + v * dz) / (dx * dx + dz * dz || 1)));
          const x = u - dx * e, z = v - dz * e, d = Math.hypot(x, z);
          const overlap = r + l[k + 4] - d;
          if (overlap > deep) { deep = overlap; nx = d > 1e-4 ? x / d : 1; nz = d > 1e-4 ? z / d : 0; }
        }
      }
      if (deep < 1e-4) {
        if (!moved) return true;
      } else { at.x += nx * deep; at.z += nz * deep; }
    }
    return false;
  }
}
