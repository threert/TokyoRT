// node tools/views.mjs <label> [name…]: the views that the work is judged by (tools/views.json), as pictures in out/views/<label>, and
// with BEFORE=<label> one sheet of both. DIR: the city's directory (dev). N: frames before the picture. MORE: more of VIEW.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const sharp = createRequire(resolve("engine/package.json"))("sharp"), [label, ...some] = process.argv.slice(2), all = JSON.parse(readFileSync(process.env.VIEWS ?? "tools/views.json", "utf8")), names = some.length ? some : Object.keys(all), dir = process.env.DIR ?? "dev", N = process.env.N ?? "150", out = `out/views/${label}`, more = JSON.parse(process.env.MORE ?? "{}");
mkdirSync(out, { recursive: true });
const shoot = name => new Promise(done => {
  const v = all[name], view = JSON.stringify({ base: `/${dir}`, fov: v.fov, sun: v.sun, ...v.view, ...more }), p = spawn("tools/shot.sh", [`v_${name}`, v.eye.join(","), v.look.join(","), view, "--timeout", "100"], { env: { ...process.env, CITY: dir, FRAMES: N, SIZE: process.env.SIZE ?? "1600x900" } }); let log = "";
  const t = setTimeout(() => p.kill(), 110000); p.stdout.on("data", d => log += d); p.stderr.on("data", d => log += d);
  p.on("close", async () => { clearTimeout(t); const last = log.split("\n").filter(l => /\] f\d+|rror/.test(l) && !/AttributeNode/.test(l)).slice(-2).join(" / ").slice(0, 260); console.log(name, last); if (existsSync(`out/v_${name}.png`)) await sharp(`out/v_${name}.png`).jpeg({ quality: 92 }).toFile(`${out}/${name}.jpg`); done(); });
});
const queue = [...names]; await Promise.all([0, 1].map(async () => { while (queue.length) await shoot(queue.shift()); }));
// The sheet: pairs of before and after, or this one alone.
const W = +(process.env.W ?? 900), H = Math.round(W * 9 / 16), before = process.env.BEFORE, tiles = [];
for (const n of names) for (const l of before ? [before, label] : [label]) tiles.push({ f: `out/views/${l}/${n}.jpg`, t: `${n} · ${l}` });
const cols = 2, rows = Math.ceil(tiles.length / cols), tag = t => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="26"><rect width="${10 + t.length * 9}" height="24" fill="#000" fill-opacity="0.7"/><text x="6" y="17" font-family="Helvetica" font-size="15" fill="#fff">${t}</text></svg>`);
const parts = []; for (const [i, { f, t }] of tiles.entries()) if (existsSync(f)) { const left = i % cols * W, top = Math.floor(i / cols) * H; parts.push({ input: await sharp(f).resize(W, H).toBuffer(), left, top }, { input: tag(t), left, top }); }
await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 88 }).toFile(`out/views/${label}.jpg`); console.log(`out/views/${label}.jpg`);
