import {test} from "node:test";
import assert from "node:assert/strict";
import {marketLamps} from "../src/survey/lamps.ts";
import {postCost,Posts,streetPosts} from "../src/posts.ts";
import {MARKET,prints,panel,type Print} from "../bake/market-labels.ts";
import {Builder} from "../bake/city/build.ts";
import {marketLight} from "../bake/city/market-light.ts";
import {SIGN} from "../bake/layers.ts";

test("posts straddling metre boundaries are discoverable from either side",()=>{
  const p=new Posts([{x:-.021,z:4.009,radius:.49},{x:4.01,z:-.01,radius:.43}]);
  assert.ok(p.occupied(.32,3.98) && p.occupied(3.72,.002));
  assert.ok(!p.occupied(.38,4.36) && !p.occupied(3.49,.01));
  const list=p.around(-2.5,3.99)!;
  assert.equal(list.length,1);
  assert.equal(postCost(list,-1.0,4,1,0),Infinity);
  assert.ok(Number.isFinite(postCost(list,-2,4,1,0)) && postCost(list,-2,4,1,0)>0);
  assert.equal(postCost(list,-.64,4,-1,0),0);
  assert.equal(postCost(list,-.64,5,1,0),0);
  assert.equal(postCost(list,-2.83,4,1,0),0);
});
test("metal markers are visible on both sides with a clear passage beside each post",()=>{
  for(const p of marketLamps){
    assert.ok(Math.abs(Math.hypot(p.nx,p.nz)-1)<1e-6);
    assert.ok(streetPosts.occupied(p.x,p.z));
    assert.ok(!streetPosts.occupied(p.x+p.nz*.54,p.z-p.nx*.54));
    assert.ok(streetPosts.around(p.x+p.nx*2.55,p.z+p.nz*2.55)?.some(q=>p.x===q.x && p.z===q.z));
    const b=new Builder(p.x,p.z); b.programs={[MARKET]:116};
    marketLight(b,p,0);
    assert.ok(b.nor.every(Number.isFinite) && b.pos.every(Number.isFinite));
    let left=0,right=0;
    for(let i=0;i<b.pos.length/3;i++)if(b.surf[i*4+3]===SIGN){
      const dot=b.nor[i*3]*p.nx+b.nor[i*3+2]*p.nz;
      assert.equal(b.paint[i*4+1],116);
      if(dot>.98)left++;
      if(dot<-.98)right++;
    }
    assert.ok(left>=4 && right>=4);
  }
});
test("lost poster sheet can only remove the printed faces",()=>{
  for(const sheet of [-1,1.5,256]){
    const b=new Builder(0,0);b.programs={[MARKET]:sheet};
    marketLight(b,marketLamps[0],5);
    assert.ok(b.idx.length>100);
    assert.ok(!b.surf.some((v,i)=>i%4===3 && v===SIGN));
  }
  for(const key of Object.keys(prints) as Print[]){
    const [u,v,r,t]=panel(key);
    assert.ok(u>0 && v>0 && r<1 && t<1 && u<r && v<t);
  }
});
