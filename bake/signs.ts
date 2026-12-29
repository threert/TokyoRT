// node bake/signs.ts <out>: the pictures of the city, drawn here: posters and billboards, packages, book spines, magazine
// covers, menus, notices. Names and products are made up. One layer of 1024 pixels each; layers.ts says which is which.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { Dice } from "./city/data.ts";
import { pathOf } from "./city/text.ts";
import { menuLine } from "./menu.ts";
import { bc7 } from "./bc7.ts";
import { CALM, POSTERS, SHEETS } from "./layers.ts";
import { PHOTOS, SHOWS } from "./photos.ts";
import { draw, label } from "./packs.ts";
import { FIRMS, KINDS, PLATES as NUMBERS, STRIPE } from "./kit/numbers.ts";
import { campaigns } from "./campaigns.ts";
import { fascias } from "./fascia.ts";
import { retailArt } from "./retail-art.ts";
import { districtName } from "../src/survey/lamps.ts";
import { SPECIALTIES } from "./shop-cards.ts";
import { shopArt } from "./shop-art.ts";
import { DISPLAYS } from "./display-cards.ts";
import { displayArt } from "./display-art.ts";
import { MARKET } from "./market-labels.ts";
import { marketArt } from "./market-art.ts";
import { directoryArt } from "./arcade-art.ts";
import { DIRECTORY, directoryPages } from "./arcade-cards.ts";
import { STOCK } from "./retail-cards.ts";

const S = 1024, out = process.argv[2] ?? "city";
mkdirSync(out, { recursive: true });
type Ink = [string, string, string, string];
/** Ground, main, second, accent. */
const INKS: Ink[] = [["#e8412c", "#fff6e6", "#ffd23f", "#1c1c1c"], ["#0d1b3e", "#ffffff", "#ff4f79", "#37d5d6"], ["#f7f3e8", "#1f1f1f", "#d9332b", "#8f8a7c"], ["#ffd60a", "#111111", "#e5383b", "#ffffff"], ["#0a7d5a", "#fffbe9", "#f9c74f", "#06382a"], ["#2b2d42", "#edf2f4", "#ef233c", "#8d99ae"], ["#f3c6d3", "#5b1a38", "#ffffff", "#d6336c"], ["#143d8c", "#ffffff", "#ffd43b", "#74c0fc"], ["#f4a261", "#2a1a12", "#fff3e2", "#c1440e"], ["#101010", "#f2f2f2", "#c9a227", "#6d6d6d"], ["#d7ecf5", "#12324a", "#ff6b35", "#ffffff"], ["#5f0f40", "#ffe6c7", "#fb8b24", "#9a031e"]];
const txt = (s: string, x: number, y: number, w: number, h: number, font: number, fill: string, o: { v?: boolean; align?: "left" | "middle"; stroke?: string; sw?: number; fit?: boolean } = {}) => `<path d="${pathOf(s, x, y, w, h, font, o)}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw ?? 8}" stroke-linejoin="round" paint-order="stroke"` : ""}/>`;
const rect = (x: number, y: number, w: number, h: number, f: string, r = 0, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${more}/>`, circle = (x: number, y: number, r: number, f: string, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${more}/>`, oval = (x: number, y: number, a: number, b: number, f: string, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${more}/>`;
let ids = 0;
const fade = (from: string, to: string, x2 = 0, y2 = 1) => { const id = `g${ids++}`; return { def: `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`, url: `url(#${id})` }; };
const burst = (x: number, y: number, r: number, n: number, f: string) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, b = (i + 0.5) / n * 2 * Math.PI; return `<path d="M${x} ${y}L${x + r * Math.cos(a)} ${y + r * Math.sin(a)}L${x + r * Math.cos(b)} ${y + r * Math.sin(b)}Z" fill="${f}"/>`; }).join("");
const star = (x: number, y: number, r: number, n: number, k: number, f: string) => `<path d="M${Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, q = i % 2 ? r * k : r; return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; }).join("L")}Z" fill="${f}"/>`;
const dots = (x: number, y: number, w: number, h: number, step: number, f: string, size: (u: number, v: number) => number) => { let o = ""; for (let b = 0; b < h; b += step) for (let a = 0; a < w; a += step) { const r = size(a / w, b / h) * step * 0.6; if (r > 0.8) o += circle(x + a, y + b, +r.toFixed(1), f); } return o; };

