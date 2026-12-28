// The city in the ThreeRT app (threert.json): the page is made of the browser's (tools/web.ts package), the city is read from the site.
import { $ } from "../play/panel.ts";

$("#bar").hidden = navigator.maxTouchPoints === 0 && !matchMedia("(pointer: coarse)").matches && !!navigator.getGamepads?.().find(p => p);
await import("../../src/main.ts").catch(e => { console.error(e); $("#wait span").textContent = `The city did not start: ${String(e?.message ?? e).slice(0, 300)}`; });
