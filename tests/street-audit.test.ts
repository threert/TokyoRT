// The street audit on a synthetic street whose numbers are known: a 6 m minor road with a solid line along one side and
// a dashed centre line, a zebra crossing and a stop line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AREA, PROP, DECAL } from "../bake/city/tileformat.js";
import { audit, type Tile } from "../tools/street-audit.ts";

const ring = (pts: number[][]) => Float32Array.from(pts.flat());
/** A quad along +x: from x0 to x1, centred on z, w wide. */
const along = (x0: number, x1: number, z: number, w: number, kind = AREA.MARK_WHITE) => ({ kind, polygons: [[ring([[x0, z - w / 2], [x1, z - w / 2], [x1, z + w / 2], [x0, z + w / 2]])]] });

const areas = [{ kind: AREA.CARRIAGEWAY, polygons: [[ring([[0, -3], [100, -3], [100, 3], [0, 3]])]] }];
for (let x = 0; x < 100; x += 2.5) areas.push(along(x, x + 2.5, 2.5, 0.15)); // a solid line 0.5 m in from one side
for (let x = 0; x < 100; x += 10) areas.push(along(x, x + 2.5, 0, 0.15), along(x + 2.5, x + 5, 0, 0.15)); // 5 m dashes, 5 m gaps
for (let k = 0; k < 5; k++) areas.push(along(200, 204, k * 0.9, 0.45)); // zebra bars 0.45 m, pitch 0.9 m, 4 m long
areas.push(along(300, 303, 0, 0.4)); // a stop line
const tiles: Tile[] = [{ areas, props: [{ kind: PROP.DECAL, variant: DECAL.STOP, x: 303, z: 3 }] }];

test("the audit measures a street of known numbers", () => {
  const report = audit({ tiles, edges: [{ highway: "residential", pts: [0, 0, 0, 100, 0, 0] }] });
  const get = (id: string) => { const r = report.rows.find((x) => x.id === id); assert.ok(r, `row ${id}`); return r; };
  const near = (v: number | null, want: number, tol: number, what: string) => assert.ok(v != null && Math.abs(v - want) <= tol, `${what}: ${v}, expected ${want}`);
  near(get("lane-width").value, 0.15, 1e-3, "line width");
  near(get("dash").value, 5, 1e-3, "dash length");
  assert.match(get("dash").measured, /5\.0 m \/ 5\.0 m/);
  near(get("zebra-bars").value, 0.45, 1e-3, "zebra bar width");
  assert.equal(get("zebra-bars").verdict, "ok");
  near(get("zebra-width").value, 4, 1e-3, "crossing width");
  near(get("stop-line").value, 0.4, 1e-3, "stop line width");
  near(get("stop-line").values.atStop, 0.4, 1e-3, "stop line width at 止まれ");
  near(get("rosoku").value, 1, 1e-9, "minor roads with a side line");
  assert.deepEqual(report.edgeLines.map((e) => [e.cls, e.width, e.anySide, e.bothSides]), [["minor", "5.5-7 m", 1, 0]]);
});
