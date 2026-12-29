import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder, look, type V3 } from "../bake/city/build.ts";
import { DINING, EMISSIVE, INDOOR, SIGN, layer } from "../bake/layers.ts";
import { diningFinish, requestDining, finishDining, diningShadows } from "../bake/city/dining-light.ts";
import { ready } from "../bake/city/far.ts";
import { diningTint, seatLight, stoolTint, stoolLow, stoolPitch } from "../src/fixtures.ts";
import { localRays } from "../bake/city/close-shade.ts";

test("bar seats retain the relative light position across rotations and mirror layouts",()=>{
  const levels=new Set<number>();
  for(let height=0;height<3;height++)for(const u of [-.6,.6])for(const v of [-.4,.4]){
    const t=stoolTint(0x935918,stoolLow+height*stoolPitch,u,v);
    const code=(t>>>24)-128,level=Math.floor(code/4);
    assert.equal(code%4,seatLight.stool);
    assert.equal(t&0xffffff,0x935918);
    assert.equal(Math.floor(level/4),height);
    assert.equal(level%2===1,u>0);
    assert.equal(Math.floor(level/2)%2===1,v>0);
    levels.add(level);
  }
  assert.equal(levels.size,12);
  assert.equal((stoolTint(0xffffff,1.9,.1,.1)>>>24)-128,12*4+seatLight.stool);
});

test("a targeted stool keeps both its narrow post and seat in the ray mesh",async()=>{
  await ready;
  const b=new Builder(0,0);
  b.put("in.stool",0,0,0);
  const tint=diningTint(0xffffff,seatLight.stool,1.96);
  b.put("in.stool",1,0,0,0,{tint});
  b.put("in.stool",2,0,0,0,{tint});
  b.put("in.pendant",1,3,0,0,{tint:diningTint(0xffffff,seatLight.pendant,1.96)});
  const [a,c,d]=b.placed,shapes=diningShadows(b.placed);
  assert.equal(shapes.size,2);
  assert.ok(!shapes.has(a));
  assert.equal(shapes.get(c),shapes.get(d));
  const occluder=new Builder(0,0);
  occluder.add(shapes.get(c)!);
  const hit=localRays(occluder,0)!;
  assert.ok(hit(0,.29,.5,0,0,-1,1)<.49);
  assert.ok(hit(.149,.69,.5,0,0,-1,1)<.47);
  assert.equal(hit(.1,.29,.5,0,0,-1,1),1);
  assert.ok(hit(.179,.008,.5,0,0,-1,1)<.47);
});

test("the bright side of a metal foot cannot shine onto the floor beneath it",()=>{
  for(const t of [0,.8,2.364]){
    const b=new Builder(-64,3264),c=Math.cos(t),s=Math.sin(t);
    const at=(x:number,z:number,y:number):V3=>[b.ox+17+x*c-z*s,15+y,b.oz+28-x*s-z*c];
    const wood=look(0x866048,layer.wood);
    const {floor}=diningFinish({floor:wood,side:wood,back:wood,top:wood});
    for(const r of [.10,.175,.21,.32])for(let k=0;k<12;k++){
      const a=k*Math.PI/6;
      b.vertex(...at(2.5+Math.sin(a)*r,2.5+Math.cos(a)*r,0),0,1,0,floor);
    }
    b.put("in.stool",...at(2.5,2.5,0),t);
    b.put("in.pendant",...at(3.07,2.90,2.87),t);
    requestDining(b,b.placed.slice(),0,at,0,5,0,5,2.87,1);
    finishDining(b);
    for(let i=0;i<24;i++){
      assert.equal(b.uv[i*2],0);
      assert.ok(b.paint[i*4+2]<8);
    }
    // On the 32 cm ring, the pendant is offset toward sample 2.
    // On the opposite side the seat still obstructs the lamp.
    const outer=(step:number)=>b.uv[2*(36+step)];
    assert.ok(outer(2)>.55);
    assert.equal(outer(8),0);
    assert.ok(outer(9)>0&&outer(9)<outer(10));
  }
});

