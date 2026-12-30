import {test} from "node:test";
import assert from "node:assert/strict";
import { Builder } from "../bake/city/build.ts";
import { cargo,level,orderClear } from "../bake/city/receiving.ts";
import { handcart,truck,tyres,coldStack } from "../bake/city/handcart.ts";
import { WALK,ROAD } from "../bake/city/data.ts";
import { bodyClearance,handcarts } from "../bake/streets/standing.ts";
import { cartSpace,postCost } from "../src/posts.ts";
import type { Delivery } from "../src/street-format.ts";

test("stock matches the business at the shop, including negative cases",()=>{
  assert.equal(cargo("goods","さくら薬局"),"parcels");
  assert.equal(cargo("food","駅前居酒屋"),"drinks");
  assert.equal(cargo("food","寿司屋"),"chilled");
  assert.equal(cargo("food","店","sushi"),"chilled");
  assert.equal(cargo("books","書店","vacant"),undefined);
  assert.equal(cargo("food","バー","basement"),undefined);
  assert.equal(cargo("office","ビル"),undefined);
});
test("all insulated bins are level, supported and clear of the handle and adjacent column",()=>{
  for(let i=0;i<720;i++){
    const bins=coldStack(i);
    for(const a of bins){
      assert.ok(a.x-a.w/2>-.385 && a.x+a.w/2<.445 && Math.abs(a.z)+a.d/2<.25);
      assert.ok(a.y===.186 || bins.some(q=>q.y+q.h===a.y&&Math.abs(q.x-a.x)<.015&&Math.abs(q.z-a.z)<.021));
      assert.ok(bins.every(q=>q===a||q.y>=a.y+a.h||q.y+q.h<=a.y||Math.abs(q.x-a.x)>(a.w+q.w)/2+.01));
    }
  }
});
test("four finite wheel supports, including no holes, on the same pavement",()=>{
  assert.equal(level([1,1.01,.998,1]),1.002);
  assert.equal(level(Array(4)),undefined);
  assert.equal(level([1,1,1,NaN]),undefined);
  assert.equal(level([1,1,1,1.15]),undefined);
  assert.equal(level([1,1,1]),undefined);
});
test("reject carts across road edges, poles, railings and doors",()=>{
  const b=new Builder(-64,-128),o={x:13,z:11,y:2,kind:"drinks" as const,turn:0,seed:2,space:.443};
  const city={kindAt:()=>WALK,buildingAt:()=>0,ground:()=>2,onRoad:()=>false},box=()=>[-.11,-.12,.11,.12];
  const fits=()=>orderClear(b,city,o,b.placed,box);
  assert.ok(fits());
  assert.ok(!orderClear(b,{...city,kindAt:(_,z)=>z>-115.3?ROAD:WALK},o,[],box));
  b.put("road.post",-51.44,2,-116.1);
  assert.ok(!fits());
  b.placed.length=0;
  b.put("door.auto",-50.66,2,-117.65);
  assert.ok(!fits());
  b.placed.length=0;b.fences.push([-55,-117,-49,-117]);
  assert.ok(!fits());
});
test("a rotated deck excludes shoulders at corners and across metres, including the unloaded handle end",()=>{
  assert.equal(cartSpace([]),undefined);
  for(const kind of ["parcels","drinks","chilled"] as const){
    const {w,d,piece}=truck[kind],turn=.71,c=Math.cos(turn),s=Math.sin(turn);
    const x=-123.98,z=3.93,y=5.4;
    const row:Delivery=[x,z,y,turn,w,d],space=cartSpace([row])!;
    const item=handcarts(-128,0,[[x+128,z,y,turn,w,d]])[0];
    for(const u of [-w/2,0,w/2])for(const v of [-d/2,0,d/2]){
      const X=x+c*u+s*v,Z=z-s*u+c*v;
      assert.ok(space.occupied(X,Z)&&bodyClearance(item,X,y,Z)<0);
      assert.ok(space.occupied(X+s*.22,Z+c*.22));
    }
    assert.ok(!space.occupied(x+s*.83,z+c*.83));
    const X=x+s*.86,Z=z+c*.86,near=space.around(X,Z)!;
    assert.equal(postCost(near,X,Z,-s,-c),Infinity);
    assert.equal(postCost(near,X,Z,s,c),0);
    const b=new Builder(-128,0);
    handcart(b,{o:[x,y,z],tx:c,tz:-s,nx:s,nz:c},kind,42,tyres(kind).map(()=>y));
    assert.equal(b.placed.length,piece ? 1 : 0);
    if(piece)assert.equal(b.placed[0].piece,piece);
    assert.ok(b.idx.length>100 && b.pos.every(Number.isFinite));
    assert.ok(Math.abs(Math.min(...b.pos.filter((_,i)=>i%3===1))-y)<.0001);
  }
});
