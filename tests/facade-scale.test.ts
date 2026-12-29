import assert from "node:assert/strict";
import { test } from "node:test";
import { controls, entranceCamera, ready, regions, reviewZones } from "../tools/facade-review.ts";
import { pixelsPerMetre, scaleSignal } from "../tools/streets-facades.ts";

function grey(width: number, value: (x: number, y: number) => number) {
  const data = new Uint8Array(width*width*3);
  for (let i = 0; i < width*width; i++)
    data.fill(value(i%width, Math.floor(i/width)), i*3, i*3+3);
  return { width, height: width, data };
}

test("metric windows use vertical projection and report unsupported scales", () => {
  assert.ok(Math.abs(pixelsPerMetre(900, 55, 4) - 216.11) < 0.1);
  assert.throws(() => pixelsPerMetre(900, 180, 3));
  const wall = grey(80, () => 200);
  const spans = scaleSignal(wall, [8,8,64,64], 40);
  assert.equal(spans[0].p50, null);
  assert.equal(spans[1].px, 4);
  assert.equal(spans[1].p50, 0);
  assert.equal(spans[1].visiblePct, 0);
  assert.equal(spans.at(-1)?.samples, 1);
  assert.throws(() => scaleSignal(wall, [1,0,80,80], 40));
  assert.throws(() => scaleSignal(wall, [0,0,80,80], 0));
});

test("physical support follows a 20 cm joint across resolution and rotation", () => {
  const read = (resolution: number, vertical: boolean) => {
    const w = resolution;
    const wall = grey(w, (x,y) => (vertical ? x : y) < w/2 ? 110 : 180);
    return scaleSignal(wall, [w*0.4,w*0.4,w*0.2,w*0.2], w, [0.2])[0];
  };
  assert.equal(read(100,true).p50, 70);
  assert.equal(read(200,false).p50, 70);
  assert.equal(read(100,false).visiblePct, 100);
});

test("fine alternating pixels do not count as a shop detail", () => {
  const grain = grey(96, (x,y) => (x+y)%2 ? 60 : 220);
  for (const b of scaleSignal(grain, [0,0,96,96], 80).filter(x => x.samples))
    assert.equal(b.p90, 0);
});
test("fractional supports have the same contrast at different camera densities", () => {
  const sample = (n: number) => scaleSignal(grey(n,x=>x<n/2 ? 186 : 137), [0,0,n,n], n*8.75, [0.1])[0];
  assert.equal(sample(6).px, 5.25);
  assert.equal(sample(6).p50, 49);
  assert.equal(sample(12).p50, 49);
  const crop = grey(12, () => 100);
  assert.equal(scaleSignal(crop,[0,0,12,12],39.9,[0.1])[0].p50, null);
});
test("the survey camera faces the opening at constant height over a sloping street", () => {
  const door = { x: 13, z: 3341, y: 31, turn: Math.PI/2, kind: "door.auto" };
  const ground = (x: number) => 31-(x-13)*0.05;
  const city = { buildingAt: () => 0, kindAt: () => 2, ground };
  const view = entranceCamera(door,city,() => true)!;
  assert.equal(view.name,"E5");
  assert.equal(view.eye[0],17);
  assert.equal(view.eye[2],3341);
  assert.equal(view.look[1]+ground(13),view.eye[1]+ground(17));
  assert.equal(view.distance,4);
  assert.equal(entranceCamera(door,city,() => false),undefined);
  assert.equal(entranceCamera(door,{ ...city, buildingAt: x => x===15 ? 800 : 0 },() => true),undefined);
  assert.equal(entranceCamera({ ...door,x:511 },city,() => true),undefined);
});

test("the review distinguishes a complete image from a timeout or ray gap", () => {
  const state = { home:true, settled:true, rayMisses:0, waiting:0, missing:0, untraced:0, uncached:0, errors:0, blocked:0, pending:0, settling:0, unlit:0 };
  assert.ok(ready(state));
  assert.ok(!ready({ ...state,settled:false }));
  assert.ok(!ready({ ...state,rayMisses:1 }));
  assert.ok(!ready({ ...state,uncached:2 }));
  assert.ok(!ready({ ...state,settling:1 }));
  assert.ok(!ready({ ...state,unlit:1 }));
  assert.ok(!ready({ home:true }));
  for (const c of controls) for (const [x,y,w,h] of Object.values(regions(c))) {
    assert.ok(x>=0 && x+w<=1600 && y>=0 && y+h<=900 && !(w%16) && !(h%16));
  }
  assert.equal(reviewZones("focus").length,25);
  assert.deepEqual(reviewZones("E5,F4"),["E5","F4"]);
  assert.throws(() => reviewZones("E5,E5"));
  assert.throws(() => reviewZones("E5,G0"));
});
