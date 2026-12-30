// Tokyo, to walk, ride and fly through.  VIEW (optional) = { hour, wet, place, mode: "walk" | "fly" | "ride" | "tour" | "rise", hybrid, ... }
import { made, profile, trace, tree } from "./profile.ts";
import * as THREE from "three/webgpu";
import { WEATHER, type Weather } from "./clock.ts";
import { SHOTS } from "../film/shots.ts";
import { Pace } from "./pace.ts";
import { Path } from "./path.ts";
import { showing } from "./material.ts";
import { fetched } from "./packed.ts";
import { ALOFT, FLIGHT, PLACES, area, type Place } from "./places.ts";
import { zoneGuide } from "./zone-panel.ts";
import { Thumbs } from "./touch.ts";
import { Town, where } from "./town.ts";
import { Walls } from "./walls.ts";

type Mode = "walk" | "fly" | "ride" | "tour" | "rise";
/** A browser traces no rays and has less room: a coarser city, no larger than its picture needs, at the pace that the device can keep. */
const web = !(globalThis as any).ThreeRT, coarse = web && matchMedia("(pointer: coarse)").matches, BROWSER = web ? { memoryMiB: coarse ? 384 : /* The browser says 8 for all that have 8 GB and more. */ ((navigator as any).deviceMemory ?? 4) >= 8 ? 1216 : 704, sharp: !coarse, exposure: 0.78, flightMiB: 14, pixels: 2.5, /* At first the whole of the picture, then the fine things in it. */ early: 8, dots: 2.6e6, near: 50, open: [180, 480, 1800], coarse: 0.5, move: { cars: 140, people: 420, reach: 90 } } : {};
const base: string = (globalThis as any).VIEW?.base ?? await where(), /** The city comes over a line. */ line = web || /^https?:/.test(base), /** A client that reads it from the site: the picture is there soon, and gets finer from then on. */ LINE = line && !web ? { flightMiB: 24, pixels: 1.6, early: 3, memoryMiB: 2048 } : {};
const V = { start: line && !(globalThis as any).VIEW?.place && !(globalThis as any).VIEW?.spot, hour: 15.2, sweep: true, wet: 0, place: 0, mode: "walk" as Mode, move: {} as object | undefined, pixels: 1.3, memoryMiB: 2560, log: 0, /** Where a profile begins. */ from: undefined as number | undefined, early: 0, ...BROWSER, ...LINE, ...(globalThis as any).VIEW, base };
// How much of the screen's width is drawn, in one of the three ways in which DLSS enlarges by 1.7, 2 or 3: at 1280 by 720 what
// a laptop's RTX 5070 draws in a sixtieth of a second wherever the flight goes, with time to spare.
V.hybrid = { renderScale: innerWidth * innerHeight * devicePixelRatio ** 2 / 4 > 1600 * 900 * 1.02 ? 1 / 3 : innerWidth * devicePixelRatio > 1400 ? 0.5 : 0.5833, upscaler: "auto", ...V.hybrid };
const $ = (s: string) => document.querySelector<HTMLElement>(s), text = (e: HTMLElement | null, t: string) => { if (e && e.textContent !== t) e.textContent = t; };
/** A clip may show how things are drawn, and say something of it: from a second on, until the next one. */
type Act = {
  at: number; title?: string; sub?: string; /** A way of `showing`, that comes in from the left within so many seconds. */ mode?: number; wipe?: number;
  /** The error in pixels that is allowed from then on, relative to the usual. */ error?: number; /** The lines of the program that draw it. */ code?: boolean;
  /** Names that stand over places: x, z, metres over the ground. */ pins?: [name: string, x: number, z: number, up: number][];
};
const acts: Act[] = V.clip?.show ?? []; showing.on = acts.some(a => a.mode);
const street = $("#street"), waiting = $("#wait"), note = $("#wait span"), title = $("#place b"), under = $("#place span"), stats = $("#stats"), keysHelp = $("#keys"), sayTitle = $("#say b"), sayUnder = $("#say span");
if (V.profile) { const g = (globalThis as any).__native?.gpu; if (g) g.profileHybrid = (p: any) => { (globalThis as any).PASS = p; }; }
if (V.clip) for (const e of [$("#keys"), !V.hud && $("#place")]) if (e) e.style.display = "none"; if (V.hud && stats && !acts.length) Object.assign(stats.style, { display: "block", fontSize: "16px" }); if (acts.length) document.body.classList.add("film");
const town = await Town.load(V, what => text(note, `Loading ${what}`)), { camera, net, clock, city } = town, canvas = town.renderer.domElement; if (V.log) Object.assign(globalThis, { TOWN: town, TOKYO_GO: go, FETCHED: fetched });

