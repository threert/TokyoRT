// The pictures of a walker, and which parts of them are the coat and which the trousers: those take other colours.
import sharp from "sharp";
import { Rig, glb, image } from "./rig.ts";

type C3 = [number, number, number];
const lab = (r: number, g: number, b: number): C3 => { const [x, y, z] = [r, g, b].map(v => (v / 255) ** 2.2), f = (t: number) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 0.138, X = f((0.4124 * x + 0.3576 * y + 0.1805 * z) / 0.9505), Y = f(0.2126 * x + 0.7152 * y + 0.0722 * z), Z = f((0.0193 * x + 0.1192 * y + 0.9505 * z) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
/** Lightness counts for less than colour: a fold is still the same cloth. */
const apart = (a: C3, b: C3) => Math.hypot((a[0] - b[0]) * 0.55, a[1] - b[1], a[2] - b[2]);

/** `a`: colour, and in the fourth channel the trousers; `b`: relief, roughness, and the coat. */
export async function cloth(file: string, S: number): Promise<{ a: Buffer; b: Buffer; mean: [number, number] }> {
  const g = glb(file), m = g.json.materials[0], raw = (t: number) => sharp(image(g, t)).resize(S, S).removeAlpha().raw().toBuffer(), [c, n, o] = await Promise.all([raw(m.pbrMetallicRoughness.baseColorTexture.index), raw(m.normalTexture.index), raw(m.pbrMetallicRoughness.metallicRoughnessTexture.index)]);
  // Where each texel is on the body: chest and arms, legs, head, feet.
  const rig = new Rig(file), part = rig.regions(), long = /coat|trench/.test(file), shin = rig.regions(b => (long ? /(Left|Right)Leg$/ : /Leg$/).test(b) ? 1 : 0), calf = rig.regions(b => /(Left|Right)Leg$/.test(b) ? 1 : 0), low = new Uint8Array(S * S), under = new Uint8Array(S * S), where = new Uint8Array(S * S).fill(255), { uv, index } = rig;
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], p = v.map(i => [(uv[i * 2] % 1 + 1) % 1 * S, (uv[i * 2 + 1] % 1 + 1) % 1 * S]), shins = shin[v[0] * 4 + 1] > 128 ? 1 : 0, calves = calf[v[0] * 4 + 1] > 128 ? 1 : 0, sum = [0, 1, 2, 3].map(k => v.reduce((s, i) => s + part[i * 4 + k], 0)), k = sum.indexOf(Math.max(...sum)), d = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]); if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.floor(Math.min(...p.map(q => q[0])) - 1), x1 = Math.ceil(Math.max(...p.map(q => q[0])) + 1), y0 = Math.floor(Math.min(...p.map(q => q[1])) - 1), y1 = Math.ceil(Math.max(...p.map(q => q[1])) + 1); if (x1 - x0 > S / 2 || y1 - y0 > S / 2) continue;
    for (let y = Math.max(0, y0); y < Math.min(S, y1); y++) for (let x = Math.max(0, x0); x < Math.min(S, x1); x++) { const q = [x + 0.5, y + 0.5], w1 = ((q[0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (q[1] - p[0][1])) / d, w2 = ((p[1][0] - p[0][0]) * (q[1] - p[0][1]) - (q[0] - p[0][0]) * (p[1][1] - p[0][1])) / d; if (w1 > -0.15 && w2 > -0.15 && w1 + w2 < 1.15) { where[y * S + x] = k; low[y * S + x] = shins; under[y * S + x] = calves; } }
  }
  // Pieces of the pattern: triangles that hang together in the picture. One is cut from one cloth.
  const up = Uint32Array.from({ length: uv.length / 2 }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) up[top(index[t + k])] = top(index[t]);
  const piece = new Int32Array(S * S).fill(-1); for (let t = 0; t < index.length; t += 3) { const v = [index[t], index[t + 1], index[t + 2]], p = v.map(i => [(uv[i * 2] % 1 + 1) % 1 * S, (uv[i * 2 + 1] % 1 + 1) % 1 * S]), id = top(v[0]), n = Math.ceil(Math.max(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), Math.hypot(p[2][0] - p[0][0], p[2][1] - p[0][1])) * 1.5) + 1; if (n > S) continue; for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) { const x = Math.floor(p[0][0] + (p[1][0] - p[0][0]) * a / n + (p[2][0] - p[0][0]) * b / n), y = Math.floor(p[0][1] + (p[1][1] - p[0][1]) * a / n + (p[2][1] - p[0][1]) * b / n); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const q = (y + e) * S + x + f; if (q >= 0 && q < S * S && (piece[q] < 0 || (!e && !f))) piece[q] = id; } } }
  const L = new Array<C3>(S * S); for (let i = 0; i < S * S; i++) L[i] = lab(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
  // Four stuffs: coat, trousers, skin, and what is nearly white. Each starts from what is usual there and settles on its own.
  const warm = (l: C3) => l[0] > 45 && l[1] > 8 && l[2] > 4 && l[2] < l[1] * 2.2, middle = (list: C3[]): C3 => [0, 1, 2].map(k => { const v = list.map(l => l[k]).sort((a, b) => a - b); return v[v.length >> 1] ?? 0; }) as C3, pickAt = (k: number, shins = false) => L.filter((l, i) => i % 5 === 0 && where[i] === k && (!shins || low[i]) && !warm(l) && l[0] < 82);
  // A coat hangs down to the knees: trousers are surely what is below those.
  let coat = middle(pickAt(0)), legs = middle(pickAt(1, true)); const skin = middle(L.filter((l, i) => i % 5 === 0 && where[i] === 2 && warm(l))), kind = new Uint8Array(S * S), one = apart(coat, legs) < 5;
  for (let pass = 0; pass < 5; pass++) {
    const lists: C3[][] = [[], []];
    for (let i = 0; i < S * S; i++) {
      // What is on the chest is no trousers, what is on the shins no coat; between them the colour says.
      const w = where[i], l = L[i]; if (w > 1 || l[0] > 84) { kind[i] = 0; continue; } const a = w === 1 && low[i] && !one ? Infinity : apart(l, coat), b = one || w === 0 ? Infinity : apart(l, legs), s = apart(l, skin); kind[i] = Math.min(a, b) > 38 || s < Math.min(a, b) + (warm(l) ? 8 : 0) ? 0 : a <= b ? 1 : 2; if (kind[i] && i % 5 === 0) lists[kind[i] - 1].push(l);
    }
    if (lists[0].length > 50) coat = middle(lists[0]); if (!one && lists[1].length > 50) legs = middle(lists[1]);
  }
  // Each piece goes by what most of it is; where nothing prevails, every texel by itself.
  const votes = new Map<number, [number, number, number]>(), bare = new Map<number, number>(); for (let i = 0; i < S * S; i++) if (piece[i] >= 0) { let v = votes.get(piece[i]); if (!v) votes.set(piece[i], v = [0, 0, 0]); v[kind[i]]++; if (warm(L[i]) && apart(L[i], skin) < 22) bare.set(piece[i], (bare.get(piece[i]) ?? 0) + 1); }
  for (let i = 0; i < S * S; i++) { const v = votes.get(piece[i]); if (!v) continue; /* A leg with its stocking or its boot, a hand with its cuff. */ if ((bare.get(piece[i]) ?? 0) > (v[0] + v[1] + v[2]) * 0.3) { kind[i] = 0; continue; } const n = v[0] + v[1] + v[2], cloth = v[1] + v[2], k = v[1] >= v[2] ? 1 : 2; /* A jacket's hem goes with the thighs and is cut from the jacket's cloth for all that. */ const sure = v[k] > cloth * 0.8 ? k : low[i] && !one ? 2 : where[i] === 0 ? 1 : k; if (v[k] > cloth * 0.6 && kind[i]) kind[i] = sure; if (v[k] > n * 0.75 && !warm(L[i]) && L[i][0] < 88) kind[i] = sure; else if (v[0] > n * 0.72) kind[i] = 0; }
  // Below a skirt there are legs: what covers them there is a boot.
  { let leg = 0, skins = 0; for (let i = 0; i < S * S; i++) if (where[i] === 1) { leg++; if (warm(L[i]) && apart(L[i], skin) < 22) skins++; } if (skins > leg * 0.12) { const calves = new Map<number, number>(); for (let i = 0; i < S * S; i++) if (piece[i] >= 0 && under[i]) calves.set(piece[i], (calves.get(piece[i]) ?? 0) + 1); for (let i = 0; i < S * S; i++) { const v = votes.get(piece[i]); if (v && (calves.get(piece[i]) ?? 0) > (v[0] + v[1] + v[2]) * 0.45) kind[i] = 0; } } }
  // Armour is no cloth: it stays as it was painted.
  if (/marine|armou?r/.test(file)) kind.fill(0);
  const mean: [number, number] = [0.05, 0.05], a = Buffer.alloc(S * S * 4), b = Buffer.alloc(S * S * 4);
  const soft = await Promise.all([1, 2].map(async k => { const mask = Buffer.alloc(S * S); let sum = 0, count = 0; for (let i = 0; i < S * S; i++) if (kind[i] === k) { mask[i] = 255; sum += 0.3 * (c[i * 3] / 255) ** 2.2 + 0.59 * (c[i * 3 + 1] / 255) ** 2.2 + 0.11 * (c[i * 3 + 2] / 255) ** 2.2; count++; } if (count) mean[k - 1] = sum / count; return sharp(mask, { raw: { width: S, height: S, channels: 1 } }).median(9).blur(0.8).toColourspace("b-w").raw().toBuffer(); }));
  for (let i = 0; i < S * S; i++) { a[i * 4] = c[i * 3]; a[i * 4 + 1] = c[i * 3 + 1]; a[i * 4 + 2] = c[i * 3 + 2]; a[i * 4 + 3] = soft[1][i]; b[i * 4] = n[i * 3]; b[i * 4 + 1] = n[i * 3 + 1]; b[i * 4 + 2] = o[i * 3 + 1]; b[i * 4 + 3] = soft[0][i]; }
  return { a, b, mean };
}
