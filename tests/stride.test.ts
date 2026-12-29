import { test } from "node:test";
import assert from "node:assert/strict";
import { planted, soles, sway } from "../bake/people/stride.ts";

test("a planted foot drives the body offset, leaving the raised one alone", () => {
  const from = new Float32Array([0,0,.15,    .11,.12,-.03,   0,.009,.08,   .02,.002,.2]);
  const now = new Float32Array([0,0,.10,   -.18,.02,.31,   0,.006,.03,   .02,.009,.8]);
  const d = planted(from, now)!;
  assert.ok(Math.abs(d[1] - .05) < 1e-6);
  assert.equal(d[0], 0);
  assert.equal(planted(new Float32Array([0,.05,0]), new Float32Array([0,0,0])), undefined);
});

test("corrections close at the seam, are centred and keep the distance walked", () => {
  const steps = [[0,.05],[.01,.03],[0,.07],[-.01,.05]];
  const result = sway(steps)!;
  for (let a = 0; a < 2; a++) {
    const mean = a ? .05 : 0;
    for (let i = 0; i < steps.length; i++) {
      const prev = result[(i + steps.length - 1) % steps.length];
      assert.ok(Math.abs(steps[i][a] - (result[i][a] - prev[a]) - mean) < 1e-5);
    }
    assert.ok(Math.abs(result.reduce((s,d) => s + d[a],0)) < 1e-5);
  }
  assert.equal(sway([steps[0],undefined]), undefined);
  assert.equal(sway([[0,0],[0,1]]), undefined);
  assert.equal(sway([[0,NaN]]), undefined);
});

test("sole patches distinguish both feet and ignore a vertex above the shoe", () => {
  const bones = ["LeftFoot","LeftToeBase","RightFoot","RightToeBase"];
  const joints = [0,1,2,3,0].flatMap(i => [i,0,0,0]), weights = new Float32Array([1,1,1,1,1].flatMap(() => [1,0,0,0]));
  const pos = new Float32Array([.1,0,0,.1,.01,.13,-.1,.05,.3,-.1,.08,.42,.2,.09,.12]);
  const p = soles({ bones, joints, weights },pos);
  assert.deepEqual(p,[.1,0,0,.1,.01,.13,-.1,.05,.3,-.1,.08,.42]);
  assert.equal(soles({bones: [], joints, weights},pos),undefined);
});
