// One shot of a film: rolls until everything is there and the streets are full, then runs it at 60 pictures a second.
// VIEW = { shot: name, ... }. Writes "roll <frame>" when the shot begins and "cut <frame>" when it is over.
import * as THREE from "three/webgpu";
import { shotOf } from "../film/shots.ts";
import { WEATHER } from "./clock.ts";
import { Path } from "./path.ts";
import { Town } from "./town.ts";

const V = { shot: "dawn", base: "/city", pixels: 0.8, near: undefined as number | undefined, memoryMiB: 2560, hybrid: {}, /** For a look at a shot: only these shares of it, for 45 frames each. */ hold: undefined as number[] | undefined, ...(globalThis as any).VIEW }, shot = shotOf(V.shot), length = Math.round(shot.bars * 128), /** Seconds of street before the first picture; long steps with the camera in its place, for the light and all that has to load; steps of the shot itself. */ LIVED = 60, PRE = 120, END = 60;
const town = await Town.load({ ...V, hour: shot.hour[0], ...shot.weather, wet: shot.wet ?? 0, exposure: shot.exposure ?? 1, near: shot.near ?? V.near, move: { people: shot.people ?? 1000, cars: shot.cars ?? 260, reach: shot.reach ?? 110 }, hybrid: { renderScale: 0.67, upscaler: "auto", ...V.hybrid } }), { camera, clock, net } = town;
(globalThis as any).TOWN = town;
const path = new Path(shot, (x, z) => net.height(x, z)), { keys } = shot;
const { eye, look } = path, H = Math.PI / 180;
let f = 0, begun = -1, t0 = performance.now(), worst = 0, sum = 0; let car = -1; const middle = new THREE.Vector3(), ahead = new THREE.Vector2();
function follow(t: number, dt: number) {
  const { cars } = town.movers!.traffic, { kind, from, to } = shot.car!; let c = cars[car];
  if (!c?.live) { let best = Infinity; cars.forEach((q, i) => { const h = Math.atan2(q.fz - q.bz, q.fx - q.bx), u = Math.atan2(keys[0][4] - keys[0][1], keys[0][3] - keys[0][0]), d = Math.hypot(q.fx - keys[0][0], q.fz - keys[0][1]) + 60 * (1 - Math.cos(h - u)); if (q.live && q.kind === kind && q.v > 3 && d < best) { best = d; car = i; } }); c = cars[car]; if (!c) return; ahead.set(c.fx - c.bx, c.fz - c.bz).normalize(); middle.set((c.fx + c.bx) / 2, net.height(c.fx, c.fz), (c.fz + c.bz) / 2); cars.forEach((q, i) => { if (i !== car && Math.hypot(q.fx - c.fx, q.fz - c.fz) < 34 && (q.fx - q.bx) * (c.fx - c.bx) + (q.fz - q.bz) * (c.fz - c.bz) > 0) q.live = false; }); if (shot.car!.tint !== undefined) { c.tint = shot.car!.tint; c.born += 1e-3; } console.log(`follows car ${car}, ${best.toFixed(0)} m away`); }
  const q = 1 - Math.exp(-dt * 3); ahead.lerp(new THREE.Vector2(c.fx - c.bx, c.fz - c.bz).normalize(), q).normalize(); middle.x = (c.fx + c.bx) / 2; middle.z = (c.fz + c.bz) / 2; middle.y += (net.height(middle.x, middle.z) - middle.y) * q;
  const s = t * t * (3 - 2 * t), [f, r, u] = from.map((v, i) => v + (to[i] - v) * s); eye.set(middle.x + ahead.x * f - ahead.y * r, middle.y + u, middle.z + ahead.y * f + ahead.x * r); look.set(middle.x + ahead.x * 0.6, middle.y + 0.72, middle.z + ahead.y * 0.6);
}
function place(t: number, dt: number) {
  if (shot.car && f >= PRE - 20) follow(t, dt); else { path.at(t); if (shot.walk) eye.y = net.height(eye.x, eye.z) + (net.kind(eye.x, eye.z) === 1 ? 0.15 : 0) + keys[0][2]; }
  camera.fov = shot.car ? keys[0][6] ?? 50 : path.fov; camera.updateProjectionMatrix(); camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld();
}
if (shot.signal !== undefined) { const j = net.junctionAt(keys[0][3], keys[0][4], 90); if (j >= 0) { const at = net.junctions[j]; net.rewind(j, shot.signal - LIVED - PRE * 0.1 - END / 60); console.log(`lights of the crossing at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`); } }
clock.goal = { ...WEATHER[0], ...shot.weather, name: "" };
/** The sky at a share of the shot, by its keys. */
function sky(t: number) {
  const { sky: l } = shot; if (!l) return; let i = 0; while (i < l.length - 2 && t > l[i + 1][0]) i++;
  const [a, from] = l[i], [b, to] = l[i + 1], s = Math.min(1, Math.max(0, (t - a) / (b - a))), q = s * s * (3 - 2 * s), at = (k: "cover" | "rain" | "mist" | "wet") => from[k] + (to[k] - from[k]) * q;
  clock.goal = { name: "", cover: clock.cover = at("cover"), rain: clock.rain = at("rain"), mist: clock.mist = at("mist") }; clock.wet = at("wet");
}
place(0, 0); sky(0); town.movers?.live(eye.x, eye.z, LIVED);
town.renderer.setAnimationLoop(() => {
  // Before the shot: a quarter of a minute of the street's life in long steps, then a second at the shot's own.
  const waits = begun < 0 && f >= PRE + END; if (begun < 0 && f >= PRE + END && (town.settled && town.report.triangles > 0 || f > PRE + END + 400)) { begun = f; console.log(`roll ${f}${town.settled ? "" : " unsettled"}`); }
  const n = begun < 0 ? 0 : V.hold ? Math.round(V.hold[Math.min(V.hold.length - 1, Math.floor((f - begun) / 45))] * length) : f - begun, t = Math.min(1, n / length), dt = begun >= 0 || f >= PRE && !waits ? 1 / 60 : f < PRE ? 0.1 : 1e-4; clock.pace = 0; clock.hour = path.hour(t); sky(t); if (shot.turn && begun >= 0 && n >= shot.turn[0] * 128) clock.turn({ ...clock.goal, ...shot.turn[1] });
  place(t, dt); town.frame(dt, 60); f++; const now = performance.now(), ms = now - t0; t0 = now; if (begun >= 0 && n < length) { sum += ms; worst = Math.max(worst, ms); }
  if (begun >= 0 && n === length) { const r = town.report; console.log(`cut ${f - 1}  mean ${(sum / length).toFixed(1)} ms, worst ${worst.toFixed(0)}, missing ${r.missing}, detail ${r.pressure.toFixed(2)}, memory ${(r.memory * 100).toFixed(0)}%`); }
});
