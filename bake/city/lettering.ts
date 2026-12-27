// What a sign says besides its name, and how it is set: nobody pays for a board with one word on it. A line of what is sold there, hours,
// a telephone, a mark, a band of another colour. Numbers begin with a digit that no telephone in Tokyo begins with.
import type { Builder, Look } from "./build.ts";
import { Dice } from "./data.ts";
import { write, type Plane } from "./text.ts";

const SOLD: [RegExp, string[]][] = [
  [/薬|ドラッグ|DRUG/, ["処方せん受付", "くすり・化粧品・日用品", "医薬品 健康食品", "免税 TAX FREE"]], [/珈琲|喫茶|CAFE|COFFEE/, ["自家焙煎 COFFEE & TEA", "モーニング 7:00〜11:00", "サンドイッチ・軽食", "全席禁煙 Wi-Fi"]],
  [/ラーメン|中華|餃子/, ["自家製麺", "創業昭和四十八年", "つけ麺・味噌・醤油", "深夜三時まで営業"]], [/居酒屋|焼鳥|酒場|立ち飲み|串|もつ鍋|BAR/, ["炭火焼 生ビール 290円", "宴会承ります 二階席あり", "地酒・焼酎・一品料理", "17:00〜翌3:00"]],
  [/寿司|天ぷら|そば|うどん|とんかつ|きもの/, ["江戸前 昭和三十二年創業", "手打ち 出前承ります", "お昼の定食 11:00〜14:00", "個室・お座敷"]], [/定食|洋食|牛丼|カレー|焼肉|韓国|お好み焼|DINING/, ["ランチ 780円より", "お持ち帰りできます", "大盛無料", "食べ放題 90分"]],
  [/古着|VINTAGE|WEAR|ジーンズ/, ["USED CLOTHING & GOODS", "買取いたします", "メンズ・レディース"]], [/洋品|紳士|TAILOR|靴|帽子/, ["オーダースーツ・お直し", "SINCE 1968", "修理承ります"]], [/書|BOOKS|まんが|文具/, ["本・雑誌・文具", "古本買取 出張無料", "コミック・新刊"]],
  [/美容|理容|SALON|ネイル/, ["カット ¥4,400〜", "HAIR & MAKE", "予約優先 当日受付可"]], [/歯科|眼科|クリニック|鍼灸|整体/, ["一般・小児・矯正 予約制", "診療時間 9:30〜19:00", "土曜診療 各種保険取扱"]], [/不動産|法律|税理士|旅行|英会話|占い/, ["賃貸・売買・管理", "ご相談無料", "お気軽にどうぞ", "入会受付中"]],
  [/質|金券|携帯|電器/, ["高価買取 即日現金", "ブランド・貴金属・時計", "新幹線回数券・商品券", "修理・乗換え受付"]], [/花|青果|酒店|マート|コンビニ|MARKET|雑貨|円/, ["毎日特売", "24時間営業", "お酒・たばこ", "ATM 宅配便"]],
];
const ANY = ["年中無休", "営業時間 10:00〜20:00", "OPEN 11:00 - CLOSE 22:00", "SINCE 1974", "いらっしゃいませ", "定休日 水曜", "二階もございます"], FLOORS = ["B1F", "2F", "3F", "1F・2F", "4F", "5F"];
const phone = (d: Dice) => `TEL 03-1${d.int(9)}${d.int(9)}${d.int(9)}-${d.int(9)}${d.int(9)}${d.int(9)}${d.int(9)}`;
export const small = (d: Dice, text: string): string => { const own = SOLD.find(([r]) => r.test(text))?.[1]; return own && d.chance(0.7) ? d.pick(own) : d.chance(0.4) ? phone(d) : d.pick(ANY); };