const FOOD = ["濃厚とんこつ", "旨辛味噌", "特製中華そば", "煮干し醤油", "魚介つけ麺", "鶏白湯"], BRANDS = ["ミナモ", "ソラリス", "トモエ", "アサギリ", "ヒバリ", "カナデ", "シグレ", "ルミナ", "コダマ", "ホノカ"], CATCH = ["今日を、もっと軽く。", "この街で、会おう。", "夜は、これから。", "いつもの一杯。", "未来は、手のひらに。", "旅に出よう。", "ひとくち、しあわせ。", "音が、近い。"];
/** Posters: the middle 60 per cent carries what matters, since boards crop them. */
const POSTER: ((d: Dice, c: Ink) => string)[] = [
  // A bowl of ramen from above.
  (d, c) => { const g = fade(c[0], "#00000000"); return `<defs>${g.def}</defs>` + rect(0, 0, S, S, c[0]) + burst(512, 640, 900, 24, c[2] + "30") + oval(512, 672, 372, 364, "#00000050") + circle(512, 650, 360, "#8e1f16") + circle(512, 650, 332, "#f2ead8") + circle(512, 650, 306, "#b9793a") + circle(512, 650, 306, "#d99a4e", 'opacity="0.6"') + Array.from({ length: 26 }, (_, i) => `<path d="M${280 + d.range(-10, 40)} ${520 + i * 11}C${400 + d.range(-40, 40)} ${440 + i * 14} ${600 + d.range(-40, 40)} ${640 + i * 6} ${740 + d.range(-30, 20)} ${540 + i * 10}" fill="none" stroke="#f1d18a" stroke-width="9"/>`).join("") + [[400, 560], [470, 500], [640, 760]].map(([x, y]) => circle(x, y, 74, "#8a4a2e") + circle(x, y, 60, "#c98a68") + circle(x + 10, y - 6, 34, "#e2b39a")).join("") + oval(640, 560, 62, 54, "#fffaf0") + circle(644, 562, 30, "#f08a1d") + rect(700, 560, 120, 170, "#17231a", 6, 'transform="rotate(14 760 640)"') + Array.from({ length: 40 }, () => circle(512 + d.range(-190, 190), 650 + d.range(-190, 190), 9, d.chance(0.5) ? "#5fae3c" : "#8fd05a")).join("") + txt(d.pick(FOOD), 512, 175, 900, 210, 0, c[1], { stroke: "#1a1008", sw: 22 }) + rect(70, 880, 330, 96, c[2], 12) + txt(`${d.pick([780, 850, 920, 980])}円`, 235, 928, 290, 74, 0, "#1a1008"); },
  // A tall glass and a word.
  (d, c) => { const g = fade("#ffb703", "#fb8500"), h = fade(c[0], c[3], 1, 1), b = d.pick(BRANDS); return `<defs>${g.def}${h.def}</defs>` + rect(0, 0, S, S, h.url) + dots(0, 560, S, 464, 26, "#ffffff40", (u, v) => v * (0.6 + 0.4 * Math.sin(u * 9))) + `<path d="M330 330L700 330L655 930L375 930Z" fill="${g.url}"/><path d="M330 330L700 330L692 440L338 440Z" fill="#fffdf5"/>` + Array.from({ length: 9 }, (_, i) => circle(350 + i * 42, 330 - (i % 3) * 16, 40, "#fffdf5")).join("") + Array.from({ length: 60 }, () => circle(d.range(400, 640), d.range(470, 900), d.range(2, 6), "#fff6cf")).join("") + `<path d="M362 460L390 900" stroke="#ffffff90" stroke-width="16"/>` + txt(b, 512, 140, 860, 200, 0, c[1]) + txt(d.pick(["プレミアム生", "キレ、極まる。", "新発売"]), 860, 610, 120, 640, 2, c[1], { v: true }); },
  // Mountains and a sun.
  (d, c) => { const g = fade("#ff9e6d", "#ffe3c2"), y = 560; void c; return `<defs>${g.def}</defs>` + rect(0, 0, S, S, g.url) + circle(700, 360, 130, "#fff4e0") + `<path d="M0 ${y + 200}L380 ${y - 190}Q430 ${y - 230} 480 ${y - 190}L860 ${y + 200}Z" fill="#5a6f9e"/><path d="M312 ${y - 122}L380 ${y - 190}Q430 ${y - 230} 480 ${y - 190}L552 ${y - 118}L500 ${y - 90}L450 ${y - 130}L400 ${y - 84}L360 ${y - 110}Z" fill="#ffffff"/>` + [["#3e5478", 0], ["#2c3d5c", 90], ["#1b2740", 180]].map(([f, o]) => `<path d="M0 ${y + 160 + Number(o)}${Array.from({ length: 12 }, (_, i) => `Q${i * 90 + 45} ${y + 100 + Number(o) + d.range(-30, 30)} ${(i + 1) * 90} ${y + 160 + Number(o) + d.range(-20, 20)}`).join("")}L1100 1024L0 1024Z" fill="${f}"/>`).join("") + txt(d.pick(["旅に出よう。", "秋の信州", "富士へ、二時間。", "北へ。"]), 512, 150, 860, 170, 5, "#2a1c2c") + txt("東京発 往復 12,800円より", 512, 950, 760, 60, 2, "#ffffff"); },
  // A great number: a sale.
  (d, c) => rect(0, 0, S, S, c[0]) + burst(512, 520, 1000, 18, c[2] + "55") + star(512, 540, 400, 22, 0.86, c[1]) + txt(`${d.pick([30, 50, 70, 80])}%`, 512, 520, 640, 330, 0, c[0]) + txt("OFF", 512, 720, 300, 130, 0, c[3]) + txt(d.pick(["決算セール", "冬の大感謝祭", "歳末大売出し", "半期に一度"]), 512, 130, 900, 160, 3, c[1], { stroke: c[3], sw: 18 }) + rect(0, 930, S, 94, c[3]) + txt("本日より 各階にて開催中", 512, 977, 860, 58, 2, c[1]),
  // City at night: a film.
  (d, c) => { const g = fade("#0b1030", d.pick(["#d1495b", "#3a86a8", "#b5651d"])); void c; let w = ""; for (let k = 0; k < 3; k++) for (let x = -20; x < S; x += 60 + k * 22) { const h = d.range(180, 460) - k * 60; w += rect(x, 860 - h, 56 + k * 20, h + 200, ["#1c2145", "#12152f", "#080a18"][k]); for (let i = 0; i < 8; i++) if (d.chance(0.5)) w += rect(x + 8 + d.int(4) * 11, 880 - h + d.int(20) * 20, 7, 10, d.pick(["#ffd98a", "#ffefc4", "#8fd3ff"])); } return `<defs>${g.def}</defs>` + rect(0, 0, S, S, g.url) + circle(512, 430, 190, "#ffe9c9", 'opacity="0.85"') + w + `<path d="M480 900Q490 700 512 660Q534 700 544 900Z" fill="#050509"/>` + circle(512, 640, 26, "#050509") + txt(d.pick(["夜行列車", "午前零時の街", "最後の信号", "東京、雨のち"]), 512, 215, 880, 190, 5, "#ffffff") + txt("全国ロードショー", 512, 965, 520, 56, 2, "#ffffff"); },
  // A phone.
  (d, c) => { const g = fade(c[3], c[0], 1, 1); return `<defs>${g.def}</defs>` + rect(0, 0, S, S, g.url) + circle(760, 340, 420, "#ffffff18") + circle(860, 700, 300, "#ffffff14") + `<g transform="rotate(-12 640 600)">` + rect(470, 250, 350, 700, "#111", 52) + rect(484, 264, 322, 672, "#f6f8fb", 42) + Array.from({ length: 20 }, (_, i) => rect(512 + i % 4 * 68, 340 + Math.floor(i / 4) * 80, 50, 50, d.pick(["#ff6b6b", "#4dabf7", "#51cf66", "#ffd43b", "#845ef7", "#ff922b"]), 13)).join("") + rect(512, 800, 266, 70, "#e3e8ef", 20) + `</g>` + txt(d.pick(["未来は、", "つながる、", "速さが、"]), 250, 260, 400, 130, 2, c[1]) + txt(d.pick(["手のひらに。", "もっと先へ。", "ちがう。"]), 270, 420, 440, 130, 2, c[1]) + txt(`月額 ${d.pick(["980", "1,480", "2,178"])}円`, 230, 900, 360, 90, 3, c[2]); },
  // Coffee.
  (d) => { const bg = d.pick(["#efe3d0", "#d9c3a5", "#34251c"]), ink = bg === "#34251c" ? "#f3e6d2" : "#33221a"; return rect(0, 0, S, S, bg) + oval(520, 770, 330, 60, "#00000030") + `<path d="M280 470H760V600Q760 780 640 780H400Q280 780 280 600Z" fill="#fbf8f2"/>` + `<path d="M760 520Q880 510 870 610Q860 690 740 690" fill="none" stroke="#fbf8f2" stroke-width="34"/>` + oval(520, 470, 240, 52, "#e9e2d6") + oval(520, 476, 214, 42, "#6b4128") + `<path d="M440 474Q520 440 600 474Q520 512 440 474M520 452V498" fill="none" stroke="#e7cfae" stroke-width="13"/>` + [430, 520, 610].map(x => `<path d="M${x} 400Q${x - 36} 350 ${x} 305T${x} 210" fill="none" stroke="${ink}" stroke-width="9" opacity="0.35"/>`).join("") + txt(d.pick(["いつもの一杯。", "深煎り", "朝の珈琲"]), 512, 130, 800, 130, 6, ink) + txt("TOKYO ROAST COFFEE", 512, 900, 620, 58, 3, ink); },
  // Type and shapes: an exhibition, a concert.
  (d, c) => { let g = ""; for (let i = 0; i < 9; i++) { const x = d.range(0, S), y = d.range(260, 860), r = d.range(60, 210), f = d.pick([c[1], c[2], c[3]]); g += d.pick([() => circle(x, y, r, f), () => rect(x - r, y - r / 3, r * 2, r * 0.66, f, 0, `transform="rotate(${d.int(8) * 45} ${x} ${y})"`), () => circle(x, y, r, "none", `stroke="${f}" stroke-width="${d.range(14, 44).toFixed(0)}"`), () => `<path d="M${x} ${y - r}L${x + r} ${y + r}L${x - r} ${y + r}Z" fill="${f}"/>`])(); } return rect(0, 0, S, S, c[0]) + g + rect(60, 60, 904, 170, c[0]) + txt(d.pick(["形と音", "都市の余白", "光をほどく展", "東京音楽祭"]), 512, 145, 860, 150, 2, c[1]) + rect(60, 880, 904, 96, c[0]) + txt(`${d.pick([10, 11, 12])}.${d.range(1, 28).toFixed(0)}—${d.pick(["新宿芸術館", "東口ホール", "都立美術館"])}`, 512, 928, 840, 66, 2, c[1]); },
  // Halftone face-like discs and a loud name: a game.
  (d, c) => rect(0, 0, S, S, c[3]) + dots(0, 0, S, S, 30, c[0], (u, v) => Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.55) * 1.7)) + star(512, 560, 330, 8, 0.45, c[2]) + star(512, 560, 210, 8, 0.45, c[1]) + `<g transform="rotate(-8 512 300)">` + txt(d.pick(["爆走パズル", "星界の剣", "ネコ将軍", "ダンジョン横丁"]), 512, 290, 920, 230, d.pick([7, 8, 0]), c[1], { stroke: "#101018", sw: 34 }) + `</g>` + rect(180, 850, 664, 110, "#101018", 55) + txt("好評配信中！", 512, 905, 560, 84, 0, "#ffffff"),
  // Plain notices of a loan, a school, a clinic.
  (d, c) => rect(0, 0, S, S, c[1]) + rect(0, 0, S, 300, c[0]) + txt(d.pick(["駅前英会話", "東口クリニック", "新宿不動産", "個別指導 学進"]), 512, 150, 900, 170, 1, c[1]) + ["入会金 0円", "土日も受付", "駅より徒歩1分", "初回無料"].map((t, i) => circle(130, 420 + i * 125, 26, c[2]) + txt(t, 200, 420 + i * 125, 700, 90, 3, "#1b1b1b", { align: "left" })).join("") + rect(60, 890, 904, 100, c[2], 14) + txt(`0120-${d.int(900) + 100}-${d.int(900) + 100}`, 512, 940, 800, 84, 0, "#ffffff"),
  // Cosmetics: soft light and a bottle.
  (d) => { const g = fade(...d.pick([["#fbe3e8", "#e7b7c8"], ["#e8e4f7", "#b9b1e0"], ["#f7f1e3", "#e0cfa6"]] as [string, string][])), m = fade("#ffffff", "#c9b8bf", 1, 0); return `<defs>${g.def}${m.def}</defs>` + rect(0, 0, S, S, g.url) + Array.from({ length: 14 }, () => circle(d.range(0, S), d.range(0, S), d.range(20, 130), "#ffffff", `opacity="${d.range(0.08, 0.3).toFixed(2)}"`)).join("") + rect(430, 420, 170, 420, m.url, 28) + rect(466, 330, 98, 100, "#c8a35a", 10) + txt(d.pick(BRANDS.slice(5)), 515, 640, 130, 60, 2, "#6b4a55") + oval(515, 850, 160, 20, "#00000020") + txt(d.pick(["素肌、ひかる。", "うるおい、朝まで。", "透明を、まとう。"]), 800, 520, 120, 760, 5, "#5a3a48", { v: true }) + txt("NEW", 200, 190, 220, 110, 5, "#5a3a48"); },
  // Karaoke, manga café: a table of prices.
  (d, c) => rect(0, 0, S, S, c[0]) + txt(d.pick(["カラオケ歌広間", "まんが喫茶ミライ", "ボウリング東口"]), 512, 130, 920, 170, 0, c[2], { stroke: c[3], sw: 16 }) + rect(60, 250, 904, 560, "#ffffff", 18) + ["30分 150円", "フリー 980円", "ナイトパック 1,680円", "学生 20%引"].map((t, i) => txt(t, 110, 330 + i * 132, 800, 100, i % 2 ? 3 : 1, i === 2 ? "#d3202a" : "#1b1b1b", { align: "left" })).join("") + txt("24時間営業 年中無休", 512, 910, 880, 110, 1, c[1]),
];
const bright = ["#e63946", "#f4a100", "#ffd400", "#2a9d3f", "#0077b6", "#48bfe3", "#8338ec", "#ff5d8f", "#ffffff", "#f5efe0", "#1d3557", "#6a4c2f", "#111111", "#9bd770"];
const goods = (from: number) => (d: Dice) => { let i = from; return grid(d, 8, 6, (x, y, w, h) => draw(i++, x, y, w, h, { rect, circle, oval, txt })); };
const grid = (d: Dice, cols: number, rows: number, f: (x: number, y: number, w: number, h: number) => string) => { void d; let o = ""; const w = S / cols, h = S / rows; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) o += f(i * w, j * h, w, h); return o; };
const small = Object.fromEntries(await Promise.all(PHOTOS.map(async p => [p.id, (await sharp(join(import.meta.dirname, `photos/${p.id}.jpg`)).resize(400, 400, { fit: "inside" }).jpeg({ quality: 85 }).toBuffer()).toString("base64")]))) as Record<string, string>;
const WEEKLY = ["週刊東口", "月刊建築", "うまい店", "旅路", "ファッション", "鉄道の友", "猫びより", "音楽室", "カメラ", "将棋", "暮らし", "TRAIL", "EDIT", "散歩道"];
/** What a shop has written on its board this morning: by hand, some of it larger and in colour, a drawing in what room was left, wiped and written over many times. */
const TODAY: { head: string; under?: string; lines: [string, string][]; foot: string; draws: "cup" | "fish" | "mug" | "cake" | "bowl" | "way" | "leaf" }[] = [
  { head: "本日のランチ", under: "11:30-14:30", lines: [["日替わり定食", "850"], ["チキン南蛮", "920"], ["焼きさば", "880"], ["カレー", "780"]], foot: "ごはん大盛り無料！", draws: "bowl" },
  { head: "おすすめ", under: "本日入荷", lines: [["かつおのたたき", "780"], ["あじフライ", "520"], ["ぶり大根", "640"], ["厚揚げ", "380"], ["生ビール", "390"]], foot: "お一人様 大歓迎", draws: "fish" },
  { head: "Coffee", under: "& Cake", lines: [["ブレンド", "420"], ["カフェラテ", "500"], ["チーズケーキ", "480"], ["セットで", "-50"]], foot: "テイクアウトOK", draws: "cup" },
  { head: "BAR", under: "2F  OPEN 18:00", lines: [["ハイボール", "450"], ["グラスワイン", "600"], ["ノーチャージ", ""]], foot: "階段を上がってすぐ", draws: "way" },
  { head: "Hair & Spa", under: "当日予約 OK", lines: [["カット", "4,400"], ["カラー", "6,600"], ["ヘッドスパ", "3,300"]], foot: "お気軽にどうぞ", draws: "leaf" },
  { head: "昼飲み", under: "15時から！", lines: [["生中", "290"], ["焼きとん 1本", "120"], ["もつ煮込み", "420"], ["枝豆", "250"], ["ポテサラ", "320"]], foot: "ハッピーアワー 〜18:00", draws: "mug" },
  { head: "本日のケーキ", lines: [["いちごショート", "520"], ["モンブラン", "560"], ["プリン", "380"], ["紅茶セット", "+300"]], foot: "売切れごめんなさい", draws: "cake" },
  { head: "らーめん", under: "営業中", lines: [["しょうゆ", "800"], ["みそ", "880"], ["チャーシュー", "1,050"], ["半ライス", "100"]], foot: "食券をお求めください", draws: "bowl" },
];
const chalked = (d: Dice, X: number, Y: number, W: number, H: number, t: typeof TODAY[number]): string => {
  const white = "#e9e6dc", hue = d.pick(["#f3d466", "#f0a3b4", "#9fd8c2", "#f6b26b"]), other = d.pick(["#a9cbe8", "#f3d466", "#f0a3b4"]), id = `c${ids++}`, X0 = X + W * 0.1, w = W * 0.8, u = W / 256;
  const say = (s: string, x: number, y: number, a: number, h: number, c: string, align: "left" | "middle" = "middle") => `<g transform="rotate(${d.range(-2.2, 1.6).toFixed(2)} ${x} ${y})">${txt(s, x, y, a, h, 9, c, { align })}</g>`, line = (path: string, c: string, k = 3) => `<path d="${path}" fill="none" stroke="${c}" stroke-width="${k * u}" stroke-linecap="round" stroke-linejoin="round"/>`;
  let o = "", y = Y + H * 0.085; const wiped = Array.from({ length: 9 }, () => `<ellipse cx="${X + d.range(0.1, 0.9) * W}" cy="${Y + d.range(0.05, 0.95) * H}" rx="${d.range(20, 80) * u}" ry="${d.range(8, 26) * u}" fill="#d8d6cc" opacity="${d.range(0.05, 0.16).toFixed(3)}" transform="rotate(${d.range(-24, 24).toFixed(0)} ${X + W / 2} ${Y + H / 2})"/>`).join("");
  o += say(t.head, X + W / 2, y, w, H * 0.095, d.chance(0.6) ? hue : white); y += H * 0.062; o += line(`M${X0 + d.range(0, 16) * u} ${y}q${w * 0.25} ${d.range(-6, 6) * u} ${w * 0.48} 0t${w * 0.42} ${d.range(-4, 4) * u}`, d.chance(0.5) ? white : other, 2.6); y += H * 0.04;
  if (t.under) { o += say(t.under, X + W / 2, y, w * 0.8, H * 0.05, white); y += H * 0.062; } y += H * 0.012;
  const pitch = Math.min(H * 0.088, H * 0.42 / t.lines.length);
  for (const [i, [what, cost]] of t.lines.entries()) { const c = i === 1 && d.chance(0.5) ? other : white, x = X0 + d.range(-3, 5) * u; o += say(what, x, y, cost ? w * 0.6 : w, pitch * d.range(0.56, 0.68), c, "left"); if (cost) o += say(cost.startsWith("+") || cost.startsWith("-") ? `${cost}円` : `${cost}円`, X0 + w * d.range(0.69, 0.73), y + d.range(-2, 2) * u, w * 0.3, pitch * 0.55, d.chance(0.25) ? hue : c, "left"); y += pitch; }
  const cx = X + W * d.range(0.36, 0.64), cy = Math.min(Y + H * 0.8, y + H * 0.085), r = 36 * u, P = (a: [number, number][]) => a.map(([x, v], i) => `${i ? "L" : "M"}${(cx + x * r).toFixed(1)} ${(cy + v * r).toFixed(1)}`).join("");
  o += ({
    cup: () => line(`M${cx - r} ${cy - r * 0.4}q${r * 0.05} ${r * 1.2} ${r * 0.9} ${r * 1.2}q${r * 0.9} 0 ${r} ${-r * 1.2}z`, white) + line(`M${cx + r * 0.9} ${cy - r * 0.2}q${r * 0.7} 0 ${r * 0.2} ${r * 0.7}`, white) + [-0.4, 0.1, 0.55].map(q => line(`M${cx + q * r} ${cy - r * 0.6}q${r * 0.25} ${-r * 0.3} 0 ${-r * 0.55}`, other, 2)).join(""),
    fish: () => line(`M${cx - r * 1.5} ${cy}q${r * 1.2} ${-r * 1.1} ${r * 2.3} 0l${r * 0.6} ${-r * 0.5}l${-r * 0.1} ${r}l${-r * 0.5} ${-r * 0.5}q${-r * 1.1} ${r * 1.1} ${-r * 2.3} 0`, other) + circle(cx - r * 1.0, cy - r * 0.08, 2.4 * u, white) + line(`M${cx - r * 0.5} ${cy - r * 0.4}q${r * 0.25} ${r * 0.4} 0 ${r * 0.8}`, white, 2),
    mug: () => line(P([[-0.8, -0.8], [-0.7, 1], [0.5, 1], [0.6, -0.8]]), white) + line(`M${cx + r * 0.6} ${cy - r * 0.4}q${r * 0.8} 0 ${r * 0.55} ${r * 0.9}l${-r * 0.55} ${r * 0.1}`, white) + line(`M${cx - r * 0.95} ${cy - r * 0.8}q${r * 0.2} ${-r * 0.6} ${r * 0.55} ${-r * 0.2}q${r * 0.25} ${-r * 0.6} ${r * 0.6} ${-r * 0.05}q${r * 0.5} ${-r * 0.3} ${r * 0.45} ${r * 0.3}`, hue),
    cake: () => line(P([[-1.1, 0.3], [0.9, -0.5], [1.1, 0.3], [-1.1, 0.3], [-1.1, 0.95], [1.1, 0.95], [1.1, 0.3]]), white) + line(P([[-1.0, 0.62], [1.05, 0.62]]), hue) + circle(cx + r * 0.35, cy - r * 0.5, r * 0.2, "#e46a6a"),
    bowl: () => line(`M${cx - r * 1.2} ${cy}q${r * 0.2} ${r * 1.1} ${r * 1.2} ${r * 1.1}q${r} 0 ${r * 1.2} ${-r * 1.1}z`, white) + [-0.5, 0, 0.5].map(q => line(`M${cx + q * r} ${cy - r * 0.25}q${r * 0.3} ${-r * 0.3} 0 ${-r * 0.6}t0 ${-r * 0.5}`, other, 2)).join(""),
    way: () => line(P([[-1.2, 0.8], [-0.6, 0.8], [-0.6, 0.35], [0, 0.35], [0, -0.1], [0.6, -0.1], [0.6, -0.6], [1.2, -0.6]]), white) + line(P([[0.75, -1.1], [1.25, -0.62], [0.75, -0.2]]), hue, 4),
    leaf: () => line(`M${cx - r} ${cy + r * 0.6}q${r * 0.1} ${-r * 1.5} ${r * 1.9} ${-r * 1.4}q${r * 0.1} ${r * 1.6} ${-r * 1.9} ${r * 1.4}l${r * 1.1} ${-r * 0.8}`, "#9fd8a4"),
  })[t.draws]();
  o += say(t.foot, X + W / 2, Y + H * 0.925, w * 0.96, H * 0.046, d.chance(0.5) ? hue : white);
  // Chalk skips over the grain of the board.
  return `<defs><filter id="${id}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="${d.int(90)}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${(3.4 * u).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="s"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 -5.5 0 3.9" result="m"/><feComposite in="s" in2="m" operator="in"/></filter></defs>` + rect(X, Y, W, H, d.pick(["#262a28", "#24302b", "#222326", "#2b2622"])) + `<defs><filter id="${id}w" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="${(11 * u).toFixed(1)}"/></filter></defs><svg x="${X}" y="${Y}" width="${W}" height="${H}" viewBox="${X} ${Y} ${W} ${H}"><g filter="url(#${id}w)"><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="#d8d6cc" opacity="0.02"/>${wiped}</g></svg>` + `<g filter="url(#${id})"><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="none"/>${o}</g>`;
};
const SHEET: Record<keyof typeof SHEETS, (d: Dice) => string> = {
  packs: d => goods(0)(d), packs2: d => goods(48)(d),
  bottles: d => { let i = 0; return grid(d, 8, 4, (x, y, w, h) => label(i++, x, y, w, h, { rect, circle, oval, txt })); },
  spines: d => { let o = rect(0, 0, S, S, "#222"); for (let j = 0; j < 6; j++) { let x = 0; while (x < S) { const w = d.range(14, 34), h = d.range(140, 168), a = d.pick([...bright, "#d9cdb0", "#7a8c99", "#94472f", "#e8e8e4"]), y = j * 170 + 170 - h; o += rect(x, y, w - 1, h, a) + rect(x, y + h * 0.82, w - 1, h * 0.05, "#00000040") + (w > 17 ? txt(d.pick(["夜の街", "経済学入門", "東京案内", "英単語", "料理の基本", "写真集", "短編集", "時刻表", "数学", "猫の手帖", "建築史", "星図"]), x + w / 2, y + h * 0.42, w * 0.6, h * 0.66, d.pick([1, 3, 5]), ["#111111", "#1d3557", "#6a4c2f", "#0077b6", "#8338ec", "#e63946", "#94472f"].includes(a) ? "#f4f4f0" : "#1a1a1a", { v: true }) : ""); x += w; } } return o; },
  covers: d => { let i = d.int(PHOTOS.length); return grid(d, 6, 4, (x, y, w, h) => { const c = d.pick(INKS), q = PHOTOS[(i += 7) % PHOTOS.length], drawn = d.chance(0.2), on = drawn ? c[1] : q.ink === 0xffffff ? "#ffffff" : d.pick(["#c8202a", "#1c2430", "#1d4f8a"]); return (drawn ? rect(x, y, w, h, c[0]) + star(x + w * 0.5, y + h * 0.62, w * 0.36, 9, 0.6, c[2]) : `<svg x="${x}" y="${y}" width="${w}" height="${h}"><image width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${small[q.id]}"/></svg>`) + (d.chance(0.3) ? rect(x, y, w, h * 0.23, drawn ? c[3] : c[0]) + txt(d.pick(WEEKLY), x + w / 2, y + h * 0.13, w * 0.88, h * 0.16, d.pick([0, 1, 2, 5]), "#ffffff") : txt(d.pick(WEEKLY), x + w / 2, y + h * 0.13, w * 0.88, h * 0.16, d.pick([0, 1, 2, 5]), on)) + [0.8, 0.87, 0.94].map(v => d.chance(0.75) ? txt(d.pick(["特集 冬の温泉", "完全保存版", "創刊30周年", "新宿ランチ100", "東京の新名所", "この冬の一着", "百年の建築"]), x + w / 2, y + h * v, w * d.range(0.5, 0.86), h * 0.05, d.pick([1, 3]), on) : "").join("") + rect(x, y, w, h, "none", 0, 'stroke="#00000030" stroke-width="2"'); }); },
  boards: d => TODAY.map((t, i) => chalked(d, i % 4 * 256, Math.floor(i / 4) * 512, 256, 512, t)).join(""),
  prices: d => {
    const what = ["ティッシュ 5箱", "食器用洗剤", "トマト 1盛", "みかん 1袋", "緑茶 2L", "のど飴", "カップ麺", "柔軟剤 詰替", "たまご 10個", "洗顔フォーム", "板チョコ", "歯ブラシ 3本"], cost = [98, 78, 128, 158, 198, 248, 298, 398, 498, 598, 780, 980], shout = ["本日限り", "特価", "広告の品", "お買得", "店長おすすめ", "大特価", "2点で", "ポイント5倍"];
    return grid(d, 4, 8, (x, y, w, h) => {
      const row = Math.round(y / h), c = d.pick(cost), t = d.pick(what), low = `税込${Math.floor(c * 1.1)}円`;
      if (row < 4) { const g = d.pick(["#ffe21a", "#ffe21a", "#fff6c9", "#ffffff", "#ff5a4d", "#ffd0dc"]), dark = g === "#ff5a4d", red = dark ? "#fff36b" : "#e01f1a", ink = dark ? "#ffffff" : "#1c1a18", tilt = d.range(-3, 3), band = d.chance(0.45); return rect(x, y, w, h, g) + (band ? rect(x, y, w, h * 0.24, red) : rect(x + 4, y + 4, w - 8, h - 8, "none", 6, `stroke="${red}" stroke-width="5"`)) + `<g transform="rotate(${tilt.toFixed(1)} ${x + w / 2} ${y + h * 0.13})">${txt(d.pick(shout), x + w / 2, y + h * 0.13, w * 0.6, h * 0.17, 1, band ? (dark ? "#8a1510" : "#ffffff") : d.chance(0.5) ? red : ink)}</g>` + txt(t, x + w * 0.04, y + h * 0.36, w * 0.5, h * 0.15, d.pick([1, 9]), ink, { align: "left" }) + txt(`${c}`, x + w * 0.52, y + h * 0.66, w * 0.62, h * 0.52, 1, red, { stroke: dark ? "#8a1510" : "#ffffff", sw: 6 }) + txt("円", x + w * 0.9, y + h * 0.78, w * 0.12, h * 0.2, 1, red) + txt(low, x + w * 0.04, y + h * 0.92, w * 0.3, h * 0.09, 3, ink, { align: "left" }); }
      const g = d.pick(["#ffffff", "#ffffff", "#fdfbe8", "#fff04d"]), bars = Array.from({ length: 22 }, (_, i) => d.chance(0.6) ? rect(x + w * 0.05 + i * 4, y + h * 0.7, d.pick([1.6, 2.6, 3.2]), h * 0.2, "#26262a") : "").join(""); return rect(x, y, w, h, "#d9d9d4") + rect(x + 3, y + 3, w - 6, h - 6, g) + txt(t, x + w * 0.05, y + h * 0.2, w * 0.7, h * 0.17, 3, "#26262a", { align: "left" }) + bars + txt(`${c}`, x + w * 0.68, y + h * 0.6, w * 0.46, h * 0.46, 1, d.chance(0.5) ? "#d8201a" : "#1c1a18") + txt("円", x + w * 0.94, y + h * 0.7, w * 0.08, h * 0.16, 1, "#1c1a18");
    });
  },
  menus: d => rect(0,0,S,S,"#5a4030")+grid(d,12,3,(x,y,w,h)=>{
    const {dish,price}=menuLine(Math.round(y/h),Math.round(x/w));
    return rect(x+5,y+8,w-10,h-16,d.pick(["#f7efd9","#fbf6e8","#f3e3b8","#ffe9a8"]))+
      txt(dish,x+w/2,y+h*.4,w*.55,h*.64,9,"#1c1512",{v:true})+
      txt(String(price),x+w/2,y+h*.85,w*.69,h*.09,9,"#b3201c");
  }),
  notices: d => grid(d, 5, 4, (x, y, w, h) => { const c = d.pick(["#1c4fa0", "#c62828", "#1b7f4b", "#e07b00"]); return rect(x + 6, y + 6, w - 12, h - 12, "#fdfdf9") + rect(x + 6, y + 6, w - 12, h * 0.16, c) + txt(d.pick(["賃貸 1K", "売マンション", "テナント募集", "2LDK 南向", "求人", "駅5分", "新築"]), x + w / 2, y + h * 0.1, w * 0.8, h * 0.11, 1, "#fff") + `<path d="M${x + w * 0.14} ${y + h * 0.28}h${w * 0.5}v${h * 0.2}h${w * 0.2}v${h * 0.18}h${-w * 0.7}ZM${x + w * 0.4} ${y + h * 0.28}v${h * 0.38}M${x + w * 0.14} ${y + h * 0.48}h${w * 0.5}" fill="none" stroke="#333" stroke-width="4"/>` + txt(`${d.range(6, 19).toFixed(1)}万円`, x + w / 2, y + h * 0.82, w * 0.8, h * 0.14, 0, c); }),
};
type Art = { svg: string; /** A photograph under it. */ photo?: string };
const wash = (c: string, a: number, y0: number, y1: number) => { const id = `g${ids++}`; return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="0.5" stop-color="${c}" stop-opacity="${a}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>` + rect(0, y0, S, y1 - y0, `url(#${id})`); };
/** Advertisements of the big screens and boards: a photograph all over, a name in its middle, for a board may be three times as wide as high. */
const GREAT: [string, string, string][] = [["alps", "YUKIGUNI", "冬は、北へ。"], ["lemon", "MINAMO", "澄んだ、うまさ。"], ["nightcity", "KITANO", "きたの不動産"], ["palms", "HIBARI", "週末、海まで。"], ["turntable", "KANADE", "音が、近い。"], ["tulips", "LUMINA", "素肌、ひかる。"], ["freeway", "HAYATE", "速さが、ちがう。"], ["espresso", "NAGI", "深く、静かに。"], ["clouds", "HIBARI AIR", "朝の便で。"], ["fuji", "TABINO", "富士へ、二時間。"], ["balloon", "ミナモ生命", "となりに、ずっと。"], ["cocktail", "HIBIKA", "今日の一杯。"]];
const great = ([photo, name, line]: typeof GREAT[number], d: Dice): Art => ({ photo, svg: wash("#0a0f16", 0.5, 250, 790) + txt(name, 512, 490, 700, 170, d.pick([0, 1, 2]), "#ffffff") + txt(line, 512, 625, 560, 66, d.pick([2, 5]), "#ffffff") });
/** Posters with a photograph: what it is, what it costs, who. */
const PLATES: [string, string, string, string][] = [["burger", "小路バーガー", "ランチセット 980円", "#c8281e"], ["ladle", "旨辛味噌", "ラーメン一筋 880円", "#a8321c"], ["gyoza", "焼餃子", "一皿六個 330円", "#1f1f1f"], ["cake", "冬の新作", "洋菓子ゆき", "#7a2438"], ["soda", "HAPPY HOUR", "17:00 – 19:00 全品半額", "#16181c"], ["dog", "はな動物病院", "夜間診療 受付中", "#2a6f5a"], ["kinkaku", "京都・奈良", "二泊三日 29,800円より", "#1d4f8a"], ["pencils", "冬期講習", "さくらゼミナール 受付中", "#1c4fa0"], ["chair", "新築分譲 公開中", "あずみリビング", "#5a4632"], ["grado", "カナデ音響", "視聴できます 三階", "#16181c"]];
const board = ([photo, name, line, c]: typeof PLATES[number], d: Dice): Art => { const paper = d.chance(0.5), y = d.chance(0.65) ? 690 : 0, on = paper ? c : "#ffffff"; return { photo, svg: rect(0, y, S, 334, paper ? "#fbfaf5" : c) + rect(0, y ? y - 10 : 334, S, 10, paper ? c : "#ffffff") + txt(name, 512, y + 130, 820, 170, d.pick([0, 1, 2]), on) + txt(line, 512, y + 262, 760, 72, 3, paper ? "#2a2c30" : "#ffffff") }; };
const show = ([photo, title, who]: typeof SHOWS[number], d: Dice): Art => { const c = d.pick(["#f6f4ee", "#1b1d24", "#e2d9c4"]), on = c === "#1b1d24" ? "#f4f1e8" : "#22242a"; return { photo, svg: rect(0, 700, S, 324, c) + txt(title, 512, 800, 860, 110, 5, on) + txt(who, 512, 884, 600, 44, 3, on) + txt("2026.11.3 — 2027.2.14  いろどり美術館", 512, 952, 820, 46, 3, on) }; };

const list: Art[] = []; for (let i = 0; i < CALM; i++) { const d = new Dice(i, 77); list.push(i < 9 ? { svg: POSTER[i % POSTER.length](d, INKS[(i * 5 + Math.floor(i / 12)) % INKS.length]) } : i < 9 + PLATES.length ? board(PLATES[i - 9], d) : show(SHOWS[[0, 4, 6, 3, 1][i - 9 - PLATES.length]], d)); }
for (let i = CALM; i < POSTERS; i++) list.push(great(GREAT[i - CALM], new Dice(i, 77)));
for (const k of Object.keys(SHEETS) as (keyof typeof SHEETS)[]) list[SHEETS[k]] = { svg: SHEET[k](new Dice(SHEETS[k], 5)) };
for (const p of PHOTOS) list[p.layer] = { photo: p.id, svg: "" };
/** Number plates, 33 by 16.5 centimetres. No plate in Japan has these kana, so none of these is anybody's. */
const numbers = (d: Dice): string => KINDS.map(([from, rows], kind) => { const [ground, ink] = [["#eceee9", "#1c5a40"], ["#f0c419", "#17191c"], ["#1f6146", "#eceee9"]][kind]; return Array.from({ length: rows * 4 }, (_, i) => {
  const x = i % 4 * 256, y = (from + Math.floor(i / 4)) * 128, digit = () => `${d.int(10)}`, first = `${1 + d.int(9)}`, long = d.weigh([[12, 4], [2, 3], [1, 2]] as const), number = long === 4 ? `${first}${digit()}-${digit()}${digit()}` : long === 3 ? `·${first}${digit()}${digit()}` : `··${first}${digit()}`;
  const place = d.pick(["品川", "品川", "足立", "練馬", "世田谷", "多摩", "杉並", "板橋", "江東", "横浜", "川崎", "大宮", "千葉"]), group = d.pick([["300", "330", "331", "500", "501", "530"], ["480", "580", "581", "583"], ["100", "200", "500", "501"]][kind]);
  return rect(x, y, 256, 128, ground) + txt(`${place} ${group}`, x + 132, y + 29, 155, 34, 3, ink) + txt(d.pick(["お", "し", "へ"]), x + 27, y + 84, 39, 33, 3, ink) + txt(number, x + 150, y + 84, 194, 76, 3, ink); }).join(""); }).join("");
/** Hauliers and shops, as they stand on the sides of their trucks: white is the truck's own paint. The joints of its sheets go through all of it. */
const HAULIERS: [name: string, line: string, ink: string, second: string, font: number][] = [["丸友運送株式会社", "引越・一般貨物　0120-55-0137", "#1c3f77", "#1c3f77", 3], ["ひばり物流", "食品をそのままの鮮度で", "#0d6e5e", "#6b7478", 1], ["さくら引越センター", "お見積り無料　0120-55-0182", "#d23a6e", "#30343a", 0], ["有限会社 北町急送", "東京都杉並区", "#22262b", "#22262b", 5], ["東雲冷蔵", "SHINONOME COLD CHAIN", "#1573b8", "#1573b8", 1], ["小路パン工場", "毎朝、焼きたて。", "#8a4a1e", "#c8821e", 2], ["みなもリネン", "ホテル・病院のリネンサプライ", "#2b8fae", "#59646a", 0], ["山六青果", "築六十年　市場から店先へ", "#2f6f2a", "#c4371f", 5]];
const hauliers = (): string => { const k = S / STRIPE.wide, h = S / STRIPE.count; return HAULIERS.map(([name, line, ink, second, font], i) => { const y = i * h; let o = rect(0, y, S, h, "#ffffff");
  for (let j = -3; j <= 3; j++) { const x = S / 2 + j * 0.61 * k; o += rect(x - 0.017 * k, y, 0.034 * k, h, "#eceeee") + rect(x + 0.017 * k, y, 1, h, "#8d9296"); for (let r = 0; r < 5; r++) o += circle(x, y + (r + 0.5) * h / 5, 1.4, "#b9bfc2"); }
  return o + txt(name, 512, y + h * 0.36, 780, h * 0.62, font, ink) + txt(line, 512, y + h * 0.83, 640, h * 0.24, 3, second); }).join(""); };
if (list.length !== NUMBERS) throw new Error(`The plates are sheet ${NUMBERS} for the shader, and there are ${list.length} before them`);
list[NUMBERS] = { svg: numbers(new Dice(NUMBERS, 5)) }; list[FIRMS] = { svg: hauliers() };
// The printed boards of shops, after all the others, whose numbers the shader knows.
list.push(...(await fascias()).map(svg => ({ svg })));
// Append after the shop sheets to keep every pre-existing UV and layer index.
const programs = Object.fromEntries(Object.entries(campaigns).map(([name, draw]) =>
  [name, list.push({ svg: draw() }) - 1]));
for (const photo of PHOTOS) programs["photo." + photo.id] = photo.layer;
programs[STOCK] = list.push({ svg: retailArt() }) - 1;
for (let i=0;i<directoryPages;i++) programs[DIRECTORY+i] = list.push({ svg: directoryArt(i) }) - 1;
programs[MARKET] = list.push({svg:marketArt(districtName)}) - 1;
programs[DISPLAYS] = list.push({svg:displayArt()}) - 1;
programs[SPECIALTIES] = list.push({svg:shopArt()}) - 1;
const bin = Buffer.alloc(list.length * S * S * 4), mean: number[][] = [];
await Promise.all(list.map(async ({ svg, photo }, i) => {
  const own = i >= PHOTOS[0].layer, about = PHOTOS.find(p => p.id === photo), file = join(import.meta.dirname, `photos/${photo}.jpg`), over = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${svg}</svg>`);
  // A photograph by itself keeps all of it and is drawn out again on the board; one under words is cut to the square round its middle.
  const under = about && (own ? sharp(file).resize(S, S, { fit: "fill" }) : await (async () => { const w = Math.round(Math.max(S, S * about.aspect)), h = Math.round(w / about.aspect); return sharp(await sharp(file).resize(w, h).toBuffer()).extract({ left: Math.round(Math.max(0, Math.min(w - S, w * about.at[0] - S / 2))), top: Math.round(Math.max(0, Math.min(h - S, h * about.at[1] - S * 0.42))), width: S, height: S }).composite([{ input: over }]); })()), whole = await (under ?? sharp(over).resize(S, S)).png().toBuffer();
  // Row 0 is the bottom, as uv has it.
  const p = await sharp(whole).flip().ensureAlpha().raw().toBuffer(); p.copy(bin, i * S * S * 4);
  const m = [0, 0, 0]; for (let k = 0; k < p.length; k += 4 * 37) for (let c = 0; c < 3; c++) m[c] += (p[k + c] / 255) ** 2.2; mean[i] = m.map(v => Math.round((v / Math.ceil(p.length / 148)) ** (1 / 2.2) * 255));
}));
// New files: the old ones may be linked from other directories.
for (const f of ["signs.bin", "signs.bc7", "signs.json", "signs.jpg"]) rmSync(join(out, f), { force: true });
writeFileSync(join(out, "signs.bc7"), (await bc7(bin, S, list.length)).bin); writeFileSync(join(out, "signs.json"), JSON.stringify({ size: S, layers: list.length, mean, packed: true, programs }));
const n = 8, t = 200, thumbs = await Promise.all(list.map((_, i) => sharp(bin.subarray(i * S * S * 4, (i + 1) * S * S * 4), { raw: { width: S, height: S, channels: 4 } }).flip().resize(t, t).png().toBuffer()));
await sharp({ create: { width: n * t, height: Math.ceil(list.length / n) * t, channels: 3, background: "#000" } }).composite(thumbs.map((input, i) => ({ input, left: i % n * t, top: Math.floor(i / n) * t }))).jpeg({ quality: 90 }).toFile(join(out, "signs.jpg"));
if (process.env.SHOW) await sharp(bin.subarray(+process.env.SHOW * S * S * 4, (+process.env.SHOW + 1) * S * S * 4), { raw: { width: S, height: S, channels: 4 } }).flip().removeAlpha().jpeg({ quality: 90 }).toFile(join(out, "show.jpg"));
console.log(`${list.length} pictures`);
