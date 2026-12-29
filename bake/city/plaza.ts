// Street structures that have a surveyed footprint. Share it with the pavement
// cut, pedestrian simulation and the player collision map.
import { stairRing, stairs, stepPoint, type Stair } from "../../src/plazas.ts";
import { marketLamps } from "../../src/survey/lamps.ts";
import { marketLight } from "./market-light.ts";
import { floor } from "./street.ts";
import { arcades, lanterns, signals, type Arcade, type Lantern } from "../../src/survey/plazas.ts";
import { across, atJunction } from "../../src/crosswalks.ts";
import { PHOTOS } from "../photos.ts";
import { EMISSIVE, SIGN, layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { type City } from "./data.ts";
import { write, type Plane } from "./text.ts";

const stone = look(0x41444b, layer.granite, 0.56), tile = look(0x515961, layer.tile45, 0.59);
const steel = look(0x455057, layer.metal, 0.39, 0.61), bright = look(0x839094, layer.metal, 0.35, 0.61);
const frame = look(0x495460, layer.metal, 0.49, 0.39), shadow = look(0x262e36, layer.paint, 0.77);
const light = look(0xfff8e5, EMISSIVE, 0.37, 0.89), blue = look(0x23537a, EMISSIVE, 0.51, 0.51);
const yellow = look(0xe6ba43, layer.paint, 0.59), black = look(0x182535, layer.paint, 0.4);
const trim = { bevel: 0, skip: "" };

// The exit directory is a small plan of this junction. Use the same
// stair locations and painted stripes as the walking raster.
function directory(b: Builder, p: Plane, s: Stair, w: number) {
  const q = atJunction(...s.mouth, 12);
  if (!q) return;
  const { o, tx, tz } = p;
  const box = (u: number, v: number, a: number, h: number, z: number, m: Look) =>
    b.slab(o, tx, tz, u - a / 2, u + a / 2, v - h / 2, v + h / 2, z - 0.012, z, m, trim);
  const at = (u: number, v: number, d: number): V3 =>
    [o[0] + u * tx - d * tz, o[1] + v, o[2] + u * tz + d * tx];
  const [x0, z0, x1, z1] = q.extent;
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, scale = Math.min((w - 0.22) / (x1 - x0 + 5), 0.69 / (z1 - z0 + 8));
  const u = (a: number) => (a - x) * scale, v = (c: number) => (z - c) * scale - 0.108;
  box(0, 0, w, 1.09, 0, steel);
  box(0, 0.404, w - 0.045, 0.229, 0.021, black);
  box(0, -0.103, w - 0.045, 0.77, 0.022, look(0xabbaae, layer.paint));
  write(b, { ...p, o: at(0, 0, 0.038) }, s.station + "駅　周辺案内", 0, 0.40, w * 0.74, 0.112, { look: light, font: 2, fit: true });
  for (const path of q.paths) {
    const a = across(path, 0, 0), c = across(path, path.length, 0);
    b.bar([at(u(a[0]), v(a[1]), 0.035), at(u(c[0]), v(c[1]), 0.035)], 0.019, shadow, 5);
    for (let d = 0; d < path.length; d += 3) {
      const pt = across(path, d, 0);
      box(u(pt[0]), v(pt[1]), 0.009, 0.009, 0.06, light);
    }
  }
  for (const e of stairs) {
    const [a, c] = e.mouth;
    if (Math.abs(u(a)) > w / 2 - 0.105 || Math.abs(v(c)) > 0.411) continue;
    box(u(a), v(c), 0.134, 0.083, 0.075, e === s ? look(0xba2a42, layer.paint) : blue);
    write(b, { ...p, o: at(u(a), v(c), 0.086) }, e.exit, 0, 0, 0.11, 0.051, { font: 2, look: light, fit: true });
  }
}

/** A flight drops out of sight beneath the stair hood. The public street ends
 * at the landing. The surface behind the railing is below pavement level. */
function station(b: Builder, city: City, s: Stair) {
  const { x, z, tx, tz, length: l } = s, h = s.width / 2;
  const y = city.ground(...s.mouth) + 0.166, o: V3 = [x, y, z];
  const point = (u: number, v: number, w: number): V3 =>
    [x + tx * u - tz * w, y + v, z + tz * u + tx * w];
  const slab = (a: number, c: number, v0: number, v1: number, d0: number, d1: number, m: Look, bevel = 0) =>
    b.slab(o, tx, tz, a, c, v0, v1, d0, d1, m, { bevel });
  const turn = Math.atan2(-tz, tx);
  const ring = stairRing(s);
  for (let i = 0; i < ring.length; i++) b.fences.push([...ring[i], ...ring[(i + 1) % ring.length]]);
  const landing = l - 0.85, run = 0.312, n = Math.min(22, Math.floor((landing - 1.64) / run)), rise = 0.16, bottom = landing - n * run;
  slab(landing, l + 0.1, -0.25, 0, -h, h, stone);
  for (let i = 0; i < n; i++) {
    const u = landing - i * run, v = -(i + 1) * rise;
    slab(u - run, u, v - 0.18, v, -h + 0.14, h - 0.14, stone);
    slab(u - run, u - run + 0.048, v, v + 0.004, -h + 0.15, h - 0.15, i === 0 || i === n - 1 ? yellow : steel);
  }
  slab(0, bottom, -n * rise - 0.26, -n * rise, -h, h, stone);
  slab(0, 0.24, -n * rise, 0.9, -h, h, shadow);
  slab(0, bottom - 0.07, -0.36, 0.13, -h + 0.06, h - 0.06, stone);
  const bays = Math.max(4, Math.round(l / 2.28)), pitch = (l - 0.16) / bays;
  for (const dir of [-1, 1]) {
    const d = dir * (h - 0.09);
    slab(0, l, -n * rise, 0.89, d - 0.09, d + 0.09, tile);
    slab(0, l, -0.41, 0.165, d - 0.112, d + 0.112, stone);
    slab(-0.03, l + 0.03, 0.88, 0.96, d - 0.118, d + 0.118, bright, 0.008);
    for (let i = 0; i <= bays; i++) {
      const a = 0.08 + i * pitch;
      slab(a - 0.054, a + 0.054, 0.96, 2.91, d - 0.055, d + 0.055, frame);
      if (i === bays) continue;
      b.put("glass.pane", ...point(a + pitch / 2, 1.901, d), turn + (dir < 0 ? Math.PI : 0), { sx: pitch - 0.116, sy: 1.884, tint: 0x526874 });
      // Small paper notices in the channel between two glazing bars.
      // The farther side of a stairwell has illuminated information cases.
      if (dir > 0 && i === bays - 2) {
        const face = { o: point(a + pitch / 2, 1.738, d + 0.068), tx, tz, nx: -tz, nz: tx };
        directory(b, face, s, Math.min(pitch - 0.28, 1.43));
      }
      if (dir < 0 && i < bays - 1) {
        const a0 = a + 0.126, c = a + pitch - 0.126, depth = d + 0.086;
        slab(a0, c, 0.98, 2.39, d - 0.048, depth, shadow);
        slab(a0, c, 2.37, 2.47, d + 0.066, depth + 0.071, steel);
        slab(a0 + 0.12, c - 0.11, 2.366, 2.38, depth, depth + 0.054, light);
        for (let j = 0; j < 2; j++) {
          const start = a0 + j * (c - a0) / 2 + 0.041, end = start + (c - a0) / 2 - 0.082;
          const k = 1 + (i * 3 + j + Math.floor(l)) % 14;
          const poster = { ...look(0x9a9893, SIGN, 0.53), extra: 24, cavity: k };
          b.quad(point(start, 1.121, depth + 0.012), point(end, 1.121, depth + 0.012),
            point(end, 2.235, depth + 0.012), point(start, 2.235, depth + 0.012), poster, k, [0.08, 0, 0.92, 1]);
        }
      }
      // Vinyl safety stripes on both sides and an inset sill below the pane.
      for (const v of [1.163, 1.206]) slab(a + 0.082, a + pitch - 0.082, v, v + 0.022, d - 0.004, d + 0.004, bright);
      slab(a + 0.054, a + pitch - 0.054, 0.961, 1.032, d - 0.05, d + 0.05, steel);
      slab(a + 0.056, a + pitch - 0.056, 2.873, 2.96, d - 0.052, d + 0.052, steel);
    }
    // Stainless grab rails and their brackets follow the slope on both sides.
    const w = dir * (h - 0.281);
    for (const v of [0.65, 0.84]) {
      b.bar([point(l - 0.07, v - 0.13, w), point(l - 0.14, v, w), point(landing, v, w),
        point(bottom, v - n * rise, w), point(bottom - 0.8, v - n * rise, w)], 0.021, bright);
      for (let i = 0; i < n; i += 4) {
        const u = landing - i * run;
        b.bar([point(u, v - i * rise, w), point(u, v - i * rise - 0.064, w), point(u, v - i * rise - 0.064, d)], 0.013, steel, 5);
      }
    }
  }
  slab(0, 0.16, 0, 2.94, -h, h, tile);
  // Wayfinding on the side fascia is visible from the approaching pavement.
  for (const side of [-1, 1]) {
    const face: Plane = { o: point(l / 2, 3.148, side * (h + 0.191)),
      tx: tx * side, tz: tz * side, nx: -tz * side, nz: tx * side };
    const start = l * 0.23 * side;
    const direction = side === 1 ? "→" : "←";
    const text = side === 1 ? s.station + "駅   " + s.exit + "   " + direction : direction + "   " + s.exit + "   " + s.station + "駅";
    b.slab(face.o, face.tx, face.tz, start - 1.144, start + 1.144, -0.195, 0.195, -0.06, 0.005, black, trim);
    write(b, { ...face, o: point(l / 2, 3.148, side * (h + 0.207)) }, text, start, 0, 1.944, 0.236,
      { font: 2, fit: true, look: light });
  }
  for (let i = 0; i < bays; i++) {
    const a = 0.08 + i * pitch;
    slab(a - 0.08, a + pitch + 0.08, 2.93, 3.19, -h - 0.12, h + 0.12, frame);
    for (const d of [-h, h]) {
      const w = Math.sign(d) * (h + 0.13);
      slab(a - 0.076, a + pitch + 0.076, 2.91, 3.42, w - 0.047, w + 0.047, bright, 0.008);
      slab(a - 0.072, a + pitch + 0.072, 2.85, 2.901, w - 0.041, w + 0.041, steel);
      if (i % 2 === 1) {
        const u = a + 0.31, t = Math.sign(d);
        b.bar([point(u, 3.49, d), point(u, 3.68, d + 0.21 * t), point(u, 3.68, d + 0.52 * t)], 0.022, steel);
        slab(u - 0.152, u + 0.152, 3.6, 3.7, d + t * 0.5 - 0.09, d + t * 0.5 + 0.09, steel);
        b.bar([point(u + 0.1, 3.5, d), point(u + 0.36, 3.22, d + 0.22 * t), point(u + 0.53, 3.12, d + 0.22 * t),
          point(u + 0.63, 3.27, d + 0.22 * t), point(u + 0.69, 3.5, d)], 0.012, black, 5);
      }
    }
    for (const w of [-0.68, 0.68]) slab(a + 0.16, a + pitch - 0.16, 2.883, 2.92, w - 0.041, w + 0.041, { ...light, extra: 60 });
  }
  slab(-0.18, l + 0.18, 3.35, 3.47, -h - 0.21, h + 0.21, frame, 0.009);
  for (let u = 0.14; u < l; u += 0.69) slab(u, u + 0.039, 3.47, 3.512, -h - 0.17, h + 0.17, bright);
  slab(-0.15, 0.01, 2.89, 3.42, -h - 0.17, h + 0.17, bright);
  slab(l - 0.03, l + 0.17, 2.813, 3.38, -h - 0.17, h + 0.17, blue);
  const p: Plane = { o: point(l + 0.18, 3.096, 0), tx: tz, tz: -tx, nx: tx, nz: tz };
  write(b, p, `${s.exit}  ${s.station}駅`, 0, 0.042, h * 1.65, 0.317, { font: 3, look: light, fit: true });
  write(b, p, `Metro   /   ${s.exit}`, 0, -0.172, h * 1.27, 0.081, { font: 3, look: light, fit: true });
  for (const d of [-h, h]) {
    const side = Math.sign(d);
    slab(l - 0.94, l - 0.21, 1.13, 2.34, d + side * 0.07 - 0.035, d + side * 0.07 + 0.035, steel);
    slab(l - 0.89, l - 0.26, 1.18, 2.29, d + side * 0.12 - 0.01, d + side * 0.12 + 0.01, tile);
    for (let i = 0; i < 4; i++) {
      const u = l - 0.81 + i * 0.076;
      slab(u, u + 0.038, 1.31, 2.17 - i * 0.104, d + side * 0.137 - 0.004, d + side * 0.137 + 0.004, [blue, yellow, steel, black][i]);
    }
  }
  if (s.stack) {
    slab(0.48, 1.47, 3.47, 5.46, 0.24, 1.22, bright, 0.03);
    // Smaller air returns, junction boxes and the conduits that supply them.
    for (const a of [1.88, 4.11]) {
      slab(a, a + 0.98, 3.51, 4.03, -0.34, 0.46, frame, 0.022);
      slab(a - 0.055, a + 1.035, 4.022, 4.11, -0.38, 0.48, bright);
      for (let v = 3.57; v < 4.0; v += 0.068) slab(a + 0.046, a + 0.934, v, v + 0.029, 0.454, 0.506, bright);
      b.bar([point(a + 0.47, 3.77, 0.46), point(a + 0.47, 3.77, 0.74),
        point(a + 0.59, 3.58, 0.86), point(1.45, 3.58, 0.86)], 0.041, steel, 6);
    }
    slab(0.4, 1.55, 5.48, 5.57, 0.16, 1.3, bright, 0.016);
    for (let i = 0; i < 6; i++) slab(0.54, 1.41, 4.94 + 0.081 * i, 4.983 + 0.081 * i, 1.212, 1.261, steel);
  }
}

/** A lantern with a cast shade, yoke and two fabric banners on upper
 * and lower stays. The pictured print comes from the shop poster archive. */
function lantern(b: Builder, city: City, lamp: Lantern) {
  const [x, z] = lamp.at, h = lamp.height;
  const az = Math.atan2(lamp.toward[0] - x, lamp.toward[1] - z), tx = Math.cos(az), tz = -Math.sin(az);
  const y = city.ground(x, z) + 0.15;
  const at = (u: number, v: number, d: number): V3 => [x + u * tx - d * tz, y + v, z + u * tz + d * tx];
  const paint = look(0x282e33, layer.paint, 0.43, 0.18);
  const drum = (profile: number[][], m: Look) => {
    const pt = (j: number, k: number) => {
      const [v, r] = profile[j], a = k * Math.PI / 6;
      return at(r * Math.sin(a), v, r * Math.cos(a));
    };
    for (let j = 1; j < profile.length; j++) for (let i = 0; i < 12; i++)
      b.quad(pt(j - 1, i), pt(j - 1, i + 1), pt(j, i + 1), pt(j, i), m);
  };
  drum([[-0.23,0.161],[0.16,0.161],[0.21,0.119],[0.91,0.119],[1.04,0.086],[h-0.61,0.063],[h-0.54,0.122]], paint);
  drum([[h-0.36,0.043],[h-0.29,0.192],[h-0.14,0.282],[h,0.293]], { ...light, extra: 47 });
  drum([[h-0.012,0.295],[h,0.418],[h+0.052,0.418],[h+0.344,0.24],[h+0.416,0.078],[h+0.476,0.012]], paint);
  const sheet = PHOTOS.find(p => p.id === lamp.art)!.layer;
  for (const e of [-1, 1]) {
    b.bar([at(0,h-0.57,0),at(e*0.325,h-0.32,0),at(e*0.402,h,0)], 0.029, paint);
    const a = e < 0 ? -1.11 : 0.106, c = a + 1.004, top = h - 0.886;
    for (const v of [top, top - 1.629]) b.bar([at(0,v,0),at(e*1.18,v,0)],0.026,paint,6);
    for (let i = 0; i < 5; i++) {
      const u = (k: number) => a + (c-a) * k / 5;
      const cloth = (k: number, v: number, d: number) =>
        at(u(k), top - v, d + 0.048 * Math.sin(k * 1.69) * Math.sin(v * 1.93));
      for (const dir of [-1, 1]) {
        const m = dir > 0 ? i : i+1, n = dir > 0 ? i+1 : i, depth = dir * 0.008;
        const fabric = { ...look(0x777f92, SIGN, 0.76), cavity: sheet, extra: 8 };
        b.quad(cloth(m,1.607,depth),cloth(n,1.607,depth),cloth(n,0.43,depth),cloth(m,0.43,depth),
          fabric,sheet,[0.1+i*0.16,0,0.1+(i+1)*0.16,1]);
        b.quad(cloth(m,0.43,depth),cloth(n,0.43,depth),cloth(n,0.016,depth),cloth(m,0.016,depth),black);
      }
    }
    write(b, { o: at((a+c)/2,top-0.229,0.064),tx,tz,nx:-tz,nz:tx },lamp.name,0,0,0.864,0.21,
      { look: bright, font: 6, fit: true });
  }
}

function arcade(b: Builder, city: City, a: Arcade) {
  const [x, z] = a.left, dx = a.right[0] - x, dz = a.right[1] - z, width = Math.hypot(dx, dz);
  const tx = dx / width, tz = dz / width, y = Math.max(city.ground(x, z), city.ground(...a.right)) + 0.15;
  const p: Plane = { o: [x, y, z], tx, tz, nx: -tz, nz: tx };
  const at = (u: number, v: number, d: number): V3 => [x + tx * u - tz * d, y + v, z + tz * u + tx * d];
  const h = a.height;
  for (const side of [-1, 1]) {
    const u = side < 0 ? 0 : width;
    b.slab(p.o, tx, tz, u - 0.21, u + 0.21, -0.4, 0.82, -0.22, 0.23, stone);
    for (const d of [-0.13, 0.13]) {
      const s = (i: number) => i * Math.PI / 24;
      const arch = (i: number) => at(u - side * 2 * (1 - Math.cos(s(i))), h - 1.84 + 2.12 * Math.sin(s(i)), d);
      b.bar([at(u, 0.5, d), ...Array.from({ length: 13 }, (_, i) => arch(i))], 0.088, bright);
      for (let i = 0; i < 12; i += 2) b.bar([arch(i), at(u - side * 2.3 * (1 - Math.cos(s(i))), h - 1.84 + 2.377 * Math.sin(s(i)), d)], 0.026, steel);
    }
    b.slab(p.o, tx, tz, u - 0.237, u + 0.237, 3.35, 4.15, -0.18, 0.18, blue);
    for (let i = 0; i < 11; i++) {
      const ang = (i * 1.72 - 3.5), r = 0.12 + i * 0.09;
      const center = u - side * (2.51 + r * Math.sin(ang)), v = h - 0.3 + r * Math.cos(ang) * 0.68;
      b.slab(p.o, tx, tz, center - 0.156, center + 0.156, v - 0.139, v + 0.15, -0.14, 0.05 + (i % 3) * 0.033, [bright, blue, yellow][i % 3], trim);
    }
  }
  for (const v of [h - 0.84, h + 0.245]) b.bar([at(1.23, v, 0), at(width - 1.23, v, 0)], 0.044, steel);
  b.slab(p.o, tx, tz, 1.74, width - 1.74, h - 0.76, h + 0.17, -0.194, 0.176, blue);
  write(b, { ...p, o: at(0, 0, 0.188) }, a.text, width / 2, h - 0.30, width - 3.95, 0.56, { font: 2, fit: true, look: light, side: steel, raise: 0.036 });
}

export function plaza(b: Builder, city: City, here: (x: number, z: number) => boolean, take: (x: number, z: number, r: number) => void) {
  for (const s of stairs) {
    if (here(...s.mouth)) station(b, city, s);
    if (Math.abs(s.x - b.ox) > 110 || Math.abs(s.z - b.oz) > 110) continue;
    // Reserve the glass enclosure and a clear landing in front of it.
    for (let u = 0; u < s.length + 1.72; u += 0.8) take(...stepPoint(s, u, 0), s.width / 2 + 0.11);
  }
  for (const lamp of marketLamps) {
    const {x,z}=lamp;
    if (Math.abs(x-b.ox)>80 || Math.abs(z-b.oz)>80) continue;
    take(x,z,.52);
    if (here(x,z)) marketLight(b,lamp,floor(city,x,z));
  }
  for (const light of lanterns) {
    const [x, z] = light.at;
    if (Math.abs(x - b.ox) > 80 || Math.abs(z - b.oz) > 80) continue;
    take(x, z, 0.36);
    if (here(x, z)) lantern(b, city, light);
  }
  for (const a of arcades) {
    if (here(...a.left)) arcade(b, city, a);
    if (Math.abs(a.left[0] - b.ox) < 110 && Math.abs(a.left[1] - b.oz) < 110) {
      take(...a.left, 0.67); take(...a.right, 0.67);
      // Keep the pedestrian fan outside the gate clear of cabinets and stalls.
      const dx = a.right[0] - a.left[0], dz = a.right[1] - a.left[1], width = Math.hypot(dx, dz);
      for (let d = 0; d <= 12; d += 2.3) take(a.left[0] + dx * 0.5 - dz * d / width,
        a.left[1] + dz * 0.5 + dx * d / width, width / 2 + Math.min(1.75, d * 0.15));
    }
  }
  for (const { base: [x, z], toward, arm, notice } of signals) {
    if (Math.abs(x - b.ox) > 110 || Math.abs(z - b.oz) > 110) continue;
    take(x, z, 0.46);
    if (!here(x, z)) continue;
    const turn = Math.atan2(toward[0] - x, toward[1] - z), tint = 0x353c41, y = city.ground(x, z) + 0.15;
    b.put(arm ? "road.signal" : "road.pedsignal", x, y, z, turn, { sx: arm ?? 1, tint });
    if (!notice) continue;
    b.bar([[x, y + 3, z], [x, y + 4.11, z]], 0.047, steel);
    b.put(notice, x + Math.sin(turn) * 0.076, y + 3.74, z + Math.cos(turn) * 0.076, turn);
  }
}
