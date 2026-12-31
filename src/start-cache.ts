import { openBlockCache, type BlockCache, type ContentStore } from "@threert/three/content";
import { CITY, HOME } from "./site.ts";
export type { BlockCache };

const optOut = "tokyort.noLaunchCache";
function disabled() {
  try { return localStorage.getItem(optOut) === "1"; }
  catch { return false; }
}

/** Only the numbered publication is immutable. Local bakes and custom
 * sources can change in place. Keep nothing from a subsequent flight. */
export async function startCache(base: string) {
  const host = (globalThis as { ThreeRT?: { content?: ContentStore } }).ThreeRT;
  if (base !== HOME || !host?.content) return;
  // Store small ranges arriving together in one file. Large surfaces
  // keep their original cut size and key.
  const cache = await openBlockCache(host.content, CITY, 1536 * 1024 * 1024, { pageBytes: 2 * 1024 * 1024 });
  if (cache && disabled()) await cache.close();
  return cache;
}

/** Player storage is separate from the city files and the game's saves. */
export async function finishCache(cache: BlockCache, log: boolean) {
  await cache.close();
  if (log) console.log(`Launch cache ${cache.bytes} bytes, reused ${cache.reused} bytes`);
  const box = document.getElementById("launch-cache"), status = document.getElementById("cache-size");
  const button = document.querySelector<HTMLButtonElement>("#cache-action");
  if (!box || !status || !button) return;
  const show = () => {
    status.textContent = disabled() ? "Startup cache off" : `Startup cache · ${Math.round(cache.bytes / 1e6)} MB`;
    button.textContent = disabled() ? "Enable next time" : "Clear & turn off";
    button.disabled = false;
  };
  box.hidden = false;
  show();
  button.addEventListener("click", async () => {
    if (button.disabled) return;
    button.disabled = true;
    if (disabled()) {
      try { localStorage.removeItem(optOut); } catch { /* Show the saved setting. */ }
    } else {
      status.textContent = "Clearing startup data…";
      if (!await cache.clear()) {
        status.textContent = "Could not clear cache";
        button.disabled = false;
        return;
      }
      try { localStorage.setItem(optOut, "1"); } catch { /* Some hosts only keep content. */ }
    }
    show();
    if (!cache.bytes && !disabled()) status.textContent = "Will cache on next visit";
  });
}
