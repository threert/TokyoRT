// Native controls. The shared scene owns preparation and the loading HUD.
import { PLACES } from "../../src/places.ts";

export const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!;

const help = $("#help"), more = $("#more"), toggle = (on = help.hidden) => { help.hidden = !on; more.setAttribute("aria-expanded", String(on)); };
more.addEventListener("click", () => { toggle(); more.blur(); }); addEventListener("keydown", e => { if (e.code === "KeyK") toggle(); }); $("#scene").addEventListener("pointerdown", () => toggle(false));
PLACES.forEach((p, i) => { const b = document.createElement("button"), n = document.createElement("small"); b.type = "button"; b.dataset.key = `Digit${(i + 1) % 10}`; n.textContent = String((i + 1) % 10); b.append(n, p.name); b.addEventListener("click", () => toggle(false)); $("#places").append(b); });
