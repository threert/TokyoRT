import { test } from "node:test";
import assert from "node:assert/strict";
import { encounterBand,outerwear, sameDye, similarCloth } from "../src/wardrobe.ts";

test("nearby copies of the same cut separate even for different dark dye values", () => {
  assert.ok(similarCloth(0x222328, 0x252328));
  assert.ok(!similarCloth(0x222328, 0xb8a18c));
  assert.ok(!similarCloth(-1, 0x222328));
  for (const name of ["suit_m","suit_f","jacket_f","denim_m","shirt_f","track_m","coat_m","boots_f"]) {
    for (const draw of [0, .04, .13, .54, .83, .999999]) {
      const tint = outerwear(name, 1, draw, .35, []);
      const local = [{ who: 1, tint }];
      const replacement = outerwear(name, 1, draw, .35, local);
      assert.ok(Number.isInteger(replacement) && replacement >= 0 && replacement <= 0xffffff);
      assert.ok(!similarCloth(tint, replacement), name);
      assert.equal(outerwear(name, 1, draw, .35, local), replacement);
      assert.equal(outerwear(name, 1, draw, .35, []), tint);
    }
  }
});

test("original colours survive where allowed, with a fallback for adjacent twins and suits", () => {
  assert.equal(outerwear("", 4, -1, 0, []), -1);
  assert.equal(outerwear("denim_m", 2, -1, .3, [{who: 4, tint: -1}]), -1);
  assert.notEqual(outerwear("denim_m", 2, -1, .3, [{who: 2, tint: -1}]), -1);
  assert.notEqual(outerwear("suit_f", 2, -1, .3, []), -1);
});

test("approaching pairs are considered before distant coats moving apart",()=>{
  for(const d of [40,84,124]){
    assert.equal(encounterBand(d,0,1,0,Math.PI),2);
    assert.equal(encounterBand(-d,0,1,0,Math.PI),0);
    assert.equal(encounterBand(d,0,1,0,0),0);
    assert.equal(encounterBand(0,d,0,1,-Math.PI/2),2);
  }
  assert.equal(encounterBand(-3,-2,-1,0,0),4);
  assert.equal(encounterBand(12,3,1,0,1),3);
});

test("two distant coats can meet in the same light",()=>{
  assert.ok(sameDye(0x343c2b,0x59604b));
  assert.ok(!sameDye(0x343c2b,0x5a475a));
  const draw=.4, c=outerwear("suit_f",2,draw,.2,[]);
  for(const band of [0,1,2,4]){
    const next=outerwear("suit_f",2,draw,.2,[{who:2,tint:c,band}]);
    assert.notEqual(next,c);
    if(band>0)assert.ok(!sameDye(next,c));
  }
});

test("a full platform still leads to a finite deterministic choice", () => {
  const queue = Array.from({ length: 72 }, (_, i) => ({
    who: i % 2, tint: outerwear("shirt_f", 0, (i % 24) / 24, 0, [])
  }));
  const tint = outerwear("shirt_f", 0, .8, .1, queue);
  assert.ok(queue.some(p => p.tint === tint));
  assert.equal(tint, outerwear("shirt_f", 0, .8, .1, queue.reverse()));
});
