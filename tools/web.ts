// The site at tokyo.threert.app.   node tools/web.ts build | package | deploy | check
//   build    web/dist: the landing page (web/site), and the program for a browser (web/play and src) under /play/.
//   package  web/dist/threert/v1: the program for the ThreeRT app (threert.json, engine/docs/PROJECTS.md). Its page is that of
//            the browser without what only a browser needs; the city it reads from the site.
//   deploy   does both, and publishes it with the Worker (web/worker.ts). The city itself is in the bucket: tools/web-pack.ts,
//            web-deflate.ts and web-start.ts make its files.
//   check    asks the site for everything that a visit needs.
import { spawnSync } from "node:child_process"; import { createHash } from "node:crypto"; import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { join } from "node:path"; import { CITY } from "../src/site.ts";
const root = join(import.meta.dirname, ".."), web = join(root, "web"), dist = join(web, "dist"), SITE = process.env.SITE ?? "https://tokyo.threert.app", { build } = createRequire(join(root, "engine/package.json"))("esbuild") as { build(o: object): Promise<{ metafile: { outputs: Record<string, { entryPoint?: string; bytes: number }> } }> };

async function make() {
  rmSync(dist, { recursive: true, force: true }); cpSync(join(web, "site"), dist, { recursive: true }); mkdirSync(join(dist, "play"), { recursive: true });
  const r = await build({ entryPoints: [join(web, "play/start.ts"), join(web, "play/app.ts")], bundle: true, splitting: true, format: "esm", target: "es2022", outdir: join(dist, "play/assets"), entryNames: "[name]-[hash]", chunkNames: "[name]-[hash]", minify: true, metafile: true, logLevel: "warning", absWorkingDir: root });
  const program = (name: string) => Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint?.endsWith(`play/${name}.ts`))![0].split("/").pop()!, css = readFileSync(join(web, "play/play.css")), style = `play-${createHash("sha256").update(css).digest("hex").slice(0, 8)}.css`;
  writeFileSync(join(dist, "play/assets", style), css); writeFileSync(join(dist, "play/index.html"), readFileSync(join(web, "play/index.html"), "utf8").replace('src="start.js"', `src="assets/${program("start")}"`).replace('src="app.js"', `src="assets/${program("app")}"`).replace('href="play.css"', `href="assets/${style}"`));
  // What the landing page asks for by name may change: its address changes with it.
  let page = readFileSync(join(dist, "index.html"), "utf8"); for (const f of ["home.css", "home.js"]) page = page.replaceAll(`"/${f}"`, `"/${f}?v=${createHash("sha256").update(readFileSync(join(dist, f))).digest("hex").slice(0, 8)}"`); writeFileSync(join(dist, "index.html"), page);
  console.log(`web/dist: program ${(readdirSync(join(dist, "play/assets")).reduce((a, f) => a + readFileSync(join(dist, "play/assets", f)).length, 0) / 1e6).toFixed(2)} MB`);
}
function pack() {
  const css = readFileSync(join(web, "play/play.css"), "utf8"), page = readFileSync(join(web, "play/index.html"), "utf8").replace(/\s*<!--browser-->[^]*?<!--\/browser-->/g, "").replace('<link rel="stylesheet" href="play.css">', () => `<style>\n${css}</style>`), out = join(dist, "threert/v1");
  if (/<script|href="\//.test(page)) throw new Error("the page for the app asks for something of the site"); writeFileSync(join(dist, "threert.html"), page.replace("url(/media/shibuya-1280.webp) center / cover ", ""));
  const r = spawnSync("node", [join(root, "engine/cli/threert.ts"), "package", "--project", root, "--out", out], { cwd: root, stdio: "inherit" }); rmSync(join(dist, "threert.html")); if (r.status) throw new Error("threert package failed");
}
async function check() {
  let bad = 0; const ask = async (path: string, want: number, headers: Record<string, string> = {}, test?: (r: Response) => boolean) => { const r = await fetch(SITE + path, { headers, redirect: "manual" }), good = r.status === want && (test?.(r) ?? true); if (!good) bad++; console.log(`${good ? "ok " : "BAD"} ${r.status} ${path} ${r.headers.get("content-type") ?? ""} ${r.headers.get("content-range") ?? r.headers.get("content-length") ?? ""}`); const text = r.headers.get("content-type")?.startsWith("text/html") ? await r.text() : (await r.body?.cancel(), ""); return text; };
  const own = (html: string, base: string) => [...new Set([...html.matchAll(/(?:src|href|poster|content)="([^"#]+)"/g)].filter(m => /^content/.test(m[0]) ? m[1].startsWith(SITE) : true).map(m => new URL(m[1].replaceAll("&amp;", "&"), SITE + base)).filter(u => u.origin === SITE && !u.pathname.endsWith("/")).map(u => u.pathname + u.search))];
  for (const page of ["/", "/play/"]) for (const p of own(await ask(page, 200), page)) await ask(p, p.endsWith(".mp4") ? 206 : 200, p.endsWith(".mp4") ? { range: "bytes=1000-1999" } : {}, r => !p.endsWith(".mp4") || r.headers.get("content-length") === "1000");
  await ask("/nowhere", 404); await ask(`${CITY}/nowhere.bin`, 404);
  for (const f of ["world.json", "layers-a-small.bc7", "layers-b-small.bc7", "signs-small.bc7", "terrain.bin", "packed.json", "start.json", "kit.json", "net.json", "layers.json", "signs.json", "movers.json"]) await ask(`${CITY}/${f}`, 200);
  /* A city may read what has not changed from where an earlier one has it. */ const { files } = JSON.parse(await (await fetch(new URL(`${CITY}/packed.json`, SITE))).text()) as { files: Record<string, { in?: string }> };
  for (const f of ["start", "near", "far", "side", "afar", "whole", "index", "kit", "movers"]) await ask(new URL(`${files[f]?.in ? `${files[f].in}/` : ""}${f}.z`, new URL(`${CITY}/`, SITE)).pathname, 206, { range: "bytes=65536-66559" }, r => r.headers.get("content-length") === "1024" && /immutable/.test(r.headers.get("cache-control") ?? ""));
  /* The package as the app reads it: every file at its own address, without a redirect, with the sum that the list gives. Asked for as a page, which is when something may be put into it. */ const at = (JSON.parse(readFileSync(join(root, "threert.json"), "utf8")) as { package: string }).package;
  for (const [f, { bytes, sha256 }] of Object.entries((await (await fetch(at + "files.json")).json() as { files: Record<string, { bytes: number; sha256: string }> }).files)) {
    const r = await fetch(at + f, { redirect: "manual", headers: { accept: "text/html" } }), b = Buffer.from(await r.arrayBuffer()), good = r.status === 200 && b.length === bytes && createHash("sha256").update(b).digest("hex") === sha256; if (!good) bad++; console.log(`${good ? "ok " : "BAD"} ${r.status} ${at + f} ${b.length} of ${bytes}`);
  }
  if (bad) { console.error(`${bad} of these are wrong`); process.exitCode = 1; }
}
const what = process.argv[2]; if (what === "build" || what === "deploy" || what === "package") await make(); if (what === "package" || what === "deploy") pack();
if (what === "deploy") process.exitCode = spawnSync("npx", ["--yes", "wrangler@4", "deploy", "--config", join(web, "wrangler.jsonc")], { cwd: root, stdio: "inherit", shell: process.platform === "win32" }).status ?? 1;
else if (what === "check") await check(); else if (what !== "build" && what !== "package") { console.error("node tools/web.ts build | package | deploy | check"); process.exitCode = 2; }
