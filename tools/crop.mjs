// node tools/crop.mjs <out.jpg> <picture:x,y,w,h[:scale]>…: parts of pictures beside one another, to look at closely.
import { createRequire } from "node:module";
import { resolve } from "node:path";
const sharp = createRequire(resolve("engine/package.json"))("sharp"), [out, ...list] = process.argv.slice(2), W = 900, H = 600, parts = [];
for (const [i, item] of list.entries()) { const [file, box] = item.split(":"), [left, top, width, height] = box.split(",").map(Number); parts.push({ input: await sharp(file).extract({ left, top, width, height }).resize(W, H, { fit: "contain", background: "#000" }).toBuffer(), left: i % 2 * W, top: (i >> 1) * H }); }
await sharp({ create: { width: Math.min(2, list.length) * W, height: Math.ceil(list.length / 2) * H, channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 90 }).toFile(out);
