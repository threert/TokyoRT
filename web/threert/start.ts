// The unrestricted ThreeRT entry uses a self-contained player page.
import { $ } from "./panel.ts";
import { STREETS } from "../../src/preview/data.ts";

// A deep link chooses only a trusted starting pose. Native movement and
// streaming always use the unrestricted city.
const runtime = globalThis as typeof globalThis & { ThreeRT?: { entry?: string }; VIEW?: object };
const selected = STREETS.find(s => "threert/tokyo/" + s.key === runtime.ThreeRT?.entry);
if (selected && !runtime.VIEW) {
  const [x,z,turn,tilt,hour] = selected.view;
  runtime.VIEW = { landing: { name: selected.title, x,z,turn,tilt,up:1.64 }, hour, start: selected.key === "bridge" };
}

$("#bar").hidden = navigator.maxTouchPoints === 0 && !matchMedia("(pointer: coarse)").matches && !!navigator.getGamepads?.().find(p => p);
await import("../../src/main.ts").catch(e => { console.error(e); $("#wait span").textContent = `The city did not start: ${String(e?.message ?? e).slice(0, 300)}`; });
