// How light and dark are spread over pictures: `node tools/light.mjs picture[:x,y,w,h] …`. Percentiles of the grey value, 0 to 255, and the mean saturation.
import { spawnSync } from "node:child_process";
console.log("picture".padEnd(30), ["p2", "p10", "p25", "p50", "p75", "p90", "p98", "sat"].map(s => s.padStart(5)).join(""));
for (const a of process.argv.slice(2)) {
  const [file, box] = a.split(":"), crop = box ? (([x, y, w, h]) => `crop=${w}:${h}:${x}:${y},`)(box.split(",")) : "", raw = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `${crop}scale=480:-2`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 }).stdout, n = raw.length / 3, grey = new Float32Array(n); let sat = 0;
  for (let i = 0; i < n; i++) { const r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2], hi = Math.max(r, g, b); grey[i] = 0.3 * r + 0.59 * g + 0.11 * b; sat += hi ? (hi - Math.min(r, g, b)) / hi : 0; }
  grey.sort(); console.log(file.replace(/^out\/bench\//, "").slice(-30).padEnd(30), [0.02, 0.1, 0.25, 0.5, 0.75, 0.9, 0.98].map(q => String(Math.round(grey[Math.floor(q * (n - 1))])).padStart(5)).join(""), (sat / n).toFixed(2));
}
