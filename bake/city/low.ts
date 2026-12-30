// The foot of a wall that has neither shop nor window, where people walk past it: cases behind glass with a light in them, rows of
// bills, the louvres of a machine room, back doors, shutters, fields of relief. One idea to a wall, now and then a door between.
import { rail } from "@threert/sculpt";
import { CALM, EMISSIVE, POSTERS, layer } from "../layers.ts";
import { pictured } from "../kit/interior.ts";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { Dice } from "./data.ts";
import { bare, fields, type Dress, type Front } from "./dress.ts";
import { louvres } from "./facade.ts";
import { hall, type Rooms } from "./interior.ts";
import { name } from "./signs.ts";
import { doorDecals } from "./paper.ts";
import { shutterFittings } from "./shutter.ts";
import { write } from "./text.ts";

type Opening = { u0: number; u1: number; y0: number; y1: number; depth: number; back?: Look };
type Put = (piece: string, u: number, y: number, w: number, more?: Parameters<Builder["put"]>[5]) => void;
const DARK = look(0x1d1f21, layer.paint, 0.9), METALS = [0x2c2e30, 0x8d9193, 0xb4b8ba, 0x5b4a3b], CASE = rail([[0, -0.02], [0, 0.045], [0.07, 0.045], [0.07, -0.01]], { radius: i => i === 1 || i === 2 ? 0.008 : 0 });

