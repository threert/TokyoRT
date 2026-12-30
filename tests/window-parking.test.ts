import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder } from "../bake/city/build.ts";
import { WALK,ROAD } from "../bake/city/data.ts";
import { clearWindows } from "../bake/city/parking.ts";

const level={kindAt:()=>WALK,buildingAt:()=>0,ground:()=>4,onRoad:()=>false};
function street(turn:number,pavement=true){
  const b=new Builder(-64,128),x=b.ox+24,z=b.oz+25;
  if(pavement){
    b.pos.push(1,4,1,62,4,1,62,4,62,1,4,62);b.idx.push(0,1,2,0,2,3);
  }
  b.put("shop.pane",x,4.04,z,turn);
  b.put("prop.bicycle4",x+.12*Math.sin(turn),4,z+.12*Math.cos(turn),turn+Math.PI+.019);
  return b;
}
const bounds=(name:string)=>name.startsWith("prop.bicycle")?[-.87,-.31,.74,.19]:[-.11,-.12,.11,.12];
test("a bicycle keeps its orientation and wheels remain outside an oblique shop window",()=>{
  for(let n=0;n<29;n++){
    const turn=Math.PI*2*n/29,b=street(turn);
    const [q,p]=b.placed,prev={...p};
    clearWindows(b,level,bounds,b.idx.length);
    assert.equal(b.placed.length,2);
    assert.equal(p.turn,prev.turn);
    assert.ok(Math.abs(p.y-4)<1e-6);
    assert.ok(Math.abs((p.x-prev.x)*Math.cos(turn)-(p.z-prev.z)*Math.sin(turn))<1e-6);
    for(const u of [-.87,.74])for(const v of [-.31,.19]){
      const x=p.x-q.x+u*Math.cos(p.turn)+v*Math.sin(p.turn);
      const z=p.z-q.z-u*Math.sin(p.turn)+v*Math.cos(p.turn);
      assert.ok(x*Math.sin(turn)+z*Math.cos(turn)>.24);
    }
    const once=JSON.stringify(p);
    clearWindows(b,level,bounds,b.idx.length);
    assert.equal(JSON.stringify(p),once);
  }
});
test("parking cannot use a missing surface, road, adjoining door opening or guardrail",()=>{
  const streetTests=[street(0,false),street(0),street(0),street(0)];
  streetTests[2].put("door.auto",-40,4,153,0);
  streetTests[3].fences.push([-43,153.6,-37,153.6]);
  for(const [i,b] of streetTests.entries()){
    clearWindows(b,i===1?{...level,kindAt:()=>ROAD}:level,bounds,b.idx.length);
    assert.ok(!b.placed.some(o=>o.piece.startsWith("prop.bicycle")));
  }
});
test("free parking and upper floor windows do not move an existing bicycle",()=>{
  const b=street(.3);b.placed[0].y+=3;
  const saved=JSON.stringify(b.placed);
  clearWindows(b,level,bounds,b.idx.length);assert.equal(JSON.stringify(b.placed),saved);
});
