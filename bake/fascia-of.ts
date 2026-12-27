// Which of the printed boards (fascia.ts draws them) goes over a shop.
import { FIRMS } from "./kit/numbers.ts";

export const SIDE = 1024;
/** Strips of a sheet: how many lie over one another, and how wide they are by their height. */
export const SHAPES = [{ rows: 8, high: 128 }, { rows: 5, high: 192 }, { rows: 4, high: 256 }] as const;
/** What is on a board says what its shop sells. In the order of the boards. */
export const TRADES = [/ラーメン|中華|麺/, /餃子|定食|うどん|そば|お好み焼/, /居酒屋|酒場|焼鳥|串|もつ|立ち飲み|スナック|韓国/, /BAR|ダーツ/, /喫茶|珈琲|CAFE|COFFEE/, /DINING|洋食|焼肉|カレー/, /寿司/, /歯科|眼科|皮膚科|クリニック|内科/, /整体|鍼灸|占い|薬/, /不動産/, /カラオケ|まんが|麻雀/, /美容|SALON|ネイル/, /金券|質|携帯|写真|旅行/, /英会話|法律|税理士|学|GYM/];
/** The strip for a board that says `text` and is `r` times as wide as high: its sheet, and its place there as uv has it. A printer stretches what he has by a quarter at most. */
export function fascia(text: string, r: number): { sheet: number; uv: [number, number, number, number] } | undefined {
  const kind = TRADES.findIndex(k => k.test(text)); if (kind < 0) return undefined; let best = -1, off = 0.24, sheet = FIRMS + 1, at = 0;
  SHAPES.forEach((s, i) => { const q = Math.abs(Math.log(r * s.high / SIDE)); if (q < off) { off = q; best = i; at = sheet; } sheet += Math.ceil(TRADES.length / s.rows); }); if (best < 0) return undefined;
  const s = SHAPES[best], row = kind % s.rows, h = s.high / SIDE, e = 0.5 / SIDE; return { sheet: at + Math.floor(kind / s.rows), uv: [e, 1 - (row + 1) * h + e, 1 - e, 1 - row * h - e] };
}