/** What a browser gives up, from the first to the last. */
const pace = web ? new Pace(V.steps ?? [[1, 1], [0.85, 1.1], [0.72, 1.2], [0.6, 1.3], [0.5, 1.5], [0.42, 1.8]].map(([share, p]) => ({ share, pixels: V.pixels * p })), V.step0 ?? 2, s => { town.quality = s; }) : undefined; if (V.early) town.store.pixelError *= V.early;
let mode: Mode = V.mode, heading = 0, tilt = 0, speed = 24, ride = -1, along = 0, place: Place | undefined; const at = new THREE.Vector3(), vel = new THREE.Vector3(), walls = new Walls((x, z) => net.height(x, z)), down = new Set<string>();
/** When it went to a place far off, until that is there. */ let leapt = 0;
const floor = (x: number, z: number) => net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0);
function go(p: Place) {
  // Where there are no streets one sees the place from the air, from as far behind it as it takes to look down at it.
  const high = p.up < ALOFT && !city.detailed(p.x, p.z), up = high ? ALOFT : p.up, down = high ? -24 : p.tilt ?? 0, back = high ? ALOFT / Math.tan(24 * Math.PI / 180) : 0; place = p; heading = (p.turn - 90) * Math.PI / 180; tilt = down * Math.PI / 180;
  const x = p.x - Math.cos(heading) * back, z = p.z - Math.sin(heading) * back; if (Math.hypot(x - at.x, z - at.z) > 300) { town.leave(); leapt = performance.now(); } at.set(x, floor(p.x, p.z) + up, z); vel.set(0, 0, 0); mode = up > 3 ? "fly" : "walk";
}
const initial: Place | undefined = V.startPlace ?? PLACES[V.place];
if (initial) { at.set(initial.x, 0, initial.z); go(initial); }
if (V.mode) mode = V.mode;
/** Where the viewer is, and in what weather: with this as `VIEW` it begins there. */
if (web) (globalThis as any).WHERE = () => ({ spot: [at.x, at.y, at.z, heading, tilt], mode: mode === "walk" ? mode : "fly", hour: clock.hour, sky, cover: clock.cover, rain: clock.rain, mist: clock.mist, wet: clock.wet });
if (V.spot) { [at.x, at.y, at.z, heading, tilt] = V.spot; place = undefined; }

// A flight: positions along a smooth curve through the given points, at the speeds given there.
const curve = FLIGHT.length > 2 ? new THREE.CatmullRomCurve3(FLIGHT.map(([x, z, up]) => new THREE.Vector3(x, net.height(x, z) + (city.detailed(x, z) ? up : Math.max(up, ALOFT)), z)), false, "centripetal") : undefined, length = (curve && (curve.arcLengthDivisions = 4000), curve?.getLength() ?? 0);
function tour(dt: number) {
  if (!curve) return; const u = Math.min(0.9999, along / length), i = curve.getUtoTmapping(u, 0) * (FLIGHT.length - 1), k = Math.floor(i), v = FLIGHT[k][3] + (FLIGHT[Math.min(FLIGHT.length - 1, k + 1)][3] - FLIGHT[k][3]) * (i - k); along = (along + v * dt) % length;
  curve.getPointAt(u, at); at.y = Math.max(at.y, net.height(at.x, at.z) + 1.7); const ahead = curve.getPointAt(Math.min(1, u + Math.max(14, v * 1.6) / length), new THREE.Vector3()), dx = ahead.x - at.x, dz = ahead.z - at.z, want = Math.atan2(dz, dx), slope = Math.atan2(ahead.y - at.y, Math.hypot(dx, dz)) * 0.75 - Math.min(0.32, Math.max(0, at.y - net.height(at.x, at.z) - 12) / 500), q = 1 - Math.exp(-dt * 2.2);
  heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * q; tilt += (slope - tilt) * q;
}

