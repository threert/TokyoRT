// The tile format's round trip, and the compiled tiles where there are any (data/city/tiles, or CITY_ROOT).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { encodeTile, decodeTile, AREA, BFLAG, PROP, BARRIER } from "../bake/city/tileformat.js";

test("encode -> decode round trip", () => {
  const building = { flags: BFLAG.LOD2, usage: 401, storeys: 5, height: 16.5, base: 22.25, x: 5, z: -5, polygons: [[[[0, 0], [10, 0], [10, -10], [0, -10]], [[2, -2], [2, -4], [4, -4]]]],
    // A LOD2 shell.
    hint: (0x80000000 | (3 << 24) | 0xc0a080) >>> 0, surfaces: [
      { roof: true, rings: [[[0, 16.5, 0], [10, 16.5, 0], [10, 16.5, -10]]], uv: [[0, 0, 1, 0, 0.5, 1]] },
      { roof: false, rings: [[[0, 0, 0], [10, 0, 0], [10, 16.5, 0], [0, 16.5, 0]]] }] };
  const tile = { tx: -3, tz: 7, buildings: [building], areas: [{ kind: AREA.ROAD, polygons: [[[[0, 0], [5, 0], [5, 5]]]] }],
    props: [{ kind: PROP.POLE, variant: 1, rot: Math.PI / 2, x: 3.5, z: -4.25, scale: 1.25 }], wires: [[0, 0, 30, -2.5]],
    // A parapet and a barrier on the ground, and a sign in Japanese.
    walls: [[0, 0, 5, 0, 2], [1, 1, 4, 1, -BARRIER.HEDGE]], signs: [{ style: 2, color: 5, x: 1, y: 6.5, z: -0.25, nx: 0, nz: 1, w: 1.5, h: 0.5, text: "スナック 夜明け" }] };
  const out = decodeTile(encodeTile(tile as any).slice().buffer) as any, b = out.buildings[0], p = out.props[0];
  assert.deepEqual([out.tx, out.tz], [-3, 7]);
  assert.deepEqual([b.flags, b.usage, b.storeys, b.height, b.base], [BFLAG.LOD2, 401, 5, 16.5, 22.25]);
  assert.deepEqual(b.polygons.map((rings: any) => rings.map((r: any) => [...r])), building.polygons.map(rings => rings.map(r => r.flat())));
  assert.equal(out.areas[0].kind, AREA.ROAD);
  assert.deepEqual([p.kind, p.variant, p.x, p.z, p.scale], [PROP.POLE, 1, 3.5, -4.25, 1.25]);
  assert.ok(Math.abs(p.rot - Math.PI / 2) < 1e-3);
  assert.deepEqual([...out.wires], [0, 0, 30, -2.5]);
  assert.equal(b.hint, building.hint);
  assert.deepEqual(b.surfaces.map((x: any) => [x.roof, x.rings.map((r: any) => [...r])]), building.surfaces.map(x => [x.roof, x.rings.map(r => r.flat())]));
  assert.ok(b.surfaces[0].uv[0].every((v: number, i: number) => Math.abs(v - building.surfaces[0].uv![0][i]) < 1e-4));
  assert.equal(b.surfaces[1].uv, null);
  assert.deepEqual([...out.walls], tile.walls.flat());
  assert.deepEqual(out.signs, tile.signs);
});

const root = join(process.env.CITY_ROOT ?? "data/city", "tiles"), areas = existsSync(root) ? readdirSync(root).filter(d => existsSync(join(root, d, "manifest.json"))) : [];
if (!areas.length) test("compiled tiles", { skip: `none in ${root}: see "Survey data" in README.md` }, () => {});
for (const id of areas) test(`compiled ${id} tiles are well formed`, () => {
  const dir = join(root, id), m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const turn = (r: ArrayLike<number>) => { let s = 0; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n; s += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; } return s / 2; };
  for (const tl of m.tiles) {
    const t = decodeTile(new Uint8Array(readFileSync(join(dir, tl.file))).buffer) as any;
    assert.equal(t.buildings.length, tl.buildings); assert.equal(t.props.length, tl.props);
    for (const p of t.props) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && p.scale > 0);
    for (const b of t.buildings) {
      assert.ok(b.height > 0.5 && b.height < 400 && b.base > -10 && b.base < 100, `${tl.file}: height ${b.height}, base ${b.base}`);
      for (const rings of b.polygons) rings.forEach((r: Float32Array, i: number) => { assert.ok(r.length >= 6 && r.every(Number.isFinite)); assert.ok(i === 0 ? turn(r) > 0 : turn(r) < 0, `${tl.file}: outer rings turn one way, holes the other`); });
    }
  }
  // Only the bytes of the file: the ArrayBuffer of a Buffer may be larger.
  const bytes = readFileSync(join(dir, m.terrain.file)), terrain = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(terrain.length, m.terrain.w * m.terrain.h); assert.ok(terrain.every(Number.isFinite));
  const roads = JSON.parse(readFileSync(join(dir, m.roads), "utf8")); for (const e of roads.edges) assert.ok(e.a < roads.nodes.length && e.b < roads.nodes.length && e.pts.length >= 6);
});
