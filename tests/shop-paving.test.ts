import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder } from "../bake/city/build.ts";
import { GREEN, LOT, PARK, RAIL, ROAD, WALK, WATER } from "../bake/city/data.ts";
import { awningSkin } from "../bake/city/entry.ts";
import { guideRuns, onPavement } from "../bake/city/guidance.ts";
import { setback } from "../bake/city/shop-paving.ts";
import { thresholds } from "../bake/city/thresholds.ts";

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6, `${a} versus ${b}`);

test("only the shop bays with a short clear approach to the pavement are tiled",()=>{
  const bay={x:-5,z:5,tx:1,tz:0,width:4.8};
  const buildingAt=()=>0;
  for(const barrier of [ROAD,RAIL,GREEN,WATER,PARK]) {
    const kindAt=(x: number,z:number)=>z>6.6?WALK:z>6?barrier:LOT;
    assert.deepEqual(setback({kindAt,buildingAt},bay),[]);
  }
  const walk=(x:number,z:number)=>z>6.6?WALK:LOT;
  assert.deepEqual(setback({kindAt:()=>LOT,buildingAt},bay),[]);
  assert.deepEqual(setback({kindAt:walk,buildingAt:(x,z)=>z>6?1:0},bay),[]);
  const apron=setback({kindAt:walk,buildingAt:(x,z)=>x>-3.8&&x<-1.4?16:0},bay);
  assert.equal(apron.length,2);
  assert.ok(apron[0][0].every(([x])=>x<-3.5));
  assert.ok(apron[1][0].every(([x])=>x>-1.7));
  const facingWest=setback({kindAt:(x,z)=>x<-6?WALK:LOT,buildingAt},{...bay,tx:0,tz:1});
  assert.equal(facingWest.length,1);
  assert.ok(facingWest[0][0].some(([x])=>x<-7));
});

test("a guide run starts and ends outside the pads and spans the cell boundary without drift",()=>{
  const row=guideRuns([[-0.6,0],[2.1,0]]);
  assert.deepEqual(row.map(q=>q.piece),["road.bars4","road.bars4"]);
  close(row[0].x-row[0].length/2,-0.45);
  close(row[0].x+row[0].length/2,row[1].x-row[1].length/2);
  close(row[1].x+row[1].length/2,1.95);
  assert.throws(()=>guideRuns([[0,0],[0,0]]),/junction/);
  const open=()=>0,walk=()=>WALK;
  assert.ok(onPavement(row[0],walk,open));
  assert.ok(!onPavement(row[0],(x,z)=>z>0.1?ROAD:WALK,open));
  assert.ok(!onPavement(row[0],walk,(x,z)=>x>0.68&&z<0?18:0));
  assert.ok(!onPavement(row[0],(x,z)=>x<-.44?PARK:WALK,open));
});

test("the projected corners of four warning tiles clear both legs of a bend",()=>{
  for(const a of [Math.PI/2,Math.PI/3,-Math.PI/4]) {
    const c=Math.cos(a),s=Math.sin(a);
    const plan=guideRuns([[-5,0],[0,0],[4*c,4*s]]);
    const pad=plan.filter(p=>p.piece==="road.dots");
    assert.equal(pad.length,4);
    const i=plan.indexOf(pad[0]);
    const before=plan[i-1],after=plan[i+4];
    close(before.x+before.length/2,-.30*(Math.abs(c)+Math.abs(s)));
    close(after.x*c+after.z*s-after.length/2,.30);
    close(after.turn,-a);
    for(const q of pad){
      close(Math.abs(q.x*c+q.z*s),.15);
      close(Math.abs(q.z*c-q.x*s),.15);
    }
  }
  assert.ok(!guideRuns([[0,0],[2,0],[4,.3]]).some(q=>q.piece==="road.dots"));
});

test("a fitted canopy shelters its own floor in the local frame and leaves a drip line along the hem",()=>{
  for(const a of [0,0.73,-1.5]){
    const tx=Math.cos(a),tz=Math.sin(a),nx=-tz,nz=tx;
    const b=new Builder(-64,64);
    awningSkin(b,{o:[-65,8,65],tx,tz,nx,nz},0,3.6,[3.69,1.03,0x274e91]);
    assert.equal(b.canopies.length,1);
    close(b.canopies[0].y,8+3.366);
    const check=thresholds(b.placed,b.canopies);
    const at=(u:number,v:number,y=8)=>check(-1+u*tx+v*nx,y,1+u*tz+v*nz);
    close(at(1,0.52).sheltered,1);
    close(at(1,1.03).drip,1);
    close(at(3,0.52).drip,0);
    close(at(1,-.5).sheltered,0);
    close(at(4,.5).sheltered,0);
    close(at(2,.5,11).sheltered,0);
    close(at(2,.5,4).sheltered,0);
  }
});