export function wayside(b: Builder, F: Front, d: Dress, openings: Opening[], put: Put, o: { id: number; busy: number; kind: string; wall: Look; top: number; /** Height of the paving there. */ earth: (u: number, half: number) => number }) {
  const { f } = F, e = new Dice(o.id, Math.round(f.x * 2), Math.round(f.z * 2), 211), at: Frame = { o: [f.x, 0, f.z], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] }, P = (u: number, y: number, w: number): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w], hall = o.kind === "hall";
  const cut = (u0: number, u1: number, y0: number, y1: number, depth: number, back?: Look) => { openings.push({ u0, u1, y0, y1, depth, back }); F.used.push([u0, u1, y0, y1]); }, low = Math.min(o.earth(0.3, 0.2), o.earth(f.w / 2, 0.2), o.earth(f.w - 0.3, 0.2));
  const tone = e.pick(METALS), frame = look(tone, layer.metal, 0.45, 0.5), pic = () => CALM + e.int(POSTERS - CALM), first = pic();
  for (const [a, c, r0, r1] of bare({ ...F, high: Math.min(o.top, low + 4.6) + 0.15 }, 4, low + 0.1)) {
    const g = Math.max(o.earth(a + 0.2, 0.2), o.earth((a + c) / 2, 0.2), o.earth(c - 0.2, 0.2)) + 0.035, w = c - a, y0 = Math.max(r0, g), h = r1 - y0; if (w < 1.3 || h < 1.5) continue; const down = r0 < g + 0.6;
    const what = e.weigh([[down && !hall && h > 2.3 && w > 1.7 ? 0.5 + 3 * o.busy : 0, "case"], [down && h > 1.9 ? 0.4 + 2 * o.busy : 0, "bills"], [w > 1.6 ? 0.9 : 0, "louvre"], [down && h > 2.4 && w > 2.7 ? 0.9 : 0, "shutter"], [f.curved ? 0 : hall ? 0.6 : 2, "panels"], [hall ? 2 : 0.4, ""]] as const), n = Math.max(1, Math.round(w / (what === "shutter" ? 3.6 : what === "case" ? 2.9 : 3.3))), bay = w / n, way = down && h > 2.3 && w > 2.4 && !f.curved && e.chance(n > 1 ? 0.6 : what ? 0 : 0.8) ? e.pick([0, n - 1]) : -1;
    if (what === "bills" && n * bay > 1.3) {
      // All of one size, two or three pictures in turn, on a board or straight on the wall.
      const big = h > 2.4 && e.chance(0.5), W = big ? 1.03 : 0.73, H = W * 1.414, gap = e.pick([0.03, 0.12, 0.2]), from = a + (way === 0 ? bay : 0) + 0.25, to = c - (way > 0 ? bay : 0) - 0.25, m = Math.min(10, Math.floor((to - from + gap) / (W + gap))), y = g + (big ? 1.5 : 1.55), set = [first, pic(), pic()].slice(0, 1 + e.int(3)), l = (from + to - m * (W + gap) + gap) / 2; if (m < 1 || y + H / 2 + 0.08 > r1 || y - H / 2 < y0) continue;
      const ring = (u0: number, u1: number, v0: number, v1: number) => rail([[u0, v0], [u0, v1], [u1, v1], [u1, v0]], { closed: true }); if (gap < 0.1) b.sweep(ring(l - 0.05, l + m * (W + gap) - gap + 0.05, y - H / 2 - 0.05, y + H / 2 + 0.05), rail([[-0.01, 0.0], [-0.01, 0.03], [0.035, 0.03], [0.035, 0]], { radius: i => i === 1 || i === 2 ? 0.005 : 0 }), frame, { at });
      for (let i = 0; i < m; i++) { const u0 = l + i * (W + gap), u1 = u0 + W, k = set[i % set.length], v0 = y - H / 2, v1 = y + H / 2, s = (1 - W / H) / 2; if (e.chance(0.05)) continue; b.quad(P(u0, v0, 0.012), P(u1, v0, 0.012), P(u1, v1, 0.012), P(u0, v1, 0.012), pictured(k, 0, 0.55), k, [s, 0, 1 - s, 1]); if (gap >= 0.1) b.sweep(ring(u0, u1, v0, v1), rail([[-0.012, 0.0], [-0.012, 0.026], [0.022, 0.026], [0.022, 0]], { radius: i => i === 1 || i === 2 ? 0.004 : 0 }), frame, { at }); }
      F.used.push([l, l + m * (W + gap), y - H / 2, y + H / 2]);
    }
    if (what === "panels") fields(b, F, d, a + (way === 0 ? 1.4 : 0), c - (way > 0 ? 1.4 : 0), Math.max(y0, g + 0.45), r1, o.wall);
    for (let i = 0; i < n; i++) {
      const l = a + i * bay, u = l + bay / 2;
      if (i === way) {
        const v = way ? c - 0.75 : a + 0.75, t = e.pick([0x6a6d70, 0x4a3b30, 0x9a9b98, 0x3f4a52, 0x7a2f2a]); if (!F.clear(v - 0.55, v + 0.55, g + 0.1, g + 2.2)) continue; put("door.service", v, g + 0.01, -0.14, { tint: t }); cut(v - 0.48, v + 0.48, g + 0.01, g + 2.13, 0.14); put("lamp.wall", v, g + 2.42, 0); if (e.chance(0.7)) put("box.intercom", v + (way ? -0.68 : 0.68), g + 1.35, 0);
        b.slab([f.x, 0, f.z], f.tx, f.tz, v - 0.62, v + 0.62, g - 0.3, g + 0.01, -0.02, 0.34, look(0x9a968e, layer.concrete, 0.9), { bevel: 0.012, skip: "bd" }); continue;
      }
      if (what === "case") {
        const W = bay - 0.5, v0 = Math.max(y0 + 0.05, g + 0.5), v1 = Math.min(r1 - 0.12, v0 + 2.15), H = v1 - v0, D = 0.55; if (W < 1 || H < 1.3 || !F.clear(u - W / 2 - 0.05, u + W / 2 + 0.05, v0 - 0.05, v1 + 0.05)) continue; const dolls = e.chance(0.35) && H > 1.7, back = look(e.pick([0xe9e5db, 0x6d2f2a, 0x2d3d4c, 0xc9b38c, 0x40423f]), layer.plaster, 0.9), L = u - W / 2, R = u + W / 2;
        cut(L, R, v0, v1, D, back); b.sweep(rail([[L, v0], [L, v1], [R, v1], [R, v0]], { closed: true }), CASE, frame, { at }); put("glass.pane", u, (v0 + v1) / 2, -0.06, { sx: W, sy: H });
        b.quad(P(L + 0.06, v1 - 0.03, -0.12), P(L + 0.06, v1 - 0.03, -0.24), P(R - 0.06, v1 - 0.03, -0.24), P(R - 0.06, v1 - 0.03, -0.12), look(0xffe9cc, EMISSIVE, 0.4, 0.75));
        if (dolls) { const m = Math.max(1, Math.round(W / 0.85)), s = Math.min(1, (H - 0.12) / 1.82); for (let j = 0; j < m; j++) b.put("in.mannequin", ...P(L + W * (j + 0.5) / m, v0 + 0.01, -0.31), Math.atan2(f.nx, f.nz) + e.range(-0.35, 0.35), { s, tint: e.pick([0x2e3a4d, 0xb9a88a, 0x7a2f2a, 0xe6e1d6, 0x46504a, 0x1e1e20]) }); }
        else { const m = Math.max(1, Math.round(W / H / 0.85)), pw = (W - 0.16 - (m - 1) * 0.1) / m, ph = H - 0.24, r = pw / ph, su = r < 1 ? (1 - r) / 2 : 0, sv = r > 1 ? (1 - 1 / r) / 2 : 0; for (let j = 0; j < m; j++) { const l = L + 0.08 + j * (pw + 0.1), k = j ? pic() : first; b.quad(P(l, v0 + 0.12, -D + 0.05), P(l + pw, v0 + 0.12, -D + 0.05), P(l + pw, v0 + 0.12 + ph, -D + 0.05), P(l, v0 + 0.12 + ph, -D + 0.05), pictured(k, 0.3), k, [su, sv, 1 - su, 1 - sv]); } }
      } else if (what === "louvre") {
        const L = l + 0.22, R = l + bay - 0.22, v0 = Math.max(y0 + 0.05, g + 0.35), v1 = r1 - 0.2; if (R - L < 0.8 || v1 - v0 < 0.8 || !F.clear(L, R, v0, v1)) continue; cut(L, R, v0, v1, 0.32, DARK); louvres(b, f, L, R, v0, v1, o.id); b.sweep(rail([[L, v0], [L, v1], [R, v1], [R, v0]], { closed: true }), CASE, frame, { at });
      } else if (what === "shutter") {
        const W = Math.min(bay - 0.4, 3.6), H = Math.min(2.6, r1 - g - 0.2);
        if (H < 2 || !F.clear(u - W / 2, u + W / 2, g + 0.02, g + H)) continue;
        put("shop.shutter", u, g + 0.01, -0.12, { sx: W / 2.6, sy: H / 2.6, tint: e.pick([0xb9bdbd, 0x9fa6a4, 0xc9c4b4, 0x7d8a92]) });
        shutterFittings(b,{...f,o:at.o},u,g+0.01,-0.12,W,H);
        cut(u - W / 2, u + W / 2, g + 0.01, g + H, 0.16);
      }
    }
  }
}

