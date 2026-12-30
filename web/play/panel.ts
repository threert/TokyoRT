// What the page at /play/ and the one in the ThreeRT app have in common: how much has come, and the list of places and keys.
import { fetched } from "../../src/packed.ts";
import { PLACES } from "../../src/places.ts";
import { stages, stageAt, focusAt } from "../../src/zones.ts";

export const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;

// What has come so far, of what there is to come before the picture is there: files that are read whole, and what is read in parts.
// What a larger window needs besides nobody knows beforehand, so the bar slows down towards its end.
let whole = 0, shown = 0; const WHOLE = 21e6, REST = 25e6;
try { new PerformanceObserver(list => { for (const e of list.getEntries() as PerformanceResourceTiming[]) if (e.name.includes("/city/")) whole += e.encodedBodySize || e.transferSize; }).observe({ type: "resource", buffered: true }); } catch { /* A host that keeps no such list: then it is what is read in parts. */ }
const tick = setInterval(() => {
  if ($("#wait").style.display === "none") { clearInterval(tick); return; }
  const bytes = whole + fetched.bytes, x = bytes / ((whole ? WHOLE : 0) + REST + (fetched.start || 100e6)); shown = Math.max(shown, x < 0.8 ? x : 1 - 0.2 * Math.exp((0.8 - x) / 0.2)); $("#bar-of i").style.width = `${(shown * 100).toFixed(1)}%`; $("#got").textContent = bytes ? `${(bytes / 1e6).toFixed(0)} MB` : "";
}, 200);

const help = $("#help"), more = $("#more"), toggle = (on = help.hidden) => { help.hidden = !on; more.setAttribute("aria-expanded", String(on)); };
more.addEventListener("click", () => { toggle(); more.blur(); }); addEventListener("keydown", e => { if (e.code === "KeyK") toggle(); }); $("#scene").addEventListener("pointerdown", () => toggle(false));
$("#progress").addEventListener("click", () => toggle(false));
PLACES.forEach((p, i) => {
  const b = document.createElement("button"), n = document.createElement("small"), sub = document.createElement("span");
  b.type = "button"; b.dataset.key = `Digit${(i + 1) % 10}`; n.textContent = String((i + 1) % 10);
  const code = focusAt(p.x, p.z);
  sub.textContent = stages[stageAt(p.x, p.z)].title + (code ? " · " + code : "");
  b.append(n, p.name, sub); b.addEventListener("click", () => toggle(false)); $("#places").append(b);
});
