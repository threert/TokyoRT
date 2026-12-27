// node tools/adverts.ts <out.jpg>: a sheet of the advertisements that the city draws for its boards, wide, square and tall.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { advert } from "../bake/city/adverts.ts";
import { Builder } from "../bake/city/build.ts";
import { Dice } from "../bake/city/data.ts";
const sharp = createRequire(resolve("engine/package.json"))("sharp"), S = 60, W = 32, out: string[] = []; let x = 0, y = 0, row = 0, most = 0;
for (let i = 0; i < 40; i++) {
  const [w, h] = i < 18 ? [7.6, 3.6] : i < 30 ? [4, 4] : [2.1, 5]; if (x + w > W) { x = 0; y += row + 0.2; row = 0; } row = Math.max(row, h);
  const b = new Builder(0, 0); advert(b, { o: [0, 0, 0], tx: 1, tz: 0, nx: 0, nz: 1 }, 0, w, 0, h, new Dice(i, 9)); most = Math.max(most, b.idx.length / 3);
  const t = Array.from({ length: b.idx.length / 3 }, (_, k) => k).filter(k => b.nor[b.idx[k * 3] * 3 + 2] > 0.5).sort((a, c) => b.pos[b.idx[a * 3] * 3 + 2] - b.pos[b.idx[c * 3] * 3 + 2]);
  for (const k of t) { const v = [0, 1, 2].map(j => b.idx[k * 3 + j]), c = [0, 1, 2].map(n => Math.round((b.surf[v[0] * 4 + n] + b.surf[v[1] * 4 + n] + b.surf[v[2] * 4 + n]) / 3)); out.push(`<path d="M${v.map(q => `${((x + b.pos[q * 3]) * S).toFixed(1)} ${((y + h - b.pos[q * 3 + 1]) * S).toFixed(1)}`).join("L")}Z" fill="rgb(${c})" stroke="rgb(${c})" stroke-width="0.6"/>`); }
  x += w + 0.2;
}
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${Math.round((y + row) * S)}"><rect width="100%" height="100%" fill="#333"/>${out.join("")}</svg>`), { unlimited: true }).jpeg({ quality: 88 }).toFile(process.argv[2]);
console.log(`up to ${most} triangles`);
