// The page at /play/: finds out whether this browser can draw the city, says what is on its way, and starts the program.
import { fetched } from "../../src/packed.ts";
import { PLACES } from "../../src/places.ts";

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!, q = new URLSearchParams(location.search), phone = matchMedia("(pointer: coarse)").matches;
function sorry(title: string, why: string) { $("#wait").style.display = "none"; $("#sorry b").textContent = title; $("#sorry p").textContent = why; $("#sorry").hidden = false; }

// What has come so far, of what there is to come before the picture is there: files that are read whole, and what workers fetch. What a
// larger window needs besides nobody knows beforehand, so the bar slows down towards its end.
let whole = 0, shown = 0; const WHOLE = 46e6, REST = 25e6;
new PerformanceObserver(list => { for (const e of list.getEntries() as PerformanceResourceTiming[]) if (e.name.includes("/city/")) whole += e.encodedBodySize || e.transferSize; }).observe({ type: "resource", buffered: true });
const tick = setInterval(() => {
  if ($("#wait").style.display === "none") { clearInterval(tick); return; }
  const bytes = whole + fetched.bytes, x = bytes / (WHOLE + REST + (fetched.start || 100e6)); shown = Math.max(shown, x < 0.8 ? x : 1 - 0.2 * Math.exp((0.8 - x) / 0.2)); $("#bar-of i").style.width = `${(shown * 100).toFixed(1)}%`; $("#got").textContent = bytes ? `${(bytes / 1e6).toFixed(0)} MB` : "";
}, 200);

const help = $("#help"), more = $("#more"), toggle = (on = help.hidden) => { help.hidden = !on; more.setAttribute("aria-expanded", String(on)); };
more.addEventListener("click", () => { toggle(); more.blur(); }); addEventListener("keydown", e => { if (e.code === "KeyK") toggle(); }); $("#scene").addEventListener("pointerdown", () => toggle(false));
PLACES.forEach((p, i) => { const b = document.createElement("button"), n = document.createElement("small"); b.type = "button"; b.dataset.key = `Digit${(i + 1) % 10}`; n.textContent = String((i + 1) % 10); b.append(n, p.name); b.addEventListener("click", () => toggle(false)); $("#places").append(b); });

const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
if (!adapter) sorry("WebGPU is not available here", "TokyoRT needs a browser with WebGPU: a current Chrome or Edge, or Safari 26 and later. On this device it may be switched off or not supported.");
else {
  const place = Number(q.get("place") ?? 0), hour = Number(q.get("hour") ?? NaN);
  (globalThis as any).VIEW = { base: "/city/2", place: place in PLACES ? place : 0, ...(hour >= 0 && hour < 24 && { hour }), ...(phone && { phone }), ...(globalThis as any).VIEW };
  addEventListener("unhandledrejection", e => { if ($("#wait").style.display !== "none") sorry("The city did not start", String(e.reason?.message ?? e.reason).slice(0, 300)); });
  await import("../../src/main.ts").catch(e => { console.error(e); sorry("The city did not start", String(e?.message ?? e).slice(0, 300)); });
}
