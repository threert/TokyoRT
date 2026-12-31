// The document is already a useful first paint. The renderer belongs to the
// visit and cannot fetch a world index, switch a LOD or escape the chosen walk.
import { choosePreview, loadingPanorama, mountPreview, panorama, type PreviewMessage, type Progress } from "@threert/three/preview";
import { PREVIEW_LIMIT, fieldOfView, type Catalogue, type Command, type Scene, type Telemetry } from "../../src/preview/data.ts";
import type { Feedback, Input, Visit } from "../../src/preview/scene.ts";
import { ways } from "./app.ts";
import { controls } from "./controls.ts";

const $ = <T extends HTMLElement = HTMLElement>(query: string) => document.querySelector<T>(query)!;
const canvas = $<HTMLCanvasElement>("#scene"), sheet = $<HTMLDialogElement>("#sheet"), body = document.body;
const catalogue = JSON.parse($("#manifest").textContent!) as Omit<Catalogue, "scenes"> & { scenes: (Scene & { thumb: string; faces: string[]; photoBytes: number })[] };
const { scenes, maps } = catalogue, params = new URLSearchParams(location.search);
const stop = scenes.find(s => s.key === body.dataset.place)!;
const module = $<HTMLScriptElement>("script[data-worker]").dataset.worker!;
const size = () => ({ width: innerWidth, height: innerHeight, ratio: devicePixelRatio });
let locale = "en";
try { locale = localStorage.getItem("language") || locale; } catch {}
const zh = (params.get("lang") || locale).startsWith("zh");
const say = (en: string, cn: string) => zh ? cn : en;
const title = (s: Scene) => say(s.title, s.zh);
const entry = new AbortController();
let conserve = false, photo = params.has("pano");
const link = (s: Scene, still = photo) => {
  const q = new URLSearchParams();
  if (params.has("lang")) q.set("lang", say("en", "zh"));
  if (still) q.set("pano", "1");
  else if (conserve || photo || params.has("live")) q.set("live", "1");
  return "/play/" + s.key + "/" + (q.size ? "?" + q : "");
};
const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
const previous = ["bridge", "center-gai", "", "harajuku"];
const named = params.get("scene") || (params.has("place") && previous[Number(params.get("place"))]);
const jump = scenes.find(s => s.key === named);
const time = Number(params.get("hour") || NaN);
if (zh) {
  document.documentElement.lang = "zh-CN";
  document.querySelectorAll<HTMLElement>("[data-zh]").forEach(e => { e.textContent = e.dataset.zh!; });
  $("h1").textContent = $("#badge b").textContent = title(stop);
  document.title = title(stop) + " · TokyoRT 网页试玩";
}
if (params.has("lang")) $<HTMLAnchorElement>("#home").href = "/?lang=" + say("en", "zh");
if (scenes.length > 1) $("#shortcuts").textContent = "1–" + scenes.length + " · H";
else $("#shortcutText").textContent = say("Stats", "性能数据");
const stage: Record<string, string> = {
  check: say("Checking graphics", "检查图形能力"), download: say("Downloading street", "下载街区"),
  textures: say("Reading textures", "解码材质"), build: say("Building the street", "组装街区"),
  upload: say("Preparing geometry", "上传几何"), compile: say("Compiling materials", "编译材质"),
  present: say("Rendering first view", "绘制首帧")
};
const weather = zh ? ["晴", "阴", "雨", "雨后"] : ["Clear", "Cloudy", "Rain", "Clearing"];
const clock = (hour: number) => {
  const min = Math.floor(hour * 60 + 0.001) % 1440;
  return [Math.floor(min / 60), min % 60].map(s => String(s).padStart(2, "0")).join(":");
};
const names = {
  list: say("Choose a walk", "选择街区"), keys: say("Walk controls", "步行操作"),
  native: say("Explore Tokyo in ThreeRT", "在 ThreeRT 探索东京")
};
type Sheet = keyof typeof names;
let session: ReturnType<typeof mountPreview<Visit, Input, Feedback>> | undefined;
let ready = false, stopped = false;
const tell = (what: Command) => session?.input({ type: "command", what });
const hint = $("#hint"), edge = $("#edge"), stats = $("#stats");

