import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVirtualMesh, ready } from "@threert/three/virtual/build";
import { createDecoded, cutMesh, decodeStep } from "@threert/three/virtual";
import { sprigUVs } from "../tools/web-foliage.ts";
import { sprigAtlas } from "../src/preview/sprig.ts";
import { leafCutout, LEAF_TILE } from "../src/foliage.ts";

test("the Web tree mask preserves the original tile and leaves daylight in all four sprays", () => {
  const a = sprigAtlas(), n = LEAF_TILE;
  assert.equal(a.length, n * n * 4);
  assert.deepEqual(a, sprigAtlas());
  assert.deepEqual(a.filter((_, i) => !(i % 4)), leafCutout());
  const count = [0, 0, 0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (a[(y * n + x) * 4 + 1]) count[2 * +(y >= n / 2) + +(x >= n / 2)]++;
  }
  for (const c of count) assert.ok(c > n * n * 0.08 && c < n * n * 0.15);
  const tones = a.filter((_, i) => i % 4 === 2);
  assert.ok(tones.some(v => v > 145) && tones.some(v => v < 105));
});

test("only a compatible folded tree receives Web UVs and its geometry is unchanged", async () => {
  await ready;
  const position = new Float32Array([0,0,0, -0.4,0.24,0.1, -0.43,0.62,0.1, 0.4,0.24,0.1, 0.43,0.62,0.1, 0,1,-0.06]);
  const normal = new Float32Array(18).map((_, i) => +(i % 3 === 2));
  const index = new Uint32Array([0, 5, 2, 0, 2, 1, 0, 4, 5, 0, 3, 4]);
  const mesh = { position, normal, index };
  const options = { name: "leaf.zelkova", aggregate: 0.5 };
  const { record, bytes } = buildVirtualMesh(mesh, options), original = bytes.slice();
  const labelled = sprigUVs(record, bytes, 0.31);
  assert.ok(labelled);
  assert.equal(labelled.length, bytes.length);
  assert.deepEqual(bytes, original);
  const decode = (raw: Uint8Array) => {
    const d = createDecoded(record, 1);
    decodeStep(record, 0, raw, d);
    return cutMesh(d, 0.31);
  };
  const a = decode(bytes), b = decode(labelled);
  assert.deepEqual([a.position, a.normal, a.index, a.surf, a.paint], [b.position, b.normal, b.index, b.surf, b.paint]);
  assert.ok(b.uv.every(v => v > 0 && v < 1));
  assert.equal(sprigUVs(record, labelled, 0.31), undefined);
  const other = buildVirtualMesh({ ...mesh, index: index.slice(0, 3) }, options);
  assert.equal(sprigUVs(other.record, other.bytes, 0.31), undefined);
});
