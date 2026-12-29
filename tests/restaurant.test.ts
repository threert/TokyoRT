import {test} from "node:test";
import assert from "node:assert/strict";
import {entryRoom,cornerPassage} from "../bake/city/doorway.ts";
import {signedReturns} from "../bake/city/shop-signs.ts";
import {tradeOf,shopPlan,shopAccess} from "../bake/city/interior.ts";
import {cuisine} from "../bake/city/samples.ts";
import {restaurant,fitDisplay} from "../bake/city/restaurant.ts";
import {Builder} from "../bake/city/build.ts";
import {DISPLAYS} from "../bake/display-cards.ts";
import type {Plane} from "../bake/city/text.ts";

const f={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
test("a casual restaurant can keep two entrances on an oblique corner",()=>{
  const alpha=1.728;
  const g={x:3.51,z:0,tx:Math.cos(alpha),tz:-Math.sin(alpha),nx:Math.sin(alpha),nz:Math.cos(alpha),w:5.9};
  const s={text:"食堂",style:0,w:2.46,h:.82,x:g.x+4.36*g.tx+.10*g.nx,z:g.z+4.36*g.tz+.10*g.nz,nx:g.nx,nz:g.nz,y:3.43,color:3};
  const limits=signedReturns([s],f,[g],0,3.92),free=(_:number,z:number)=>z> -5;
  assert.equal(limits.length,1);
  assert.equal(signedReturns([s],f,[{...g,nx:0,nz:1}],0,3.92).length,0);
  assert.equal(signedReturns([{...s,style:1}],f,[g],0,3.92).length,0);
  const a=.22,c=2.968;
  const initial=shopPlan(f,a-.06,c+.06,free,limits)!;
  assert.ok(initial.depth<1.45);
  const first=entryRoom(f,a-.06,c+.06,free,limits,[a,a+1]);
  assert.ok(first && first.depth>=1.6);
  const cut=cornerPassage(f,a,c,free,limits,initial,1,true);
  assert.ok(cut && cut.at===a && cut.plan.right<cut.wing.left);
  assert.equal(shopAccess(cut.plan,a,c,1,true),cut.at);
  const prior=[cut.plan,cut.wing].map(p=>(x:number,z:number)=>x>p.left-.2&&x<p.right+.2&&z<0&&-z<p.depth+.2);
  const second=shopPlan(g,1.82,5.40,()=>true,prior);
  assert.ok(second && second.depth>=1.45);
  assert.ok(shopAccess(second,1.88,5.34,2,false)!>2);
});

test("known restaurant names choose their own menu in both half and full width",()=>{
  for(const [name,kind] of [["金伝丸","ramen"],["焼き鳥","broil"],["とりいちず","broil"],["Ｍｉａｍｉ　ｇａｒｄｅｎ","pasta"],["らーめん","ramen"]]){
    assert.equal(tradeOf(name),"food");assert.equal(cuisine(name),kind);
  }
  assert.equal(cuisine("レストラン"),undefined);
  assert.equal(cuisine("Garden"),undefined);
});

test("sample rails and vending machines respect both sides of the entrance",()=>{
  const plane:Plane={o:[0,0,0],tx:1,tz:0,nx:0,nz:1};
  for (const depth of [.7,1.5,1.9,2.7,3.5,5.1])for(const left of [false,true])for(const kind of ["ramen","pasta","broil"] as const){
    const area={left:0,right:3.51,depth};
    const passage:[number,number]|undefined=depth>1?left?[.06,2.06]:[1.45,3.45]:undefined;
    const window={name:"",passage};
    const layout=fitDisplay(area,window,kind);
    assert.equal(!!layout.machine,kind==="ramen" && !!passage);
    assert.ok(layout.counters.length>=1);
    const b=new Builder(0,0);
    b.programs={[DISPLAYS]:117};
    restaurant(b,plane,area,2.69,window,kind);
    assert.ok(b.pos.length>100 && b.nor.every(Number.isFinite));
    for(let i=0;i<b.pos.length;i+=3){
      const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
      assert.ok(x>=-.001 && x<=3.511 && y>=0 && y<=2.691 && z>=-depth-.001 && z<-.285,
        [kind,depth,left,x,y,z].join(" "));
      if(passage && z> -1.20)assert.ok(x<passage[0] || x>passage[1]);
    }
  }
});
