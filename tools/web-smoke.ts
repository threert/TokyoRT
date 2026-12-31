// Local release checks of the actual built /play/ pages. No live bucket.
// BROWSER_PATH=/path/to/chrome npm run preview:check [-- --shots=out/qa]
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type { Browser, Page } from "../engine/node_modules/playwright-core/index.d.ts";
import type { Scene, Telemetry } from "../src/preview/data.ts";
import { servePreview } from "./web-local.ts";

const { chromium } = createRequire(resolve("engine/package.json"))("playwright-core") as typeof import("../engine/node_modules/playwright-core/index.d.ts");
const shots = process.argv.find(a => a.startsWith("--shots="))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
const paths: string[] = [], errors: string[] = [];
let problem = "";
const server = createServer((req, res) => {
  const path = new URL(req.url!, "http://localhost").pathname;
  paths.push(path);
  if (problem === "slow" && /^\/play\/assets\/[a-z-]+-[0-9a-f]{16}\.webp$/.test(path)) {
    const poster = readFileSync(join("web/dist", path));
    res.writeHead(200, { "Content-Type": "image/webp", "Content-Length": poster.length });
    res.write(poster.subarray(0, 4096));
    setTimeout(() => res.end(poster.subarray(4096)), 520);
    return;
  }
  if (path.startsWith("/play/assets/traffic-") && problem) {
    if (problem === "look") { setTimeout(() => servePreview(req, res), 2450); return; }
    if (problem === "stall") return; // cancelled by the test
    res.writeHead(problem === "missing" ? 404 : 200, { "Cache-Control": "no-store" });
    res.end("damaged");
    return;
  }
  servePreview(req, res);
});
const mode = async (p: Page) => {
  await p.waitForFunction(() => document.body.dataset.mode && document.body.dataset.mode !== "loading", undefined, { timeout: 90000 });
  return p.evaluate(() => document.body.dataset.mode);
};
const picture = async (p: Page, name: string) => {
  if (shots && ["ready", "panorama"].includes(await mode(p) ?? "")) await p.locator("#cover").waitFor({ state: "hidden" });
  if (shots) await p.screenshot({ path: join(shots, name + ".jpg"), quality: 90 });
};
const assets = (offset: number) => paths.slice(offset).filter(p => p.endsWith(".vgb")).map(p => p.split("/").pop()!);
const details = (p: Page): Promise<Telemetry> => p.locator("#stats").evaluate(el => JSON.parse((el as HTMLElement).dataset.sample!));
async function fitsOnScreen(p: Page) {
  const clipped = await p.evaluate(() => Array.from(document.querySelectorAll("header > *, nav > *, main button"))
    .filter(el => {
      const b = el.getBoundingClientRect();
      return getComputedStyle(el).visibility === "visible" && b.width > 0 &&
        (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5);
    }).map(el => el.textContent));
  assert.deepEqual(clipped, []);
}
async function swipe(p: Page, from: [number, number], to: [number, number], wait = 0) {
  const input = await p.context().newCDPSession(p);
  const finger = (x: number, y: number) => [{ x, y, id: 0 }];
  try {
    await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: finger(...from) });
    await input.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: finger(...to) });
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally { await input.detach(); }
}
let browser: Browser | undefined;
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + (server.address() as { port: number }).port + "/play/";
  browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH, args: ["--enable-unsafe-webgpu"] });
  const home = await browser.newPage({ viewport: { width: 1360, height: 880 }, locale: "zh-CN" });
  home.on("pageerror", e => errors.push(String(e)));
  await home.goto(new URL("/", url).href);
  assert.equal(await home.locator("html").getAttribute("lang"), "en");
  assert.match(await home.locator(".note.app").innerText(), /1\.6 km².*251 km²/);
  if (shots) await home.screenshot({ path: join(shots, "home-en.jpg"), quality: 90 });
  const phoneHome = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "zh-CN", isMobile: true, hasTouch: true });
  await phoneHome.goto(new URL("/", url).href);
  assert.equal(await phoneHome.locator("html").getAttribute("lang"), "en");
  if (shots) await phoneHome.screenshot({ path: join(shots, "home-mobile-en.jpg"), quality: 90 });
  for (const width of [390, 320]) {
    await phoneHome.setViewportSize({ width, height: 844 });
    assert.equal(await phoneHome.evaluate(() => document.documentElement.scrollWidth), width, "The landing page overflows a phone");
  }
  await phoneHome.close();
  await home.goto(new URL("/?lang=zh", url).href);
  assert.equal(await home.locator("#watch").isVisible(), false);
  assert.ok(await home.locator('a[href^="threert://github.com/threert/TokyoRT"]').count());
  assert.equal(await home.locator(".hero .launch .solid").textContent(), "网页试玩");
  assert.match(await home.locator('a[href*="pano=1"]').getAttribute("href") ?? "", /lang=zh/);
  if (shots) await home.screenshot({ path: join(shots, "landing.jpg"), quality: 90 });
  await home.locator("#language").click();
  assert.match(await home.locator(".hero .launch .solid").getAttribute("href") ?? "", /lang=en/);
  await home.reload();
  assert.equal(await home.locator("html").getAttribute("lang"), "en");
  await home.close();
  const shell = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await shell.goto(url);
  assert.ok(await shell.locator("noscript").isVisible());
  assert.ok(await shell.locator("#poster").isVisible());
  assert.ok(await shell.locator("#loading").isHidden());
  assert.ok(await shell.locator("#app").isHidden());
  assert.ok(!paths.some(p => p.includes("/worker-") || p.endsWith(".vgb")));
  await shell.close();
  const broken = await browser.newPage();
  await broken.route("**/play/assets/start-*.js", route => route.abort());
  await broken.goto(url);
  await broken.locator("#bootFailure").waitFor({ state: "visible" });
  assert.ok(await broken.locator("#cancel").isHidden());
  assert.ok(await broken.locator("#loading").isHidden());
  assert.ok(await broken.locator("#poster").isVisible());
  await broken.close();
  console.log("Landing, languages, static first paint OK");
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", e => errors.push(String(e)));
  const before = paths.length;
  await page.goto(url + "?live=1&stats", { waitUntil: "domcontentloaded" });
  const scenes = await page.locator("#manifest").evaluate(el => JSON.parse(el.textContent!).scenes) as Scene[];
  const cold = scenes[0];
  const ready = async () => {
    const state = await mode(page);
    assert.equal(state, "ready", "Live WebGPU required for the interactive checks. " + await page.locator("#error").textContent());
    assert.equal(await page.locator(".track").getAttribute("aria-valuenow"), "100");
    assert.ok(await page.locator("#cover").evaluate(el => (el as HTMLElement).inert));
    assert.ok(await page.locator("#hud").isVisible());
  };
  await ready();
  const seconds = await page.evaluate(() => (performance.now() / 1000).toFixed(2));
  await page.waitForSelector("#stats[data-sample]", { state: "attached" });
  const start = await details(page);
  assert.equal(start.behind, 0);
  assert.ok(start.triangles > 0 && start.activeCars > 0);
  assert.deepEqual(assets(before).sort(), cold.resources.map(a => a.file).sort());
  await picture(page, cold.key);
  console.log("Cold", cold.key, seconds + " s", (cold.budget.transfer / 1e6).toFixed(2) + " MB", start.activeCars, "cars");
  const play = paths.length;
  await page.keyboard.press("n");
  await page.keyboard.press("r");
  await page.keyboard.down("w");
  try {
    await page.waitForFunction(origin => {
      const state = JSON.parse(document.querySelector<HTMLElement>("#stats")!.dataset.sample!);
      return state.weather !== origin.weather && state.hour !== origin.hour && Math.hypot(state.x - origin.x, state.z - origin.z) > 0.15;
    }, start, { timeout: 5000 });
  } finally { await page.keyboard.up("w"); }
  assert.equal((await details(page)).behind, 0);
  assert.equal(assets(play).length, 0);
  await page.locator("#badge").click();
  assert.equal(await page.locator("#stops a").count(), scenes.length);
  await picture(page, "menu");
  if (scenes.length > 1) {
    const next = scenes[1], switchAt = paths.length;
    await page.locator("#stops a").nth(1).click();
    await page.waitForURL("**/play/" + next.key + "/**");
    await ready();
    const already = new Set(cold.resources.map(a => a.file));
    const need = next.resources.filter(a => !already.has(a.file));
    assert.deepEqual(assets(switchAt).sort(), need.map(a => a.file).sort());
    console.log("Switch", next.key, (need.reduce((n, a) => n + a.bytes, 0) / 1e6).toFixed(2) + " MB", "shared files reused");
    await picture(page, next.key);
    if (next.key === "bridge") {
      const mark = paths.length;
      await page.keyboard.down("Shift");
      await page.keyboard.down("s");
      try {
        await page.waitForSelector('#edge[data-state="near"]', { timeout: 6000 });
        await page.waitForSelector('#edge[data-state="blocked"]', { timeout: 6000 });
      } finally { await page.keyboard.up("s"); await page.keyboard.up("Shift"); }
      await picture(page, "boundary");
      await page.locator("#edge button").click();
      assert.ok(await page.locator("#sheet #native").isVisible());
      await page.keyboard.press("Escape");
      await page.keyboard.press("Home");
      await page.waitForSelector("#edge", { state: "hidden" });
      assert.equal(assets(mark).length, 0);
      console.log("Boundary, client prompt and return OK");
    }
    await page.goBack();
    await ready();
  } else {
    await page.keyboard.press("Escape");
  }
  await page.locator("#app").click();
  assert.match(await page.locator("#native").innerText(), /ThreeRT 0\.6\.12/);
  assert.equal(await page.locator('#native a[href="https://threert.dev/download/"]:visible').count(), 1);
  const key = await page.locator("body").getAttribute("data-place");
  assert.ok(key);
  assert.equal(await page.locator('#native a[href^="threert:"]').count(), 1);
  assert.equal(await page.locator('#native a[href^="threert:"]').getAttribute("href"),
    "threert://github.com/threert/TokyoRT/open/threert/tokyo/" + key);
  await picture(page, "client");
  await page.close();

  // A cold live download can have a temporary interactive cover. The
  // first presented frame must look in the direction the visitor picked.
  const looking = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  problem = "look";
  await looking.goto(url + "?live=1&stats", { waitUntil: "domcontentloaded" });
  await looking.waitForSelector("body[data-looking]");
  assert.ok(await looking.locator("#hud").isHidden());
  await looking.mouse.move(720,130);
  await looking.mouse.down();
  await looking.mouse.move(445,130,{steps:8});
  await looking.mouse.up();
  if (shots) await looking.screenshot({ path: join(shots, "waiting.jpg"), quality: 90 });
  assert.equal(await mode(looking),"ready");
  problem = "";
  await looking.waitForSelector("#stats[data-sample]", {state:"attached"});
  const delta = ((await details(looking)).yaw - cold.view[2] + 720) % 360;
  assert.ok(delta > 19 && delta < 33, "Wrong initial heading: " + delta);
  assert.equal(await looking.locator("#sphere canvas").count(),0);
  await looking.close();
  console.log("Interactive cover and camera handoff OK");

  for (const kind of ["missing", "bad", "stall"]) {
    const test = await browser.newPage();
    problem = kind;
    const mark = paths.length;
    await test.goto(url + "?live=1", { waitUntil: "domcontentloaded" });
    const expected = problem === "stall" ? "cancelled" : "error";
    if (problem === "stall") {
      await test.waitForSelector("body[data-stage=download]");
      await test.locator("#cancel").click();
    }
    assert.equal(await mode(test), expected);
    assert.ok(await test.locator("#again").isVisible());
    assert.ok(!await test.locator("#hud").isVisible());
    if (problem !== "stall") assert.equal(assets(mark).filter(f => f.startsWith("traffic-")).length, 2);
    await picture(test, kind);
    problem = "";
    if (kind === "bad") {
      await test.locator("#again").click();
      await test.waitForSelector("body[data-mode=ready]", { timeout: 60000 });
    }
    await test.close();
    console.log(kind, expected, "OK");
  }

  for (const low of ["absent", "refused", "3g", "save", "slow"]) {
    const fallback = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "zh-CN",
    });
    await fallback.addInitScript(k => {
      if (k === "slow") Object.defineProperty(navigator, "connection", { value: undefined });
      else if (k === "save" || k === "3g") Object.defineProperty(navigator, "connection", { value: { saveData: k === "save", effectiveType: k } });
      else Object.defineProperty(navigator, "gpu", { value: k === "absent" ? undefined : { requestAdapter: async () => null } });
    }, low);
    const at = paths.length;
    if (low === "slow") problem = low;
    await fallback.goto(url);
    assert.equal(await fallback.locator("html").getAttribute("lang"), "en");
    assert.equal(await mode(fallback), "panorama");
    problem = "";
    assert.equal(assets(at).length, 0);
    assert.ok(!paths.slice(at).some(p => p.includes("/worker-")));
    assert.equal(await fallback.locator("#live").isVisible(), ["3g", "save", "slow"].includes(low));
    await fallback.locator("#cover").waitFor({ state: "hidden" });
    await fitsOnScreen(fallback);
    await picture(fallback, low);
    if (low === "save" || low === "slow") {
      const yaw = await fallback.locator("#sphere canvas").getAttribute("data-yaw");
      await swipe(fallback, [270, 400], [90, 410]);
      await fallback.waitForFunction(t => document.querySelector<HTMLCanvasElement>("#sphere canvas")!.dataset.yaw !== t, yaw);
      assert.equal(assets(at).length, 0);
      await fallback.locator("#live").tap();
      await fallback.waitForSelector("body[data-mode=ready]", { timeout: 60000 });
      assert.match(fallback.url(), /live=1/);
    }
    await fallback.close();
    console.log(low, "panorama, no live scene worker or geometry");
  }
  const mobile = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, locale: "en-US" });
  mobile.on("pageerror", e => errors.push(String(e)));
  await mobile.goto(url + "?live=1&stats");
  assert.equal(await mode(mobile), "ready");
  await mobile.waitForSelector("#stats[data-sample]", { state: "attached" });
  const initial = await details(mobile);
  await fitsOnScreen(mobile);
  await picture(mobile, "touch");
  const last = paths.length;
  await swipe(mobile, [64, 323], [64, 262], 700);
  await swipe(mobile, [240, 300], [175, 300], 80);
  await mobile.waitForFunction(origin => {
    const sample = JSON.parse(document.querySelector<HTMLElement>("#stats")!.dataset.sample!);
    return Math.abs(sample.yaw - origin.yaw) > 2 && Math.hypot(sample.x - origin.x, sample.z - origin.z) > 0.1;
  }, initial, { timeout: 6000 });
  await mobile.setViewportSize({ width: 844, height: 390 });
  await mobile.locator("#weather").tap();
  await mobile.waitForFunction(w => JSON.parse(document.querySelector<HTMLElement>("#stats")!.dataset.sample!).weather !== w, initial.weather);
  assert.equal((await details(mobile)).behind, 0);
  await fitsOnScreen(mobile);
  assert.equal(assets(last).length, 0);
  await picture(mobile, "landscape");
  await mobile.close();
  console.log("Touch, rotate, weather and portrait / landscape OK");
  assert.ok(!paths.some(p => p.startsWith("/city/") || p.startsWith("/threert/")));
  assert.deepEqual(errors, []);
  console.log("All local preview checks passed");
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
