// Writing as geometry: outlines of open fonts (SIL Open Font Licence), flattened and raised from the board they stand on.
import { readFileSync } from "node:fs";
import earcut from "earcut";
// @ts-expect-error: the package has no types
import opentype from "opentype.js";
import type { Builder, Look, V3 } from "./build.ts";

type Glyph = { advance: number; /** Outlines, solid on the left. */ rings: [number, number][][]; /** An outline and its holes. */ shapes: [number, number][][][]; flat: number[]; tris: number[]; box: [number, number, number, number] };
export const FONTS = ["DelaGothicOne-Regular", "MPLUS1p-Black", "ZenKakuGothicNew-Black", "MPLUS1p-Bold", "RocknRollOne-Regular", "ShipporiMincho-ExtraBold", "KaiseiTokumin-ExtraBold", "ReggaeOne-Regular", "PottaOne-Regular", "YuseiMagic-Regular"] as const;
const fonts: any[] = [], glyphs = new Map<string, Glyph | undefined>();
const font = (i: number) => fonts[i] ??= (() => { const b = readFileSync(new URL(`../../fonts/${FONTS[i]}.ttf`, import.meta.url)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); })();

function glyph(f: number, ch: string): Glyph | undefined {
  const key = `${f}${ch}`;
  if (glyphs.has(key)) return glyphs.get(key);
  let F = font(f), g = F.charToGlyph(ch);
  if (!g.index && f !== 1) { F = font(1); g = F.charToGlyph(ch); }
  if (!g.index) { glyphs.set(key, undefined); return undefined; }
  const path = g.getPath(0, 0, 1), rings: [number, number][][] = []; let ring: [number, number][] = [], x = 0, y = 0;
  const to = (a: number, b: number) => { const l = ring[ring.length - 1]; if (!l || Math.hypot(l[0] - a, l[1] - b) > 0.002) ring.push([a, b]); x = a; y = b; };
  for (const c of path.commands as any[]) {
    const Y = -c.y;
    if (c.type === "M") { ring = []; to(c.x, Y); }
    else if (c.type === "L") to(c.x, Y);
    else if (c.type === "Q") { const [a, b] = [x, y], n = Math.max(2, Math.min(5, Math.ceil(Math.hypot(c.x - a, Y - b) * 16))); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; to(u * u * a + 2 * u * t * c.x1 + t * t * c.x, u * u * b - 2 * u * t * c.y1 + t * t * Y); } }
    else if (c.type === "C") { const [a, b] = [x, y], n = Math.max(2, Math.min(6, Math.ceil(Math.hypot(c.x - a, Y - b) * 16))); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; to(u ** 3 * a + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * b - 3 * u * u * t * c.y1 - 3 * u * t * t * c.y2 + t ** 3 * Y); } }
    else if (c.type === "Z" && ring.length > 2) { const [a, b] = [ring[0], ring[ring.length - 1]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.002) ring.pop(); if (ring.length > 2) rings.push(ring); ring = []; }
  }
  const area = (r: [number, number][]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, inside = (p: [number, number], r: [number, number][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  // Outlines by how many others they lie in; TrueType's solids run the other way from its holes. Overlapping strokes stay as they are.
  const dir = Math.sign(rings.reduce((s, r) => s + area(r), 0)) || 1, solids = rings.filter(r => Math.sign(area(r)) === dir), holes = rings.filter(r => Math.sign(area(r)) !== dir), flat: number[] = [], tris: number[] = [], all: [number, number][][] = [], shapes: [number, number][][][] = [];
  for (const s of solids) {
    const mine = holes.filter(h => inside(h[0], s) && !solids.some(o => o !== s && Math.abs(area(o)) < Math.abs(area(s)) && inside(h[0], o))), f2: number[] = [], at: number[] = [], base = flat.length / 2;
    const out = area(s) < 0 ? [...s].reverse() : s; all.push(out);
    for (const p of out) f2.push(...p); for (const h of mine) { const o = area(h) > 0 ? [...h].reverse() : h; all.push(o); at.push(f2.length / 2); for (const p of o) f2.push(...p); }
    shapes.push([out, ...mine]); const t = earcut(f2, at); for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], up = (f2[b * 2] - f2[a * 2]) * (f2[c * 2 + 1] - f2[a * 2 + 1]) - (f2[b * 2 + 1] - f2[a * 2 + 1]) * (f2[c * 2] - f2[a * 2]); tris.push(base + a, base + (up > 0 ? b : c), base + (up > 0 ? c : b)); }
    flat.push(...f2);
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let i = 0; i < flat.length; i += 2) { x0 = Math.min(x0, flat[i]); x1 = Math.max(x1, flat[i]); y0 = Math.min(y0, flat[i + 1]); y1 = Math.max(y1, flat[i + 1]); }
  const o: Glyph = { advance: (g.advanceWidth ?? F.unitsPerEm) / F.unitsPerEm, rings: all, shapes, flat, tris, box: [x0, y0, x1, y1] };
  glyphs.set(key, flat.length ? o : { ...o, box: [0, 0, 0, 0] });
  return glyphs.get(key);
}
/** The outlines of a letter, one high, and how far it is to the next. */
export const outlines = (font: number, ch: string): { advance: number; rings: [number, number][][]; shapes: [number, number][][][] } | undefined => glyph(font, ch);
/** The same writing as an SVG path in pixels, y down, in the box of w by h round (x, y); from x on if aligned left. */
export function pathOf(text: string, x: number, y: number, w: number, h: number, f: number, { v = false, align = "middle" }: { v?: boolean; align?: "left" | "middle" } = {}): string {
  const chars = [...text], list = chars.map(c => glyph(f, v ? UPRIGHT[c] ?? c : c)), draw = (g: Glyph | undefined, ox: number, oy: number, sx: number, sy: number) => g ? g.rings.map(r => `M${r.map(p => `${(ox + p[0] * sx).toFixed(1)} ${(oy - p[1] * sy).toFixed(1)}`).join("L")}Z`).join("") : "";
  if (v) { const size = Math.min(w, h / chars.length * 1.04), pitch = Math.min(size * 1.08, h / chars.length), top = y - pitch * chars.length / 2; return list.map((g, i) => g ? draw(g, x - size * (g.box[0] + g.box[2]) / 2, top + pitch * (i + 0.5) + size * (g.box[1] + g.box[3]) / 2, size, size) : "").join(""); }
  const natural = list.reduce((t, g) => t + (g?.advance ?? 0.4), 0), size = Math.min(h / 0.9, w / natural / 0.72), k = Math.min(1, w / (natural * size)); let at = align === "left" ? x : x - natural * size * k / 2, o = "";
  for (const g of list) { o += draw(g, at, y + size * 0.37, size * k, size); at += (g?.advance ?? 0.4) * size * k; }
  return o;
}
const wide = (ch: string) => ch.charCodeAt(0) > 0x2e7f;
const UPRIGHT: Record<string, string> = { "ー": "｜", "-": "｜", "～": "≀", "（": "︵", "）": "︶", "(": "︵", ")": "︶", "「": "﹁", "」": "﹂", "&": "＆" };

