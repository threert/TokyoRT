// node tools/web.ts build | package | page | deploy | check
// build   bounded Web preview and landing pages from a publisher's export
// package native player only, independent of the Web selection
// page    inline the native player styles (also run by package)
// deploy  explicitly publish both artifacts, keeping the full city in R2
import { catalogue, writePages } from "./web-pages.ts";
import { spawnSync } from "node:child_process"; import { createHash } from "node:crypto"; import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { join, resolve, sep } from "node:path"; import { CITY } from "../src/site.ts"; import { PAGE, page } from "./page.ts";
const root = join(import.meta.dirname, ".."), web = join(root, "web"), dist = join(web, "dist"), SITE = process.env.SITE ?? "https://tokyo.threert.app", { build } = createRequire(join(root, "engine/package.json"))("esbuild") as { build(o: object): Promise<{ metafile: { outputs: Record<string, { entryPoint?: string; bytes: number }> } }> };

async function make() {
  const source = resolve(root, process.env.PREVIEW_DIR ?? "out/preview");
  if (source === dist || source.startsWith(dist + sep)) throw new Error("Preview export must be outside web/dist");
  // Only swap after every export, poster and program has passed validation.
  // Preserve the independent native package and the previous build on failure.
  const stage = mkdtempSync(join(web, ".preview-"));
  const output = join(stage, "build"), previous = join(stage, "previous");
  try {
    await makeSite(source, output);
    const player = join(dist, "threert");
    if (existsSync(player)) cpSync(player, join(output, "threert"), { recursive: true });
    if (existsSync(dist)) renameSync(dist, previous);
    try { renameSync(output, dist); }
    catch (e) {
      if (existsSync(previous)) renameSync(previous, dist);
      throw e;
    }
    rmSync(stage, { recursive: true });
  } catch (e) {
    // A failed rollback must never remove the last good package.
    if (!existsSync(previous)) rmSync(stage, { recursive: true });
    throw e;
  }
}

