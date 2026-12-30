import {test} from "node:test";
import assert from "node:assert/strict";
import {Builder} from "../bake/city/build.ts";
import {lightTreads,windowLight} from "../bake/city/window-light.ts";
import {stoneSteps} from "../bake/city/stoop.ts";
import {DINING_GLASS} from "../src/glazing.ts";
import {layer} from "../bake/layers.ts";

function door(turn:number, enabled=true) {
  // The shop is rotated and the builder starts outside the world origin.
  const b=new Builder(-64,3264),tx=Math.cos(turn),tz=-Math.sin(turn);
  const p={o:[-49,.36,3294] as [number,number,number],tx,tz,nx:-tz,nz:tx};
  b.walkLighting=enabled;
  for(const d of [-.43,.43])b.put("glass.pane",p.o[0]+d*tx-.235*p.nx,1.47,
    p.o[2]+d*tz-.235*p.nz,turn,{sx:.82,sy:2.03,tint:DINING_GLASS});
  const params={half:.76,drop:.141,count:2,run:.286,foot:-.11};
  const patio=(x:number)=>[p.o[0]+p.nx*x-b.ox,0,p.o[2]+p.nz*x-b.oz] as const;
  const open=windowLight(b)(...patio(.625)).flux;
  stoneSteps(b,p,0,params);
  const incident=windowLight(b);
  lightTreads(b,incident);
  const shade=incident(...patio(.625)).flux;
  const samples:number[]=[];
  for(let i=0;i<b.pos.length/3;i++){
    if(b.nor[i*3+1]<.99||!enabled) {
      assert.equal(b.uv[2*i],0);
      assert.equal(b.uv[2*i+1],0);
      continue;
    }
    if(b.surf[4*i+3]!==layer.granite)continue;
    const transfer=-b.uv[2*i+1]-2;
    assert.ok(transfer>=0 && transfer<=1);
    samples.push(transfer**2);
  }
  return {b,samples,open,shade};
}
test("upper nosings screen a strip of the opening while each tread sees its own light",()=>{
  const ref=door(0);
  assert.ok(ref.open>.04);
  assert.ok(ref.shade<ref.open*.2);
  assert.ok(ref.samples.length>8);
  assert.ok(Math.max(...ref.samples)>.10);
  assert.ok(Math.min(...ref.samples)<.01);
  for(const a of [.91,-2.5,Math.PI]){
    const {samples,open,shade}=door(a);
    assert.ok(Math.abs(open-ref.open)<1e-8);
    assert.ok(Math.abs(shade-ref.shade)<1e-8);
    assert.equal(samples.length,ref.samples.length);
    for(const [i,f] of samples.entries())assert.ok(Math.abs(f-ref.samples[i])<1e-8);
  }
});
test("unmarked stone stairs keep the original geometry, paint and UVs",()=>{
  const enabled=door(.7),off=door(.7,false);
  for(const attr of ["idx","pos","nor","paint","surf"] as const)assert.deepEqual(off.b[attr],enabled.b[attr]);
  assert.ok(off.b.uv.every(v=>v===0));
  assert.equal(off.open,off.shade);
});