function dialog(key: Sheet) {
  $("#sheet-name").textContent = names[key];
  for (const id of Object.keys(names)) $("#" + id).hidden = id !== key;
  if (key === "native" && !$("#ways").childElementCount) $("#ways").append(ways(zh, stop.key));
  if (key === "list" && !$("#stops").childElementCount) for (const [i, s] of scenes.entries()) {
    const a = document.createElement("a"), image = new Image(70, 44);
    a.href = link(s);
    a.className = "stop";
    image.alt = "";
    image.src = s.thumb;
    if (s === stop) {
      a.setAttribute("aria-current", "page");
      a.onclick = e => { if (!stopped) { e.preventDefault(); dismiss(); } };
    }
    const name = document.createElement("strong"), note = document.createElement("small"), amount = document.createElement("em");
    name.textContent = title(s);
    note.textContent = (i + 1) + "  ·  " + s.japanese;
    amount.textContent = mb(photo && s.photoBytes ? s.photoBytes : s.budget.transfer) + " MB";
    const text = document.createElement("div");
    text.append(name, note);
    a.append(image, text, amount);
    $("#stops").append(a);
  }
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  pause();
}
const enable = controls(canvas, move => {
  hint.hidden = true;
  session?.input({ type: "move", move });
}, key => {
  if (key === "KeyN") tell("time");
  if (key === "KeyR") tell("weather");
  if (key === "KeyK") dialog("keys");
  if (key === "KeyH") stats.hidden = !stats.hidden;
  if (key === "Home") tell("reset");
  if (["KeyG", "KeyF", "KeyV", "KeyC"].includes(key)) dialog("native");
  if (key.startsWith("Digit")) {
    const to = scenes[Number(key.slice(-1)) - 1];
    if (!to) dialog("native");
    else if (to !== stop) location.assign(link(to));
    else tell("reset");
  }
});
function pause() {
  const active = ready && !sheet.open && !document.hidden;
  enable(active);
  if (ready) tell(active ? "resume" : "pause");
}
// The 'close' event is queued for a later frame. Resume input immediately
// so a movement key pressed just after Escape isn't lost until key repeat.
function dismiss(e?: Event) {
  e?.preventDefault();
  sheet.close();
  pause();
}
sheet.addEventListener("cancel", dismiss);
sheet.addEventListener("submit", dismiss);
sheet.addEventListener("close", pause);
sheet.addEventListener("click", e => {
  const rect = sheet.getBoundingClientRect();
  if (e.target === sheet && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) dismiss();
});
document.querySelectorAll<HTMLElement>(".places").forEach(el => { el.onclick = () => dialog("list"); });
document.querySelectorAll<HTMLElement>(".native").forEach(el => { el.onclick = () => dialog("native"); });
$("#help").onclick = () => dialog("keys");
$("#reset").onclick = () => { dismiss(); tell("reset"); };
$("#time").onclick = () => tell("time");
$("#weather").onclick = () => tell("weather");
$("#copy").onclick = async () => {
  const address = new URL(link(stop), location.origin).href;
  try { await navigator.clipboard.writeText(address); $("#copy").textContent = say("Copied", "已复制"); }
  catch { prompt(say("Copy link", "复制链接"), address); }
};
document.addEventListener("visibilitychange", pause);
addEventListener("resize", () => session?.input({ type: "resize", size: size() }));
addEventListener("pagehide", () => { entry.abort(); session?.stop(); enable(false); });
addEventListener("pageshow", e => { if (e.persisted) location.reload(); });

let finishLoading: (() => void) | undefined;
const originalLimit = $("#limit").textContent;
function closeCover() {
  finishLoading?.();
  finishLoading = undefined;
  if (body.dataset.looking) $("#limit").textContent = originalLimit;
  delete body.dataset.looking;
}

function end(cancelled: boolean, reason = "") {
  if (stopped) return;
  clearInterval(compiling);
  stopped = true;
  closeCover();
  entry.abort();
  ready = false;
  session?.stop();
  enable(false);
  $("#cover").inert = false;
  body.dataset.mode = cancelled ? "cancelled" : "error";
  $("#loading").hidden = $("#hud").hidden = $("#cancel").hidden = true;
  $("#error").hidden = $("#again").hidden = false;
  const unsupported = /WebGPU|Insufficient|not supported|budget/.test(reason);
  const missing = /visual check/.test(reason);
  if (reason) console.error("Street preview", reason);
  $("#error h2").textContent = cancelled ? say("Loading stopped", "加载已取消")
    : missing ? say("The street didn’t render correctly", "街道未能正确绘制")
    : unsupported ? say("This walk needs WebGPU", "此街区需要 WebGPU")
    : say("Couldn’t finish this walk", "街区准备未完成");
  $("#error p").textContent = cancelled ? say("Restart when you’re ready or choose another street.", "可以重新进入或选择其他街区。")
    : missing ? say("Retry, look around the panorama or open the full city in ThreeRT.", "可以重试、环顾全景，或在 ThreeRT 中打开完整城市。")
    : unsupported ? say("Try a compatible browser, choose a smaller walk or open the app.", "请使用兼容的浏览器、较小的街区或客户端。")
    : say("Check your connection and try again, or open Tokyo in ThreeRT.", "请检查网络后重试，或使用 ThreeRT 打开东京。");
  if (photo && !cancelled) $("#error h2").textContent = say("Panorama unavailable", "全景暂时无法载入");
  $("#again").textContent = cancelled ? say("Restart", "重新进入") : say("Retry", "重试");
}
$("#cancel").onclick = () => end(true);
$("#again").onclick = () => location.reload();

