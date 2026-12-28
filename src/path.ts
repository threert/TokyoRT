// The way of a camera through a shot: a smooth line through its keys, the lens, and the time of day on the way.
import * as THREE from "three/webgpu";
import type { Shot } from "../film/shots.ts";

const spline = (p: THREE.Vector3[], t: number, out: THREE.Vector3) => { const s = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(s)), f = s - i, a = p[i - 1] ?? p[i].clone().multiplyScalar(2).sub(p[i + 1]), b = p[i], c = p[i + 1], d = p[i + 2] ?? c.clone().multiplyScalar(2).sub(b); for (const k of ["x", "y", "z"] as const) out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3); return out; };
/** The part of a shot over which it starts or ends slowly. */
const W = 0.36;
export class Path {
  readonly eye = new THREE.Vector3(); readonly look = new THREE.Vector3(); fov = 50; readonly length: number;
  private readonly eyes: THREE.Vector3[] = []; private readonly looks: THREE.Vector3[] = []; private readonly keys: Shot["keys"]; readonly shot: Shot; private readonly height: (x: number, z: number) => number;
  constructor(shot: Shot, height: (x: number, z: number) => number) {
    this.shot = shot; this.height = height; this.length = Math.round(shot.bars * 128); this.keys = shot.keys.length > 1 ? shot.keys : [shot.keys[0], shot.keys[0]];
    for (const [x, z, y, u, w, v] of this.keys) { this.eyes.push(new THREE.Vector3(x, height(x, z) + y, z)); this.looks.push(new THREE.Vector3(u, height(u, w) + v, w)); }
  }
  /** The share of its way at a share of the shot, which may go on when the camera stands: it takes three seconds to stop. */
  private gone(t: number) { const { hold = 0 } = this.shot; if (!hold) return t; const all = this.length / 60, moves = all - hold * 128 / 60, S = Math.min(3, hold * 128 / 30), s = t * all, late = Math.min(S, Math.max(0, s - moves + S / 2)); return Math.min(1, (Math.min(s, moves + S / 2) - late * late / (2 * S)) / moves); }
  /** How far along the line it is after a share of the time: even speed, but for a slow start or end. */
  private run(t: number) { const [slow, soft] = this.shot.ease ?? [false, false], area = 1 - (slow ? W / 2 : 0) - (soft ? W / 2 : 0); let s = 0; if (slow) s += t < W ? t * t / (2 * W) : t - W / 2; else s += t; if (soft && t > 1 - W) { const q = t - (1 - W); s -= q * q / (2 * W); } return s / area; }
  /** Sets `eye`, `look` and `fov` for a share of the shot. */
  at(t: number) {
    const r = this.run(this.gone(t)), s = r * (this.keys.length - 1), i = Math.min(this.keys.length - 2, Math.floor(s)), a = this.keys[i][6] ?? 50, b = this.keys[i + 1][6] ?? 50;
    spline(this.eyes, r, this.eye); spline(this.looks, r, this.look); this.fov = a + (b - a) * (s - i); this.eye.y = Math.max(this.eye.y, this.height(this.eye.x, this.eye.z) + 0.3);
  }
  /** The hour of the day then. */
  hour(t: number) {
    const { hours: l, hour } = this.shot; if (!l) return hour[0] + (hour[1] - hour[0]) * t; let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++;
    // A curve that never turns back.
    const slope = (k: number) => (l[k + 1][1] - l[k - 1][1]) / (l[k + 1][0] - l[k - 1][0]), w = l[i + 1][0] - l[i][0], f = (t - l[i][0]) / w, a = l[i][1], b = l[i + 1][1], most = 3 * (b - a) / w, m0 = i > 0 ? Math.min(slope(i), most) : most / 3, m1 = i + 2 < l.length ? Math.min(slope(i + 1), most) : most / 3, u = 1 - f; return a * (1 + 2 * f) * u * u + b * f * f * (3 - 2 * f) + w * f * u * (m0 * u - m1 * f);
  }
}
