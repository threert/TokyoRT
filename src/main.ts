// Tokyo, to walk, ride and fly through.  VIEW (optional) = { hour, wet, place, mode: "walk" | "fly" | "ride" | "tour" | "rise", hybrid, ... }
import { made, profile } from "./profile.ts";
import * as THREE from "three/webgpu";
import { WEATHER } from "./clock.ts";
import { SHOTS } from "../film/shots.ts";
import { Path } from "./path.ts";
import { showing } from "./material.ts";
import { FLIGHT, PLACES, area, type Place } from "./places.ts";
import { Town } from "./town.ts";
import { Walls } from "./walls.ts";

type Mode = "walk" | "fly" | "ride" | "tour" | "rise";
const V = { hour: 15.2, sweep: true, wet: 0, place: 0, mode: "walk" as Mode, move: {} as object | undefined, pixels: 1, memoryMiB: 2048, log: 0, /** Where a profile begins. */ from: undefined as number | undefined, ...(globalThis as any).VIEW };
// Of the screen's pixels a quarter is drawn, or a ninth where that is still more than a picture of 1600 by 900 has: the ways in which DLSS enlarges.
V.hybrid = { renderScale: innerWidth * innerHeight * devicePixelRatio ** 2 / 4 > 1600 * 900 * 1.02 ? 1 / 3 : Math.min(1, Math.max(0.5, 1600 / (innerWidth * devicePixelRatio) * 0.6)), upscaler: "auto", ...V.hybrid };
const $ = (s: string) => document.querySelector<HTMLElement>(s), text = (e: HTMLElement | null, t: string) => { if (e && e.textContent !== t) e.textContent = t; };
/** A clip may show how things are drawn: from a second on, a way of `showing` comes in from the left within so many seconds, what is said of it,
 *  and the error in pixels that is allowed from then on. */
const acts: [number, number, number, string, number?][] = V.clip?.show ?? []; showing.on = acts.length > 0;
const waiting = $("#wait"), note = $("#wait span"), title = $("#place b"), under = $("#place span"), stats = $("#stats"), keysHelp = $("#keys"), sayTitle = $("#say b"), sayUnder = $("#say span");
if (V.profile) { const g = (globalThis as any).__native?.gpu; if (g) g.profileHybrid = (p: any) => { (globalThis as any).PASS = p; }; }
if (V.clip) for (const e of [$("#keys"), $("#place")]) if (e) e.style.display = "none"; if (acts.length) $("#say")?.style.setProperty("display", "block");
const town = await Town.load(V, what => text(note, `Loading ${what}`)), { camera, net, clock, city } = town, canvas = town.renderer.domElement; if (V.log) (globalThis as any).TOWN = town;

let mode: Mode = V.mode, heading = 0, tilt = 0, speed = 24, ride = -1, along = 0, place: Place | undefined; const at = new THREE.Vector3(), vel = new THREE.Vector3(), walls = new Walls((x, z) => net.height(x, z)), down = new Set<string>();
const floor = (x: number, z: number) => net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0);
function go(p: Place) { place = p; heading = (p.turn - 90) * Math.PI / 180; tilt = (p.tilt ?? 0) * Math.PI / 180; at.set(p.x, floor(p.x, p.z) + p.up, p.z); vel.set(0, 0, 0); mode = p.up > 3 ? "fly" : "walk"; }
if (PLACES[V.place]) go(PLACES[V.place]); if (V.mode) mode = V.mode;