function room(angle:number,skip=false) {
  const b=new Builder(-1216,3712);
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(x:number,d:number,y:number):V3=>[b.ox+9+x*c-d*s,11+y,b.oz+6-x*s-d*c];
  const f=look(0x866048,layer.wood);
  const {floor}=diningFinish({floor:f,side:f,back:f,top:f});
  const chair=b.vertex(...at(1.5,1.5,0),0,1,0,floor);
  const under=b.vertex(...at(1.5,1.71,0),0,1,0,floor);
  const pool=b.vertex(...at(2.34,1.5,0),0,1,0,floor);
  const ceiling=b.vertex(...at(1.2,1.2,3),0,-1,0,floor);
  b.put("in.table",...at(1.5,1.5,0),angle);
  b.put("in.pendant",...at(1.5,1.5,3),angle);
  requestDining(b,b.placed.slice(),0,at,0,3,.14,3.19,3,1);
  if(skip)b.placed.shift();
  // An adjacent tenancy, even at the same vertex, is a new lighting job.
  const other=b.vertex(...at(1.5,1.5,0),0,1,0,floor);
  finishDining(b);finishDining(b);
  const read=(i:number)=>[b.uv[2*i],b.uv[2*i+1],b.paint[i*4+1]];
  assert.equal(b.surf[3],DINING);
  assert.equal(b.paint[3],128+layer.wood);
  assert.equal(b.paint[0],Math.round(angle*256/Math.PI)&255);
  assert.equal(b.paint[4*ceiling+3],layer.wood);
  assert.equal(b.lit?.idx.length,6);
  assert.equal(b.lit?.surf[3],EMISSIVE);
  assert.deepEqual(read(other),[0,0,0]);
  return {chair:read(chair),under:read(under),pool:read(pool),ceiling:read(ceiling)};
}
test("a chair and table prevent direct light at the floor, at any street angle",()=>{
  for(const angle of [0,.885,3.419]){
    const kept=room(angle);
    assert.equal(kept.chair[0],0);
    assert.equal(kept.under[0],0);
    assert.equal(kept.ceiling[0],0);
    assert.ok(kept.pool[0]>.3);
    assert.ok(kept.pool[1]>.7);
    assert.ok(kept.chair[1]<.15);
  }
});
test("no phantom foot or tabletop in a cleared passage",()=>{
  const cleared=room(1.27,true);
  assert.ok(cleared.chair[0]>.5);
  assert.ok(cleared.chair[1]>.95);
  assert.ok(cleared.under[0]>.5);
  assert.ok(cleared.chair[0]>cleared.pool[0]);
});

test("a textile display interrupts the spotlights while preserving label UVs",()=>{
  for(const angle of [0,.49,2.04]){
    const b=new Builder(1216,-2304),c=Math.cos(angle),s=Math.sin(angle);
    const at=(u:number,d:number,v:number):V3=>[1219+u*c-d*s,9+v,-2304+2-u*s-d*c];
    const f=look(0xb1a296,INDOOR),panel=diningFinish({floor:f,side:f,back:f,top:f},true);
    const spot=b.vertex(...at(1.5,1.5,0),0,1,0,panel.floor);
    const side=b.vertex(...at(.48,1.53,0),0,1,0,panel.floor);
    b.put("in.spots",...at(1.5,1.5,2.72),angle);
    const vertex=b.pos.length/3,index=b.idx.length;
    const cloth=look(0x414977,INDOOR,.8);
    b.quad(at(.95,1.10,.85),at(2.05,1.10,.85),at(2.05,1.9,.85),at(.95,1.9,.85),cloth);
    const label=b.pos.length/3;
    b.quad(at(.94,1.1,.80),at(1,1.1,.80),at(1,1.1,.85),at(.94,1.1,.85),
      look(0xffffff,SIGN),37,[.21,.2,.37,.4]);
    const uv=b.uv.slice(2*label),paint=b.paint.slice(4*label),idx=b.idx.slice();
    requestDining(b,b.placed.slice(),0,at,0,3,.17,3.06,2.72,1,{vertex,index,limit:b.idx.length});
    finishDining(b);
    assert.equal(b.lit?.idx.length,18);
    assert.deepEqual(b.idx,idx);
    assert.deepEqual(b.uv.slice(2*label),uv);
    assert.deepEqual(b.paint.slice(4*label),paint);
    assert.equal(b.surf[4*vertex+3],DINING);
    assert.equal(b.paint[4*vertex+3],64+INDOOR);
    assert.equal(b.uv[2*spot],0);
    assert.ok(b.uv[2*side]>.12);
    assert.ok(b.uv[2*vertex]>.23);
  }
});
