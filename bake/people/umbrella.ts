// An umbrella, open: eight gores drawn tight between their ribs, seen from above and from below, and a phone.
import type { MeshData } from "@threert/three/virtual";
import { matOf, P } from "../mats.ts";

type V3 = [number, number, number];
class Shape {
  readonly position: number[] = []; readonly normal: number[] = []; readonly surf: number[] = []; readonly paint: number[] = []; readonly index: number[] = [];
  point(p: V3, n: V3, paint: number, cavity = 0) { const m = matOf(paint), l = Math.hypot(...n) || 1; this.position.push(...p); this.normal.push(n[0] / l, n[1] / l, n[2] / l); this.surf.push(...m.tint, m.layer); this.paint.push(m.rough, cavity, 0, m.extra); return this.position.length / 3 - 1; }
  /** A tube along points. */
  tube(line: V3[], r: number[], paint: number, sides = 8) {
    const rings = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t = d.map(v => v / l), u0: V3 = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = [t[1] * u0[2] - t[2] * u0[1], t[2] * u0[0] - t[0] * u0[2], t[0] * u0[1] - t[1] * u0[0]], ul = Math.hypot(...u), U = u.map(v => v / ul), W = [t[1] * U[2] - t[2] * U[1], t[2] * U[0] - t[0] * U[2], t[0] * U[1] - t[1] * U[0]]; return Array.from({ length: sides }, (_, k) => { const c = Math.cos(k / sides * 2 * Math.PI), s = Math.sin(k / sides * 2 * Math.PI), n: V3 = [U[0] * c + W[0] * s, U[1] * c + W[1] * s, U[2] * c + W[2] * s]; return this.point([p[0] + n[0] * r[i], p[1] + n[1] * r[i], p[2] + n[2] * r[i]], n, paint); }); });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const q = (k + 1) % sides, [a, b, c, d] = [rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k]]; this.index.push(a, b, c, a, c, d); }
  }
  get data(): MeshData { return { position: Float32Array.from(this.position), normal: Float32Array.from(this.normal), surf: Uint8Array.from(this.surf), paint: Uint8Array.from(this.paint), index: Uint32Array.from(this.index) }; }
}
/** Its handle is at the origin, its top at +y. */
export function umbrella(): MeshData {
  const s = new Shape(), GORES = 8, R = 0.6, TOP = 0.9, rows = 14, per = 10, steps = GORES * per;
  // Between two ribs the cloth is pulled straight: nearer to the middle, and higher at the rim.
  const at = (f: number, a: number): V3 => { const g = Math.abs(Math.sin(a * GORES / 2)), r = f * R * (1 - 0.085 * g * f), y = TOP - 0.17 * f * f - 0.05 * f ** 4 + 0.028 * g * f * f; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (const side of [1, -1]) {
    const first = s.position.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < steps; i++) { const f = 0.012 + j / rows * 0.988, a = i / steps * 2 * Math.PI, p = at(f, a), e = 1e-3, q = at(f + e, a), t = at(f, a + e), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [t[0] - p[0], t[1] - p[1], t[2] - p[2]], n: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], k = n[1] * side < 0 ? -1 : 1; p[1] += side * 0.0012; s.point(p, [n[0] * k, n[1] * k, n[2] * k], P.tint, i % per === 0 ? 60 : side < 0 ? 40 : 0); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < steps; i++) { const a = first + j * steps + i, b = first + j * steps + (i + 1) % steps, c = b + steps, d = a + steps; if (side > 0) s.index.push(a, b, c, a, c, d); else s.index.push(a, c, b, a, d, c); }
  }
  for (let k = 0; k < GORES; k++) { const a = k / GORES * 2 * Math.PI, line = Array.from({ length: 7 }, (_, i): V3 => { const p = at(0.02 + i / 6 * 0.985, a); p[1] -= 0.006; return p; }); s.tube(line, line.map(() => 0.0022), P.stainless, 5); const m = at(0.5, a); s.tube([[Math.cos(a) * 0.012, TOP - 0.24, Math.sin(a) * 0.012], [m[0], m[1] - 0.008, m[2]]], [0.0022, 0.0022], P.stainless, 5); s.tube([at(1, a), at(1.02, a)], [0.004, 0.003], P.steel, 6); }
  s.tube([[0, -0.02, 0], [0, 0.4, 0], [0, TOP + 0.045, 0]], [0.0055, 0.0055, 0.004], P.stainless, 10); s.tube([[0, TOP - 0.28, 0], [0, TOP - 0.22, 0]], [0.012, 0.012], P.black, 10); s.tube([[0, TOP + 0.0, 0], [0, TOP + 0.012, 0]], [0.018, 0.012], P.black, 10);
  // The handle: a hook.
  const hook: V3[] = [[0, 0.1, 0], [0, 0, 0], [0, -0.09, 0]]; for (let i = 1; i <= 9; i++) { const a = i / 9 * 3.3; hook.push([0, -0.09 - Math.sin(a) * 0.036, 0.036 - Math.cos(a) * 0.036]); } s.tube(hook, hook.map(() => 0.011), P.black, 10);
  return s.data;
}
/** A phone: its screen faces +z, up is +y. */
export function phone(): MeshData {
  const s = new Shape(), w = 0.036, h = 0.075, d = 0.004, face = (n: V3, c: V3[], paint: number) => { const i = c.map(p => s.point(p, n, paint)); s.index.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
  face([0, 0, 1], [[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]], P.black); face([0, 0, 1], [[-w + 0.003, -h + 0.004, d + 0.0004], [w - 0.003, -h + 0.004, d + 0.0004], [w - 0.003, h - 0.004, d + 0.0004], [-w + 0.003, h - 0.004, d + 0.0004]], P.lampScreen);
  face([0, 0, -1], [[w, -h, -d], [-w, -h, -d], [-w, h, -d], [w, h, -d]], P.tintGloss); face([1, 0, 0], [[w, -h, d], [w, -h, -d], [w, h, -d], [w, h, d]], P.stainless); face([-1, 0, 0], [[-w, -h, -d], [-w, -h, d], [-w, h, d], [-w, h, -d]], P.stainless); face([0, 1, 0], [[-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d]], P.stainless); face([0, -1, 0], [[-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d]], P.stainless);
  return s.data;
}
