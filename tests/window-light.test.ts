import {test} from "node:test";
import assert from "node:assert/strict";
import {Builder} from "../bake/city/build.ts";
import {windowLight} from "../bake/city/window-light.ts";
import {CASE_GLASS,DINING_GLASS} from "../src/glazing.ts";
import {fixture,pieceValue,seatLight,diningTint,lampBottom,lampStep} from "../src/fixtures.ts";

function windowAt(angle:number,height=1.57) {
  const b=new Builder(-128,256),s=Math.sin(angle),c=Math.cos(angle);
  const at=(u:number,v:number):[number,number]=>[5+c*u+s*v,6-s*u+c*v];
  b.put("glass.pane",-123,height,262,angle,{sx:1.6,sy:2.14,tint:DINING_GLASS});
  const query=()=>{
    const light=windowLight(b);
    return (u:number,v:number)=>{
      const [x,z]=at(u,v);
      return light(x,0,z);
    };
  };
  const block=()=>{
    const [x,z]=at(0,.61);
    b.cases.push([x,z,0,angle]);
  };
  return {query,block,at,b};
}
test("window spill respects the sill, receiver height and outward normal",()=>{
  for(const angle of [0,-1.14,Math.PI]){
    const {query,block}=windowAt(angle);
    const open=query();
    assert.ok(open(0,.51).apron>.96);
    assert.ok(open(0,.91).flux>.09);
    assert.ok(open(0,.91).flux>open(0,2.83).flux);
    for(const [u,d] of [[0,-.6],[5,.7],[0,3.7]])
      assert.deepEqual(open(u,d),{apron:0,flux:0});
    assert.equal(open(0,.23).flux,0);
    assert.equal(open(0,1.8).apron,0);
    block();
    assert.ok(query()(0,.91).flux<open(0,.91).flux*.22);
  }
  const {query}=windowAt(.64,5.18);
  assert.deepEqual(query()(0,.85),{apron:0,flux:0});
});
test("a cabinet pane cannot light the street by itself",()=>{
  const b=new Builder(0,0);
  b.put("glass.pane",0,.89,0,0,{sx:1.04,sy:1.46,tint:CASE_GLASS});
  assert.deepEqual(windowLight(b)(0,0,.83),{apron:0,flux:0});
});
test("the four clear finishes and new room flags preserve unmarked objects and seeds",()=>{
  for(const f of [0,1,2,3])for(const seed of [0,1,32689,65534,65535]){
    const w=Math.fround(pieceValue(seed,f*2**24+0xffffff,0,true));
    assert.equal(Math.floor(w),f);
    assert.ok(Math.abs(w-f-seed/65535.5)<2e-7);
  }
  for(const k of Object.values(seatLight))for(let h=0;h<=12;h++){
    const rgb=diningTint(0x404922,k,lampBottom+h*lampStep);
    assert.equal(rgb&0xffffff,0x404922);
    let prev=-1;
    for(let s=0;s<=65535;s++){
      const v=Math.fround(pieceValue(s,rgb,fixture.room));
      if(Math.floor(v*.5)!==fixture.dining+h*4+k||v<=prev)assert.fail("profile overlap");
      prev=v;
    }
    assert.equal(pieceValue(45,rgb,0),pieceValue(45,rgb&0x1ffffff,0));
  }
});