const label = $("#label"), measure = $("#measure"), percent = $("#percent"), track = $(".track"), bar = $(".track i");
let compiling: number | undefined, started = 0, materials = "";
function compileDuration() {
  const seconds = Math.floor((performance.now() - started) / 1000);
  measure.textContent = seconds < 2 ? materials : (materials && materials + " · ") + seconds + "s";
}
function progress(p: Progress) {
  const n = p.ready ? 100 : Math.floor(p.fraction * 100);
  if (body.dataset.stage !== p.stage) {
    clearInterval(compiling);
    if (p.stage === "compile") {
      started = performance.now();
      compiling = window.setInterval(compileDuration, 1000);
    }
    body.dataset.stage = p.stage;
    label.textContent = stage[p.stage];
  }
  bar.style.transform = "scaleX(" + p.fraction + ")";
  track.setAttribute("aria-valuenow", String(n));
  percent.textContent = n + "%";
  let count = p.total ? (p.unit === "bytes" ? mb(p.completed) + " / " + mb(p.total) + " MB" : p.completed + " / " + p.total) : "";
  if (p.stage === "download" && p.remaining && p.remaining > 1100) count += "  ·  ~" + Math.ceil(p.remaining / 1000) + "s";
  if (p.stage === "compile" && !p.ready) { materials = count; compileDuration(); }
  else measure.textContent = count;
  if (p.ready && !stopped) {
    closeCover();
    ready = true;
    body.dataset.mode = "ready";
    $("#hud").hidden = false;
    $("#cover").inert = true;
    hint.textContent = matchMedia("(pointer: coarse)").matches
      ? say("Left thumb to walk · Right to look", "左手移动 · 右手环顾")
      : say("WASD to walk · Drag to look · Shift to run", "WASD 步行 · 拖动环顾 · Shift 跑步");
    setTimeout(() => { hint.hidden = true; }, 5600);
    pause();
    if (!sheet.open) canvas.focus({ preventScroll: true });
  }
}
function telemetry(d: Telemetry) {
  $("#time span").textContent = clock(d.hour);
  $("#weather span").textContent = weather[d.weather];
  stats.textContent = Math.round(d.fps) + " fps  ·  " + (d.triangles / 1e6).toFixed(2) + " M tris\n"
    + d.activeCars + " " + say("cars", "辆车") + "  ·  " + d.behind + " " + say("pending", "待加载")
    + "  ·  " + Math.round(d.share * 100) + "%";
  if (params.has("stats")) stats.dataset.sample = JSON.stringify(d);
}
function receive(out: PreviewMessage<Feedback>) {
  if (stopped) return;
  if (out.type === "error") {
    if (/WebGPU unavailable|Insufficient WebGPU|budget/.test(out.message) && stop.faces.length) void showPhoto(false);
    else end(false, out.message);
    return;
  }
  if (out.type === "progress") progress(out.progress);
  if (out.type === "stats") telemetry(out.data);
  if (out.type === "edge") {
    const { state } = out.reach, wall = state === "blocked";
    edge.hidden = state === "inside";
    edge.dataset.state = state;
    $("#edge b").textContent = wall ? say("End of this walk", "已到试玩边界") : say("Approaching the edge", "即将到达试玩边界");
    $("#edge p").textContent = wall ? say("Continue beyond this block in the app.", "请在客户端继续探索全城。") : say("Turn back or open the full city.", "可折返或在客户端继续。");
  }
}

const still = $("#still"), sphere = $("#sphere");
let showing: AbortController | undefined;
const offerPhoto = () => {
  still.hidden = !stop.faces.length || photo;
  still.textContent = say("360° view", "360° 全景") + " · " + mb(stop.photoBytes) + " MB";
};
offerPhoto();
still.onclick = () => location.assign(link(stop, true));
$("#live").onclick = () => location.assign(link(stop, false));

