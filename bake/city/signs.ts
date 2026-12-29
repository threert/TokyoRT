// The signboards of the survey, and those a street like this has besides: boards over shops, blades of lit boxes one to
// a floor, lettering on parapets, posters. Every letter is geometry.
import { atStair } from "../../src/plazas.ts";
import { storeFinish,storeTitle } from "./portal.ts";
import { fittedCase } from "../../src/survey/shopfronts.ts";
import { onObservedWall } from "../../src/elevations.ts";
import { CALM, EMISSIVE, POSTERS, SIGN, layer } from "../layers.ts";
import { rail } from "@threert/sculpt";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { CELL, Dice, type City, type Sign } from "./data.ts";
import { goodsOf } from "./merchandise.ts";
import { advert } from "./adverts.ts";
import { stand, steelOf, walk } from "./steel.ts";
import { FONTS, write, type Plane } from "./text.ts";
import { aged, lettering } from "./lettering.ts";
import { cut, photo } from "../photos.ts";
import { fascia } from "../fascia-of.ts";

/** Ground and letters, in the survey's order. */
export const COLORS: [number, number][] = [[0xc8102e, 0xffffff], [0xf6c400, 0x1a1a1a], [0xf4f1ea, 0x1a1a1a], [0x151515, 0xffffff], [0x1757a6, 0xffffff], [0x16794c, 0xffffff], [0xe8650a, 0xffffff], [0xd93b7e, 0xffffff], [0x3a2414, 0xe9c46a], [0x14213d, 0xffffff], [0xffffff, 0xe8650a], [0xffffff, 0x0a8f4f], [0x0f6fc6, 0xffffff], [0x5a5d61, 0xffffff]];
/** What stands on the boards that the survey has no name for. */
export const TRADES = ["居酒屋", "焼鳥", "ラーメン", "カラオケ", "歯科", "麻雀", "整体", "占い", "喫茶", "寿司", "焼肉", "美容室", "法律事務所", "不動産", "英会話", "鍼灸院", "中華", "酒場", "質", "薬", "眼科", "皮膚科", "串揚げ", "うどん", "そば処", "定食", "洋食", "珈琲", "スナック", "ダーツ", "ネイル", "税理士", "旅行", "まんが喫茶", "お好み焼", "韓国料理", "立ち飲み", "餃子", "もつ鍋", "クリニック", "カレー", "写真館", "金券", "携帯修理", "BAR", "CAFE", "GYM", "SALON", "DINING"];
const NAMES = ["さくら", "みやび", "大和", "花", "一番", "松", "竹", "梅", "鶴亀", "福", "寿", "月", "空", "海", "山", "結", "和", "夢", "楽", "吉", "新宿", "東口", "まるや", "たけし", "こばと", "すずめ", "ふじ", "天", "龍", "虎", "金", "銀"];
const CASE = look(0x2a2b2d, layer.metal, 0.5, 0.5), STEEL = look(0x85898c, layer.metal, 0.5, 0.7);
/** The sides of letters of sheet metal. */
const SIDE = look(0x33353a, layer.paint, 0.45);
const BACK = look(0x8f9496, layer.corrugated, 0.7);
const lit = (hex: number, power: number): Look => look(hex, EMISSIVE, 0.35, power), paint = (hex: number): Look => look(hex, layer.paint, 0.4);
const bright = (hex: number) => (hex >> 16 & 255) * 0.3 + (hex >> 8 & 255) * 0.6 + (hex & 255) * 0.1 > 120;
export const fontFor = (text: string, d: Dice) => /^[\x00-\x7f]+$/.test(text) ? d.weigh([[0.8, 0], [1.4, 1], [2, 2], [4, 3], [1.6, 5]] as const) : d.weigh([[5, 3], [2, 1], [2.4, 2], [0.8, 0], [2.2, 5], [1.4, 6], [0.8, 4], [0.5, 7], [0.5, 8], [0.7, 9]] as const);