export type Set = { font: number; raise: number; vertical: boolean; /** The colours of the ground and of the name, and how a colour looks that is put on this board. */ ground: number; ink: number; look: (hex: number) => Look; /** Its ends are round. */ round?: boolean; /** Both faces of one board say the same. */ key?: number[] };
/** A flat shape on a board: points against the clock. */
function shape(b: Builder, p: Plane, pts: [number, number][], up: number, m: Look) { const at = b.pos.length / 3; for (const [u, v] of pts) b.vertex(p.o[0] + p.tx * u + p.nx * up, p.o[1] + v, p.o[2] + p.tz * u + p.nz * up, p.nx, 0, p.nz, m); for (let i = 1; i + 1 < pts.length; i++) b.idx.push(at, at + i, at + i + 1); }
const round = (u: number, v: number, r: number, n = 24): [number, number][] => Array.from({ length: n }, (_, i) => [u + r * Math.cos(i / n * 6.28318), v + r * Math.sin(i / n * 6.28318)]);
/** The house's mark: a sign of its name in a ring, a disc, a square; hills; two circles. */
function mark(b: Builder, p: Plane, d: Dice, text: string, u: number, v: number, r: number, s: Set, tone: number) {
  const kind = d.weigh([[5, "disc"], [3, "ring"], [3, "square"], [1.4, "hills"], [1.4, "moons"]] as const), c = [...text][0], own = { font: s.font, look: s.look(s.ground), raise: 0.002 }, up = 0.0025, q = r * 0.92;
  if (kind === "disc") { shape(b, p, round(u, v, r), up, s.look(tone)); write(b, { ...p, o: [p.o[0] + p.nx * up, p.o[1], p.o[2] + p.nz * up] }, c, u, v, r * 1.3, r * 1.3, own); }
  else if (kind === "ring") { shape(b, p, round(u, v, r), up, s.look(tone)); shape(b, p, round(u, v, r * 0.86), up * 2, s.look(s.ground)); write(b, { ...p, o: [p.o[0] + p.nx * up * 2, p.o[1], p.o[2] + p.nz * up * 2] }, c, u, v, r * 1.12, r * 1.12, { ...own, look: s.look(tone) }); }
  else if (kind === "square") { shape(b, p, [[u - q, v - q], [u + q, v - q], [u + q, v + q], [u - q, v + q]], up, s.look(tone)); write(b, { ...p, o: [p.o[0] + p.nx * up, p.o[1], p.o[2] + p.nz * up] }, c, u, v, r * 1.4, r * 1.4, own); }
  else if (kind === "hills") { shape(b, p, [[u - r, v - r * 0.7], [u + r * 0.35, v - r * 0.7], [u - r * 0.3, v + r * 0.75]], up, s.look(tone)); shape(b, p, [[u - r * 0.25, v - r * 0.7], [u + r, v - r * 0.7], [u + r * 0.4, v + r * 0.3]], up * 2, s.look(s.ink)); }
  else { shape(b, p, round(u - r * 0.32, v, r * 0.66), up, s.look(tone)); shape(b, p, round(u + r * 0.36, v, r * 0.66), up * 2, s.look(s.ink)); }
}

