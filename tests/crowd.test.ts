import { test } from "node:test";
import assert from "node:assert/strict";
import { verges } from "../bake/city/verges.ts";
import { Crowd } from "../src/crowd.ts";
import { CROSSING, Net, SHARED, WALK } from "../src/net.ts";
import { cloth, dye } from "../src/wardrobe.ts";

const S = 100;
/** A road from west to east with lights in the middle, pavement on both sides and one crossing over it. */
function street() {
  const walk = new Uint8Array(S * S), grid = { x0: -S / 2, z0: -S / 2, w: S, h: S };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i - S / 2, z = j - S / 2; walk[j * S + i] = Math.abs(z + 0.5) > 6 ? WALK : Math.abs(x + 0.5) < 3 ? CROSSING : 0; }
  const edge = (a: number, b: number, x0: number, x1: number) => ({ a, b, one: 0, lanes: 2, wide: 1, speed: 40, pts: [x0, 0, 0, x1, 0, 0] }), one = { x0: -S / 2, z0: -S / 2, w: 2, h: 2, step: S };
  return Net.from({ nodes: [[-50, 0, 0], [0, 0, 0], [50, 0, 0]], signals: [1], edges: [edge(0, 1, -50, 0), edge(1, 2, 0, 50)], terrain: { ...one, min: 0, max: 0 }, walk: grid, tops: one }, new ArrayBuffer(16), walk.buffer, new ArrayBuffer(4));
}

test("people stand at the kerb while it is red and get over when it is green", () => {
  const net = street(), crowd = new Crowd(net, [{ speed: 1.3, seconds: 1.1, name: "suit_m" }], 400, 45), side = new Map<number, number>(); let waited = 0, went = 0, jay = 0, across = 0;
  // North to south: their light is the one across the road.
  for (let t = 0; t < 150; t += 1 / 20) {
    const before = crowd.people.map(p => p.live ? net.kind(p.x, p.z) : 0); crowd.update(0, 0, 1 / 20); net.time += 1 / 20;
    const green = net.walks(0, Math.PI / 2) === 2;
    crowd.people.forEach((p, i) => {
      if (!p.live) { side.delete(i); return; } assert.ok(net.kind(p.x, p.z), "somebody walks where there is no way");
      if (p.still && p.over && Math.abs(p.z) < 9) waited = Math.max(waited, crowd.people.filter(q => q.live && q.still && q.over).length);
      if (before[i] === WALK && net.kind(p.x, p.z) === CROSSING) { went++; if (!green) jay++; }
      if (Math.abs(p.z) > 6) { const s = Math.sign(p.z), old = side.get(i); if (old && old !== s) across++; side.set(i, s); }
    });
  }
  assert.ok(waited >= 8, `no more than ${waited} wait together`); assert.ok(across > 20, `${across} got over`);
  // Whoever has lifted a foot as the light changes still goes.
  assert.ok(jay <= went * 0.1, `${jay} of ${went} set out at red`);
});

test("where everybody walks at once, the cars are gone before and nobody is left on the road after", () => {
  const net = street(), far = 38 / 1.1; net.junctions[0].all = true; let last = -9, begun = NaN, ends = NaN;
  for (let t = 0; t < 104; t += 0.25) {
    net.rewind(0, t); const drives = Math.max(net.state(0, 0), net.state(0, Math.PI / 2)), walks = net.walks(0, 0.7);
    assert.ok(!(drives && walks), `cars and people at ${t} s`); if (drives) last = t; if (walks && Number.isNaN(begun)) begun = t; if (walks) ends = t;
    if (walks === 2) assert.ok(t + far < 104 + 12, `whoever sets out at ${t} s meets cars`);
  }
  assert.ok(begun - last > 3.5, `${begun - last} s for the cars to get away`); assert.ok(104 - ends >= 5);
});

test("neighbours in the same clothes are dyed apart, each cloth in its own colours", () => {
  const wool = cloth("suit_m"); assert.deepEqual(cloth("suit_f"), wool); assert.notDeepEqual(cloth("denim_m"), wool); assert.ok(cloth("track_m").length);
  for (const c of wool) assert.ok(Math.max(c >> 16, c >> 8 & 255, c & 255) < 0x60, "an office suit is dark");
  for (let i = 0; i < 20; i++) { const c = dye(wool, i / 20); assert.ok(wool.includes(c)); assert.notEqual(dye(wool, i / 20, [c]), c); }
  assert.ok(wool.includes(dye(wool, 0.5, wool)));
});

test("what a wide road has beside its lanes is no street to stroll in, a side street is", () => {
  const w = 60, h = 60, map = new Uint8Array(w * h), at = (x: number, z: number) => map[z * w + x];
  // The road takes rows 20 to 39, its lanes 25 to 34; a side street comes in from the north at columns 28 to 33.
  for (let z = 20; z < 40; z++) for (let x = 0; x < w; x++) map[z * w + x] = z >= 25 && z < 35 ? 0 : SHARED;
  for (let z = 0; z < 20; z++) for (let x = 28; x < 34; x++) map[z * w + x] = SHARED;
  const gone = verges(map, { x0: 0, z0: 0, w, h }, [{ wide: 1, lanes: 2, pts: [0, 0, 30, 59, 0, 30] }, { wide: 0, lanes: 1, pts: [31, 0, 0, 31, 0, 30] }], SHARED);
  assert.ok(gone > 400); assert.equal(at(5, 22), 0); assert.equal(at(50, 37), 0); assert.equal(at(30, 22), SHARED); assert.equal(at(30, 5), SHARED);
});
