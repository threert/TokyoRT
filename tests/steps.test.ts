import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder, look } from "../bake/city/build.ts";
import { LOT, WALK, ROAD } from "../bake/city/data.ts";
import { entrySteps, insideStep, graniteBase, stoneSteps, type Site } from "../bake/city/stoop.ts";
import { sampleSurface } from "../bake/streets/footing.ts";

test("a walk is measured on the paving mesh including sloped triangles",()=>{
  const b=new Builder(1120,-2630);
  const m=look(0x777777,0);
  for(const y of [0,.15,3.2]){
    b.quad([1121,y,-2631],[1121,y,-2627],[1125,y+.4,-2627],[1125,y+.4,-2631],m);
  }
  const samples=[1121,1123,1124.89,1126].map((x,index)=>({x,z:-2628,near:.1*(x-1121),index}));
  const heights:number[]=[];
  sampleSurface(b,samples,heights);
  for(const [i,expected] of [.15,.35,.539].entries())assert.ok(Math.abs(heights[i]-expected)<1e-7);
  assert.equal(heights[3],undefined);
});

test("shop steps fit elevations and leave the kerb clear",()=>{
  const threshold=.063;
  const site=(rise:number,kind=LOT):Site=>(()=>({height:threshold-rise,kind}));
  assert.equal(entrySteps(1,threshold,site(.12)),undefined);
  assert.equal(insideStep(1,threshold,site(.12)),undefined);
  assert.equal(entrySteps(1,threshold,site(.3,ROAD)),undefined);
  assert.equal(entrySteps(1,threshold,site(.3,WALK))?.count,1);
  assert.equal(entrySteps(1,threshold,(_,d)=>({height:-.2,kind:d>1.2?ROAD:WALK})),undefined);
  assert.equal(entrySteps(1,threshold,(x,d)=>({height:-.2,kind:x>0&&d>.2?ROAD:LOT})),undefined);
  for(const w of [1,1.46,2])for(const rise of [.19,.26,.33,.378]) {
    const q=entrySteps(w,threshold,site(rise));
    assert.ok(q);
    assert.equal(q.count,rise>.36?2:1);
    assert.ok(q.drop<.181 && Math.abs(q.drop*(q.count+1)-rise)<1e-6);
    assert.ok(q.half<w/2);
    const s=insideStep(w,threshold,site(rise,ROAD));
    assert.ok(s?.inset);
    for (const step of [q,s]){
      const b=new Builder(0,0),o:[number,number,number]=[0,0,0];
      stoneSteps(b,{o,tx:1,tz:0,nx:0,nz:1},1,step);
      graniteBase(b,o,1,0,.01,3,look(0xa5a5a5,0),step.inset?{...step,x:1}:undefined);
      const high=step.inset?.05:.047+q.count*q.run;
      for(let i=0;i<b.pos.length;i+=3)assert.ok(b.pos[i+2]<=high+.00001);
      const query=Array.from({length:step.count},(_,i)=>({x:1,z:step.inset?-.05:.17+i*step.run,near:0,index:i}));
      const ys:number[]=[];
      sampleSurface(b,query,ys);
      for(const k of query)assert.ok(Math.abs(ys[k.index]-(threshold-step.drop*(k.index+1)))<.005,JSON.stringify({step,ys}));
    }
  }
});