/** Sets `text` on a board of w by h metres round (u, v). */
export function lettering(b: Builder, p: Plane, text: string, u: number, v: number, w: number, h: number, s: Set) {
  const d = new Dice(...s.key ?? [p.o[0] + p.tx * u, v, p.o[2] + p.tz * u], 259), W = w * (s.round ? 0.8 : 0.9), light = (s.ground >> 8 & 255) > 120, tone = d.pick(light ? [0xc8281e, 0x1d57a8, 0x1f7a4a, 0xe07a1e, s.ink] : [0xe9c46a, 0xffffff, 0xe8e2d0, s.ink]), name = (U: number, V: number, wide: number, tall: number) => write(b, p, text, U, V, wide, tall, { font: s.font, look: s.look(s.ink), raise: s.raise, vertical: s.vertical }), say = (t: string, U: number, V: number, wide: number, tall: number, c = s.ink) => write(b, p, t, U, V, wide, tall, { font: d.chance(0.8) ? 3 : 1, look: s.look(c), raise: 0.0025 });
  const band = (v0: number, v1: number, c: number) => shape(b, p, [[u - w * 0.485, v0], [u + w * 0.485, v0], [u + w * 0.485, v1], [u - w * 0.485, v1]], 0.0015, s.look(c)), LEAST = 0.05;
  if (s.vertical) {
    // From above: a mark, the name, what floor.
    let top = v + h * 0.46, low = v - h * 0.46; const tile = Math.min(w * 0.8, h * 0.2);
    if (h > w * 2.4 && d.chance(0.34)) { mark(b, p, d, text, u, top - tile * 0.5, tile * 0.42, s, tone); top -= tile * 1.12; }
    if (h > w * 2 && d.chance(0.55)) { const H = Math.min(tile * 0.62, 0.34); if (d.chance(0.5)) { shape(b, p, [[u - w * 0.42, low], [u + w * 0.42, low], [u + w * 0.42, low + H], [u - w * 0.42, low + H]], 0.0015, s.look(tone)); say(d.pick(FLOORS), u, low + H / 2, w * 0.6, H * 0.72, s.ground); } else { say(d.chance(0.5) ? d.pick(FLOORS) : small(d, text).slice(0, 6), u, low + H / 2, w * 0.76, H * 0.7, d.chance(0.5) ? tone : s.ink); } low += H * 1.25; }
    name(u, (top + low) / 2, w * 0.82, top - low); return;
  }
  const r = w / h, line = h * 0.17, can = line > LEAST, how = d.weigh([[1.6, "plain"], [can ? 3.2 : 0, "under"], [r > 2 ? 2 : 0, "mark"], [r > 3.4 && h * 0.2 > LEAST ? 1.8 : 0, "side"], [can && !s.round ? 1.2 : 0, "band"], [can ? 0.9 : 0, "over"]] as const);
  if (how === "under") { name(u, v + h * 0.1, W, h * 0.54); say(small(d, text), u, v - h * 0.3, W * 0.8, line, d.chance(0.4) ? tone : s.ink); }
  else if (how === "over") { say(small(d, text), u, v + h * 0.31, W * 0.7, line * 0.9, d.chance(0.5) ? tone : s.ink); name(u, v - h * 0.1, W, h * 0.54); }
  else if (how === "band") { const c = tone === s.ground ? s.ink : tone; band(v - h * 0.47, v - h * 0.2, c); say(small(d, text), u, v - h * 0.335, W * 0.86, h * 0.19, s.ground); name(u, v + h * 0.14, W, h * 0.54); }
  else if (how === "mark") { const R = h * 0.33, U = u - w * (s.round ? 0.4 : 0.47) + R + h * 0.12, left = U + R + h * 0.1, right = u + w * (s.round ? 0.42 : 0.47), M = (left + right) / 2; mark(b, p, d, text, U, v, R, s, tone); if (can && d.chance(0.5)) { name(M, v + h * 0.1, right - left, h * 0.5); say(small(d, text), M, v - h * 0.29, (right - left) * 0.8, line); } else name(M, v, right - left, h * 0.64); }
  else if (how === "side") { const M = u - w * 0.17; name(M, v, w * 0.54, h * 0.66); const X = u + w * 0.3, sw = w * 0.3; say(small(d, text), X, v + h * 0.17, sw, h * 0.2, tone); say(phone(d), X, v - h * 0.17, sw, h * 0.2); }
  else name(u, v, W * 0.96, h * 0.7);
}
/** Years in the sun: some boards are paler than they were. */
export const aged = (hex: number, d: Dice): number => { if (!d.chance(0.45)) return hex; const t = d.range(0.05, 0.3), to = [0xb8, 0xb4, 0xa8]; return [16, 8, 0].reduce((o, s, i) => o | Math.round((hex >> s & 255) * (1 - t) + to[i] * t) << s, 0); };