// From the street up to where all of the city is in sight, in one move and from morning to night: the first shot of the film.
// VIEW.clip gives another shot to play so, at the pace of the clock, `lead` seconds after everything is there.
const rise = new Path(V.clip ?? SHOTS[0], (x, z) => net.height(x, z)), LENS = camera.fov; let risen = V.clip ? (V.skip ?? 0) * 60 / rise.length : 0, lead = V.clip ? V.lead ?? 0 : 0, swept = false;
/** A clip may be flown from a second on, and up to one, for measuring a part of it. */
const until = V.clip && V.until ? Math.min(1, V.until * 60 / rise.length) : 1;
/** Changes of the weather that are still to come. */
const turns: [number, Partial<Weather>][] = [...(V.clip?.turns ?? [])];
/** The crossing where it begins, whose lights wait at `signal` seconds into their round until it does. */
const crossing = V.clip?.signal === undefined ? undefined : net.junctions[net.junctionAt(V.clip.keys[0][0], V.clip.keys[0][1], 60)];
function lift(dt: number) {
  if (town.movers) town.movers.traffic.view.clear = V.clip?.clear ?? 0;
  if (lead > 0 && crossing) {
    const cycle = crossing.crossing?.cycle ?? 52;
    net.time = (V.clip.signal + (V.skip ?? 0) - crossing.shift + cycle * 2) % cycle;
  }
  // What loading leaves behind would be collected some seconds later, in the middle of the way.
  if (!swept && ready && (town.settled || performance.now() - opened > 25000)) { swept = true; const t = performance.now(); if (V.sweep !== false) (globalThis as any).ThreeRT?.memory?.collect?.(); console.log(`everything is there; collected in ${(performance.now() - t).toFixed(0)} ms`); }
  if (lead > 0 && ready && (town.settled || performance.now() - opened > 25000)) { lead -= dt; if (lead <= 0) console.log("clip begins"); }
  if (acts.length) act(risen * rise.length / 60); if (lead <= 0) risen = Math.min(until, risen + dt * 60 / rise.length); rise.at(risen); at.copy(rise.eye); camera.fov = rise.fov; camera.updateProjectionMatrix(); clock.hour = rise.hour(risen) % 24; while (turns.length && risen * rise.length / 128 >= turns[0][0]) clock.turn({ ...clock.goal, ...turns.shift()![1] }); const d = rise.look.clone().sub(at); heading = Math.atan2(d.z, d.x); tilt = Math.atan2(d.y, Math.hypot(d.x, d.z)); if (risen === 1 && !V.clip) { mode = "fly"; speed = 80; vel.set(0, 0, 0); }
}
/** The part of the clip that is on after `t` seconds. What is said goes before the next comes. */
let on = -1; const FADE = 0.45, tall = document.querySelector<HTMLElement>("#pins"), pins: { e: HTMLElement; under: HTMLElement; at: THREE.Vector3 }[] = [], spot = new THREE.Vector3();
const shows = (e: string, yes: boolean) => { const l = $(e)?.classList; if (l && l.contains("on") !== yes) l.toggle("on", yes); };
function act(t: number) {
  let i = acts.length - 1; while (i >= 0 && acts[i].at > t) i--; const a = acts[i], next = acts[i + 1]?.at ?? Infinity, was = acts[i - 1]; if (!a) return;
  if (showing.on) { const q = Math.max(0, Math.min(1, (t - a.at) / (a.wipe ?? 1))); showing.light.value = 6.1 / clock.level; showing.now.value = was?.mode ?? 0; showing.next.value = a.mode ?? 0; showing.at.value = q * q * (3 - 2 * q); town.store.pipeline.lodThreshold = V.pixels * (was?.error ?? 1) ** (1 - q) * (a.error ?? 1) ** q; }
  if (i !== on) {
    on = i; text(sayTitle, a.title ?? ""); text(sayUnder, a.sub ?? ""); for (const p of pins.splice(0)) p.e.remove();
    for (const [name, x, z, up] of a.pins ?? []) { const e = document.createElement("div"), box = document.createElement("div"), b = document.createElement("b"), under = document.createElement("span"); e.className = `pin high${pins.length % 3}`; b.textContent = name; box.append(b, under); e.append(box); tall?.append(e); pins.push({ e, under, at: new THREE.Vector3(x, net.height(x, z) + up, z) }); }
  }
  const more = t < next - FADE; shows("#say", !!a.title && (more || !!acts[i + 1]?.title && acts[i + 1].title === a.title)); shows("#shade", !!a.title && more); shows("#code", !!a.code && more); shows("#pins", !!a.pins && more);
}
/** The names over places follow the picture: how far it is there, and what is left out at that distance. */
function point() {
  const metres = V.pixels * town.report.pressure * 2 * Math.tan(camera.fov * Math.PI / 360) / (innerHeight * devicePixelRatio * V.hybrid.renderScale);
  for (const p of pins) {
    const d = p.at.distanceTo(camera.position), seen = spot.copy(p.at).project(camera).z < 1 && Math.abs(spot.x) < 0.94 && Math.abs(spot.y) < 0.9, e = d * metres;
    p.e.style.opacity = seen ? "1" : "0"; p.e.classList.toggle("left", spot.x > 0.35); if (seen) p.e.style.transform = `translate(${((spot.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - spot.y) / 2 * innerHeight).toFixed(1)}px)`;
    if (f % 6 === 0) text(p.under, `${d < 1000 ? `${d.toFixed(0)} m` : `${(d / 1000).toFixed(1)} km`} away, detail kept down to ${e < 1 ? `${(e * 100).toFixed(0)} cm` : `${e.toFixed(e < 10 ? 1 : 0)} m`}`);
  }
}
const locationHUD = $("#place");
const guide = locationHUD && !V.clip && !V.hud ? zoneGuide(locationHUD, net, city, go, V.coverage) : undefined;
const HOURS = [9.5, 15.2, 16.95, 17.35, 21];
function press(code: string) {
  if (code === "KeyM" && guide) { down.clear(); guide.set(!guide.open); return; }
  const digit = /^Digit([0-9])$/.exec(code), to = digit && PLACES[(+digit[1] + 9) % 10];
  if (guide?.open) {
    if (code !== "Escape" && !to) return;
    guide.set(false);
  }
  if (to) go(to);
  if (code === "KeyF") mode = mode === "fly" ? "walk" : "fly", vel.set(0, 0, 0);
  if (code === "KeyC" && town.movers) { const cars = town.movers.traffic.cars.map((c, i) => ({ i, d: c.live && c.v > 2 && i !== ride ? Math.hypot(c.fx - at.x, c.fz - at.z) : Infinity })).sort((a, b) => a.d - b.d); if (mode === "ride" && ride >= 0 && !down.has("ShiftLeft")) { mode = "walk"; ride = -1; } else if (cars[0]?.d < 200) { mode = "ride"; ride = cars[0].i; } }
  if (code === "KeyV") { mode = mode === "tour" ? "fly" : "tour"; if (mode === "tour" && curve) { let best = 0, d = Infinity; for (let k = 0; k < 800; k++) { const e = curve.getPointAt(k / 800).distanceTo(at); if (e < d) { d = e; best = k / 800; } } along = d < 150 ? best * length : 0; } }
  if (code === "KeyG") { mode = mode === "rise" ? "fly" : "rise"; risen = 0; clock.pace = 0; }
  if (code === "KeyN") clock.hour = HOURS.find(h => h > clock.hour + 0.05) ?? HOURS[0];
  if (code === "KeyR") clock.turn(WEATHER[sky = (sky + 1) % WEATHER.length]); if (code === "KeyT") clock.pace = clock.pace ? 0 : 0.4; if (code === "KeyH" && stats) stats.style.display = stats.style.display === "none" ? "block" : "none"; if (code === "KeyK" && keysHelp) keysHelp.style.display = keysHelp.style.display === "none" ? "block" : "none";
}
let sky: number = V.sky ?? 0; if (sky) clock.turn(WEATHER[sky]);
addEventListener("keydown", e => { if (!e.repeat) press(e.code); if (!guide?.open) { down.add(e.code); if (e.code === "Space" && !(e.target as Element)?.closest?.("button")) e.preventDefault(); } }); addEventListener("keyup", e => down.delete(e.code)); addEventListener("blur", () => down.clear());
/** What a finger does that touches the picture. A mouse is taken by it, and turns the head until Esc lets it go. */
const thumbs = new Thumbs(), look = (dx: number, dy: number) => { heading += dx; tilt = Math.max(-1.5, Math.min(1.5, tilt - dy)); }, button = (e: Event) => !!(e.target as Element | null)?.closest?.("button, a, .panel");
addEventListener("pointerdown", e => { if (guide?.open || button(e)) return; if (e.pointerType === "touch") thumbs.down(e); else if (document.pointerLockElement !== canvas) void canvas.requestPointerLock?.(); });
addEventListener("pointermove", e => { if (guide?.open) return; if (e.pointerType === "touch") return thumbs.move(e); if (document.pointerLockElement !== canvas && (!(e.buttons & 1) || button(e))) return; look(e.movementX * 0.0021, e.movementY * 0.0021); });
for (const over of ["pointerup", "pointercancel"] as const) addEventListener(over, e => thumbs.up(e));
// Buttons of the page stand for keys.
document.querySelectorAll<HTMLElement>("[data-key]").forEach(b => b.addEventListener("click", () => { press(b.dataset.key!); b.blur(); }));
addEventListener("wheel", e => { if (guide?.open) return; speed = Math.max(2, Math.min(160, speed * Math.exp(-e.deltaY * 0.0012))); }); addEventListener("resize", () => town.resize());

