// node tools/pair.mjs <out.jpg> <before> <after> <camera…>: pictures of two bench runs beside one another, for the chat. T=before|after: other words over them.
import { createRequire } from "node:module"; import { resolve } from "node:path";
const sharp = createRequire(resolve("engine/package.json"))("sharp"), [out, a, b, ...names] = process.argv.slice(2), W = 1100, H = 619, words = (process.env.T ?? "before|after").split("|"), parts = [];
const tag = t => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="36"><rect width="${20 + t.length * 11}" height="34" fill="#000" fill-opacity="0.7"/><text x="10" y="24" font-family="Helvetica" font-size="20" font-weight="bold" fill="#fff">${t}</text></svg>`);
for (const [j, n] of names.entries()) for (const [i, l] of [a, b].entries()) { const left = i * (W + 6), top = j * (H + 6); parts.push({ input: await sharp(`out/bench/${l}/${n}.jpg`).resize(W, H, { fit: "cover" }).toBuffer(), left, top }, { input: tag(`${n} ${words[i]}`), left, top }); }
await sharp({ create: { width: W * 2 + 6, height: names.length * (H + 6) - 6, channels: 3, background: "#fff" } }).composite(parts).jpeg({ quality: 88 }).toFile(out);
