// Where things stand on the ground. Nobody sweeps the corner between a wall and the pavement, rain splashes from the ground up the
// foot of a wall, and what is washed off a post stays in a ring round it. This comes last, when all that stands in a cell is known,
// and knows none of it by name: whatever touches the ground and rises from it leaves its mark.
import type { MeshData } from "@threert/three/virtual";
import { layer, MARKING } from "../layers.ts";
import { CELL } from "./data.ts";
import type { City } from "./data.ts";
import { placedMesh, type Builder } from "./build.ts";
import { thresholds } from "./thresholds.ts";
import { windowLight, lightTreads } from "./window-light.ts";
import { uneven } from "./craft.ts";

/** What moves on, or has no foot, or lies in the ground: it leaves less, or nothing. (Leaves from afar are a few large ones, that reach the ground where the plant does not.) */
const NONE = /^(in\.|glass\.|road\.(dots|bars|grate|manhole|valve)|leaf\.|foot\.gravel|win\.|door\.|vent\.|sign\.|car\.)/, LOOSE = /^(prop\.(bicycle|scooter|bags|cartons|cone|aboard|standsign|crates)|open\.)/;
const LAID = new Set([layer.asphalt, layer.asphaltWorn, layer.paverBlock, layer.paverSlab, layer.stonePave, layer.concrete, layer.concreteWorn, layer.granite, layer.paint, layer.soil, MARKING] as number[]);
/** Metres to a square of the map of marks; how far a mark reaches; how high rain splashes. */
const S = 0.08, REACH = 0.46, SPLASH = 0.6;

