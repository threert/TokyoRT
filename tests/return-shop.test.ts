import { test } from "node:test";
import assert from "node:assert/strict";
import { protectShopReturn } from "../bake/city/doorway.ts";
import { room, shopAccess, type Trade } from "../bake/city/interior.ts";
import { Dice } from "../bake/city/data.ts";
import { Builder } from "../bake/city/build.ts";

const front={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
const perpendicular={x:0,z:-12,tx:0,tz:1,nx:-1,nz:0,w:12};

test("the backs of shop fittings leave a display and partition on the return",()=>{
  for (const a of [-.13,-.025,0,.025,.105]) for(const mirror of [false,true]) {
    const s=Math.sin(a),c=Math.cos(a);
    const g={...perpendicular,x:-s*12,z:-c*12,tx:s,tz:c,nx:-c,nz:s};
    const f={...front,tx:mirror?-1:1};
    const bay=mirror?{left:-5.03,right:-.32,depth:7.1}:{left:.32,right:5.03,depth:7.1};
    const out=protectShopReturn(f,bay,[g]);
    assert.ok(out.right-out.left > 2.8);
    for (const u of [out.left,out.right]) for(const d of [.27,.7,2,3.6,out.depth]) {
      const depth=-((f.tx*u-g.x)*g.nx+(-d-g.z)*g.nz);
      assert.ok(depth>.8999);
    }
    const d=shopAccess(out,bay.left+.06,bay.right-.06,2,true);
    assert.ok(d!==undefined && d+.55>=out.left && d+1.45<=out.right);
  }
});

test("an unrelated wall does not take space from the shop",()=>{
  const p={left:.32,right:5,depth:7.1};
  for (const g of [{...front,w:14},{...perpendicular,nx:1},{...perpendicular,z:-33},{...perpendicular,w:1.1}]) {
    assert.equal(protectShopReturn(front,p,[g]),p);
  }
  const shallow={...p,depth:.7};
  assert.equal(protectShopReturn(front,shallow,[perpendicular]),shallow);
});

test("a corner pier can remove stock without reseeding the following shop",()=>{
  const tests:[Trade,string][]=[["goods","食料品"],["office","眼科"],["clothes","紳士服"],["books","古書"],["salon","ネイル"],["food","喫茶"]];
  for(const [trade,name] of tests)for(const right of [3.96,4.56,5.45])for(let seed=1;seed<=4;seed++){
    const p={left:.32,right,depth:4.3}, trimmed=protectShopReturn(front,p,[perpendicular]);
    const next=(plan:typeof p)=>{
      const d=new Dice(seed);
      room(new Builder(0,0),front,plan,.05,2.94,trade,d,[],1,{name,leaseWidth:right-p.left,passage:[right-1.06,right-.06]});
      return d.next();
    };
    assert.equal(next(p),next(trimmed),name+" "+right+" "+seed);
  }
});
