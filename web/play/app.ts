// The way from the page to the ThreeRT app, where the same city is ray traced: a button that stays in the corner while one walks, and
// the same buttons on the loading screen and wherever the page has to say that it cannot go on.
import { appFunnel, detectPlatform, type AppLinks, type Copy } from "@threert/demo-kit";

const app: AppLinks = { open: "threert://github.com/threert/TokyoRT", download: "https://threert.dev/download/", testflight: "https://testflight.apple.com/join/txC8NUBS", testflightApp: "https://apps.apple.com/app/testflight/id899247664" };
const copy: Partial<Copy> = { macNote: "Free. Ray tracing needs an M3 or later.", windowsNote: "Free preview. Needs a GPU with DirectX 12 ray tracing.", androidNote: "ThreeRT for Android is a preview." };
/** The buttons for this visitor's device. */
export const ways = () => appFunnel({ app, copy, storage: "tokyort" });

const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!, button = $<HTMLButtonElement>("#app"), sheet = $("#native");
const show = (on: boolean) => { sheet.hidden = !on; button.setAttribute("aria-expanded", String(on)); if (on) { const more = $("#more"); if (more.getAttribute("aria-expanded") === "true") more.click(); document.exitPointerLock?.(); } };
if (["ios", "android"].includes(detectPlatform())) button.querySelector("b")!.textContent = "Get ThreeRT";
document.querySelectorAll(".ways").forEach(e => e.append(ways()));
button.addEventListener("click", () => { show(sheet.hidden); button.blur(); }); $("#scene").addEventListener("pointerdown", () => show(false)); $("#more").addEventListener("click", () => show(false)); addEventListener("keydown", e => { if (e.code === "Escape") show(false); });
// What is done here is not meant for the city behind it.
for (const e of [button, sheet]) for (const type of ["pointerdown", "mousedown", "touchstart", "wheel", "click"]) e.addEventListener(type, e => e.stopPropagation(), { passive: true });
