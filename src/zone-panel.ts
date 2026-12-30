import type { Net } from "./net.ts";
import type { CityStream } from "./stream.ts";
import { PLACES, streetStops, type Place } from "./places.ts";
import { filmKm2, focusAt, focusKm2, focusSide, focusZones, stageAt, stages, zoneProgress, type Stage } from "./zones.ts";
import { zoneMap } from "./zone-map.ts";

type Snapshot = { permanent: string[]; cached: string[]; generating: boolean };
const css = `
#zone-label, #zone-card button { font: 600 13px/1.4 system-ui,sans-serif; color: #f5f9fc; padding: 7px 11px; border-radius: 8px; background: #263a4a; border: 1px solid #ffffff25; cursor: pointer; pointer-events: auto }
#zone-label { display: block; margin-top: 6px; background: #09141fe6; color: var(--zone-color); border-left: 3px solid var(--zone-color); text-align: left }
#zone-label:hover, #zone-card button:hover, #zone-card button[aria-pressed=true] { background: #345168; color: white }
#zone-note { max-width: min(355px,88vw); margin-top: 6px; padding: 8px 11px; border-radius: 8px; font: 14px/1.4 system-ui,sans-serif; color: #fff; background: #09141fe6 }
#zone-curtain { position: fixed; inset: 0; background: #05111e8a; z-index: 12; pointer-events: auto; display: flex; align-items: center; justify-content: center; color: #edf6fc; text-shadow: none; font: 14px/1.4 system-ui,sans-serif }
#zone-card { width: min(834px, 94vw); max-height: 92vh; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; background: #0c1825; border: 1px solid #455464; border-radius: 16px; padding: 18px; box-shadow: 0 12px 50px #0007; pointer-events: auto }
#zone-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px }
#zone-head strong { font-size: 21px; letter-spacing: -.03em }
#zone-body { display: grid; grid-template-columns: 1.65fr 1fr; align-items: center; gap: 19px }
#zone-picture { position: relative; overflow: hidden; border-radius: 6px }
#zone-picture svg { width: 100%; height: auto; display: block }
#zone-layer { position: absolute; inset: 0; pointer-events: none }
#zone-dot { pointer-events: none; position: absolute; width: 17px; height: 17px; transform: translate(-50%,-50%); border-radius: 50%; border: 3px solid white; background: #ff5c55; box-shadow: 0 0 0 2px #111a }
#zone-card p { margin: 3px 0 11px; color: #becddb; font-size: 13px }
#zone-card .zone-buttons { display:flex; flex-wrap:wrap; gap:5px; margin-top:14px }
#zone-live { border-top: 1px solid #344c61; margin-top:12px; padding-top:11px; line-height:1.6 }
#zone-live strong { display: block; color: #fff }
#zone-info { color:#b8cbdd; font-size:13px }
#zone-card #zone-toggle, #zone-card #zone-zoom { font-size: 12px; padding: 5px 9px; margin: 0 0 5px }
#zone-cells { display: none; position: absolute; inset: 0; grid-template-columns: repeat(${focusSide}, 1fr); grid-template-rows: repeat(${focusSide}, 1fr) }
#zone-card #zone-cells button { display: flex; align-items: flex-start; justify-content: flex-start; background: none; border: 1px solid #defdf942; padding: 3px; border-radius: 0; min-width: 0; color: white }
#zone-cells b { font: 600 11px/1.3 system-ui,sans-serif; background: #001c26be; border-radius: 3px; padding: 2px 4px }
#zone-card #zone-cells button:hover, #zone-card #zone-cells [aria-pressed=true] { outline: 2px solid white; outline-offset: -3px; background: #ffffff14 }
#zone-selection { color: #d0edef; font-size: 13px; margin-top: 6px }
#zone-picture[data-close=true] { max-width: min(100%, 49vh); margin: auto }
@media (max-height:510px) and (min-width:691px) {
  #zone-body { grid-template-columns: 1fr 1.4fr; align-items: start; gap: 12px }
  #zone-card { padding: 11px } #zone-card p { margin-bottom: 6px; font-size: 12px }
  #zone-head { margin-bottom: 7px } #zone-head strong { font-size: 17px }
  #zone-card .zone-buttons { margin-top: 7px } #zone-live { margin-top: 5px; padding-top: 5px }
  #zone-picture[data-close=true] { max-width: 100% }
}
#zone-picture[data-close=true] + div > b { display: block }
@media(max-width:690px) {
  #zone-picture[data-close=true] + div > p { display:none }
  #zone-picture[data-close=true] + div > b { margin: 3px 0; font-size: 13px }
  #zone-picture[data-close=true] + div > button { margin-top: 5px }
  #zone-picture[data-close=true] { max-width:min(100%,38vh); margin-bottom: 9px } #zone-body { display:block } #zone-picture { max-height:38vh; max-width:48vh; margin:0 auto 15px } #zone-card { padding:14px } #zone-card p { margin-bottom:7px } #zone-head strong { font-size:18px } #zone-card button { padding:8px } #zone-label { font-size:12px } }
`;
const colors = { film: "#ffbf69", focus: "#72f2cb", city: "#aacefb" };
type Point = { x: number; z: number };