// A flight: positions along a smooth curve through the given points, at the speeds given there.
const curve = FLIGHT.length > 2 ? new THREE.CatmullRomCurve3(FLIGHT.map(([x, z, up]) => new THREE.Vector3(x, net.height(x, z) + up, z)), false, "centripetal") : undefined, length = (curve && (curve.arcLengthDivisions = 4000), curve?.getLength() ?? 0);
function tour(dt: number) {
  if (!curve) return; const u = Math.min(0.9999, along / length), i = curve.getUtoTmapping(u, 0) * (FLIGHT.length - 1), k = Math.floor(i), v = FLIGHT[k][3] + (FLIGHT[Math.min(FLIGHT.length - 1, k + 1)][3] - FLIGHT[k][3]) * (i - k); along = (along + v * dt) % length;
  curve.getPointAt(u, at); at.y = Math.max(at.y, net.height(at.x, at.z) + 1.7); const ahead = curve.getPointAt(Math.min(1, u + Math.max(14, v * 1.6) / length), new THREE.Vector3()), dx = ahead.x - at.x, dz = ahead.z - at.z, want = Math.atan2(dz, dx), slope = Math.atan2(ahead.y - at.y, Math.hypot(dx, dz)) * 0.75 - Math.min(0.32, Math.max(0, at.y - net.height(at.x, at.z) - 12) / 500), q = 1 - Math.exp(-dt * 2.2);
  heading += Math.atan2(Math.sin(want - heading), Math.cos(want - heading)) * q; tilt += (slope - tilt) * q;
}

// From the street up to where all of the city is in sight, in one move and from morning to night: the first shot of the film.
// VIEW.clip gives another shot to play so, at the pace of the clock, `lead` seconds after everything is there.
const rise = new Path(V.clip ?? SHOTS[0], (x, z) => net.height(x, z)), LENS = camera.fov; let risen = 0, lead = V.clip ? V.lead ?? 0 : 0, swept = false;
/** The crossing where it begins, whose lights wait at `signal` seconds into their round until it does. */
const crossing = V.clip?.signal === undefined ? undefined : net.junctions[net.junctionAt(V.clip.keys[0][0], V.clip.keys[0][1], 60)];
function lift(dt: number) {
  if (lead > 0 && crossing) net.time = (V.clip.signal - crossing.shift + 104) % 52;
  // What loading leaves behind would be collected some seconds later, in the middle of the way.
  if (!swept && ready && (town.settled || performance.now() - opened > 25000)) { swept = true; const t = performance.now(); if (V.sweep !== false) (globalThis as any).ThreeRT?.memory?.collect?.(); console.log(`everything is there; collected in ${(performance.now() - t).toFixed(0)} ms`); }
  if (lead > 0 && ready && (town.settled || performance.now() - opened > 25000)) { lead -= dt; if (lead <= 0) console.log("clip begins"); }
  if (acts.length) act(risen * rise.length / 60); if (lead <= 0) risen = Math.min(1, risen + dt * 60 / rise.length); rise.at(risen); at.copy(rise.eye); camera.fov = rise.fov; camera.updateProjectionMatrix(); clock.hour = rise.hour(risen); const d = rise.look.clone().sub(at); heading = Math.atan2(d.z, d.x); tilt = Math.atan2(d.y, Math.hypot(d.x, d.z)); if (risen === 1 && !V.clip) { mode = "fly"; speed = 80; vel.set(0, 0, 0); }
}
/** The part of the clip that is on after `t` seconds, and the numbers of the frame. */
let told = 0;
function act(t: number) {
  let i = acts.length - 1; while (i > 0 && acts[i][0] > t) i--; const [from, mode, takes, say, error = 1] = acts[i], q = Math.max(0, Math.min(1, (t - from) / takes));
  showing.light.value = 6.1 / clock.level; showing.now.value = acts[i - 1]?.[1] ?? 0; showing.next.value = mode; showing.at.value = q * q * (3 - 2 * q); town.store.pipeline.lodThreshold = V.pixels * (acts[i - 1]?.[4] ?? 1) ** (1 - q) * error ** q; text(sayTitle, say);
  if (performance.now() - told > 250) { told = performance.now(); const r = town.report; text(sayUnder, `This frame: ${Math.round(r.clusters / 1e3)} k clusters, at most ${(r.triangles / 1e6).toFixed(1)} M triangles\nLoaded city at full detail: ${Math.round(city.full / 1e6)} M triangles`); }
}
const HOURS = [9.5, 15.2, 16.95, 17.35, 21];
function press(code: string) {
  const digit = /^Digit([0-9])$/.exec(code), to = digit && PLACES[(+digit[1] + 9) % 10]; if (to) go(to);
  if (code === "KeyF") mode = mode === "fly" ? "walk" : "fly", vel.set(0, 0, 0);
  if (code === "KeyC" && town.movers) { const cars = town.movers.traffic.cars.map((c, i) => ({ i, d: c.live && c.v > 2 && i !== ride ? Math.hypot(c.fx - at.x, c.fz - at.z) : Infinity })).sort((a, b) => a.d - b.d); if (mode === "ride" && ride >= 0 && !down.has("ShiftLeft")) { mode = "walk"; ride = -1; } else if (cars[0]?.d < 200) { mode = "ride"; ride = cars[0].i; } }
  if (code === "KeyV") { mode = mode === "tour" ? "fly" : "tour"; if (mode === "tour" && curve) { let best = 0, d = Infinity; for (let k = 0; k < 800; k++) { const e = curve.getPointAt(k / 800).distanceTo(at); if (e < d) { d = e; best = k / 800; } } along = d < 150 ? best * length : 0; } }
  if (code === "KeyG") { mode = mode === "rise" ? "fly" : "rise"; risen = 0; clock.pace = 0; }
  if (code === "KeyN") clock.hour = HOURS.find(h => h > clock.hour + 0.05) ?? HOURS[0];
  if (code === "KeyR") clock.turn(WEATHER[sky = (sky + 1) % WEATHER.length]); if (code === "KeyT") clock.pace = clock.pace ? 0 : 0.4; if (code === "KeyH" && stats) stats.style.display = stats.style.display === "none" ? "block" : "none"; if (code === "KeyK" && keysHelp) keysHelp.style.display = keysHelp.style.display === "none" ? "block" : "none";
}
let sky = 0;
addEventListener("keydown", e => { if (!e.repeat) press(e.code); down.add(e.code); if (e.code === "Space") e.preventDefault(); }); addEventListener("keyup", e => down.delete(e.code)); addEventListener("blur", () => down.clear());
addEventListener("pointerdown", () => { if (document.pointerLockElement !== canvas) void canvas.requestPointerLock?.(); });
addEventListener("pointermove", e => { if (document.pointerLockElement !== canvas && !(e.buttons & 1)) return; heading += e.movementX * 0.0021; tilt = Math.max(-1.5, Math.min(1.5, tilt - e.movementY * 0.0021)); });
addEventListener("wheel", e => { speed = Math.max(2, Math.min(160, speed * Math.exp(-e.deltaY * 0.0012))); }); addEventListener("resize", () => town.resize());