export type Form = "box" | "pill" | "letters" | "panel";
const frameOf = (p: Plane): Frame => ({ o: p.o, x: [p.tx, 0, p.tz], y: [0, 1, 0], z: [p.nx, 0, p.nz] });
/** What goes round a lit face: the case's side, its rounded edge, and a lip that holds the acrylic. */
const RIM = (d0: number, d1: number) => rail([[-0.026, d1 - 0.004], [-0.018, d1 + 0.012], [0, d1 + 0.012], [0, d0]], { radius: i => i === 2 ? 0.01 : 0.003, tolerance: 0.0008 });
const outlineOf = (u: number, v: number, w: number, h: number, r: number) => rail([[u - w / 2, v - h / 2], [u - w / 2, v + h / 2], [u + w / 2, v + h / 2], [u + w / 2, v - h / 2]], { closed: true, radius: r, tolerance: 0.0015 });

/** How much soot a board has taken on: some were hung this year, some with the house. */
const soot = (x: number, y: number, z: number): number => { const t = new Dice(x, y, z, 289).next(); return Math.round(255 * (t < 0.35 ? t * 0.3 : 0.1 + ((t - 0.35) / 0.65) ** 1.7 * 0.75)); };
/** What a shop would show of its trade on its board. */
const TRADE: [RegExp, string[]][] = [[/ラーメン|中華|麺/, ["ladle", "noodles"]], [/餃子/, ["gyoza"]], [/珈琲|喫茶|CAFE|COFFEE/, ["latte", "espresso", "iced"]], [/BAR|酒場|居酒屋|スナック|立ち飲み/, ["cocktail", "spritz", "soda"]], [/カレー/, ["soup"]], [/洋食|DINING|定食|焼肉/, ["burger", "pizza"]], [/花/, ["tulips", "roses", "cherry"]], [/旅行/, ["fuji", "palms", "kinkaku", "plane"]], [/青果|果/, ["orange"]], [/美容|SALON|ネイル|整体/, ["roses", "tulips"]], [/英会話|書|BOOKS|文具/, ["library", "pencils"]], [/不動産/, ["chair", "kitchen", "skyline"]]];
/** That picture, on a rectangle `d` before a plane, or nothing if it has none. */
function shown(b: Builder, p: Plane, text: string, u0: number, v0: number, u1: number, v1: number, d: number, dice: Dice): boolean {
  const own = TRADE.find(([r]) => r.test(text))?.[1]; if (!own) return false; const q = photo(dice.pick(own)), G = (a: number, c: number): V3 => [p.o[0] + p.tx * a + p.nx * d, p.o[1] + c, p.o[2] + p.tz * a + p.nz * d];
  b.quad(G(u0, v0), G(u1, v0), G(u1, v1), G(u0, v1), { ...look(0xffffff, SIGN, 0.4), extra: 90, cavity: q.layer }, q.layer, cut(q, (u1 - u0) / (v1 - v0))); return true;
}
/** A sign on a wall with a name on its face. `t` is the reader's right. */
export function board(b: Builder, p: Plane, u: number, v: number, w: number, h: number, depth: number, text: string, [ground, ink]: [number, number], font: number, vertical = false, form: Form = "box", surveyed = false) {
  ground = aged(ground, new Dice(p.o[0] + u, v, p.o[2], 261)); const at = frameOf(p), glows = bright(ground), g: Look = { ...glows ? lit(ground, 0.42) : paint(ground), cavity: soot(p.o[0] + u, v, p.o[2]) }, ink_ = (c: number): Look => ({ ...glows ? paint(c) : lit(c, 0.6), cavity: g.cavity }), o: V3 = p.o, on = (d: number): Plane => ({ ...p, o: [o[0] + p.nx * d, o[1], o[2] + p.nz * d] });
  if (form === "letters") {
    // Letters that stand by themselves before a plain ground.
    b.plate(at, u, v, w, h, 0, 0.035, 0.03, 0.008, { ...paint(glows ? 0x2e3033 : ground), cavity: g.cavity }); if (text) write(b, on(0.055), text, u, v, w * 0.82, h * 0.74, { font, look: lit(glows ? ground : ink, 0.75), raise: Math.min(0.045, h * 0.05), side: soot(p.o[0] + u, v + 1, p.o[2]) > 90 ? STEEL : SIDE, vertical });
    return;
  }
  if (form === "panel") {
    // A painted board in a round frame.
    b.plate(at, u, v, w - 0.03, h - 0.03, 0, depth * 0.4, 0.02, 0.006, { ...paint(ground), cavity: g.cavity }); b.sweep(outlineOf(u, v, w, h, 0.05), rail([[-0.045, depth * 0.4 - 0.01], [-0.045, depth * 0.55], [0, depth * 0.55], [0, 0]], { radius: 0.014, tolerance: 0.001 }), paint(ink === 0xffffff ? 0xd9d4c6 : ink), { at });
    if (text) lettering(b, on(depth * 0.4 + 0.002), text, u, v, w * 0.94, h * 0.94, { font, raise: 0.018, vertical, ground, ink, look: c => ({ ...paint(c), cavity: g.cavity }) }); return;
  }
  const r = form === "pill" ? Math.min(w, h) * 0.499 : Math.min(0.085, Math.min(w, h) * 0.16), line = outlineOf(u, v, w, h, r);
  b.sweep(line, RIM(0, depth), CASE, { at }); b.face(at, line, -0.02, depth, g);
  // A known tenant should never inherit an invented phone number, opening
  // time, logo or a different shop's pre-printed artwork.
  if (surveyed) {
    if (!vertical && w>h*8 && goodsOf(text)==="capsules") {
      const front=on(depth+.003);
      write(b,front,text,u,v,w*.30,h*.70,{font,raise:.014,look:ink_(ink),side:SIDE});
      write(b,front,"カプセルトイ",u-w*.294,v,w*.205,h*.32,{font:1,raise:.009,look:ink_(ink)});
      const shells=[0xde6353,0x3fc6c3,0xffc848,0x9a6aae,0x276aba];
      for (const [a,e,s,i] of [[-.451,.06,.263,0],[-.153,-.014,.12,1],[.173,.21,.16,2],[.237,-.17,.22,3],[.324,.08,.295,4],[.43,-.11,.192,1]]){
        const r=h*s;
        b.plate(at,u+w*a,v+h*e,r*2,r*2,depth+.002,depth+.018,r*.99,.003,ink_(shells[i]));
      }
      return;
    }
    write(b, on(depth + 0.002), text, u, v, w * 0.87, h * 0.67,
      { font, raise: 0.017, vertical, look: ink_(ink), side: SIDE });
    return;
  }
  // Half of those who sell something have had the whole of it printed.
  const film = !!text && !vertical && form === "box" && h > 0.42 && new Dice(p.o[0] + u, v, p.o[2], 347).chance(0.62) ? fascia(text, (w - 0.05) / (h - 0.05)) : undefined;
  if (film) { const G = (a: number, c: number): V3 => [o[0] + p.tx * a + p.nx * (depth + 0.0015), o[1] + c, o[2] + p.tz * a + p.nz * (depth + 0.0015)], W = w / 2 - 0.025, H = h / 2 - 0.025; b.quad(G(u - W, v - H), G(u + W, v - H), G(u + W, v + H), G(u - W, v + H), { ...look(0xffffff, SIGN, 0.4), extra: 90, cavity: film.sheet }, film.sheet, film.uv); return; }
  // Some show at one end what they sell.
  const dice = new Dice(p.o[0] + u, v, p.o[2], 291), wide = Math.min(w * 0.3, h * dice.range(1.1, 1.7)), left = dice.chance(0.5), end = left ? u - w / 2 + 0.035 : u + w / 2 - 0.035 - wide;
  const pic = !!text && !vertical && form !== "pill" && w > h * 2.6 && dice.chance(0.45) && shown(b, on(0), text, end, v - h / 2 + 0.035, end + wide, v + h / 2 - 0.035, depth + 0.002, dice), away = pic ? wide + 0.03 : 0;
  if (text) lettering(b, on(depth + 0.001), text, u + (left ? away : -away) / 2, v, w - 0.06 - away, h - 0.06, { font, raise: Math.min(0.02, h * 0.03), vertical, ground, ink, look: ink_, round: form === "pill" });
}
/** The same standing out from the wall on two arms, with a name on both sides. (x, z): the point on the wall. */
export function blade(b: Builder, x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, text: string, [ground, ink]: [number, number], font: number, vertical = h > w * 1.3, { gap = 0.14, thick = 0.2, arms = true, round = 0.05 }: { gap?: number; thick?: number; arms?: boolean; round?: number } = {}) {
  // Two that come from different lists may be for the same place: nobody hangs his name behind another.
  if (b.blades.some(o => Math.hypot(o.x - x, o.z - z) < Math.max(w, o.w) + 0.35 && y - h / 2 < o.y1 - 0.02 && y + h / 2 > o.y0 + 0.02)) return; b.blades.push({ x, z, w: gap + w, y0: y - h / 2, y1: y + h / 2 });
  ground = aged(ground, new Dice(x, y, z, 261)); const c = gap + w / 2, cx = x + nx * c, cz = z + nz * c, glows = bright(ground), g: Look = { ...glows ? lit(ground, 0.42) : paint(ground), cavity: soot(x, y, z) }, r = Math.min(round, Math.min(w, h) * 0.499), t = thick / 2;
  // One case with two faces; the axis along the street is (nz, -nx).
  const side = (s: number): Plane => ({ o: [cx, 0, cz], tx: -nx * s, tz: -nz * s, nx: nz * s, nz: -nx * s }), P = side(1), at = frameOf(P), line = outlineOf(0, y, w, h, r);
  b.sweep(line, rail([[-0.026, t - 0.004], [-0.018, t + 0.012], [0, t + 0.012], [0, -t - 0.012], [-0.018, -t - 0.012], [-0.026, -t + 0.004]], { radius: i => i === 2 || i === 3 ? 0.012 : 0.003, tolerance: 0.0008 }), CASE, { at });
  for (const s of [1, -1]) { const q = side(s); b.face(frameOf(q), line, -0.02, t, g); const dice = new Dice(x, y, z, 293), tall = Math.min(h * 0.3, w * dice.range(0.8, 1.15)), low = dice.chance(0.6), foot = low ? y - h / 2 + 0.04 : y + h / 2 - 0.04 - tall, pic = !!text && vertical && r < 0.1 && h > w * 2 && dice.chance(0.4) && shown(b, q, text, -w / 2 + 0.04, foot, w / 2 - 0.04, foot + tall, t + 0.002, dice), away = pic ? tall + 0.02 : 0;
    if (text) lettering(b, { ...q, o: [q.o[0] + q.nx * (t + 0.001), 0, q.o[2] + q.nz * (t + 0.001)] }, text, 0, y + (low ? away : -away) / 2, w - 0.06, h - 0.06 - away, { font, raise: Math.min(0.02, h * 0.03), vertical, ground, ink, look: c => ({ ...glows ? paint(c) : lit(c, 0.6), cavity: g.cavity }), round: r > 0.2, key: [x, y, z] }); }
  if (arms) for (const e of [-0.34, 0.34]) { const Y = y + h * e; b.bar([[x - nx * 0.02, Y, z - nz * 0.02], [x + nx * (gap + 0.03), Y, z + nz * (gap + 0.03)]], 0.022, STEEL); b.plate({ o: [x, 0, z], x: [nz, 0, -nx], y: [0, 1, 0], z: [nx, 0, nz] }, 0, Y, 0.11, 0.15, 0, 0.012, 0.015, 0.003, STEEL); }
  // What is heavy also hangs from the wall above it, and the current comes out of a box beside its foot.
  if (arms && w > 0.62) for (const s of [-1, 1]) b.bar([[x + nz * s * (t + 0.03) - nx * 0.02, y + h / 2 + w * 0.55, z - nx * s * (t + 0.03) - nz * 0.02], [x + nx * (gap + w * 0.72) + nz * s * t * 0.6, y + h / 2 + 0.01, z + nz * (gap + w * 0.72) - nx * s * t * 0.6]], 0.009, STEEL, 5);
  if (arms) { const Y = y - h * 0.34, W = (o: number, v: number, a: number): V3 => [x + nx * o + nz * a, v, z + nz * o - nx * a]; b.bar([W(gap + 0.02, Y + 0.1, 0), W(gap * 0.5, Y - 0.05, 0.05), W(0.03, Y - 0.12, 0.13), W(0.012, Y - 0.45, 0.16)], 0.009, CASE, 5); b.plate({ o: [x, 0, z], x: [nz, 0, -nx], y: [0, 1, 0], z: [nx, 0, nz] }, 0.16, Y - 0.55, 0.13, 0.2, 0, 0.075, 0.012, 0.006, STEEL); }
}

