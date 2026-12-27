// node tools/bench.mjs <label> [camera…]: the quick look at a change. Bakes, as a draft and only where something came out
// differently, what the cameras of tools/bench.json see, takes all their pictures in one run, and lays them beside those of
// BEFORE=<label>. Pictures are in out/bench/<label>/, the sheet is out/bench/<label>.jpg.
// CAMS: another list of cameras. SET: area (default), control or all. NOBAKE=1: pictures only. FULL=1: with all levels of detail. HOUR, MORE: another light, more of VIEW. REACH: metres that are baked before a camera that does not say it itself.
import { spawn } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const sharp = createRequire(resolve("engine/package.json"))("sharp"), env = process.env, [label, ...some] = process.argv.slice(2), all = JSON.parse(readFileSync(env.CAMS ?? "tools/bench.json", "utf8")), set = env.SET ?? "area", names = some.length ? some : Object.keys(all.cameras).filter(n => set === "all" || (all.cameras[n].set ?? "area") === set), dir = env.DIR ?? "bench", out = resolve(`out/bench/${label}`), tiles = env.TILES ?? "data/city/tiles/centre";
if (!label) throw new Error("a label, please"); const t0 = performance.now(), took = []; let last = t0; const lap = what => { const n = performance.now(); took.push(`${what} ${((n - last) / 1000).toFixed(1)}`); last = n; };
const run = (cmd, args, more = {}) => new Promise((done, fail) => { const p = spawn(cmd, args, { env: { ...env, ...more } }); let log = ""; p.stdout.on("data", d => log += d); p.stderr.on("data", d => log += d); p.on("close", c => c ? fail(new Error(`${cmd} ${args[0]}: ${log.slice(-3000)}`)) : done(log)); });
const [W, H] = (env.SIZE ?? "1280x720").split("x").map(Number), cams = names.map(n => { const c = all.cameras[n]; if (!c) throw new Error(`no camera ${n}`); return { name: n, ...c }; });

