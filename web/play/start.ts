// The page at /play/: finds out whether this browser can draw the city, says what is on its way, and starts the program.
import { PLACES } from "../../src/places.ts";
import { CITY } from "../../src/site.ts";
import { $ } from "./panel.ts";

const q = new URLSearchParams(location.search), phone = matchMedia("(pointer: coarse)").matches;
function sorry(title: string, why: string) { $("#wait").style.display = "none"; $("#sorry b").textContent = title; $("#sorry p").textContent = why; $("#sorry").hidden = false; }

// When the device is lost, which a driver may do at any time, the page loads itself again and goes on from where the viewer was. Not
// more than twice in a row: then it says so.
type Again = { when: number; times: number; view: object };
const again = ((): Again | undefined => { try { const a = JSON.parse(sessionStorage.getItem("again") ?? "null") as Again | null; sessionStorage.removeItem("again"); return a && Date.now() - a.when < 60000 ? a : undefined; } catch { return undefined; } })();
addEventListener("devicelost", e => {
  console.warn(`the device was lost: ${(e as CustomEvent).detail}`); const times = performance.now() < 90000 ? (again?.times ?? 0) + 1 : 1;
  if (times > 2) { sorry("The graphics device was lost", "The browser's graphics process ended more than once. Closing other tabs and loading this page again may help."); return; }
  try { sessionStorage.setItem("again", JSON.stringify({ when: Date.now(), times, view: (globalThis as any).WHERE?.() ?? again?.view ?? {} } satisfies Again)); } catch { /* then it begins at the beginning */ }
  setTimeout(() => location.reload(), 600);
});

const ask = () => navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null); let adapter = await ask();
for (let k = 0; again && !adapter && k < 6; k++) { await new Promise(d => setTimeout(d, 700)); adapter = await ask(); }
if (!adapter) sorry("WebGPU is not available here", "TokyoRT needs a browser with WebGPU: a current Chrome or Edge, or Safari 26 and later. On this device it may be switched off or not supported.");
else {
  const place = Number(q.get("place") ?? 0), hour = Number(q.get("hour") ?? NaN);
  (globalThis as any).VIEW = { base: CITY, place: place in PLACES ? place : 0, ...(hour >= 0 && hour < 24 && { hour }), ...(phone && { phone }), ...again?.view, ...(globalThis as any).VIEW };
  addEventListener("unhandledrejection", e => { if ($("#wait").style.display !== "none") sorry("The city did not start", String(e.reason?.message ?? e.reason).slice(0, 300)); });
  await import("../../src/main.ts").catch(e => { console.error(e); sorry("The city did not start", String(e?.message ?? e).slice(0, 300)); });
}
