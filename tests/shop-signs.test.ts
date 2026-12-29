import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sign } from "../bake/city/data.ts";
import { tradeOf } from "../bake/city/interior.ts";
import { groundFascia, seatFascia, tenantSign } from "../bake/city/shop-signs.ts";

const wall = { x: -2, z: 8, tx: 1, tz: 0, nx: 0, nz: 1 };
const board: Sign = { x: 0, z: 8.12, y: 10.72, w: 3.1, h: Math.fround(0.82),
  nx: 0, nz: 1, color: 4, style: 0, text: "電器" };
const ground = (x: number) => 10 + 0.08 * x;

test("a split-cell fascia clears the uphill pane without changing the survey", () => {
  const mounted = seatFascia(board, ground);
  assert.equal(board.y, 10.72);
  assert.ok(mounted.y - board.h / 2 > ground(1.55) + 3.13);
  assert.equal(seatFascia(mounted, ground), mounted);
  assert.equal(tenantSign([mounted], wall, 0, 4, 10.2, 3.8), mounted);
  const high = { ...board, y: 14.8 };
  assert.equal(seatFascia(high, ground), high);
});

test("leave upper floors, blades, station plates and images alone", () => {
  for (const sign of [{ ...board, h: 0.7 }, { ...board, style: 1 }, { ...board, h: 0.28 },
    { ...board, style: 2 }, { ...board, text: "" }]) {
    assert.equal(groundFascia(sign), false);
    assert.equal(seatFascia(sign, ground), sign);
    assert.equal(tenantSign([{ ...sign, y: 13.5 }], wall, 0, 4, 10, 3.9), undefined);
  }
});

test("choose the main overlap on this side of the wall in either tile order", () => {
  const right = seatFascia(board,ground);
  const others = [{ ...right, x: 3.41 }, { ...right, nx: 1, nz: 0 }, { ...right, nz: -1 },
    { ...right, z: 8.88 }, { ...right, y: 19.1 }];
  assert.equal(tenantSign(others,wall,0,4,10,3.8), undefined);
  for (const items of [[right,...others], [...others,right]]) {
    assert.equal(tenantSign(items,wall,0,4,10,3.8),right);
  }
  const second = { ...right, x: 1.95, text: "文具" };
  for (const items of [[right,second],[second,right]]) {
    assert.equal(tenantSign(items,wall,0,4,10,3.8),right);
    assert.equal(tenantSign(items,wall,4,8,10,3.8),second);
  }
});

test("specific retail words override generic substrings without assigning unknown names", () => {
  assert.equal(tradeOf("ABCマート"),"clothes");
  assert.equal(tradeOf("ファミリーマート"),"goods");
  assert.equal(tradeOf("ビックカメラ"),"goods");
  assert.equal(tradeOf("オーエスドラッグ"),"goods");
  assert.equal(tradeOf("書籍館"),"books");
  assert.equal(tradeOf("三菱ＵＦＪ銀行"),"office");
  assert.equal(tradeOf("スターバックス"),"food");
  assert.equal(tradeOf("ZAＲＡ"),"clothes");
  assert.equal(tradeOf("藤井"),undefined);
});
