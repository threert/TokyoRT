// node film/titles.mjs [height]: what is written over the film, as pictures with nothing behind, in out/film/titles.
import sharp from "sharp"; import { mkdirSync } from "node:fs"; import { join, resolve } from "node:path"; import { TITLES } from "./cut.mjs";
const H = Number(process.argv[2] ?? 1440), W = H * 16 / 9, u = H / 1080, out = resolve(import.meta.dirname, "../out/film/titles"); mkdirSync(out, { recursive: true });
const safe = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;"), F = `font-family="PingFang SC, Hiragino Sans, Noto Sans CJK SC, sans-serif"`;
const line = (t, x, y, size, { weight = 400, gap = 0, anchor = "start", o = 1 } = {}) => `<text x="${x * u}" y="${y * u}" ${F} font-size="${size * u}" font-weight="${weight}" letter-spacing="${gap * u}" text-anchor="${anchor}" fill="#fff" fill-opacity="${o}">${safe(t)}</text>`;
for (const [i, t] of TITLES.entries()) {
  // A soft shade under the letters: they stand on bright skies as well as on black.
  const body = t.big ? [line(t.big, 960 + 21, t.credits ? 470 : 520, 132, { weight: 300, gap: 42, anchor: "middle" }), line(t.small, 960 + 4, t.credits ? 545 : 600, 30, { gap: 8, anchor: "middle", o: 0.92 }), ...(t.credits ?? []).map((c, k) => line(c, 960, 930 + k * 30, 19, { anchor: "middle", o: 0.72 }))] : [line(t.head, 96, 930, 46, { weight: 500, gap: 2 }), line(t.small, 97, 980, 25, { gap: 1, o: 0.88 })];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body.join("")}</svg>`, text = await sharp(Buffer.from(svg)).png().toBuffer();
  const shade = await sharp(Buffer.from(svg.replaceAll('fill="#fff"', 'fill="#000"'))).blur(9 * u).png().toBuffer();
  await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: shade }, { input: shade }, { input: text }]).png().toFile(join(out, `${i}.png`));
}
console.log(`${TITLES.length} titles, ${W}×${H}`);
