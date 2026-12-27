// node film/jumps.mjs clip.mp4: finds jumps, where a part of a frame differs from the one before much more than in the frames around it.
// What comes late or changes its detail shows here; so do screens that change and lamps that pass close by.
import { spawn } from "node:child_process";
const [file, w = 240, h = 135] = process.argv.slice(2), W = +w, H = +h, p = spawn("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${W}:${H}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
let buf = Buffer.alloc(0), last, n = 0; const d = [], tiles = [];
p.stdout.on("data", b => { buf = Buffer.concat([buf, b]); while (buf.length >= W * H) { const f = Buffer.from(buf.subarray(0, W * H)); buf = buf.subarray(W * H); if (last) { let s = 0; const t = new Float64Array(12 * 8); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = Math.abs(f[y * W + x] - last[y * W + x]); s += v; t[(y * 8 / H | 0) * 12 + (x * 12 / W | 0)] += v; } d.push(s / (W * H)); tiles.push(t.map(v => v / (W * H / 96))); } last = f; n++; } });
p.on("close", () => {
  const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], out = [];
  for (let i = 0; i < d.length; i++) { const a = Math.max(0, i - 8), b = Math.min(d.length, i + 9); let best = 0, at = 0; for (let t = 0; t < 96; t++) { const m = med(tiles.slice(a, b).map(q => q[t])), r = tiles[i][t] - m * 1.6 - 1.2; if (r > best) { best = r; at = t; } } out.push({ i: i + 1, whole: d[i], med: med(d.slice(a, b)), best, at: `${at % 12},${at / 12 | 0}` }); }
  const bad = out.filter(o => o.best > 2).sort((a, b) => b.best - a.best); console.log(`${n} frames, ${bad.length} with a jump somewhere; mean change ${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2)}`); for (const o of bad.slice(0, 24).sort((a, b) => a.i - b.i)) console.log(`frame ${o.i} (${(o.i / 60).toFixed(2)} s) tile ${o.at} +${o.best.toFixed(1)}  whole ${o.whole.toFixed(2)} of ${o.med.toFixed(2)}`);
});