async function makeSite(source: string, dist: string) {
  const data = catalogue(source);
  cpSync(join(web, "site"), dist, { recursive: true });
  mkdirSync(join(dist, "play"), { recursive: true });
  const r = await build({ entryPoints: [join(web, "play/start.ts"), join(web, "play/worker.ts")], bundle: true, splitting: true, format: "esm", target: "es2022", outdir: join(dist, "play/assets"), entryNames: "[name]-[hash]", chunkNames: "[name]-[hash]", minify: true, metafile: true, logLevel: "warning", absWorkingDir: root });
  const program = (name: string) => Object.entries(r.metafile.outputs).find(([, o]) => o.entryPoint?.endsWith(`play/${name}.ts`))![0].split("/").pop()!;
  await writePages(web, dist, source, data, { start: program("start"), worker: program("worker") });
  // What the landing page asks for by name may change: its address changes with it.
  let page = readFileSync(join(dist, "index.html"), "utf8").replaceAll("{{firstMB}}", (data.scenes[0].budget.transfer / 1e6).toFixed(1)); for (const f of ["home.css", "home.js"]) page = page.replaceAll(`"/${f}"`, `"/${f}?v=${createHash("sha256").update(readFileSync(join(dist, f))).digest("hex").slice(0, 8)}"`); writeFileSync(join(dist, "index.html"), page);
  console.log(`web/dist: program ${(readdirSync(join(dist, "play/assets")).filter(f => f.endsWith(".js")).reduce((a, f) => a + readFileSync(join(dist, "play/assets", f)).length, 0) / 1e6).toFixed(2)} MB`);
}
function pack() {
  const out = join(dist, "threert/v1"); writeFileSync(PAGE, page());
  const r = spawnSync("node", [join(root, "engine/cli/threert.ts"), "package", "--project", root, "--out", out], { cwd: root, stdio: "inherit" }); if (r.status !== 0) throw r.error ?? new Error("threert package failed");
}
async function check() {
  let bad = 0; const ask = async (path: string, want: number, headers: Record<string, string> = {}, test?: (r: Response) => boolean) => { const r = await fetch(SITE + path, { headers, redirect: "manual" }), good = r.status === want && (test?.(r) ?? true); if (!good) bad++; console.log(`${good ? "ok " : "BAD"} ${r.status} ${path} ${r.headers.get("content-type") ?? ""} ${r.headers.get("content-range") ?? r.headers.get("content-length") ?? ""}`); const text = r.headers.get("content-type")?.startsWith("text/html") ? await r.text() : (await r.body?.cancel(), ""); return text; };
  const own = (html: string, base: string) => [...new Set([...html.matchAll(/(?:src|href|poster|content)="([^"#]+)"/g)].filter(m => /^content/.test(m[0]) ? m[1].startsWith(SITE) : true).map(m => new URL(m[1].replaceAll("&amp;", "&"), SITE + base)).filter(u => u.origin === SITE && !u.pathname.endsWith("/")).map(u => u.pathname + u.search))];
  for (const page of ["/", "/play/"]) for (const p of own(await ask(page, 200), page)) await ask(p, p.endsWith(".mp4") ? 206 : 200, p.endsWith(".mp4") ? { range: "bytes=1000-1999" } : {}, r => !p.endsWith(".mp4") || r.headers.get("content-length") === "1000");
  await ask("/nowhere", 404); await ask(`${CITY}/nowhere.bin`, 404);
  for (const f of ["world.json", "layers-a-0.bc7", "layers-b-0.bin", "signs-0.bc7", "terrain.bin", "packed.json", "kit.json", "net.json", "layers.json", "signs.json", "movers.json"]) await ask(`${CITY}/${f}`, 200);
  /* A city may read what has not changed from where an earlier one has it. */ const { files } = JSON.parse(await (await fetch(new URL(`${CITY}/packed.json`, SITE))).text()) as { files: Record<string, { in?: string }> };
  const starts = (await fetch(SITE + CITY + "/start.json", { method: "HEAD" })).ok;
  for (const f of [...(starts ? ["start"] : []), "near", "far", "side", "afar", "whole", "index", "kit", "movers"]) await ask(new URL(`${files[f]?.in ? `${files[f].in}/` : ""}${f}.z`, new URL(`${CITY}/`, SITE)).pathname, 206, { range: "bytes=65536-66559" }, r => r.headers.get("content-length") === "1024" && /immutable/.test(r.headers.get("cache-control") ?? ""));
  /* The package as the app reads it: every file at its own address, without a redirect, with the sum that the list gives. Asked for as a page, which is when something may be put into it. */ const at = (JSON.parse(readFileSync(join(root, "threert.json"), "utf8")) as { package: string }).package;
  for (const [f, { bytes, sha256 }] of Object.entries((await (await fetch(at + "files.json")).json() as { files: Record<string, { bytes: number; sha256: string }> }).files)) {
    const r = await fetch(at + f, { redirect: "manual", headers: { accept: "text/html" } }), b = Buffer.from(await r.arrayBuffer()), good = r.status === 200 && b.length === bytes && createHash("sha256").update(b).digest("hex") === sha256; if (!good) bad++; console.log(`${good ? "ok " : "BAD"} ${r.status} ${at + f} ${b.length} of ${bytes}`);
  }
  if (bad) { console.error(`${bad} of these are wrong`); process.exitCode = 1; }
}
const what = process.argv[2]; if (what === "page") writeFileSync(PAGE, page()); if (what === "build" || what === "deploy") await make(); if (what === "package" || what === "deploy") pack();
if (what === "deploy") process.exitCode = spawnSync("npx", ["--yes", "wrangler@4", "deploy", "--config", join(web, "wrangler.jsonc")], { cwd: root, stdio: "inherit", shell: process.platform === "win32" }).status ?? 1;
else if (what === "check") await check(); else if (what !== "build" && what !== "package" && what !== "page") { console.error("node tools/web.ts build | package | deploy | check"); process.exitCode = 2; }
