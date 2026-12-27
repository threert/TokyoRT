// node film/cut.mjs [out.mp4] [crf]: the shots one after the other, what is written over them, and the music. A bar is 128 frames.
import { execFileSync } from "node:child_process"; import { existsSync } from "node:fs"; import { join, resolve } from "node:path"; import { fileURLToPath } from "node:url";
import { SHOTS } from "./shots.ts";
/** In bars from the start: when it comes and when it is gone. */
export const TITLES = [
  { from: 0.9, to: 3.9, head: "涩谷，JR 高架桥下", small: "从这里出发，一镜看到整个东京" },
  { from: 8.6, to: 11.4, head: "251 平方公里，72 万栋建筑", small: "全城共用一套生成规则，没有加载画面" },
  { from: 12.4, to: 15.0, head: "从早晨到夜晚", small: "太阳、云层、窗灯和全局光照一起变化" },
  { from: 16.6, to: 19.4, big: "TOKYO", small: "东京，一座连续加载的城市" },
  { from: 20.4, to: 23.4, head: "雨夜", small: "路面积水、反射和霓虹，都由光线追踪算出" },
  { from: 24.4, to: 27.4, head: "1750 米到人行道", small: "从天际线到路沿，都是同一套连续细节的网格簇" },
  { from: 32.3, to: 34.6, head: "银座", small: "另一条街，同样的规则" },
  { from: 35.3, to: 37.6, head: "混合渲染", small: "光栅负责可见性，硬件光线追踪负责阴影、反射与全局光照" },
  { from: 40.3, to: 42.9, big: "TOKYO", small: "ThreeRT · HybridRenderer", credits: ["建筑与地形：国土交通省 Project PLATEAU、国土地理院（经加工）　道路与地物：© OpenStreetMap contributors, ODbL", "车模：BloxBloger, CC BY-NC 4.0　人物：Grab3D, CC0；Meshy　材质：Poly Haven, CC0　配乐：程序合成"] },
];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = resolve(import.meta.dirname, "../out"), [file = join(out, "tokyo.mp4"), crf = "17"] = process.argv.slice(2), ffmpeg = process.env.FFMPEG ?? "ffmpeg", at = b => (b * 128 / 60).toFixed(4), bars = SHOTS.reduce((a, s) => a + s.bars, 0), END = bars + 1.4;
  for (const s of SHOTS) if (!existsSync(join(out, "film", `${s.name}.mp4`))) { console.error(`no ${s.name}.mp4`); process.exit(1); }
  const inputs = [...SHOTS.flatMap(s => ["-i", join(out, "film", `${s.name}.mp4`)]), ...TITLES.flatMap((_, i) => ["-loop", "1", "-framerate", "60", "-t", at(END), "-i", join(out, "film/titles", `${i}.png`)]), "-i", join(out, "music.wav")], n = SHOTS.length;
  // The last picture stands while the music fades, and goes dark with it.
  const graph = [`${SHOTS.map((_, i) => `[${i}:v]settb=1/60,setpts=N[s${i}]`).join(";")}`, `${SHOTS.map((_, i) => `[s${i}]`).join("")}concat=n=${n}:v=1:a=0,fps=60,tpad=stop_mode=clone:stop_duration=${at(END - bars)},fade=t=in:st=0:d=1.6,fade=t=out:st=${at(END - 1.1)}:d=${at(1.05)}[v0]`,
    ...TITLES.map((t, i) => `[${n + i}:v]format=rgba,fade=t=in:st=${at(t.from)}:d=0.6:alpha=1,fade=t=out:st=${at(t.to) - 0.6}:d=0.6:alpha=1[t${i}];[v${i}][t${i}]overlay=0:0:enable='between(t,${at(t.from)},${at(t.to)})'[v${i + 1}]`), `[v${TITLES.length}]format=yuv420p[v]`, `[${n + TITLES.length}:a]loudnorm=I=-14:TP=-1.2:LRA=11,aresample=48000[a]`].join(";");
  execFileSync(ffmpeg, ["-v", "error", "-stats", "-y", ...inputs, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", "-t", at(END), "-r", "60", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-profile:v", "high", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", file], { stdio: "inherit" });
  console.log(file);
}
