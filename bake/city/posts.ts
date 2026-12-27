// What posts gather in years of standing by a street: the number that its owner gave it, straps of steel, a pipe with cables, the address
// of the block, an advertisement for a dentist round the corner, and stickers that nobody has allowed, half of them torn off again.
import type { Builder, Look, V3 } from "./build.ts";
import { look } from "./build.ts";
import { Dice, type City } from "./data.ts";
import { station } from "./lively.ts";
import { cellOf, pictured, type Sheet } from "../kit/interior.ts";
import { SHEETS, layer } from "../layers.ts";
import { write, type Plane } from "./text.ts";

const paint = (hex: number, r = 0.5): Look => look(hex, layer.paint, r), STRAP = look(0xb7babb, layer.metal, 0.35, 0.8), PIPE = look(0x8f9294, layer.paint, 0.55), TAPE = [0xe9e6dc, 0xd8d3c2, 0x2a2b2d, 0xcfa73a];
/** What colour the posts of a street are: most have been dipped in zinc, others were painted when the pavement was laid. */
export const coat = (x: number, z: number) => new Dice(Math.floor(x / 170), Math.floor(z / 170), 279).weigh([[4, 0x9b9f9f], [1.6, 0xbdbdb6], [2.2, 0x41372f], [1.6, 0x34373a], [1, 0x4b5f55], [1.4, 0x9c9484]] as const);
/** Around a post that is `r(h)` thick at a height: a strip from angle to angle, and from height to height. */
export function dress(b: Builder, city: City, x: number, y: number, z: number, r: (h: number) => number, /** The way it looks at the road. */ face: number, kind: "power" | "steel", d: Dice) {
  const at = (a: number, h: number, out: number): V3 => { const q = r(h) + out; return [x + Math.sin(a) * q, y + h, z + Math.cos(a) * q]; };
  const wrap = (a0: number, a1: number, h0: number, h1: number, m: Look, out = 0.0015, uv?: [number, number, number, number], lean = 0) => { const n = Math.max(1, Math.ceil((a1 - a0) / 0.42)); for (let i = 0; i < n; i++) { const s = i / n, t = (i + 1) / n, a = a0 + (a1 - a0) * s, c = a0 + (a1 - a0) * t, e = (k: number) => (k - 0.5) * lean; b.quad(at(a, h0 + e(s), out / Math.cos(0.21)), at(c, h0 + e(t), out / Math.cos(0.21)), at(c, h1 + e(t), out / Math.cos(0.21)), at(a, h1 + e(s), out / Math.cos(0.21)), m, m.cavity, uv && [uv[0] + (uv[2] - uv[0]) * s, uv[1], uv[0] + (uv[2] - uv[0]) * t, uv[3]]); } };
  const plate = (a: number, h: number, w: number, tall: number, m: Look, out = 0.012): Plane => { const c = Math.cos(a), s = Math.sin(a), R = r(h) + out, q = (u: number, v: number): V3 => [x + s * R + c * u, y + v, z + c * R - s * u]; b.slab([x + s * r(h), y, z + c * r(h)], c, -s, -w / 2, w / 2, h - tall / 2, h + tall / 2, 0.002, out, m, { bevel: 0.0015 }); void q; return { o: [x + s * (R + 0.0008), y, z + c * (R + 0.0008)], tx: c, tz: -s, nx: s, nz: c }; };
  const strap = (h: number) => { wrap(0, Math.PI * 2, h - 0.008, h + 0.008, STRAP, 0.0068); const a = face + 2.4; b.slab([...at(a, h, 0)] as V3, Math.cos(a), -Math.sin(a), -0.016, 0.016, -0.013, 0.013, 0, 0.015, STRAP, { bevel: 0.002 }); };
  const say = (p: Plane, t: string, v: number, w: number, h: number, m: Look, font = 3, vertical = false) => write(b, p, t, 0, v, w, h, { font, look: m, vertical, raise: 0.0008 });
  const near = station(city, x, z).name, side = d.chance(0.5) ? 1 : -1;
  if (kind === "power") {
    // Round its foot a sheet that no paper sticks to, or the stripes that a driver sees; or nothing.
    const foot = d.weigh([[3, "sheet"], [2.2, "stripes"], [2.4, ""]] as const), h0 = 0.42 + d.range(0, 0.1), h1 = h0 + d.range(1.15, 1.35);
    if (foot) { const dark = paint(foot === "stripes" ? 0x1b1b1a : d.pick([0x5f6664, 0x7b7d78, 0x4a4d4c, 0xa8a496]), 0.8), n = 16, clip = (h: number) => Math.min(h1, Math.max(h0, h)); if (foot === "sheet") wrap(0, Math.PI * 2, h0, h1, dark, 0.005);
      else { wrap(0, Math.PI * 2, h0, h1, paint(d.pick([0xe0b51f, 0xcda11c, 0xd9b43a]), 0.6), 0.005); const W = 0.13, turnUp = 2 * Math.PI * r(1) / W | 0, rise = turnUp * W; for (let k = -Math.ceil(rise / W); k * W + h0 < h1; k += 2) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = (i + 1) / n * Math.PI * 2, y0 = h0 + k * W + rise * i / n, y1 = h0 + k * W + rise * (i + 1) / n, q = [clip(y0), clip(y1), clip(y1 + W), clip(y0 + W)]; if (q[2] - q[1] < 0.002 && q[3] - q[0] < 0.002) continue; b.quad(at(a, q[0], 0.0058 / Math.cos(0.2)), at(c, q[1], 0.0058 / Math.cos(0.2)), at(c, q[2], 0.0058 / Math.cos(0.2)), at(a, q[3], 0.0058 / Math.cos(0.2)), dark); } }
      strap(h0 + 0.03); strap(h1 - 0.03); if (foot === "sheet") { const a = face + 2.4; wrap(a - 0.02, a + 0.02, h0, h1, paint(0x2f3130, 0.8), 0.0062); } }
    // An advertisement round it, over the head of who walks by, and the address under it.
    if (d.chance(0.62)) { const [g, i, k] = d.pick([[0xf2f0e6, 0x1b4f97, 0xc42a24], [0xf0c419, 0x1a1a1a, 0xb3221c], [0xf4f3ee, 0x1f7a45, 0x1f7a45], [0x1c5a9e, 0xffffff, 0xf0c419], [0xf4f1ea, 0x9c1e18, 0x222222]] as const), [what, more] = d.pick([["歯科", "この先 100m"], ["内科 小児科", "次の角 右"], ["質屋", "駅前すぐ"], ["整骨院", "2つ先 左折"], ["眼科", "徒歩1分"], ["学習塾", "生徒募集中"], ["そば処", "この裏"], ["動物病院", "50m先"]] as const), h = 2.72;
      for (const e of [0, Math.PI]) { const a = face + Math.PI / 2 + e; wrap(a - 1.45, a + 1.45, h - 0.78, h + 0.78, paint(g, 0.42), 0.006); const R = r(h) + 0.0074, p: Plane = { o: [x + Math.sin(a) * R, y, z + Math.cos(a) * R], tx: Math.cos(a), tz: -Math.sin(a), nx: Math.sin(a), nz: Math.cos(a) }; say(p, d.pick(["田中", "佐藤", "みどり", "さくら", "中央", "東口", near.slice(0, 2)]) + what.split(" ")[0], h + 0.16, 0.13, 1.0, paint(i, 0.45), 1, true); say(p, more, h - 0.55, 0.15, 0.036, paint(k, 0.45), 2); say(p, `03-1${d.int(900) + 100}`, h - 0.65, 0.15, 0.036, paint(i, 0.45), 2); } strap(h - 0.8); strap(h + 0.8);
    }
    { const p = plate(face + Math.PI / 2 * side + 0.35, 1.32, 0.1, 0.52, paint(d.chance(0.6) ? 0x1d4f8c : 0x1f6b43, 0.35)); say(p, `${near}${d.pick(["一丁目", "二丁目", "三丁目"])}`, 1.38, 0.062, 0.36, paint(0xf4f4f0, 0.4), 1, true); say(p, `${1 + d.int(30)}`, 1.12, 0.07, 0.055, paint(0xf4f4f0, 0.4), 1); }
    { const p = plate(face + Math.PI + 0.3 * side, 1.95, 0.075, 0.14, look(0xc9ccce, layer.metal, 0.4, 0.6), 0.004); say(p, `${near.slice(0, 2)} ${d.int(90) + 10}`, 1.98, 0.064, 0.02, paint(0x222222)); say(p, `${d.int(900) + 100}`, 1.94, 0.05, 0.03, paint(0x222222), 1); }
    for (const h of [3.55, 4.4, 5.6]) if (d.chance(0.7)) strap(h + d.range(-0.1, 0.1));
  } else {
    // A yellow number, a pipe up to a box, the door of the cables is part of the post.
    { const h = d.range(1.5, 1.75); wrap(face + 1.2 * side - 0.55, face + 1.2 * side + 0.55, h - 0.045, h + 0.045, paint(0xe9c22e, 0.45), 0.0035); const R = r(h) + 0.0045, p: Plane = { o: [x + Math.sin(face + 1.2 * side) * R, y, z + Math.cos(face + 1.2 * side) * R], tx: Math.cos(face + 1.2 * side), tz: -Math.sin(face + 1.2 * side), nx: Math.sin(face + 1.2 * side), nz: Math.cos(face + 1.2 * side) }; say(p, `${d.int(9000) + 1000}`, h, 0.044, 0.02, paint(0x1c1c1c), 1); }
    if (d.chance(0.45)) { const a = face + Math.PI + 0.5 * side, top = d.range(2.5, 3.4), R = r(1) + 0.02, c: [number, number] = [x + Math.sin(a) * R, z + Math.cos(a) * R]; for (let k = 0; k < 6; k++) { const t0 = k / 6 * Math.PI * 2, t1 = (k + 1) / 6 * Math.PI * 2, q = (t: number, h: number): V3 => [c[0] + Math.sin(t) * 0.014, y + h, c[1] + Math.cos(t) * 0.014]; b.quad(q(t0, 0), q(t1, 0), q(t1, top), q(t0, top), PIPE); } b.slab([c[0], y, c[1]], Math.cos(a), -Math.sin(a), -0.09, 0.09, top - 0.02, top + 0.24, -0.02, 0.075, d.chance(0.5) ? PIPE : paint(0xd9d6cb, 0.5), { bevel: 0.006 }); for (const h of [0.5, 1.4, 2.3]) strap(h); strap(top + 0.12); }
    if (d.chance(0.3)) strap(d.range(2.6, 3));
    if (d.chance(0.35)) { const h = d.range(1.95, 2.3), p = plate(face + Math.PI / 2 * side, h, 0.16, 0.3, paint(0xf2f1ea, 0.45), 0.006); say(p, d.pick(["放置自転車", "路上喫煙", "違法駐車", "ポイ捨て"]), h + 0.06, 0.13, 0.034, paint(0xc4261d), 1); say(p, d.pick(["禁止", "禁止区域", "撤去します"]), h + 0.005, 0.12, 0.04, paint(0xc4261d), 1); say(p, `${near}駅周辺`, h - 0.09, 0.12, 0.02, paint(0x1d3557)); strap(h + 0.1); strap(h - 0.1); }
  }
  // Stickers at the height of a hand, and what is left of others.
  const n = d.chance(0.25) ? 0 : 1 + d.int(kind === "power" ? 4 : 6);
  for (let i = 0; i < n; i++) {
    const a = d.range(0, Math.PI * 2), h = d.range(0.75, 1.85), w = d.range(0.035, 0.085), t = w * d.range(0.7, 1.5), R = r(h), half = w / R / 2, out = (kind === "steel" ? 0.0035 : h > 0.4 ? 0.0066 : 0.005) + i * 0.0003; if (kind === "power" && h > 1.5) continue;
    if (d.chance(0.4)) { const m = paint(d.pick(TAPE), 0.85); wrap(a - half, a + half * d.range(0, 1), h, h + t, m, out, undefined, d.range(-0.01, 0.01)); if (d.chance(0.6)) wrap(a - half * 0.6, a + half, h - t * 0.4, h + t * 0.3, m, out + 0.0002, undefined, d.range(-0.02, 0.02)); }
    else { const s: Sheet = d.weigh([[3, "covers"], [2, "packs"], [1.5, "packs2"], [1.5, "notices"], [1, "bottles"]] as const); wrap(a - half, a + half, h, h + t, pictured(SHEETS[s], 0, 0.55), out, cellOf(s, d), d.range(-0.012, 0.012)); }
  }
}
/** A sheet of paper on a flat side: its middle, `tilt` in radians. */
export function paper(b: Builder, p: Plane, u: number, v: number, w: number, h: number, sheet: Sheet, d: Dice, tilt = 0, out = 0.002, n = 1) {
  const c = Math.cos(tilt), s = Math.sin(tilt), m = pictured(SHEETS[sheet], 0, 0.6), P = (i: number, j: number): V3 => { const a = u + i * c - j * s, q = v + i * s + j * c; return [p.o[0] + p.tx * a + p.nx * out, p.o[1] + q, p.o[2] + p.tz * a + p.nz * out]; };
  b.quad(P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), m, m.cavity, cellOf(sheet, d, n));
}
/** What gathers on a flat side that nobody looks after, between u0 and u1, v0 and v1: stickers, tape, what is left of a notice. */
export function pasted(b: Builder, p: Plane, u0: number, u1: number, v0: number, v1: number, n: number, d: Dice) {
  for (let i = 0; i < n; i++) { const w = d.range(0.035, 0.1), h = w * d.range(0.6, 1.45), u = d.range(u0 + w / 2, u1 - w / 2), v = d.range(v0, v1), out = 0.0015 + i * 0.0003; if (d.chance(0.35)) { const m = paint(d.pick(TAPE), 0.85), P = (a: number, c: number): V3 => [p.o[0] + p.tx * a + p.nx * out, p.o[1] + c, p.o[2] + p.tz * a + p.nz * out], t = d.range(-0.006, 0.006); b.quad(P(u - w / 2, v - h / 2 + t), P(u + w / 2, v - h / 2 - t), P(u + w / 2 * d.range(0.4, 1), v + h / 2), P(u - w / 2, v + h / 2 * d.range(0.3, 1)), m); } else paper(b, p, u, v, w, h, d.weigh([[3, "covers"], [2, "packs"], [1.5, "packs2"], [1.5, "notices"], [1, "bottles"]] as const), d, d.range(-0.12, 0.12), out); }
}