/** What the buttons of a pad do: rise, fly or walk, the weather, the time of day; the shoulders go from place to place, Start is the tour. */
const PAD: Record<number, string> = { 0: "KeyG", 1: "KeyF", 2: "KeyR", 3: "KeyN", 9: "KeyV", 8: "KeyK" }, pressed = new Set<number>();
function buttons(pad?: Gamepad | null) {
  pad?.buttons.forEach((b, i) => { if (!b.pressed) { pressed.delete(i); return; } if (pressed.has(i)) return; pressed.add(i); if (PAD[i]) press(PAD[i]); if (i === 4 || i === 5) { const k = place ? PLACES.indexOf(place) : -1; go(PLACES[(k + (i === 5 ? 1 : -1) + PLACES.length) % PLACES.length]); } });
}

let step = 0;
const walkingHeight = V.walkingHeight ?? 1.64;
/** Walks: along the ground, round what stands in the way, over kerbs and steps. */
function walk(dt: number, x: number, z: number, run: boolean, jump: boolean) {
  const v = run ? 5.2 : 1.7, k = 1 - Math.exp(-dt * 9), ground = floor(at.x, at.z) + walkingHeight, stands = at.y < ground + 0.03; vel.x += (x * v - vel.x) * k; vel.z += (z * v - vel.z) * k; at.x += vel.x * dt; at.z += vel.z * dt; walls.push(at);
  if (jump && stands) vel.y = 3.2; vel.y -= 9.8 * dt; at.y += vel.y * dt; const y = floor(at.x, at.z) + walkingHeight; if (at.y < y) { at.y += (y - at.y) * (1 - Math.exp(-dt * 14)); if (y - at.y > 0.3) at.y = y - 0.3; vel.y = Math.max(0, vel.y); }
  const pace = Math.hypot(vel.x, vel.z); step += pace * dt * 2.1; return stands ? Math.min(1, pace / 1.7) * 0.016 : 0;
}
function move(dt: number) {
  const pad = navigator.getGamepads?.().find(p => p), dead = (v = 0) => Math.abs(v) < 0.14 ? 0 : v; buttons(pad); const key = (...c: string[]) => c.some(k => down.has(k)) ? 1 : 0;
  heading += dead(pad?.axes[2]) * dt * 2.4; tilt = Math.max(-1.5, Math.min(1.5, tilt - dead(pad?.axes[3]) * dt * 1.8));
  if (thumbs.dx || thumbs.dy) { look(thumbs.dx * 0.0045, thumbs.dy * 0.0045); thumbs.dx = thumbs.dy = 0; }
  const f = key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") - dead(pad?.axes[1]) + thumbs.y, s = key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") + dead(pad?.axes[0]) + thumbs.x, n = Math.max(1, Math.hypot(f, s)), c = Math.cos(heading), d = Math.sin(heading), run = !!key("ShiftLeft", "ShiftRight") || !!pad?.buttons[10]?.pressed || Math.hypot(thumbs.x, thumbs.y) > 0.97; let bob = 0;
  if (mode === "walk") bob = walk(dt, (c * f - d * s) / n, (d * f + c * s) / n, run, !!key("Space"));
  else if (mode === "fly") { const u = key("KeyE", "Space") - key("KeyQ", "ControlLeft") + (pad?.buttons[7]?.value ?? 0) - (pad?.buttons[6]?.value ?? 0), v = speed * (run ? 3 : 1), h = Math.cos(tilt), k = 1 - Math.exp(-dt * 5); vel.lerp(new THREE.Vector3((c * f * h - d * s) / n * v, (Math.sin(tilt) * f / n + u) * v, (d * f * h + c * s) / n * v), k); at.addScaledVector(vel, dt); at.y = Math.max(at.y, net.height(at.x, at.z) + 0.4); }
  else if (mode === "tour") tour(dt); else if (mode === "rise") lift(dt);
  else { const car = town.movers?.traffic.cars[ride]; if (!car?.live) { mode = "walk"; } else { const x = (car.fx + car.bx) / 2, z = (car.fz + car.bz) / 2, h = Math.atan2(car.fz - car.bz, car.fx - car.bx), y = net.height(x, z), want = new THREE.Vector3(x - Math.cos(h) * 6.8, y + 2.5, z - Math.sin(h) * 6.8), k = 1 - Math.exp(-dt * 4); if (at.distanceTo(want) > 60) at.copy(want); at.lerp(want, k); const look = Math.atan2(z - at.z, x - at.x); heading += Math.atan2(Math.sin(look - heading), Math.cos(look - heading)) * k; tilt += (-0.12 - tilt) * k; } }
  if (mode !== "rise" && Math.abs(camera.fov - LENS) > 0.02) { camera.fov += (LENS - camera.fov) * (1 - Math.exp(-dt * 2)); camera.updateProjectionMatrix(); }
  camera.position.copy(at); camera.position.y += Math.sin(step * Math.PI) * bob; const e = Math.cos(tilt); camera.lookAt(camera.position.x + Math.cos(heading) * e, camera.position.y + Math.sin(tilt), camera.position.z + Math.sin(heading) * e); camera.updateMatrixWorld(); if (pins.length) point();
}
/** Walls of the cells that one could reach. */
function around() { if (mode === "rise") return; for (const c of city.shells(at, 48)) if (!walls.has(c.key)) { walls.add(c.key, c.rays, c.x, c.z); return; } }

