import assert from "node:assert/strict";
import { test } from "node:test";
import { Dice } from "../bake/city/data.ts";
import { dose, faded } from "../bake/fade.ts";

const parts = (h: number) => [h >> 16 & 255, h >> 8 & 255, h & 255], off = (a: number, b: number) => Math.hypot(...parts(a).map((v, i) => v - parts(b)[i]));
test("red pales first, blue later, black and white not", () => {
  for (const c of [0xc8102e, 0x1757a6, 0x16794c, 0xffffff, 0x151515]) assert.equal(faded(c, 0), c);
  assert.ok(off(faded(0xc8102e, 0.5), 0xc8102e) > 2 * off(faded(0x0f8fd6, 0.5), 0x0f8fd6));
  assert.ok(off(faded(0x1a1a1a, 0.9), 0x1a1a1a) < 8 && off(faded(0xfafafa, 0.9), 0xfafafa) < 4);
  const [r, g, b] = parts(faded(0xc8102e, 0.6)); assert.ok(r > g + 90 && r > b + 60, "what was red is still seen to have been red");
});
test("nothing gets darker with the years, and most things are not old", () => {
  for (const c of [0xc8102e, 0xf6c400, 0xe8650a, 0xd93b7e, 0x16794c]) for (let t = 0, was = c; t < 1; t += 0.1) { const now = faded(c, t); parts(now).forEach((v, i) => assert.ok(v >= parts(was)[i])); was = now; }
  const all = Array.from({ length: 2000 }, (_, i) => dose("board", 1, new Dice(i, 7))).sort((a, b) => a - b); assert.ok(all[0] >= 0 && all[1000] < 0.25 && all[1999] < 0.7);
  assert.ok(dose("board", -1, new Dice(3, 7)) < 0.5 * dose("board", 1, new Dice(3, 7)), "the north side has only the sky");
});
