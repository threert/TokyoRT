// node film/day.mjs out.mp4 music.wav end.mp4 [crf]: the four shots of DAY one after the other, with the time of day and a line in the
// corner, ThreeRT's end card after them, and the music under it all.
import { execFileSync } from "node:child_process"; import { mkdirSync, rmSync, symlinkSync } from "node:fs"; import { createRequire } from "node:module"; import { join, resolve } from "node:path";
import { DAY } from "./shots.ts";
const sharp = createRequire(import.meta.url)("sharp"), [file, music, card, crf = "16"] = process.argv.slice(2), out = resolve(import.meta.dirname, "../out/film"), dir = join(out, "day-text"), W = 1100, H = 150;
const LINES = { morning: "Global illumination follows the sun, live", shower: "Rain wets the road, the road mirrors the city", gold: "People wait for green, then everybody crosses", lamps: "Shop windows and signs light the street" };
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const made = new Map(); let n = 0;
for (const s of DAY) for (let k = 0, all = Math.round(s.bars * 128); k < all; k++, n++) {
  // Tens of minutes: single ones would only flicker.
  const m = Math.floor((s.hour[0] + (s.hour[1] - s.hour[0]) * k / all) * 6) * 10, text = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`, key = `${s.name} ${text}`;
  if (!made.has(key)) {
    const F = `font-family="Helvetica Neue, Inter, Arial, sans-serif"`, body = `<text x="40" y="76" ${F} font-size="54" font-weight="300" fill="#fff">${text}</text><text x="42" y="116" ${F} font-size="26" fill="#fff" fill-opacity=".94">${LINES[s.name]}</text>`, svg = c => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${c}</svg>`), shade = await sharp(svg(body.replaceAll("#fff", "#000"))).blur(7).png().toBuffer(), name = join(dir, `t${made.size}.png`);
    await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: shade }, { input: shade }, { input: svg(body) }]).png().toFile(name); made.set(key, name);
  }
  symlinkSync(made.get(key), join(dir, `${String(n).padStart(5, "0")}.png`));
}
const graph = `${DAY.map((_, i) => `[${i}:v]settb=1/60,setpts=N[s${i}]`).join(";")};${DAY.map((_, i) => `[s${i}]`).join("")}concat=n=4:v=1:a=0,fps=60[a];[a][4:v]overlay=20:${1080 - H - 24}:shortest=1,fade=t=in:st=0:d=0.35,setsar=1,format=yuv420p[film];[5:v]fps=60,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[card];[film][card]concat=n=2:v=1:a=0[v]`;
execFileSync("ffmpeg", ["-v", "error", "-y", ...DAY.flatMap(s => ["-i", join(out, `${s.name}.mp4`)]), "-framerate", "60", "-i", join(dir, "%05d.png"), "-i", card, "-i", music, "-filter_complex", graph, "-map", "[v]", "-map", "6:a", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-g", "60", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", resolve(file)], { stdio: "inherit" });
console.log(`${file}: ${n} frames and the end card`);
