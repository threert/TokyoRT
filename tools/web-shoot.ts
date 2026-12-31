// Photograph a published cut locally. The live visitor never downloads these faces unless
// they choose the 360 view or the browser has no usable adapter.
// BROWSER_PATH=… npm run preview:photos -- [source] [output] [--only=crossing] [--hour=15.2]
// For lossless comparisons in a separate folder use --poster --png --view=x,z,yaw,pitch,hour --fov=60
// --advance=N simulates N more frames at 30 Hz before photographing traffic.
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import type { Browser } from "../engine/node_modules/playwright-core/index.d.ts";
import { catalogue } from "./web-pages.ts";

const args = process.argv.slice(2);
const [source = "out/preview", output = "web/play/posters"] = args.filter(s => !s.startsWith("--"));
const format = args.includes("--png") ? "png" : "webp";
const option = (key: string) => args.find(a => a.startsWith("--" + key + "="))?.split("=")[1];
const data = catalogue(source);
const only = option("only")?.split(",");
const advance = Number(option("advance") ?? 0);
if (!Number.isSafeInteger(advance) || advance < 0) throw new Error("--advance must be a non-negative frame count");
const require = createRequire(resolve("engine/package.json"));
const { build } = require("esbuild") as typeof import("../engine/node_modules/esbuild/lib/main.js");
const { chromium } = require("playwright-core") as typeof import("../engine/node_modules/playwright-core/index.d.ts");
const script = await build({
  stdin: {
    resolveDir: process.cwd(), loader: "ts", contents: `
    import { visit } from "./src/preview/scene.ts";
    window.shoot = async ({scene, maps, width, height, panorama, yaw, pitch, fov, format}) => {
      const canvas = document.querySelector("canvas");
      const pose = {yaw, pitch, fov, panorama};
      const policy = {limit: scene.budget};
      const size = {width, height, ratio: 1};
      const shot = await visit(canvas, {scene, maps, base: location.href, size, policy}, () => {}, () => {}, e => {throw e}, new AbortController().signal, pose);
      for (let i = 0; i < ${advance}; i++) {
        await new Promise(r => requestAnimationFrame(r));
        shot.draw(1 / 30);
      }
      return async (turn, tilt) => {
        pose.yaw = turn; pose.pitch = tilt;
        for(let i = 0; i < 12; i++) {
          await new Promise(r => requestAnimationFrame(r));
          shot.draw(0);
        }
        return canvas.toDataURL("image/" + format, panorama ? .82 : .77);
      };
    };`
  },
  format: "esm", platform: "browser", target: "es2022", bundle: true, write: false, minify: true
});
const files = new Set(data.scenes.flatMap(s => s.resources.map(a => a.file)));
const host = createServer((req, res) => {
  const file = req.url?.slice(1);
  if (!file) res.writeHead(200, { "Content-Type": "text/html" }).end('<canvas></canvas><script type="module" src="/shot.js"></script>');
  else if (file === "shot.js") res.writeHead(200, { "Content-Type": "text/javascript" }).end(script.outputFiles[0].contents);
  else if (files.has(file)) res.writeHead(200).end(readFileSync(join(source, file)));
  else res.writeHead(404).end();
});
let browser: Browser | undefined;
try {
  await new Promise<void>(done => host.listen(0, "127.0.0.1", done));
  const origin = "http://127.0.0.1:" + (host.address() as { port: number }).port + "/";
  browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH, args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--disable-background-timer-throttling"] });
  mkdirSync(output, { recursive: true });
  for (const scene of data.scenes) {
    if (only && !only.includes(scene.key)) continue;
    if (option("hour")) scene.view[4] = Number(option("hour"));
    if (option("view")) scene.view = option("view")!.split(",").map(Number) as typeof scene.view;
    const [, , yaw, pitch] = scene.view;
    for (const panorama of [false, true]) {
      if (args.includes("--panorama") && !panorama || args.includes("--poster") && panorama) continue;
      const width = Number(option("width") ?? (panorama ? 896 : 960)), height = panorama ? width : Math.floor(width * 9 / 16);
      const page = await browser.newPage({ viewport: { width, height } });
      page.on("pageerror", e => console.error(e.message));
      await page.goto(origin);
      await page.evaluate(async v => { (window as any).capture = await (window as any).shoot(v); }, {
        scene, maps: data.maps, width, height, yaw, pitch: panorama ? 0 : pitch, fov: panorama ? 90.08 : Number(option("fov") ?? 60), panorama, format
      });
      const turns = option("turns")?.split(",").map(Number);
      const views = turns ? turns.map(t => [t, pitch]) : panorama ? [[yaw, 0], [yaw + 90, 0], [yaw + 180, 0], [yaw + 270, 0], [yaw, 90], [yaw, -90]] : [[yaw, pitch]];
      for (const [i, pose] of views.entries()) {
        const url = await page.evaluate(([turn, tilt]) => (window as any).capture(turn, tilt) as Promise<string>, pose);
        if (!url.startsWith("data:image/" + format + ";base64,")) throw new Error("Capture failed");
        const file = scene.key + (panorama || turns ? "-" + i : "") + "." + format;
        const bytes = Buffer.from(url.split(",")[1], "base64");
        writeFileSync(join(output, file), bytes);
        console.log(file, Math.round(bytes.length / 1000), "kB");
      }
      await page.close();
    }
  }
} finally {
  await browser?.close();
  host.close();
}
