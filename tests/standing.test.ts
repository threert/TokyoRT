import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyClearance,streetObstacle } from "../bake/streets/standing.ts";

const booth={x:6,y:14,z:9,sx:1,sy:1,sz:1,turn:Math.PI,bounds:{center:[0,1.15,0],size:[1,2.3,1]}};
test("a pavement label is insufficient inside a booth or next to its door",()=>{
  for(const piece of ["prop.phone","prop.aboard4","prop.vending","road.cabinet","road.bollard"])
    assert.ok(streetObstacle(piece));
  for(const piece of ["road.grate","road.lid","road.dots"])assert.ok(!streetObstacle(piece));
  assert.ok(bodyClearance(booth,5.88,14,9.34)<0);
  assert.ok(bodyClearance(booth,6.68,14,9)<0);
  assert.ok(bodyClearance(booth,6.71,14,9.71)>0);
  assert.ok(bodyClearance(booth,6,16.4,9)>0);
  assert.ok(bodyClearance(booth,6,12,9)>0);
});
test("a rotated asymmetric stand uses its real extension and height",()=>{
  const stand={...booth,turn:Math.PI/2,sx:2,sz:.5,bounds:{size:[1,1.1,.6],center:[.5,.55,0]}};
  assert.ok(bodyClearance(stand,6,14,7.05)<0);
  assert.ok(bodyClearance(stand,6,14,9.4)>0);
  assert.ok(bodyClearance(stand,6.40,14,8.5)>0);
  assert.ok(bodyClearance({...stand,sx:-2},6,14,10.8)<0);
});
