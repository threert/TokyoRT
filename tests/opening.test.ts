import assert from "node:assert/strict";
import { test } from "node:test";
import { opening, validOpening } from "../src/packed.ts";

const files = { kit: { bytes: 800 }, movers: { bytes: 1800 } };
const list: Parameters<typeof opening>[0] = {
  stored: 17,
  parts: [["kit", 54, 1], ["kit", 59, 2], ["movers", 700, 1], ["movers", 720, 3], ["movers", 800, 4]],
  cuts: [[2, 3, 18], [3, 7, 28], [4, 10, 0], [5, 15, 0xffffffff]],
};

test("an opening index must fit its city, with increasing part and byte boundaries", () => {
  assert.ok(validOpening(list, files));
  assert.ok(validOpening({ ...list, cuts: undefined }, files));
  assert.ok(!validOpening({ ...list, parts: [["kit", 799, 2]] }, files));
  assert.ok(!validOpening({ ...list, parts: [["constructor", 0, 1]] }, files));
  assert.ok(!validOpening({ ...list, cuts: [[1, 2, 0], [2, 2, 0]] }, files));
  assert.ok(!validOpening({ ...list, cuts: [[1, 2, 0], [1, 3, 0]] }, files));
  assert.ok(!validOpening({ ...list, cuts: [[1, 18, 0]] }, files));
  assert.ok(!validOpening({ ...list, cuts: [[6, 2, 0]] }, files));
});

function setup() {
  const progress = { start: 0, intro: 0 }, received = new Map<number, number[] | null>();
  const came = list.parts.map((_, i) => (data?: ArrayBuffer) => {
    assert.ok(!received.has(i), "resolved twice");
    received.set(i, data ? Array.from(new Uint8Array(data)) : null);
  });
  return { progress, received, came };
}

test("count only the cuts fetched, split their parts, and drop the counter after completion", async () => {
  const { progress, received, came } = setup();
  let active = 0, peak = 0;
  const done = opening(list, "url", async (_, from, to, packed) => {
    active++;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active--;
    return Uint8Array.from({ length: packed!.bytes }, (_, i) => i + from).buffer;
  }, came, () => false, progress);
  assert.equal(progress.start, 15);
  await done;
  assert.equal(peak, 3);
  assert.deepEqual(progress, { start: 0, intro: 15 });
  assert.deepEqual(came.map((_, i) => received.get(i)), [[0], [1, 2], [3], [7, 8, 9], [10, 11, 12, 13]]);
});

test("truncated and failed cuts release their readers for an ordinary range request", async () => {
  const { progress, received, came } = setup();
  await opening(list, "url", async (_, from, to, packed) => {
    if (from === 3) throw new Error("offline");
    return new ArrayBuffer(from === 7 ? 1 : packed!.bytes);
  }, came, () => false, progress);
  assert.deepEqual(came.map((_, i) => received.get(i)), [[0], [0, 0], null, null, [0, 0, 0, 0]]);
  assert.deepEqual(progress, { start: 0, intro: 8 });
});

test("leaving or receiving an older index without cuts never blocks a reader", async () => {
  for (const skip of [true, false]) {
    const { progress, received, came } = setup();
    let calls = 0;
    await opening(skip ? list : { ...list, cuts: undefined }, "url", async () => {
      calls++; throw new Error("unexpected");
    }, came, () => skip, progress);
    assert.equal(calls, 0);
    assert.equal(received.size, list.parts.length);
    assert.deepEqual(progress, { start: 0, intro: 0 });
  }
});
