import assert from "node:assert/strict";
import {test} from "node:test";
import {handShape} from "../bake/people/grasp.ts";
import {carriedMatrix} from "../src/carry.ts";

// CPU check against the shader's unpacking, including every history
// combination. One half step of the absolute code is about 0.44 mm.
test("finger data survives the 8-bit pack and is isolated to the working hand",()=>{
  const plain=Uint8Array.of(101,72,65,234,14,65,88,197);
  for(const side of [-1,1]){
    const open=Float32Array.of(side*.26,.8,-.03,0,.9,.1);
    const closed=Float32Array.of(side*.19,.896,.074,0,.9,.1);
    const steps=[-.018,-.005,0,.005,.018];
    for(let i=0;i<125;i++){
      const motion=Uint8Array.of(127,128,130,0,129,130,131,0);
      const prior=Float32Array.from(closed,(x,k)=>k<3?x+steps[Math.floor(i/(5**k))%5]:x);
      const result=handShape(plain,motion,open,closed,open,prior);
      assert.deepEqual(result.slice(4),plain.slice(4));
      assert.equal(result[3],234);
      assert.equal(motion[7],0);
      assert.deepEqual([...motion.slice(0,3)],[127,128,130]);
      const right=motion[3]>=128;
      assert.equal(right,side<0);
      const code=motion[3]-(right?128:0)-1;
      assert.equal(code,i);
      for(let k=0;k<3;k++){
        const q=(Math.floor(code/5**k)%5)-2;
        const d=q*(Math.abs(q)*.004+.001);
        const x=open[k]+(result[k]-128)*.112/127;
        assert.ok(Math.abs(x-closed[k])<.000442);
        assert.ok(Math.abs(x+d-prior[k])<.000442);
      }
    }
  }
});

test("both kinds of handles pivot on the curled anchor through the last to first frame",()=>{
  const m=Float32Array.of(0,0,-.95,0, 0,1.1,0,0, 1,0,0,0, 5,9,11,1);
  const frames=[[0,0,0,0,0,0,.22,.87,.19,-.24,.84,-.15],[0,0,0,0,0,0,.26,.86,-.18,-.21,.79,.14]];
  for(const side of [1,-1] as const)for(const kind of ["paper","case"] as const)
    for(const left of [0,.3,.55,1]){
      const T=carriedMatrix(new Float32Array(16),m,frames,0,left,{side,kind,scale:.89,tint:0});
      const at=(n:number)=>{const k=(side===1?6:9)+n;return frames[0][k]*(1-left)+frames[1][k]*left;};
      assert.ok(Math.abs(T[12]-5-at(2))<1e-6);
      assert.ok(Math.abs(T[13]-9-1.1*at(1))<1e-6);
      assert.ok(Math.abs(T[14]-11+.95*at(0))<1e-6);
      assert.ok(T[6]*side>0);
    }
});
