// The unrestricted ThreeRT entry uses a self-contained player page.
import { $ } from "./panel.ts";

$("#bar").hidden = navigator.maxTouchPoints === 0 && !matchMedia("(pointer: coarse)").matches && !!navigator.getGamepads?.().find(p => p);
await import("../../src/main.ts").catch(e => { console.error(e); $("#wait span").textContent = `The city did not start: ${String(e?.message ?? e).slice(0, 300)}`; });