async function showPhoto(supported: boolean) {
  clearInterval(compiling);
  session?.stop();
  session = undefined;
  photo = true;
  offerPhoto();
  $("#stops").replaceChildren();
  $("#limit").textContent = supported
    ? say("This is a still panorama. For live movement, choose Walk live.", "当前为静态全景。选择实时步行可在街区内自由移动。")
    : say("Live WebGPU is unavailable here. Explore a still panorama or open the full city in ThreeRT.", "当前环境无法运行 WebGPU 步行。可以浏览静态全景，或在 ThreeRT 中打开完整东京。");
  $("#live").hidden = !supported;
  $("#live").textContent = say("Walk live", "实时步行") + " · " + mb(stop.budget.transfer) + " MB";
  $("#photoNote span").textContent = supported ? say("Drag to look around", "拖动环顾") : say("Drag to look · Live walk needs WebGPU", "拖动环顾 · 实时步行需要 WebGPU");
  if (supported && conserve && !params.has("pano")) {
    $("#photoNote span").textContent = say("Saving data · Drag to look around", "节省流量 · 拖动环顾");
    $("#limit").textContent = say("We opened a still panorama to save data. Choose Walk live to load this street.", "为节省流量，已打开静态全景。选择实时步行可加载完整街区。");
  }
  $("#list > p").textContent = say("Each street opens as a still panorama.", "每个街区均以静态全景打开。");
  if (sheet.open && !$("#list").hidden) dialog("list");
  label.textContent = say("Loading panorama", "加载全景");
  measure.textContent = mb(stop.photoBytes) + " MB";
  const job = showing = new AbortController();
  $("#cancel").onclick = () => { job.abort(); end(true); };
  const timeout = setTimeout(() => {
    job.abort();
    end(false, "Panorama request timed out");
  }, 30000);
  sphere.hidden = false;
  try {
    await panorama(sphere, stop.faces, (n, total) => {
      bar.style.transform = "scaleX(" + n / total + ")";
      const pct = String(Math.floor(100 * n / total));
      track.setAttribute("aria-valuenow", pct);
      percent.textContent = pct + "%";
    }, job.signal, { pitch: stop.view[3], fov: fieldOfView });
    if (stopped) return;
    body.dataset.mode = "panorama";
    $("#cover").inert = true;
    $("#photoHud").hidden = false;
    if (!sheet.open) sphere.focus({ preventScroll: true });
  } catch (e) {
    end(false, String(e));
  } finally { clearTimeout(timeout); }
}
addEventListener("pagehide", () => showing?.abort());

async function begin() {
  if (jump && jump !== stop) {
    const url = new URL(link(jump), location.origin);
    if (Number.isFinite(time)) url.searchParams.set("hour", String(time));
    location.replace(url);
    return;
  }
  const choice = await choosePreview({
    budget: stop.budget, limit: PREVIEW_LIMIT, poster: $<HTMLImageElement>("#poster"),
    panorama: !!stop.faces.length, request: photo ? "still" : params.has("live") ? "live" : "auto",
    signal: entry.signal, remember: true, budgetMs: 17000, minSampleMs: 72, posterTimeoutMs: 1200
  });
  if (stopped) return;
  conserve = choice.reason === "connection" || choice.reason === "transfer";
  if (choice.mode === "panorama") { await showPhoto(choice.canStart); return; }
  if (choice.mode === "poster") { end(false, "WebGPU unavailable"); return; }
  const scene = structuredClone(stop);
  if (time >= 0 && time < 24) scene.view[4] = time;
  $("#time span").textContent = clock(scene.view[4]);
  const visit: Visit = {
    scene, maps, base: new URL("/play/assets/", location.href).href, size: size(),
    policy: { limit: PREVIEW_LIMIT, transfer: { concurrency: 3, retries: 1, timeoutMs: 18000 } }
  };
  finishLoading = loadingPanorama({
    host: sphere, faces: stop.faces, signal: entry.signal, pitch: stop.view[3], fov: fieldOfView,
    needed: () => Number(track.getAttribute("aria-valuenow")) < 60,
    ready() {
      body.dataset.looking = "true";
      $("#limit").textContent = say("360° still · Drag to look around while this walk loads.", "360° 静态全景 · 步行街区加载期间可以拖动环顾。");
      if (!sheet.open && document.activeElement === body) sphere.focus({ preventScroll: true });
    },
    onTurn: (yaw, pitch) => session?.input({ type: "face", yaw: stop.view[2] + yaw, pitch })
  });
  session = mountPreview<Visit, Input, Feedback>({
    canvas, revealOnReady: true, visit, module, inline: () => import(module), message: receive
  });
}
void begin().catch(e => { if (!entry.signal.aborted) end(false, String(e)); });