export function signs(b: Builder, city: City) {
  const x0 = b.ox, z0 = b.oz, hung: Sign[] = [];
  // A picture over another picture, or most of the great ones on plain walls, are more than a street has.
  const names: Sign[] = [], extra = (s: Sign) => { if (s.text) { if (s.style === 1) { if (names.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 1 && Math.abs(o.y - s.y) < (o.h + s.h) / 2 + 0.05)) return true; names.push(s); } return false; } const d = new Dice(s.x, s.z, s.y, 3); if (s.w * s.h > 45 && s.style !== 6 && d.chance(0.55)) return true; if (hung.some(o => o.nx * s.nx + o.nz * s.nz > 0.9 && Math.abs((o.x - s.x) * s.nx + (o.z - s.z) * s.nz) < 1 && Math.abs((o.x - s.x) * s.nz - (o.z - s.z) * s.nx) < (o.w + s.w) / 2 && Math.abs(o.y - s.y) < (o.h + s.h) / 2)) return true; hung.push(s); return false; };
  for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL, 4)) for (const s of t.signs) if (s.x >= x0 && s.x < x0 + CELL && s.z >= z0 && s.z < z0 + CELL && !(s.text?.endsWith("駅") && atStair(s.x, s.z, 3)) && !onObservedWall(s.x, s.z, s.nx, s.nz) && !extra(s)) sign(b, city, s);
}
function sign(b: Builder, city: City, s: Sign) {
  const d = new Dice(s.x, s.y, s.z), colors = COLORS[s.color] ?? COLORS[2], p: Plane = { o: [s.x + s.nx * 0.13, 0, s.z + s.nz * 0.13], tx: s.nz, tz: -s.nx, nx: s.nx, nz: s.nz };
  if (s.style === 1 && s.text) { blade(b, s.x, s.y, s.z, s.nx, s.nz, s.w, s.h, s.text, colors, fontFor(s.text, d), undefined, { round: d.pick([0.04, 0.07, 0.16, 0.5]) }); return; }
  if (s.style === 2 && s.text) {
    // Letters on their own, on a rail.
    const [w] = write(b, { ...p, o: [s.x + s.nx * 0.1, 0, s.z + s.nz * 0.1] }, s.text, 0, s.y, s.w, s.h * 0.8, { font: fontFor(s.text, d), look: lit(bright(colors[0]) ? colors[0] : colors[1] === 0xffffff && d.chance(0.6) ? colors[0] : colors[1], 0.7), raise: Math.min(0.08, s.h * 0.08), side: d.chance(0.5) ? STEEL : SIDE });
    for (const e of [-0.22, 0.22]) { const q = (a: number, o: number): V3 => [s.x + p.tx * a + s.nx * o, s.y + s.h * e, s.z + p.tz * a + s.nz * o]; b.bar([q(-w / 2, 0.075), q(w / 2, 0.075)], 0.02, STEEL); for (let a = -w / 2 + 0.2; a <= w / 2 - 0.19; a += Math.max(0.8, (w - 0.4) / 4)) b.bar([q(a, -0.02), q(a, 0.075)], 0.014, STEEL, 5); }
    return;
  }
  // Two rails between the wall and the case, held every metre and a half.
  if (s.style !== 6 && s.w > 0.8) for (const e of [-0.3, 0.3]) { const P = (a: number, o: number): V3 => [s.x + p.tx * a + s.nx * o, s.y + s.h * e, s.z + p.tz * a + s.nz * o], n = Math.max(1, Math.round(s.w / 1.5)); b.beam(P(-s.w / 2 + 0.06, 0.1), P(s.w / 2 - 0.06, 0.1), 0.04, 0.05, STEEL); for (let i = 0; i <= n; i++) { const a = (s.w - 0.3) * (i / n - 0.5); b.beam(P(a, -0.03), P(a, 0.09), 0.05, 0.05, STEEL); } }
  const title=s.style===0 && s.text?fittedCase(s)?.displayText:undefined;
  if(title){
    const half=s.w*.5;
    b.slab(p.o,p.tx,p.tz,-half,half,s.y-s.h*.5,s.y+s.h*.5,-.024,.125,look(colors[0],layer.metal,.39,.28),{bevel:.014});
    write(b,{...p,o:[p.o[0]+p.nx*.129,0,p.o[2]+p.nz*.129]},title,0,s.y,
      Math.min(3.71,s.w-.115),s.h*.581,{font:1,look:lit(colors[1],.37),raise:.027});
    return;
  }
  const finish=s.style===0&&s.text?storeFinish(s.text,s.tenant):undefined;
  if(finish){storeTitle(b,p,s.y,s.w,s.h,s.caption??s.text,finish);return;}
  if (s.text) { board(b, p, 0, s.y, s.w, s.h, 0.14, s.caption??s.text, colors, fontFor(s.text, d), false, "box", true); return; }
  const low = s.y - s.h / 2, roof = city.topAt(s.x - s.nx * 1.3, s.z - s.nz * 1.3), foot = s.style === 6 ? low - roof > 0.2 && low - roof < 7 ? roof : low - 0.4 : undefined;
  poster(b, p, s, d, { foot }); if (s.style !== 6 && s.w > 4 && low - city.ground(s.x + s.nx, s.z + s.nz) > 4.5) walk(b, { x: s.x, z: s.z, tx: p.tx, tz: p.tz, nx: s.nx, nz: s.nz }, -s.w / 2 - 0.1, s.w / 2 + 0.1, low - 0.3, 0.05, 0.85, steelOf(d));
}
/** Billboards, screens, banners: a picture in a frame, on legs if it stands on a roof. */
export function poster(b: Builder, p: Plane, s: Sign, d: Dice, { roof = false, along = 0, foot }: { roof?: boolean; along?: number; /** The height of the roof that it stands on. */ foot?: number } = {}) {
  const o: V3 = [p.o[0] + p.tx * along, p.o[1], p.o[2] + p.tz * along], deep = 0.2, w = s.w / 2, h = s.h / 2, at: Frame = { o: [o[0], s.y, o[2]], x: [p.tx, 0, p.tz], y: [0, 1, 0], z: [p.nx, 0, p.nz] }, G = (a: number, c: number, e: number): V3 => [o[0] + p.tx * a + p.nx * e, s.y + c, o[2] + p.tz * a + p.nz * e];
  b.sweep(outlineOf(0, 0, s.w, s.h, 0.07), rail([[-0.075, deep - 0.02], [-0.065, deep + 0.03], [0, deep + 0.03], [0, 0]], { radius: 0.02, tolerance: 0.0015 }), CASE, { at });
  // Boards much longer than wide carry several pictures.
  const across = s.w > s.h, n = Math.max(1, Math.round(Math.max(s.w / s.h, s.h / s.w) * 0.85)), calm = roof || s.w * s.h > 12, any = () => calm ? CALM + d.int(POSTERS - CALM) : d.int(POSTERS), same = roof || d.chance(0.3) ? any() : -1, e = 0.05, seed = d.int(1 << 20), /* Great boards are drawn for their place, small ones are prints. */ drawn = roof || s.w * s.h > 9 || d.chance(0.35);
  for (let i = 0; i < n; i++) {
    const [a0, a1, c0, c1] = across ? [-w + e + (s.w - 2 * e) * i / n, -w + e + (s.w - 2 * e) * (i + 1) / n, -h + e, h - e] : [-w + e, w - e, -h + e + (s.h - 2 * e) * i / n, -h + e + (s.h - 2 * e) * (i + 1) / n], k = same < 0 ? any() : same, r = (a1 - a0) / (c1 - c0), cu = r < 1 ? (1 - r) / 2 : 0, cv = r > 1 ? (1 - 1 / r) / 2 : 0;
    if (drawn) advert(b, { ...p, o: G(0, 0, deep) }, a0, a1, c0, c1, same < 0 ? d : new Dice(seed, 5)); else b.quad(G(a0, c0, deep), G(a1, c0, deep), G(a1, c1, deep), G(a0, c1, deep), { ...look(0xffffff, SIGN, 0.4), extra: 90, cavity: k }, k, [cu, cv, 1 - cu, 1 - cv]);
    if (roof || s.style === 6) b.quad(G(a1, c0, deep - 0.06), G(a0, c0, deep - 0.06), G(a0, c1, deep - 0.06), G(a1, c1, deep - 0.06), BACK);
    if (i) b.bar(across ? [G(a0, -h, deep), G(a0, h, deep)] : [G(-w, c0, deep), G(w, c0, deep)], 0.022, CASE, 6);
  }
  // Lamps on arms over it, and a walk for whoever changes the picture.
  if (s.w > 2.4) for (let a = -w + s.w / Math.round(s.w / 1.7) / 2; a < w; a += s.w / Math.round(s.w / 1.7)) { b.bar([G(a, h - 0.05, 0.05), G(a, h + 0.2, 0.12), G(a, h + 0.27, 0.35), G(a, h + 0.25, 0.75)], 0.014, STEEL, 6); b.plate({ o: G(a, h + 0.235, 0.78), x: at.x, y: at.z, z: [0, -1, 0] }, 0, 0, 0.3, 0.13, -0.05, 0.02, 0.04, 0.01, CASE, lit(0xfff1da, 0.6)); }
  if (foot !== undefined && s.y - h - foot > 0.15) { stand(b, { x: o[0], z: o[2], tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz }, -w, w, foot, s.y - h, s.y + h, steelOf(d), d); return; }
  if (s.style === 6 || s.w > 5) { const legs = Math.max(2, Math.round(s.w / 2.2)); for (let i = 0; i < legs; i++) { const a = -w + (i + 0.5) * s.w / legs; b.bar([G(a, -h - 0.4, -0.08), G(a, h, -0.08)], 0.045, STEEL, 8); for (const y of [-h + 0.25, h - 0.25]) b.bar([G(a, y, -0.14), G(a, y, 0.02)], 0.03, STEEL, 6); if (s.style === 6) b.bar([G(a, h - 0.3, -0.08), G(a, -h - 0.4, -1.5)], 0.035, STEEL, 7); } for (const y of [-h * 0.5, h * 0.5]) b.bar([G(-w + 0.1, y, -0.1), G(w - 0.1, y, -0.1)], 0.03, STEEL, 6); }
}
export const formFor = (d: Dice): Form => d.weigh([[5, "box"], [1.4, "pill"], [2.4, "letters"], [1.8, "panel"]] as const);

