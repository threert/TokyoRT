import test from "node:test";
import assert from "node:assert/strict";
import { upperFloors, arcade } from "../bake/city/arcade.ts";
import { Builder } from "../bake/city/build.ts";
import { Dice, type City } from "../bake/city/data.ts";
import { marks } from "../bake/city/foot.ts";
import type { Facet } from "../bake/city/mass.ts";
import { DIRECTORY, perPage, panelUV, panelRect } from "../bake/arcade-cards.ts";
import { Promenades } from "../src/promenade.ts";

test("commercial frontages face the path, not an alley behind the building or a dead end",()=>{
  const p=new Promenades([[-18,0,-8,0,4,0,16,0]]);
  assert.ok(p.frontage(-8,-5,0,1));
  assert.ok(p.frontage(6,6,0,-1));
  assert.ok(!p.frontage(6,6,0,1));
  assert.ok(!p.frontage(20,0,-1,0));
  assert.ok(!p.frontage(3,-12,0,1));
  assert.ok(!new Promenades([[0,0,0,11]]).frontage(4,4,-1,0));
});

test("one business per floor, no stand-in for ground-floor occupants",()=>{
  for (let n=1;n<=26;n++) for (let seed=0;seed<54;seed++) {
    const result=upperFloors(new Dice(n,seed),n,seed%2===0);
    assert.deepEqual(result,upperFloors(new Dice(n,seed),n,seed%2===0));
    assert.equal(result.length,new Set(result.map(r=>r.id)).size);
    assert.ok(result.every(x=>x.floor>=2 && x.floor<=n && x.id>=0 && x.id<32));
  }
});

test("printed sheets separate cabinet, floor number and lobby labels without bleeding",()=>{
  const bounds:number[][]=[];
  for (let i=0;i<perPage;i++) for (const type of ["case","floor","name"] as const) {
    const [x,y,w,h]=panelRect(type,i), [a,b,c,d]=panelUV(type,i);
    assert.ok(0<a && a<c && c<1 && 0<b && b<d && d<1);
    assert.ok(bounds.every(([l,t,r,s])=>x+w<=l || x>=r || y+h<=t || y>=s));
    bounds.push([x,y,x+w,y+h]);
  }
});

test("a missing sheet, a low roof and surveyed signs take precedence over extra signage",()=>{
  const f={x:-3,z:-5,tx:1,tz:0,nx:0,nz:1,w:6,y0:0,y1:20,street:1,covered:[]} as unknown as Facet;
  const city={around:()=>[],promenades:new Promenades([[-18,0,18,0]])} as unknown as City;
  const place={id:2,kind:"zakkyo",levels:[0,4,7,10,13,16,20],first:0,left:0,right:0,stand:.16,
    signs:[],used:[],spots:marks(),ground:()=>0,clear:()=>true,free:()=>3,fits:()=>true};
  const b=new Builder(0,0);
  assert.equal(arcade(b,city,f,place),undefined);
  b.programs={[DIRECTORY+0]:91,[DIRECTORY+1]:92};
  assert.equal(arcade(b,city,{...f,y1:5},place),undefined);
  assert.equal(arcade(b,city,f,{...place,signs:[[0,6,3.7,17]]}),undefined);
  assert.equal(b.blades.length,0);
  b.put("door.auto",0,0,-5,0);
  assert.ok(arcade(b,city,f,place));
  assert.equal(b.blades.length,1);
  assert.ok(b.blades[0].y0>=3 && b.blades[0].y1<20);
  assert.ok(place.spots.taken.get(f)?.every(([a,z])=>z<2.4||a>3.6));
});