let parts: (() => string) | undefined, news: (() => string) | undefined, from = 0; const stretch: Record<string, { total: number; from: number; most: number }> = {};
let last = performance.now(), f = 0, slow = 0, busy = 0, since = last, sum = 0, worst = 0, count = 0, ready = false, opened = 0; const times: number[] = [];
/** What there is to say about frames that took so long. */
const spread = (l: number[]) => { const s = [...l].sort((a, b) => a - b), p = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(1), all = l.reduce((a, b) => a + b, 0); return `${l.length} frames in ${(all / 1000).toFixed(1)} s, ${(1000 * l.length / all).toFixed(1)} fps, median ${p(0.5)} ms, p95 ${p(0.95)}, p99 ${p(0.99)}, longest ${p(1)}, over 50 ms: ${l.filter(t => t > 50).length}, over 100 ms: ${l.filter(t => t > 100).length}`; };
/** Takes one kind of thing out of the scene, to see what it costs. */
function hide(what: string) { for (const o of what === "kit" ? city.kit : what === "screens" ? town.scene.children.filter(c => c.name === "screens") : what === "rays" ? [city.traced] : what === "movers" ? [town.movers!.group] : []) o.visible = false; }
/** What the graphics card holds, by the names of the buffers and textures, in MiB. */
function held() { const g = (globalThis as any).__native?.gpu, r = g?.memoryReport?.(), m = (n: number) => (n / 2 ** 20).toFixed(0); return r ? `card: ${m(g.memoryAvailable() ?? 0)} left, ${m(r.allocated)} of ${m(r.reserved)} used: ${r.names.slice(0, 16).map(([k, b, n]: [string, number, number]) => `${k} ${m(b)}${n > 1 ? `/${n}` : ""}`).join(", ")}` : "card: no report"; }
/** What stands in the scene, by its kind: objects that are visited, those of them that draw something, and the bytes of their vertices. */
function census() {
  const kinds = new Map<string, [seen: number, drawn: number, bytes: number]>(), had = new Set<object>();
  const count = (o: any, under: string) => { if (!o.visible) return; const g = o.geometry, k = `${under}/${o.name || (o.isInstancedMesh ? "instanced" : o.type)}${o.userData.threeRTTraced === "only" ? " (rays)" : ""}${g?.isVirtualGeometry ? " (virtual)" : ""}`, e = kinds.get(k) ?? [0, 0, 0]; kinds.set(k, e); e[0]++; if (g && o.count !== 0) e[1]++; if (g) for (const a of [...Object.values(g.attributes), g.index, o.instanceMatrix, o.instanceColor] as any[]) if (a && !had.has(a)) { had.add(a); e[2] += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT; } for (const c of o.children) count(c, under); };
  for (const c of town.scene.children) count(c, c === city.group ? "city" : c === town.movers?.group ? "movers" : c.name || c.type); return "census: " + [...kinds].sort((a, b) => b[1][0] - a[1][0]).map(([k, [n, d, b]]) => `${k} ${n}, ${d} drawn, ${(b / 2 ** 20).toFixed(0)} MiB`).join(" | ");
}
/** Where a frame's script goes, by who called whom. */
let limbs: ReturnType<typeof tree> | undefined;
function grow() {
  const r = town.renderer as any, find = (o: any, has: string) => Object.values(o ?? {}).find((v: any) => v && typeof v === "object" && typeof v[has] === "function") as any, hybrid = find(r, "gather") ?? r.pass, h = (globalThis as any).PASS ?? hybrid?.pass, rays = h?.draws, n = (o: any, ...l: string[]): any[] => l.map(k => [o, k, k]);
  return tree([...n(town, "frame"), [town.movers, "update", "movers"], [city, "update", "city"], [city, "reveal", "reveal"], ...n(city, "approach", "cast", "measure", "release"), [town.store, "update", "store"], ...n(town.store, "measure", "request", "install", "swap"), [r, "render", "render", (a: any[]) => a[0]?.type + (a[0]?.name || a[0]?.material?.name || "")], [r, "_renderScene", "scene", (a: any[]) => `${a[0]?.type}${a[0]?.name || a[0]?.material?.name || ""}/${a[1]?.name || a[1]?.type}`], ...n(r, "_renderObjects", "_renderTransparents", "compute", "_renderBundles", "_updateCamera"),
    ...n(h, "gather", "prepass", "trace", "draw", "stage", "writeParams", "prepare", "record", "prepareVisibility"), ...n(rays, "collect", "submit", "build", "tryCachedOpaque"), ...n(rays?.input.rays, "build", "commit", "begin"), ...n(rays?.input.motion, "begin", "end"), ...n(rays?.geometry, "begin", "end"), ...n(h?.hits, "begin", "finish", "prepare", "layout", "finishLights"), ...n(h?.graph, "endRecordingAndExecute", "beginRecording"), ...n(h?.deformations, "begin", "end", "dispatch"), ...n(h?.temporal, "prepare"), ...n(town.store.pipeline, "begin", "project", "beginRenderList", "finishRenderList", "_drawBatches", "_addGeometries", "render", "manage", "writeParts"), ...n(h?.projection?.(), "project", "updateBatches", "bindBatches"), ...n(town.scene, "updateMatrixWorld"), ...n(r._background, "update"), ...n(r._renderLists, "get"), ...n(r._textures, "updateRenderTarget"), ...n(r.lighting, "beginRender"), ...n(r._nodes, "updateBefore", "updateForRender", "updateAfter"), ...n(r._bindings, "updateForRender", "updateForCompute"), ...n(r._geometries, "updateForRender"), ...n(r.backend, "draw", "beginRender", "finishRender", "compute", "updateBinding"), ...n(r._pipelines, "updateForRender"), ...n(r._objects, "get"), ...n(r.shadowMap ?? {}, "render")] as any);
}
/** Metres since the numbers were last written, and where that was. */
let gone = 0, flown = 0, kept: ReturnType<typeof trace> | undefined; const was = at.clone();
const clockText = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor(h % 1 * 60)).padStart(2, "0")}`;
/** The time that the frame before was for. */
let meant = NaN;
town.renderer.setAnimationLoop((time: number) => {
  // What moves goes by the time the frame is for, which keeps the display's step; how long a frame took is another matter.
  const now = performance.now(), took = now - last, dt = Math.min(0.1, V.step ?? Math.max(0, Number.isNaN(meant) ? 0 : time - meant) / 1000); meant = time; last = now; f++;
  if (V.tree && flown > 30 && !limbs) limbs = grow(); limbs?.frame();
  if (V.trace && ready && !flown && !kept) kept = trace(town); kept?.begin();
  if (down.has("BracketLeft")) clock.hour = Math.max(5, clock.hour - dt * 0.6); if (down.has("BracketRight")) clock.hour = Math.min(23, clock.hour + dt * 0.6);
  if (!guide?.open) move(ready || V.step ? dt : 0);
  gone += was.distanceTo(at); was.copy(at); around(); if (V.without && flown > 0) for (const k of V.without as string[]) hide(k); town.frame(dt, ready && lead <= 0 ? 2.5 : 30);
  if (guide && ready && !(f % 10)) guide.update(at, at.y - net.height(at.x, at.z), now);
  if (street && city.streetsClient && !V.clip && !(f % 10)) {
    const feed = city.streetsClient, pending = (!city.stats.home || city.stats.settling) && at.y - net.height(at.x, at.z) < 120;
    const status = pending && feed.errors ? "Street generation interrupted · retrying" :
      pending ? (feed.pending && city.stats.uncached ? `Building street detail · ${feed.pending} ${feed.pending === 1 ? "block" : "blocks"} left` : "Loading street detail") : "";
    if (status && !ready) text(note, status);
    street.style.display = ready && status ? "block" : "none";
    text(street, status);
  }
  if (!ready && f > 8 && ((line || (city.streetsClient?.pending && !city.stats.home) ? town.there : town.settled) || now - since > (line ? 90000 : 25000))) { ready = true; opened = now; if (V.early) town.store.pixelError /= V.early; town.complete(); if (waiting) waiting.style.display = "none"; console.log(`ready after ${((now - since) / 1000).toFixed(1)} s`); since = now; sum = worst = count = 0; }
  if (V.clip && ready && lead <= 0 && risen < until) flown++; else if (V.clip && risen === until && flown > 0) { console.log(`clip over: ${spread(times.slice(-flown))}`); flown = -1; kept?.write(); kept = undefined; if (limbs) console.log(`tree\n${limbs.text()}`); if (V.memory) console.log(census()); console.log("clip closed"); }
  // What the page did when it was called; what the frame took from the last call to this one is `took`, of the frame before.
  if (flown > 0) kept?.end(f, risen * rise.length / 60, took);
  if (line && leapt && ready) { const on = now - leapt < 400 || (!town.rough && now - leapt < 8000); document.body.classList.toggle("arriving", on); if (!on) leapt = 0; }
  const work = performance.now() - now; if (ready) { if (!V.hold) pace?.frame(took); busy += work; times.push(took); sum += took; worst = Math.max(worst, took); count++; if (took > 50) slow++; }
  if (now - since > (V.log || 500) && ready) {
    const r = town.report, up = at.y - net.height(at.x, at.z);
    const name = place && Math.hypot(place.x - at.x, place.z - at.z) < 60 ? place.name : area(at.x, at.z); text(title, V.hud ? name.slice(name.indexOf(" ") + 1) : name); text(under, V.hud ? clockText(clock.hour) : `${clockText(clock.hour)}  ${clock.goal.name}  ${mode}${mode === "fly" ? ` ${speed.toFixed(0)} m/s` : ""}`);
    const line = `${(sum / count).toFixed(1)} ms (worst ${worst.toFixed(0)})  ${(1000 * count / sum).toFixed(0)} fps\nx ${at.x.toFixed(0)}  z ${at.z.toFixed(0)}  ${up.toFixed(1)} m over the ground\ncells ${r.near} near, ${r.far} far, ${r.rays} for rays, ${r.missing} missing, ${r.waiting} waiting\n${(r.triangles / 1e6).toFixed(2)} M triangles drawn, ${r.parts} parts\nmemory ${(r.memory * 100).toFixed(0)}%  detail ${r.pressure.toFixed(2)}  behind ${r.behind}`;
    if (acts.length) { text($("#rate"), `${Math.min(60, 1000 * count / sum).toFixed(0)} fps`); text($("#rest"), `${(r.triangles / 1e6).toFixed(1)} M triangles in this frame\n${V.clip.whole ? `${V.clip.whole}\n` : ""}pieces arriving: ${r.waiting + r.missing + r.behind}, pool ${(r.memory * 100).toFixed(0)}%`); }
    if (stats && stats.style.display !== "none") text(stats, V.hud ? `${(1000 * count / sum).toFixed(0)} fps   longest frame ${worst.toFixed(0)} ms\n${up < 20 ? up.toFixed(1) : up.toFixed(0)} m over the ground   ${(gone / sum * 3600).toFixed(0)} km/h\nstreaming: ${r.waiting + r.missing + r.behind} pieces under way, memory ${(r.memory * 100).toFixed(0)}%\n${(r.triangles / 1e6).toFixed(1)} M triangles in this frame   ${innerWidth * devicePixelRatio} × ${innerHeight * devicePixelRatio}` : line); gone = 0; if (V.log) console.log(`light ${clock.direct.toFixed(2)} ${clock.ambient.toFixed(2)} f${f} ${mode} ${line.replaceAll("\n", " | ")}`); if (V.memory) console.log(held()); if (V.laps && town.laps) { console.log("parts " + Object.entries(stretch).map(([k, o]) => `${k} ${((o.total - o.from) / count).toFixed(1)} (${o.most.toFixed(0)})`).join("  ")); for (const o of Object.values(stretch)) { o.from = o.total; o.most = 0; } } since = now; sum = worst = count = 0;
  }
  if (V.laps && !news) news = made((town.renderer.backend as any).device);
  if (V.laps && news && ready && f > 90) { const what = news(), work = performance.now() - now; if (took > 60 || work > 60) console.log(`long f${f} took ${took.toFixed(0)} script ${work.toFixed(0)}: ${Object.entries(stretch).map(([k, o]) => [k, (town.laps?.[k] ?? 0) - o.total] as const).filter(([, v]) => v > 3).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(" ")} | ${what}`); }
  if (V.laps && ready && f > 60 && !town.laps) { town.laps = {}; from = f; }
  // The script's parts since the last line of the log: the mean, and the worst frame's.
  if (V.laps && town.laps && !V.profile) for (const [k, v] of Object.entries(town.laps)) { const o = stretch[k] ??= { total: v, from: v, most: 0 }; o.most = Math.max(o.most, v - o.total); o.total = v; }
  if (V.profile && ready) { town.laps ??= {}; if (!parts && times.length > (V.from ?? 60)) { parts = profile({ pass: (globalThis as any).PASS, renderer: town.renderer, store: town.store, movers: town.movers, city: town.city }); (globalThis as any).PROFILE(true); from = f; } if (parts && f === from + 100) { (globalThis as any).PROFILE(false); console.log(`over 100 frames, ms:\n${parts()}`); town.laps = {}; from = f; V.profile = false; } }
  if (V.frames && f === V.frames) { if (town.laps) console.log("script by part: " + Object.entries(town.laps).map(([k, v]) => `${k} ${(v / (f - from)).toFixed(2)}`).join("  ")); const s = times.slice(5).sort((a, b) => a - b), p = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))]?.toFixed(1); console.log(`frames ${s.length} median ${p(0.5)} p95 ${p(0.95)} p99 ${p(0.99)} worst ${s.at(-1)?.toFixed(1)} over 50 ms: ${slow}, script ${(busy / s.length).toFixed(1)}, gpu ${town.report.gpu?.toFixed?.(1)}`); }
});
