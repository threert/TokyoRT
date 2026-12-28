// The site at tokyo.threert.app.   node tools/web.ts build | deploy | check
//   build    web/dist: the landing page (web/site), and the program for a browser (web/play and src) under /play/.
//   deploy   builds, and publishes it with the Worker (web/worker.ts). The city itself is in the bucket: tools/web-pack.ts,
//            web-deflate.ts and web-start.ts make its files.
//   check    asks the site for everything that a visit needs.
import { spawnSync } from "node:child_process"; import { createHash } from "node:crypto"; import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { join } from "node:path";
/** As web/play/start.ts has it. */
const CITY = "/city/2";
const root = join(import.meta.dirname, ".."), web = join(root, "web"), dist = join(web, "dist"), SITE = process.env.SITE ?? "https://tokyo.threert.app", { build } = createRequire(join(root, "engine/package.json"))("esbuild") as { build(o: object): Promise<{ metafile: { outputs: Record<string, { entryPoint?: string; bytes: number }> } }> };

async function make() {
  rmSync(dist, { recursive: true, force: true }); cpSync(join(web, "site"), dist, { recursive: true }); mkdirSync(join(dist, "play"), { recursive: true });
  const r = await build({ entryPoints: [join(web, "play/start.ts")], bundle: true, splitting: true, format: "esm", target: "es2022", outdir: join(dist, "play/assets"), entryNames: "[name]-[hash]", chunkNames: "[name]-[hash]", minify: true, metafile: true, logLevel: "warning", absWorkingDir: root });
  const start = Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint?.endsWith("start.ts"))![0].split("/").pop()!, css = readFileSync(join(web, "play/play.css")), style = `play-${createHash("sha256").update(css).digest("hex").slice(0, 8)}.css`;
  writeFileSync(join(dist, "play/assets", style), css); writeFileSync(join(dist, "play/index.html"), readFileSync(join(web, "play/index.html"), "utf8").replace('src="start.js"', `src="assets/${start}"`).replace('href="play.css"', `href="assets/${style}"`));
  // What the landing page asks for by name may change: its address changes with it.
  let page = readFileSync(join(dist, "index.html"), "utf8"); for (const f of ["home.css", "home.js"]) page = page.replaceAll(`"/${f}"`, `"/${f}?v=${createHash("sha256").update(readFileSync(join(dist, f))).digest("hex").slice(0, 8)}"`); writeFileSync(join(dist, "index.html"), page);
  console.log(`web/dist: program ${(readdirSync(join(dist, "play/assets")).reduce((a, f) => a + readFileSync(join(dist, "play/assets", f)).length, 0) / 1e6).toFixed(2)} MB`);
}
async function check() {
  let bad = 0; const ask = async (path: string, want: number, headers: Record<string, string> = {}, test?: (r: Response) => boolean) => { const r = await fetch(SITE + path, { headers, redirect: "manual" }), good = r.status === want && (test?.(r) ?? true); if (!good) bad++; console.log(`${good ? "ok " : "BAD"} ${r.status} ${path} ${r.headers.get("content-type") ?? ""} ${r.headers.get("content-range") ?? r.headers.get("content-length") ?? ""}`); const text = r.headers.get("content-type")?.startsWith("text/html") ? await r.text() : (await r.body?.cancel(), ""); return text; };
  const own = (html: string, base: string) => [...new Set([...html.matchAll(/(?:src|href|poster|content)="([^"#]+)"/g)].filter(m => /^content/.test(m[0]) ? m[1].startsWith(SITE) : true).map(m => new URL(m[1].replaceAll("&amp;", "&"), SITE + base)).filter(u => u.origin === SITE && !u.pathname.endsWith("/")).map(u => u.pathname + u.search))];
  for (const page of ["/", "/play/"]) for (const p of own(await ask(page, 200), page)) await ask(p, p.endsWith(".mp4") ? 206 : 200, p.endsWith(".mp4") ? { range: "bytes=1000-1999" } : {}, r => !p.endsWith(".mp4") || r.headers.get("content-length") === "1000");
  await ask("/nowhere", 404); await ask(`${CITY}/nowhere.bin`, 404);
  for (const f of ["world.json", "packed.json", "start.json", "kit.json", "net.json", "layers.json", "signs.json", "movers.json"]) await ask(`${CITY}/${f}`, 200);
  for (const f of ["start", "near", "far", "side", "afar", "index", "kit", "movers"]) await ask(`${CITY}/${f}.z`, 206, { range: "bytes=65536-66559" }, r => r.headers.get("content-length") === "1024" && /immutable/.test(r.headers.get("cache-control") ?? ""));
  if (bad) { console.error(`${bad} of these are wrong`); process.exitCode = 1; }
}
const what = process.argv[2]; if (what === "build" || what === "deploy") await make();
if (what === "deploy") process.exitCode = spawnSync("npx", ["--yes", "wrangler@4", "deploy", "--config", join(web, "wrangler.jsonc")], { cwd: root, stdio: "inherit", shell: process.platform === "win32" }).status ?? 1;
else if (what === "check") await check(); else if (what !== "build") { console.error("node tools/web.ts build | deploy | check"); process.exitCode = 2; }