if (!env.NOBAKE) {
  // Two bakes into one directory would write over one another.
  mkdirSync(dir, { recursive: true }); const lock = `${dir}/lock`; if (existsSync(lock)) { const pid = +readFileSync(lock, "utf8"); let alive = true; try { process.kill(pid, 0); } catch { alive = false; } if (alive) throw new Error(`${dir} is being baked by ${pid}`); } writeFileSync(lock, String(process.pid)); process.on("exit", () => rmSync(lock, { force: true }));
  // Everything that is not made of cells is shared with the city it is a copy of.
  mkdirSync(dir, { recursive: true }); const from = env.FROM ?? "dev"; for (const f of readdirSync(from)) if (!/^(near|far|side|index)\.bin$|^cells\.ndjson$|^world\.json$/.test(f)) { const a = statSync(`${from}/${f}`); if (existsSync(`${dir}/${f}`)) { const b = statSync(`${dir}/${f}`); /* A kit with parts exchanged for a look (swap.ts) stays until the city has a newer one. */ if (b.ino === a.ino || (/^(kit|movers|signs|layers)/.test(f) && b.mtimeMs > a.mtimeMs)) continue; rmSync(`${dir}/${f}`); } linkSync(`${from}/${f}`, `${dir}/${f}`); }
  const CELL = 64, seen = new Set();
  for (const { eye: [x, z], look: [a, b], fov = 55, reach = +(env.REACH ?? 160) } of cams) {
    const to = Math.atan2(b - z, a - x), half = Math.atan(Math.tan(fov * Math.PI / 360) * W / H) + 0.06, n = Math.ceil(reach / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let j = cz - n; j <= cz + n; j++) for (let i = cx - n; i <= cx + n; i++) for (let q = 0; q < 81; q++) { const X = (i + (q % 9) / 8) * CELL - x, Z = (j + Math.floor(q / 9) / 8) * CELL - z, d = Math.hypot(X, Z); if (d < 42 || (d < reach && Math.abs(Math.atan2(Math.sin(Math.atan2(Z, X) - to), Math.cos(Math.atan2(Z, X) - to))) < half)) { seen.add(`${i},${j}`); break; } }
  }
  // A block gives way to its cells when all four are there: the others of a block are baked once.
  const blocks = new Set([...seen].map(k => k.split(",").map(v => v >> 1).join()));
  const log = await run("node", ["--max-old-space-size=8000", "bake/city.ts", tiles, dir], { DRAFT: env.FULL ? "" : "1", ONLY: [...blocks].map(k => { const [x, z] = k.split(",").map(v => v * 2); return `${x},${z},${x + 1},${z + 1}`; }).join(" "), AGAIN: ` ${[...seen].map(k => `${k},${k}`).join(" ")}`, THREADS: env.THREADS ?? "9" }); console.log(log.trim().split("\n").slice(-1)[0]); lap(`bake (${seen.size} cells)`);
  await run("node", ["--max-old-space-size=6000", "bake/world.ts", tiles, dir]); lap("index");
}
mkdirSync(out, { recursive: true });
const view = { base: `/${dir}`, memoryMiB: +(env.MEMORY ?? 5600), /* A draft has nothing coarser to fall back on. */ move: { cars: 220, people: 800, reach: 130 }, ...all.light, ...(env.HOUR && { hour: +env.HOUR }), ...JSON.parse(env.MORE ?? "{}") };
const shots = cams.map(({ name, eye, look, fov = 55, light, cars, own }) => ({ file: `${out}/${name}.png`, cars, own, eye: [eye[0], eye[2], eye[1]], look: [look[0], look[2], look[1]], fov, ...(!env.HOUR && light) }));
// Eight to a run, one run after the other: what takes long is the first picture, and two runs at once are no sooner done.
const teams = []; for (let i = 0; i < shots.length; i += 8) teams.push(shots.slice(i, i + 8));
for (const [k, shots] of teams.entries()) {
  const log = await run("tools/run.sh", ["src/still.ts", `bench-${label}-${k}`, "--frames", "100000", "--timeout", "200", "--size", `${W}x${H}`, "--shot", `/tmp/bench-${label}-${k}.png`], { CITY: dir, TILES: "", PRELUDE: `globalThis.VIEW=${JSON.stringify({ ...view, shots })};` });
  if (!existsSync(shots.at(-1).file)) console.log(log.replaceAll(/.*AttributeNode.*\n/g, "").slice(-1500));
  writeFileSync(`out/bench/bench-${label}-${k}.log`, log); console.log(log.split("\n").filter(l => /shot \S+\.png|rror/.test(l) && !/AttributeNode/.test(l)).map(l => l.replace("[log] ", "").slice(0, 200)).join("\n"));
} lap("pictures");
await Promise.all(cams.map(async ({ name }) => { const f = `${out}/${name}`; if (existsSync(`${f}.png`)) { await sharp(`${f}.png`).jpeg({ quality: 92 }).toFile(`${f}.jpg`); if (!env.KEEP) rmSync(`${f}.png`); } }));
const w = +(env.W ?? 960), h = Math.round(w * H / W), before = env.BEFORE, list = names.flatMap(n => (before ? [before, label] : [label]).map(l => ({ f: `out/bench/${l}/${n}.jpg`, t: before ? `${n} · ${l === label ? "after" : "before"}` : n }))), across = +(env.ACROSS ?? 2), rows = Math.ceil(list.length / across);
const tag = t => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="26"><rect width="${10 + t.length * 9}" height="24" fill="#000" fill-opacity="0.7"/><text x="6" y="17" font-family="Helvetica" font-size="15" fill="#fff">${t}</text></svg>`);
const parts = []; for (const [i, { f, t }] of list.entries()) if (existsSync(f)) { const left = i % across * w, top = Math.floor(i / across) * h; parts.push({ input: await sharp(f).resize(w, h).toBuffer(), left, top }, { input: tag(t), left, top }); }
await sharp({ create: { width: w * across, height: h * rows, channels: 3, background: "#000" } }).composite(parts).jpeg({ quality: 88 }).toFile(`out/bench/${label}.jpg`); lap("sheet");
console.log(`out/bench/${label}.jpg in ${((performance.now() - t0) / 1000).toFixed(1)} s: ${took.join(", ")}`);