let step = 0;
/** Walks: along the ground, round what stands in the way, over kerbs and steps. */
function walk(dt: number, x: number, z: number, run: boolean, jump: boolean) {
  const v = run ? 5.2 : 1.7, k = 1 - Math.exp(-dt * 9), ground = floor(at.x, at.z) + 1.64, stands = at.y < ground + 0.03; vel.x += (x * v - vel.x) * k; vel.z += (z * v - vel.z) * k; at.x += vel.x * dt; at.z += vel.z * dt; walls.push(at);
  if (jump && stands) vel.y = 3.2; vel.y -= 9.8 * dt; at.y += vel.y * dt; const y = floor(at.x, at.z) + 1.64; if (at.y < y) { at.y += (y - at.y) * (1 - Math.exp(-dt * 14)); if (y - at.y > 0.3) at.y = y - 0.3; vel.y = Math.max(0, vel.y); }
  const pace = Math.hypot(vel.x, vel.z); step += pace * dt * 2.1; return stands ? Math.min(1, pace / 1.7) * 0.016 : 0;
}
function move(dt: number) {
  const pad = navigator.getGamepads?.().find(p => p), dead = (v = 0) => Math.abs(v) < 0.14 ? 0 : v, key = (...c: string[]) => c.some(k => down.has(k)) ? 1 : 0;
  heading += dead(pad?.axes[2]) * dt * 2.4; tilt = Math.max(-1.5, Math.min(1.5, tilt - dead(pad?.axes[3]) * dt * 1.8));
  const f = key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") - dead(pad?.axes[1]), s = key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") + dead(pad?.axes[0]), n = Math.max(1, Math.hypot(f, s)), c = Math.cos(heading), d = Math.sin(heading), run = !!key("ShiftLeft", "ShiftRight") || !!pad?.buttons[10]?.pressed; let bob = 0;
  if (mode === "walk") bob = walk(dt, (c * f - d * s) / n, (d * f + c * s) / n, run, !!key("Space") || !!pad?.buttons[0]?.pressed);
  else if (mode === "fly") { const u = key("KeyE", "Space") - key("KeyQ", "ControlLeft") + (pad?.buttons[7]?.value ?? 0) - (pad?.buttons[6]?.value ?? 0), v = speed * (run ? 3 : 1), h = Math.cos(tilt), k = 1 - Math.exp(-dt * 5); vel.lerp(new THREE.Vector3((c * f * h - d * s) / n * v, (Math.sin(tilt) * f / n + u) * v, (d * f * h + c * s) / n * v), k); at.addScaledVector(vel, dt); at.y = Math.max(at.y, net.height(at.x, at.z) + 0.4); }
  else if (mode === "tour") tour(dt); else if (mode === "rise") lift(dt);
  else { const car = town.movers?.traffic.cars[ride]; if (!car?.live) { mode = "walk"; } else { const x = (car.fx + car.bx) / 2, z = (car.fz + car.bz) / 2, h = Math.atan2(car.fz - car.bz, car.fx - car.bx), y = net.height(x, z), want = new THREE.Vector3(x - Math.cos(h) * 6.8, y + 2.5, z - Math.sin(h) * 6.8), k = 1 - Math.exp(-dt * 4); if (at.distanceTo(want) > 60) at.copy(want); at.lerp(want, k); const look = Math.atan2(z - at.z, x - at.x); heading += Math.atan2(Math.sin(look - heading), Math.cos(look - heading)) * k; tilt += (-0.12 - tilt) * k; } }
  if (mode !== "rise" && Math.abs(camera.fov - LENS) > 0.02) { camera.fov += (LENS - camera.fov) * (1 - Math.exp(-dt * 2)); camera.updateProjectionMatrix(); }
  camera.position.copy(at); camera.position.y += Math.sin(step * Math.PI) * bob; const e = Math.cos(tilt); camera.lookAt(camera.position.x + Math.cos(heading) * e, camera.position.y + Math.sin(tilt), camera.position.z + Math.sin(heading) * e); camera.updateMatrixWorld();
}
/** Walls of the cells that one could reach. */
function around() { if (mode === "rise") return; for (const c of city.shells(at, 48)) if (!walls.has(c.key)) { walls.add(c.key, c.rays, c.x, c.z); return; } }

