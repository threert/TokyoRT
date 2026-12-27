// node film/encode.mjs shot [crf]: the pictures of a shot that film.sh or film.cmd left in out/film/<shot>, from the frame where it
// rolls to its last, as out/film/<shot>.mp4. KEEP=1 leaves the pictures.
import { execFileSync } from "node:child_process"; import { readFileSync, readdirSync, rmSync } from "node:fs"; import { join, resolve } from "node:path";
import { SHOTS } from "./shots.ts";
const [name, crf = "13"] = process.argv.slice(2), out = resolve(import.meta.dirname, "../out/film"), dir = join(out, name), log = readFileSync(`${dir}.log`, "utf8"), first = Number(/roll (\d+)/.exec(log)?.[1]), n = Math.round(SHOTS.find(s => s.name === name).bars * 128), have = readdirSync(dir).length;
if (!(first >= 0) || have < first + n) { console.error(`${name}: rolls at ${first}, ${have} pictures, ${first + n} wanted`); process.exit(1); }
execFileSync(process.env.FFMPEG ?? "ffmpeg", ["-v", "error", "-y", "-framerate", "60", "-start_number", String(first), "-i", join(dir, "%05d.png"), "-frames:v", String(n), "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", crf, "-g", "60", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", join(out, `${name}.mp4`)], { stdio: "inherit" });
if (!process.env.KEEP) rmSync(dir, { recursive: true });
console.log(`${name}: ${n} frames from ${first}; ${/cut .*/.exec(log)?.[0] ?? ""}${/unsettled/.test(log) ? "  NOT SETTLED" : ""}`);