/** The way up, at the foot of the tower that has the stairs and lifts: doors of glass in a frame of stone, a roof over them, and who is on which floor. */
export function lobby(b: Builder, f: Front["f"], openings: Opening[], put: Put, o: { id: number; top: number; levels: number; trim: Look; earth: (u: number, half: number) => number; /** Nothing hangs there. */ clear: Front["clear"]; /** Whether a place lies in the building, and the rooms that it has. */ free: (x: number, z: number) => boolean; rooms: Rooms }): { u: number; w: number } | undefined {
  const d = new Dice(o.id,223), u = f.w/2, g = o.earth(u,0.8)+0.035, y = g+0.02;
  const width = Math.min(1.9,f.w-0.95), height = Math.min(2.6,o.top-g-0.2);
  if (width < 0.95 || height < 2.05) return;
  const glazed = hall(b,f,u,width,y,height,new Dice(o.id,295),o.free,o.rooms);
  // Where the lift has no visible lobby, use a solid access door.
  const W = glazed ? width : Math.min(1.05,width), H = glazed ? height : Math.min(2.22,height);
  const at: Frame = { o: [f.x, 0, f.z], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] }, q = (a: number, w: number): [number, number] => [f.x + f.tx * (u + a) + f.nx * w, f.z + f.tz * (u + a) + f.nz * w], L = u - W / 2, R = u + W / 2, tone = d.pick(METALS), s = W / 2, sy = H / 2.7;
  openings.push({ u0: L, u1: R, y0: y, y1: y + H, depth: 0.15 });
  if (glazed) {
    put("door.auto", u, y, -0.08, { sx: s, sy, tint: tone });
    doorDecals(b,{...f,o:[f.x,0,f.z]},u,y,-0.08,s,sy);
    for (const e of [-1, 1]) put("glass.pane", u + e*0.475*s, y + 1.07*sy, -0.115, { sx: 0.89*s, sy: 2.02*sy });
    put("glass.pane", u, y + 2.46*sy, -0.12, { sx: 1.92*s, sy: 0.36*sy });
  } else put("door.steel", u, y, -0.12, { sx: W/0.94, sy: H/2.12, tint: tone });
  b.sweep(rail([[L, g - 0.2], [L, y + H], [R, y + H], [R, g - 0.2]]), rail([[0, -0.02], [0, 0.05], [0.03, 0.08], [0.15, 0.08], [0.18, 0.05], [0.18, -0.01]], { radius: i => i > 0 && i < 5 ? 0.01 : 0 }), o.trim, { at });
  if (o.clear(L - 0.3, R + 0.3, y + H + 0.2, y + H + 0.5)) {
    b.sweep(rail([q(-W / 2 - 0.3, -0.02), q(-W / 2 - 0.3, 0.8), q(W / 2 + 0.3, 0.8), q(W / 2 + 0.3, -0.02)], { radius: 0.06, tolerance: 0.003 }), rail([[-0.82, 0.12], [0, 0.09], [0, -0.03], [-0.82, -0.03]], { radius: 0.016 }), look(tone, layer.paint, 0.45), { at: { o: [0, y + H + 0.3, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] } });
    { const l = (a: number, w: number): V3 => { const [x, z] = q(a, w); return [x, y + H + 0.262, z]; }; b.quad(l(-0.4, 0.3), l(-0.4, 0.42), l(0.4, 0.42), l(0.4, 0.3), look(0xffe9cc, EMISSIVE, 0.4, 0.6)); }
  }
  b.slab([f.x, 0, f.z], f.tx, f.tz, L - 0.15, R + 0.15, g - 0.4, g + 0.015, -0.1, 0.07, look(0x8f8a82, layer.granite, 0.7), { bevel: 0.012, skip: "bd" });
  // One line of a plate for each floor, the topmost first.
  const room = (f.w - W) / 2 - 0.22; if (room > 0.2) { const w = Math.min(0.42, room), n = Math.min(8, o.levels), h = n * 0.095 + 0.05, v = g + 1.5, c = R + 0.2 + room / 2, plate = look(0xc9ccce, layer.metal, 0.35, 0.7), ink = look(0x26282b, layer.paint, 0.5); b.plate(at, c, v, w, h, 0, 0.014, 0.008, 0.003, plate); for (let i = 0; i < n; i++) if (d.chance(0.85)) write(b, { o: [f.x + f.nx * 0.0145, 0, f.z + f.nz * 0.0145], tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, `${n - i}F ${name(d)}`, c, v + h / 2 - 0.07 - i * 0.095, w * 0.86, 0.052, { font: 1, look: ink, raise: 0.001 }); put("lamp.wall", L - 0.2 - room / 2, g + 1.95, 0); }
  return { u, w: W };
}