export function soil(b: Builder, city: City, far: Map<string, MeshData>) {
  const glazing=b.walkLighting?windowLight(b):undefined;
  if(glazing)lightTreads(b,glazing);
  const { pos, nor, surf, paint, uv, idx, ox, oz } = b, M = 1, N = Math.ceil((CELL + 2 * M) / S), map = new Float32Array(N * N), G = (x: number, z: number) => city.ground(x + ox, z + oz);
  // Stamps of what touches the ground, each as far as its place lets it: water runs one way and brooms come another.
  const R = Math.ceil(REACH / S), stamp = (x: number, z: number, by: number, reach: number) => {
    const i = Math.floor((x + M) / S), j = Math.floor((z + M) / S); if (i < 0 || j < 0 || i >= N || j >= N) return; const wide = reach * Math.min(1, Math.max(0.3, uneven((x + ox) * 0.9, 1.7, (z + oz) * 0.9, 0.9) * 0.68));
    for (let q = Math.max(0, j - R); q <= Math.min(N - 1, j + R); q++) for (let p = Math.max(0, i - R); p <= Math.min(N - 1, i + R); p++) { const d = Math.hypot((p + 0.5) * S - M - x, (q + 0.5) * S - M - z), t = 1 - Math.max(0, d - 0.03) / wide; if (t > 0) { const v = by * t * t * (0.35 + 0.65 * t); if (v > map[q * N + p]) map[q * N + p] = v; } }
  };
  /** Runs along the lower edges of what rises more than a hand from the ground. */
  const feet = (P: ArrayLike<number>, I: ArrayLike<number>, by: number, reach: number, skip?: (t: number) => boolean) => {
    const seen = new Set<number>(); for (let t = 0; t < I.length; t += 3) {
      if (skip?.(t)) continue; let low = 0, high = -9; const h = [0, 1, 2].map(k => { const v = I[t + k] * 3, y = P[v + 1] - G(P[v], P[v + 2]); if (y < 0.24) low++; high = Math.max(high, y); return y; }); if (!low || high < 0.3) continue;
      for (let k = 0; k < 3; k++) { let a = I[t + k] * 3, c = I[t + (k + 1) % 3] * 3; if (h[k] >= 0.24 || h[(k + 1) % 3] >= 0.24) continue; const l = Math.hypot(P[c] - P[a], P[c + 2] - P[a + 2]), n = Math.max(1, Math.ceil(l / (S * 1.5))); for (let s = 0; s <= n; s++) { const x = P[a] + (P[c] - P[a]) * s / n, z = P[a + 2] + (P[c + 2] - P[a + 2]) * s / n, key = Math.floor((x + M) / S) * 65536 + Math.floor((z + M) / S); if (seen.has(key)) continue; seen.add(key); stamp(x, z, by, reach); } }
    }
  };
  const rooms = b.rooms.map(([a, c]) => [a, c]), roomy = (t: number) => rooms.some(([a, c]) => t >= a && t < c);
  // Of the city's own triangles, those that stand; ground that is steep is no wall.
  feet(pos, idx, 1, REACH, t => { const v = idx[t], n = nor[v * 3 + 1]; return Math.abs(n) > 0.5 || roomy(t); });
  for (const p of b.placed) { if (NONE.test(p.piece) || p.y - G(p.x, p.z) > 0.6) continue; const m = placedMesh(far.get(p.piece)!, p); /* A post has a ring as wide as itself, a trough one like a wall. */ let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity; for (let v = 0; v < m.position.length; v += 3) if (m.position[v + 1] < p.y + 0.1) { lx = Math.min(lx, m.position[v]); hx = Math.max(hx, m.position[v]); lz = Math.min(lz, m.position[v + 2]); hz = Math.max(hz, m.position[v + 2]); } const wide = Math.min(hx - lx, hz - lz); feet(m.position, m.index, LOOSE.test(p.piece) ? 0.4 : 1, Math.min(REACH, Math.max(0.2, wide * 1.1))); }
  const at = (x: number, z: number) => { const u = (x + M) / S - 0.5, v = (z + M) / S - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i + 1 >= N || j + 1 >= N) return 0; const f = u - i, g = v - j, k = j * N + i; return (map[k] * (1 - f) + map[k + 1] * f) * (1 - g) + (map[k + N] * (1 - f) + map[k + N + 1] * f) * g; };
  /** The most of it within so many metres. */ const about = (x: number, z: number, r: number) => { let m = at(x, z); for (let k = 0; k < 8; k++) m = Math.max(m, at(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r), at(x + Math.cos(k * 0.785) * r * 0.5, z + Math.sin(k * 0.785) * r * 0.5)); return m; };

  // The ground lies and has a pavement's or a road's paint; a wall stands, and is stone or plaster or tiles. 1, 2, or nothing.
  const count = pos.length / 3, high = new Float32Array(count), sort = new Uint8Array(count); for (let v = 0; v < count; v++) { const y = high[v] = pos[v * 3 + 1] - G(pos[v * 3], pos[v * 3 + 2]), l = surf[v * 4 + 3], up = nor[v * 3 + 1]; sort[v] = up > 0.93 && y > -0.06 && y < 0.22 && LAID.has(l) ? 1 : Math.abs(up) < 0.5 && l < 40 && l !== layer.metal && l !== layer.leaf ? 2 : 0; }
  const H = Array.from(high), kind = Array.from(sort), mids = new Map<number, number>(), BIG = 2 ** 26;
  // Two sheets that meet have corners of their own there: by its place each has one number for both.
  const places = new Map<string, number>(), same: number[] = new Array(count).fill(-1), one = (v: number) => { if (same[v] >= 0) return same[v]; const key = `${kind[v]},${Math.round(pos[v * 3] * 1000)},${Math.round(pos[v * 3 + 1] * 1000)},${Math.round(pos[v * 3 + 2] * 1000)}`, had = places.get(key); if (had !== undefined) return same[v] = had; places.set(key, v); return same[v] = v; };
  const edge = (a: number, c: number) => { const p = one(a), q = one(c); return p < q ? p * BIG + q : q * BIG + p; };
  /** The middle of an edge for a triangle with these corners: its place is the same from both sides, its paint is the triangle's own. */
  const made = new Map<number, number>(), between = (a: number, c: number): number => {
    const own = a < c ? a * BIG + c : c * BIG + a, had = made.get(own); if (had !== undefined) return had; const v = pos.length / 3, half = (l: number[], n: number, whole = false) => { for (let k = 0; k < n; k++) { const m = (l[a * n + k] + l[c * n + k]) / 2; l.push(whole ? Math.round(m) : m); } };
    half(pos, 3); half(nor, 3); half(uv, 2); half(paint, 4, true); for (let k = 0; k < 3; k++) surf.push(Math.round((surf[a * 4 + k] + surf[c * 4 + k]) / 2)); surf.push(surf[a * 4 + 3]); H.push(pos[v * 3 + 1] - G(pos[v * 3], pos[v * 3 + 2])); kind.push(kind[a]); same.push(-1); made.set(own, v); mids.set(edge(a, c), v); return v;
  };
  // An edge is too long where the marks along it are narrower than it is. On a wall only its height counts.
  const span = (a: number, c: number) => { const e = kind[a] === 2 ? 0.12 : 1; return Math.hypot((pos[a * 3] - pos[c * 3]) * e, kind[a] === 2 ? pos[a * 3 + 1] - pos[c * 3 + 1] : 0, (pos[a * 3 + 2] - pos[c * 3 + 2]) * e); };
  const long = (a: number, c: number): boolean => {
    const A = a * 3, C = c * 3; if (kind[a] === 2) { const low = Math.min(H[a], H[c]), tall = Math.abs(pos[A + 1] - pos[C + 1]); return low < SPLASH && low + tall > -0.05 && tall > 0.2 + 0.8 * Math.max(0, low, -0.05 - low); }
    const l = Math.hypot(pos[C] - pos[A], pos[C + 2] - pos[A + 2]); if (l < 0.24) return false; const n = Math.min(12, Math.ceil(l / 0.5)); let m = 0; for (let k = 0; k <= n; k++) m = Math.max(m, about(pos[A] + (pos[C] - pos[A]) * k / n, pos[A + 2] + (pos[C + 2] - pos[A + 2]) * k / n, Math.min(0.3, l / 2))); return m > 0.05 && l > 0.24 + 0.5 * (1 - Math.min(1, m * 1.25));
  };
  const todo: number[] = [], rest: number[] = []; for (let t = 0; t < idx.length; t += 3) { const [a, c, d] = [idx[t], idx[t + 1], idx[t + 2]], k = kind[a], l = surf[a * 4 + 3]; if (k && kind[c] === k && kind[d] === k && surf[c * 4 + 3] === l && surf[d * 4 + 3] === l && (k === 1 || (Math.min(H[a], H[c], H[d]) < SPLASH && Math.max(H[a], H[c], H[d]) > 0.25)) && !roomy(t)) todo.push(t); else if (k && kind[c] === k && kind[d] === k) rest.push(t); }
  /** Cut in two through the middle of its edge `r`. */
  const halve = (t: number, r: number) => { const a = idx[t + r], c = idx[t + (r + 1) % 3], d = idx[t + (r + 2) % 3], p = between(a, c); idx[t] = a; idx[t + 1] = p; idx[t + 2] = d; const n = idx.length; idx.push(p, c, d); return n; };
  // Always the longest edge, so that no piece gets thin and it comes to an end.
  const mine = [...todo]; for (let head = 0; head < todo.length; head++) { const t = todo[head], v = [idx[t], idx[t + 1], idx[t + 2]]; if (!(long(v[0], v[1]) || long(v[1], v[2]) || long(v[2], v[0]))) continue; const e = [span(v[0], v[1]), span(v[1], v[2]), span(v[2], v[0])], n = halve(t, e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2); mine.push(n); todo.push(t, n); }
  // Whoever shares an edge that was cut is cut there as well.
  for (const t of rest) mine.push(t);
  for (let head = 0; head < mine.length; head++) for (let again = true; again;) { again = false; const t = mine[head]; for (let r = 0; r < 3; r++) if (mids.has(edge(idx[t + r], idx[t + (r + 1) % 3]))) { mine.push(halve(t, r)); again = true; break; } }
  const touched = new Set<number>(); for (const t of mine) for (let k = 0; k < 3; k++) touched.add(idx[t + k]);
  const use = thresholds(b.placed,b.canopies);
  for (const v of touched) {
    const x = pos[v * 3], z = pos[v * 3 + 2]; let s: number; if (kind[v] === 1) s = at(x, z); else { const n = uneven((x + ox) * 0.45, 0.4, (z + oz) * 0.45, 0.6), t = 1 - Math.max(0, H[v] - 0.13) / (SPLASH * Math.min(1, Math.max(0.35, n * 0.62))); s = t > 0 ? t * t * 0.8 : 0; }
    if (kind[v] === 1) {
      const i = v*4, l = surf[i+3];
      const paved=l===layer.paverBlock||l===layer.paverSlab||l===layer.stonePave;
      // Private yards are draped at LOT_Y. Exclude lanes, patches and
      // parking paint. Never claim UVs belonging to another surface.
      const yard=l===layer.asphaltWorn && Math.abs(H[v]-.1)<.018 && paint[i]===242 && !paint[i+3];
      if(glazing&&(yard||paved)&&!uv[2*v]&&!uv[2*v+1]) {
        const {apron,flux}=glazing(x,pos[v*3+1],z);
        if(yard&&apron>0)uv[2*v]=-apron;
        if(flux>0)uv[2*v+1]=-Math.sqrt(flux);
      }
      if (paved) {
        const { walked, sheltered, drip } = use(x, pos[v*3+1], z);
        // The blue paint channel on horizontal paving carries shelter.
        // A walk polishes stone, and sweeps away dirt left by the building.
        paint[i+2] = Math.round(255*sheltered);
        paint[i] = Math.round(paint[i]*(1-0.40*walked));
        s = Math.min(1, (s*(1-0.54*sheltered)+0.35*drip)*(1-0.81*walked));
      }
    }
    if (s < 0.01) continue; paint[v * 4 + 1] = Math.min(255, Math.round(paint[v * 4 + 1] + s * 165)); const dark = 1 - 0.22 * s; for (let k = 0; k < 3; k++) surf[v * 4 + k] = Math.round(surf[v * 4 + k] * dark);
  }
}
