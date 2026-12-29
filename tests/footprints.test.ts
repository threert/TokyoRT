import assert from "node:assert/strict";
import { test } from "node:test";
import { Footprints, FOOT_LIMIT, footContacts } from "../src/footprints.ts";

const slots = () => Array.from({length: FOOT_LIMIT * 2}, () => ({
  v: [] as number[],
  set(...v: number[]) { this.v = v; }
}));
const m = [0,0,-1,0,0,1,0,0,1,0,0,0,10,3,5,1];
const now = [.1,0,.2,.1,.04,.35, -.1,.21,-.1,-.1,.25,0];
const prev = [.1,0,.4,.1,.02,.55, -.1,.21,-.3,-.1,.25,-.2];

test("the same interpolation and basis carry a shoe and the point below its heel", () => {
  const p = new Footprints(), a = slots();
  footContacts(p.list, 2, m, now, prev, .5);
  assert.equal(p.finish(a), 1);
  const [x,z,u,v] = a[0].v;
  assert.equal(x, 10.3); assert.equal(z, 4.9);
  assert.ok(Math.abs(u-.15) < 1e-7);
  assert.equal(v, 0);
  assert.deepEqual(a[1].v, [3,0,.03,1]);
  assert.equal(p.finish(a), 0);
});

test("the list is bounded, sorted by distance, and fades to the first unseen shoe", () => {
  const p = new Footprints(), a = slots();
  for (let k = FOOT_LIMIT+2; k >= 1; k--) footContacts(p.list, 1+k*.25, m, now, prev, 0);
  assert.equal(p.finish(a), FOOT_LIMIT);
  assert.equal(a[1].v[3], 1); assert.ok(a.at(-1)!.v[3] > 0 && a.at(-1)!.v[3] < .25);
  footContacts(p.list, 10, m, now, prev, 1);
  assert.equal(p.finish(a), 0);
});