let parts: (() => string) | undefined, news: (() => string) | undefined, from = 0; const stretch: Record<string, { total: number; from: number; most: number }> = {};
let last = performance.now(), f = 0, slow = 0, busy = 0, since = last, sum = 0, worst = 0, count = 0, ready = false, opened = 0; const times: number[] = [];
const clockText = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor(h % 1 * 60)).padStart(2, "0")}`;
town.renderer.setAnimationLoop(() => {
  const now = performance.now(), took = now - last, dt = Math.min(0.1, V.step ?? took / 1000); last = now; f++;
  if (down.has("BracketLeft")) clock.hour = Math.max(5, clock.hour - dt * 0.6); if (down.has("BracketRight")) clock.hour = Math.min(23, clock.hour + dt * 0.6);
  if (ready || V.step) move(dt); else move(0); around(); town.frame(dt, ready && lead <= 0 ? 2.5 : 30);
  if (!ready && f > 8 && (town.settled || now - since > 25000)) { ready = true; opened = now; if (waiting) waiting.style.display = "none"; console.log(`ready after ${((now - since) / 1000).toFixed(1)} s`); since = now; sum = worst = count = 0; }
  const work = performance.now() - now; if (ready) { busy += work; times.push(took); sum += took; worst = Math.max(worst, took); count++; if (took > 50) slow++; }
  if (now - since > (V.log || 500) && ready) {
    const r = town.report, up = at.y - net.height(at.x, at.z);
    text(title, place && Math.hypot(place.x - at.x, place.z - at.z) < 60 ? place.name : area(at.x, at.z)); text(under, `${clockText(clock.hour)}  ${clock.goal.name}  ${mode}${mode === "fly" ? ` ${speed.toFixed(0)} m/s` : ""}`);
    const line = `${(sum / count).toFixed(1)} ms (worst ${worst.toFixed(0)})  ${(1000 * count / sum).toFixed(0)} fps\nx ${at.x.toFixed(0)}  z ${at.z.toFixed(0)}  ${up.toFixed(1)} m over the ground\ncells ${r.near} near, ${r.far} far, ${r.rays} for rays, ${r.missing} missing, ${r.waiting} waiting\n${(r.triangles / 1e6).toFixed(2)} M triangles drawn, ${r.parts} parts\nmemory ${(r.memory * 100).toFixed(0)}%  detail ${r.pressure.toFixed(2)}  behind ${r.behind}`;
    if (stats && stats.style.display !== "none") text(stats, line); if (V.log) console.log(`f${f} ${mode} ${line.replaceAll("\n", " | ")}`); if (V.laps && town.laps) { console.log("parts " + Object.entries(stretch).map(([k, o]) => `${k} ${((o.total - o.from) / count).toFixed(1)} (${o.most.toFixed(0)})`).join("  ")); for (const o of Object.values(stretch)) { o.from = o.total; o.most = 0; } } since = now; sum = worst = count = 0;
  }
  if (V.laps && !news) news = made((town.renderer.backend as any).device);
  if (V.laps && news && ready && f > 90) { const what = news(), work = performance.now() - now; if (took > 60 || work > 60) console.log(`long f${f} took ${took.toFixed(0)} script ${work.toFixed(0)}: ${Object.entries(stretch).map(([k, o]) => [k, (town.laps?.[k] ?? 0) - o.total] as const).filter(([, v]) => v > 3).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(" ")} | ${what}`); }
  if (V.laps && ready && f > 60 && !town.laps) { town.laps = {}; from = f; }
  // The script's parts since the last line of the log: the mean, and the worst frame's.
  if (V.laps && town.laps && !V.profile) for (const [k, v] of Object.entries(town.laps)) { const o = stretch[k] ??= { total: v, from: v, most: 0 }; o.most = Math.max(o.most, v - o.total); o.total = v; }
  if (V.profile && ready) { town.laps ??= {}; if (!parts && times.length > (V.from ?? 60)) { parts = profile({ pass: (globalThis as any).PASS, renderer: town.renderer, store: town.store, movers: town.movers, city: town.city }); (globalThis as any).PROFILE(true); from = f; } if (parts && f === from + 100) { (globalThis as any).PROFILE(false); console.log(`over 100 frames, ms:\n${parts()}`); town.laps = {}; from = f; V.profile = false; } }
  if (V.frames && f === V.frames) { if (town.laps) console.log("script by part: " + Object.entries(town.laps).map(([k, v]) => `${k} ${(v / (f - from)).toFixed(2)}`).join("  ")); const s = times.slice(5).sort((a, b) => a - b), p = (q: number) => s[Math.min(s.length - 1, Math.floor(s.length * q))]?.toFixed(1); console.log(`frames ${s.length} median ${p(0.5)} p95 ${p(0.95)} p99 ${p(0.99)} worst ${s.at(-1)?.toFixed(1)} over 50 ms: ${slow}, script ${(busy / s.length).toFixed(1)}, gpu ${town.report.gpu?.toFixed?.(1)}`); }
});