/** A plane to write on: a point, the direction to the right, the normal; up is up, or along the ground if `up` is given. */
export type Plane = { o: V3; tx: number; tz: number; nx: number; nz: number; up?: [number, number]; follow?: (x: number, z: number) => number };
export type Style = { font: number; look: Look; /** Metres that the letters stand out. */ raise?: number; /** How the sides of its letters look, if not like their faces in shade. */ side?: Look; vertical?: boolean; align?: "left" | "middle"; /** Letters stretched to the height of the box. */ fit?: boolean; /** Takes the letters as polygons on the ground, x and z, and nothing is built. */ into?: [number, number][][][] };

/** Writes `text` into the box of w by h metres round (u, v), squeezed if it is long. Returns its width and height. */
export function write(b: Builder | undefined, p: Plane, text: string, u: number, v: number, w: number, h: number, s: Style): [number, number] {
  const chars = [...text.replace(/[…\s]+$/, "")].filter(c => c !== "\u3000" || !s.vertical);
  if (!chars.length) return [0, 0];
  if (s.vertical && chars.filter(wide).length >= chars.length / 2) {
    const size = Math.min(w, h / chars.length * 1.04), pitch = Math.min(size * 1.08, h / chars.length), top = v + pitch * chars.length / 2;
    chars.forEach((c, i) => { const g = glyph(s.font, UPRIGHT[c] ?? c); if (g) stamp(b, p, g, u - size * (g.box[0] + g.box[2]) / 2, top - pitch * (i + 0.5) - size * (g.box[1] + g.box[3]) / 2, size, size, s); });
    return [size, pitch * chars.length];
  }
  const list = chars.map(c => glyph(s.font, c)), natural = list.reduce((t, g) => t + (g?.advance ?? 0.4), 0), turned = !!s.vertical, [W, H] = turned ? [h, w] : [w, h], size = Math.min(H / 0.9, W / natural / 0.84), squeeze = s.fit ? W / (natural * size) : Math.min(1, W / (natural * size)), tall = s.fit ? H / 0.78 : size;
  let x = -natural * size * squeeze / 2;
  if (s.align === "left") x = -w / 2;
  for (const g of list) {
    if (g?.tris.length) stamp(b, p, g, turned ? u - size * 0.36 : u + x, turned ? v - x : v - tall * 0.37, size * squeeze, tall, s, turned);
    x += (g?.advance ?? 0.4) * size * squeeze;
  }
  return [natural * size * squeeze, size];
}
function stamp(to: Builder | undefined, p: Plane, g: Glyph, u: number, v: number, sx: number, sy: number, s: Style, turned = false) {
  const r = s.raise ?? 0.012, at = (x: number, y: number, w: number): V3 => { const [a, c] = turned ? [u + y * sy, v - x * sx] : [u + x * sx, v + y * sy]; if (p.up) { const X = p.o[0] + p.tx * a + p.up[0] * c, Z = p.o[2] + p.tz * a + p.up[1] * c; return [X, (p.follow?.(X, Z) ?? p.o[1]) + w, Z]; } return [p.o[0] + p.tx * a + p.nx * w, p.o[1] + c, p.o[2] + p.tz * a + p.nz * w]; };
  if (s.into) { for (const shape of g.shapes) s.into.push(shape.map(ring => ring.map(([x, y]): [number, number] => { const q = at(x, y, 0); return [q[0], q[2]]; }))); return; }
  const b = to!, base = b.pos.length / 3;
  for (let i = 0; i < g.flat.length; i += 2) b.vertex(...at(g.flat[i], g.flat[i + 1], r), p.nx, p.up ? 1 : 0, p.nz, s.look);
  for (const t of g.tris) b.idx.push(base + t);
  if (r < 0.004) return;
  const side: Look = s.side ?? { ...s.look, tint: s.look.tint.map(c => c * 0.55) as Look["tint"] };
  for (const ring of g.rings) for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length]; b.quad(at(a[0], a[1], 0), at(c[0], c[1], 0), at(c[0], c[1], r), at(a[0], a[1], r), side); }
}
