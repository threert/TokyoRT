// What a wall of a block carries in its vertices comes out of them again, also after the mesh format has made 16 bits of the numbers.
import assert from "node:assert/strict"; import test from "node:test"; import { ORDERS, USES, WINDOWS, decode, encode, type Wall } from "../bake/wall-code.ts";

const stored = (v: number) => Math.fround(Math.round(Math.min(1, Math.max(-1, v / 4)) * 32767) / 32767 * 4);
test("a wall's numbers, there and back", () => {
  let n = 0; for (const order of ORDERS) for (const use of USES) for (const windows of WINDOWS) for (const flag of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const r = (k: number) => { const s = Math.sin(++n * 12.9898 + k) * 43758.5453; return s - Math.floor(s); }, w: Wall = { alongZ: !!(flag & 1), shop: !!(flag & 2), balcony: !!(flag & 4), order, use, windows, bay: 0.9 + r(1) * 6, from: r(2) * 400 - 200, storey: 2.6 + r(3) * 3, first: r(4) * 60 - 3, storeys: Math.floor(r(5) * 60), stuff: Math.floor(r(6) * 16) };
    const { uv, paint } = encode(w), o = decode(uv.map(stored), paint); assert.ok(paint.every(p => Number.isInteger(p) && p >= 0 && p <= 255));
    for (const k of ["alongZ", "shop", "balcony", "order", "use", "windows", "storeys", "stuff"] as const) assert.equal(o[k], w[k], k);
    assert.ok(Math.abs(o.bay - w.bay) <= 0.00101); assert.ok(Math.abs(o.storey - w.storey) <= 0.00076); assert.ok(Math.abs(o.first - w.first) <= 0.0101);
    // Bays begin where they did, to a hundredth of one.
    const off = (w.from - o.from) / o.bay; assert.ok(Math.abs(off - Math.round(off)) < 0.01, `${off}`);
  }
});
