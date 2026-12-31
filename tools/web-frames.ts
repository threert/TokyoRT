// Check the compositor as soon as the cover clears, before waiting for
// telemetry or input. Use a real WebGPU device and a local static build.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import sharp from "sharp";
import type { Browser } from "../engine/node_modules/playwright-core/index.d.ts";
import { servePreview } from "./web-local.ts";

const { chromium, webkit } = createRequire(resolve("engine/package.json"))("playwright-core") as typeof import("../engine/node_modules/playwright-core/index.d.ts");
const shots = process.argv.find(a => a.startsWith("--shots="))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
const apple = process.argv.includes("--webkit");
// Hold the geometry on the server so the optional panorama is definitely
// visible. Taking a screenshot early can itself refresh the transferred canvas.
let held: (() => void)[] | undefined;
const server = createServer((req, res) => {
  if (held && req.url?.endsWith(".vgb")) held.push(() => servePreview(req, res));
  else servePreview(req, res);
});
let browser: Browser | undefined;

async function checkFrame(bytes: Buffer, name: string) {
  if (shots) writeFileSync(join(shots, name + ".png"), bytes);
  const pixels = await sharp(bytes).resize(128, 72, { fit: "fill" }).removeAlpha().raw().toBuffer();
  // These entry views have a dense curb or street facade near the horizon.
  // A stale discovery frame has just the skyline and a flat grey plane there.
  // Keep the HUD and the edges of portrait layouts out of this measurement.
  let edges = 0;
  for (let y = 32; y < 47; y++) for (let x = 9; x < 119; x++) {
    const i = (y * 128 + x) * 3 + 1;
    if (Math.abs(pixels[i] - pixels[i - 3]) > 16) edges++;
  }
  assert.ok(edges >= 165, name + " has little visible street detail (" + edges + " edges)");
  console.log(name, edges, "edges");
}

try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/play/";
  browser = apple ? await webkit.launch() : await chromium.launch({ executablePath: process.env.BROWSER_PATH });
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(url);
  const keys = await page.locator("#manifest").evaluate(el =>
    (JSON.parse(el.textContent!).scenes as { key: string }[]).map(s => s.key));
  await page.close();
  assert.ok(keys.length);
  for (const modeName of ["look", "desktop", "touch"]) {
    const look = modeName === "look", mobile = modeName !== "desktop";
    const viewport = mobile ? { width: 393, height: 852 } : { width: 1088, height: 626 };
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: look ? 3 : 1 });
    for (const key of keys) {
      const walk = await context.newPage();
      const errors: string[] = [];
      walk.on("pageerror", e => errors.push(e.message));
      const name = [apple ? "webkit" : "chrome", key, viewport.width].join("-") + (look ? "-panorama" : "");
      if (look) held = [];
      try {
        await walk.goto(url + key + "/?live=1&stats", { waitUntil: "domcontentloaded" });
        if (look) {
          await walk.waitForFunction(() => document.body.dataset.looking === "true", undefined, { timeout: 12000 });
          await walk.locator("#sphere canvas").waitFor({ state: "visible", timeout: 3000 });
        }
      } finally {
        const pending = held;
        held = undefined;
        pending?.forEach(serve => serve());
      }
      await walk.waitForFunction(() => document.body.dataset.mode !== "loading", undefined, { timeout: 90000 });
      const mode = await walk.getAttribute("body", "data-mode");
      if (mode !== "ready") throw new Error(name + " needs a live WebGPU walk, got " + mode + " " + await walk.locator("#error").innerText());
      await walk.locator("#cover").waitFor({ state: "hidden" });
      await checkFrame(await walk.screenshot(), name);
      await walk.waitForFunction(() => !!document.querySelector<HTMLElement>("#stats")?.dataset.sample);
      const details = await walk.locator("#stats").evaluate(el => JSON.parse((el as HTMLElement).dataset.sample!));
      assert.ok(details.activeCars > 0 && details.triangles > 0);
      assert.equal(details.behind, 0);
      assert.deepEqual(errors, []);
      await walk.close();
    }
    await context.close();
  }
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