/** Model availability is a live observation. It never promotes a street to
 *  the reference area, or changes the map when the local cache is evicted. */
export function zoneGuide(place: HTMLElement, net: Net, city: CityStream, visit: (p: Place) => void, snapshot?: Snapshot) {
  const style = document.createElement("style");
  style.textContent = css; document.head.appendChild(style);
  const label = document.createElement("button"), note = document.createElement("div");
  label.id = "zone-label"; label.type = "button"; label.setAttribute("aria-expanded", "false");
  note.id = "zone-note"; note.setAttribute("role", "status");
  label.style.display = note.style.display = "none";
  place.append(label, note);
  const permanent = new Set(snapshot?.permanent), cached = new Set(snapshot?.cached);
  let dialog: HTMLElement | undefined, map: ReturnType<typeof zoneMap> | undefined;
  let survey: typeof map, detail: typeof map;
  let stage: Stage | undefined, appeared = 0, lastStamp = "", lastLive = "";
  let point: Point = PLACES[0], height = 0, active = false;
  const lookup = (id: string) => document.querySelector<HTMLElement>("#zone-"+id)!;
  const available = () => {
    const { x, z } = point, s = city.stats, feed = city.streetsClient;
    if (!feed) return city.detailed(x, z) ? "Street data in this build" : "Block model in this build";
    const id = Math.floor(x/128) + "_" + Math.floor(z/128);
    const disk = permanent.has(id) ? "Permanent block" : cached.has(id) ? "Cached at launch" :
      snapshot?.generating === false ? "Local generation off" : "On demand";
    const live = height > 120 ? "Aerial view" : s.home && !s.settling ? "Near detail ready" :
      feed.errors ? "Retrying" : s.uncached ? (snapshot?.generating === false ? "Block model" : "Building detail") : "Loading detail";
    return disk + " · " + live;
  };
  function update(p: Point, above: number, now: number) {
    point = p; height = above;
    const next = stageAt(p.x, p.z), code = focusAt(p.x, p.z);
    if (stage !== next) {
      stage = next; appeared = now;
      note.textContent = stages[stage].description;
      label.style.setProperty("--zone-color", colors[stage]);
      label.style.display = "block";
    }
    const stamp = (code ? code + " · " : "") + stages[stage].title;
    if (lastStamp !== stamp) { label.textContent = stamp + "   /   Map M"; lastStamp = stamp; }
    const show = !active && now - appeared < 6500 && stage !== "film" ? "block" : "none";
    if (note.style.display !== show) note.style.display = show;
    if (!active || !map) return;
    const dot = lookup("dot"), inside = map.inside(p.x, p.z);
    dot.style.display = inside ? "block" : "none";
    dot.style.left = map.X(p.x) * 100 / map.size + "%"; dot.style.top = map.Z(p.z) * 100 / map.height + "%";
    const onSurvey = survey!.inside(p.x,p.z);
    const live = onSurvey ? available() : "Outside this survey";
    if (lastLive !== stamp + live) {
      lookup("current").textContent = onSurvey ? "You are in " + stamp : live;
      lookup("info").textContent = onSurvey ? live : "";
      lastLive = stamp + live;
    }
  }
  function build() {
    map = survey = zoneMap(net.mapData);
    dialog = document.createElement("div"); dialog.id = "zone-curtain";
    dialog.innerHTML = `<section id="zone-card" role="dialog" aria-modal="true" aria-labelledby="zone-title">
      <div id="zone-head"><strong id="zone-title">Tokyo · Street progress</strong><button id="zone-back" type="button">Close</button></div>
      <div id="zone-body"><div id="zone-picture"><div id="zone-base">${map.svg}</div><div id="zone-layer"></div><div id="zone-cells"></div><i id="zone-dot"></i></div>
      <div>
      <b style="color:${colors.film}">Film area · ${filmKm2.toFixed(2)} km²</b><p>${stages.film.description}</p>
      <b style="color:${colors.focus}">In development · ${focusSide} × ${focusSide}</b><p>${stages.focus.description}</p>
      <b style="color:${colors.city}">City preview</b><p>${stages.city.description}</p>
      <button id="zone-zoom" type="button" aria-pressed="false">Inspect ${focusSide} × ${focusSide} · ${focusKm2.toFixed(2)} km²</button>
      <button id="zone-toggle" type="button" aria-pressed="false">Show permanent blocks in white</button>
      <div id="zone-selection" aria-live="polite"></div>
      <div id="zone-live"><strong id="zone-current"></strong><span id="zone-info"></span></div>
      </div></div><div id="zone-travel" class="zone-buttons"></div>
    </section>`;
    document.body.appendChild(dialog);
    const overlay = lookup("layer"), toggle = lookup("toggle");
    const zoom = lookup("zoom"), cells = lookup("cells"), summary = lookup("selection");
    const caption = zoom.textContent;
    const inspect = (id: string) => {
      const p = zoneProgress(id, snapshot ? permanent : undefined);
      const stage = p.film ? Math.round(100*p.film/p.cells) + "% in the film area" : stages.focus.title;
      const storage = p.installed === undefined ? "" : " · " + p.installed + "/" + p.blocks + " permanent blocks";
      summary.textContent = id + " · " + stage + storage;
      for (const button of Array.from(cells.children)) button.setAttribute("aria-pressed", String(button.textContent === id));
    };
    for (const id of focusZones(focusSide)) {
      const button = document.createElement("button");
      button.type = "button"; button.innerHTML = "<b>" + id + "</b>";
      button.addEventListener("click", () => inspect(id));
      cells.appendChild(button);
    }
    zoom.addEventListener("click", () => {
      const close = map === survey;
      map = close ? (detail ??= zoneMap(net.mapData, true)) : survey!;
      lookup("base").innerHTML = map.svg;
      lookup("picture").setAttribute("data-close", String(close));
      zoom.setAttribute("aria-pressed", String(close));
      zoom.textContent = close ? "Back to Tokyo" : caption;
      cells.style.display = close ? "grid" : "none";
      if (close) {
        const id = focusAt(point.x,point.z);
        if (id) inspect(id);
        else {
          for (const button of Array.from(cells.children)) button.setAttribute("aria-pressed","false");
          summary.textContent = "You are outside the grid. Choose a square to inspect.";
        }
      } else summary.textContent = "";
      overlay.innerHTML = toggle.getAttribute("aria-pressed") === "true" ? map.installed(permanent) : "";
      update(point,height,performance.now());
    });
    if (!snapshot) toggle.style.display = "none";
    else toggle.addEventListener("click", () => {
      const on = toggle.getAttribute("aria-pressed") !== "true";
      if (on && !overlay.firstChild) overlay.innerHTML = map!.installed(permanent);
      overlay.style.display = on ? "block" : "none"; toggle.setAttribute("aria-pressed", String(on));
      toggle.textContent = on ? "Hide permanent blocks" : "Show permanent blocks in white";
    });
    lookup("back").addEventListener("click", () => set(false));
    dialog.addEventListener("click", e => { if (e.target === dialog) set(false); });
    // Land at the same spots as the number keys. A map address alone is
    // insufficient to know that a point is a walkable street.
    for (const p of [PLACES[0], PLACES[3], ...streetStops, PLACES[4], PLACES[5], PLACES[7], PLACES[9]]) {
      if (!map.inside(p.x, p.z)) continue;
      const i = PLACES.indexOf(p);
      const b = document.createElement("button"); b.type = "button";
      b.textContent = (i < 0 ? "" : (i+1)%10 + "  ") + p.name.split(" ").slice(1).join(" ");
      b.style.color = colors[stageAt(p.x, p.z)];
      b.addEventListener("click", () => { set(false); visit(p); });
      lookup("travel").appendChild(b);
    }
  }
  function set(show: boolean) {
    if (active === show) return;
    if (!dialog) build();
    active = show; dialog!.style.display = active ? "flex" : "none";
    label.setAttribute("aria-expanded", String(show));
    if (show) {
      document.exitPointerLock?.();
      update(point, height, performance.now());
      lookup("back").focus?.();
    } else label.focus?.({ preventScroll: true });
  }
  label.addEventListener("click", () => set(!active));
  return { update, set, get open() { return active; } };
}