/** A tower of lit cases at the corner of a building with a tenant on each floor. (x, z) on the wall, `levels` the floors' heights. */
export function tenants(b: Builder, x: number, z: number, nx: number, nz: number, levels: number[], d: Dice) {
  const w = d.range(0.68, 1.0), gap = d.range(0.12, 0.2), n = Math.min(levels.length - 1, 10); if (n < 3) return;
  if (d.chance(0.6)) {
    // Cases of one width in a frame of tubes that carries them all.
    const y0 = levels[1] + d.range(0.2, 0.6), y1 = levels[n] - 0.5, count = Math.max(2, Math.round((y1 - y0) / d.range(1.15, 2.1))), h = (y1 - y0) / count, one = d.chance(0.3) ? d.pick(COLORS) : undefined, P = (o: number, y: number): V3 => [x + nx * o, y, z + nz * o];
    for (let i = 0; i < count; i++) { if (d.chance(0.07)) continue; const text = name(d), tall = [...text].length > 2 && [...text].every(c => c.charCodeAt(0) > 255) && h > w * 1.15; blade(b, x, y0 + (i + 0.5) * h, z, nx, nz, w, h - 0.035, text, one ?? d.pick(COLORS), fontFor(text, d), tall, { gap, thick: 0.2, arms: false, round: 0.035 }); }
    for (const o of [gap - 0.035, gap + w + 0.035]) b.bar([P(o, y0 - 0.12), P(o, y1 + 0.12)], 0.028, STEEL, 8);
    for (const y of [y0 - 0.1, y1 + 0.1]) b.bar([P(-0.02, y), P(gap + w + 0.035, y)], 0.028, STEEL, 8);
    for (let y = y0 + 1.2; y < y1 - 0.5; y += 2.6) b.bar([P(-0.02, y), P(gap, y)], 0.024, STEEL, 6);
    return;
  }
  const round = d.pick([0.05, 0.12, 0.3]);
  for (let k = 1; k + 1 < n; k++) { if (d.chance(0.15)) continue; const h = Math.min(d.range(0.8, 1.15), levels[k + 1] - levels[k] - 0.2), text = name(d), disc = [...text].length <= 2 && d.chance(0.5); blade(b, x, levels[k] + 0.75 + h / 2, z, nx, nz, w, disc ? w : h * 1.5, text, d.pick(COLORS), fontFor(text, d), !disc && [...text].length > 2 && [...text].every(c => c.charCodeAt(0) > 255), { gap, thick: 0.18, round: disc ? 9 : round }); }
}
export const name = (d: Dice) => d.chance(0.55) ? d.pick(TRADES) : d.pick(TRADES.slice(0, 30)) + d.pick(NAMES);
export const colours = (d: Dice) => d.pick(COLORS);
void FONTS;
