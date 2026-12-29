import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder } from "../bake/city/build.ts";
import { noren, norenWord } from "../bake/city/noren.ts";
import { doorFinish, shopDoor } from "../bake/city/shop-door.ts";
import { STOCK } from "../bake/retail-cards.ts";
import type { Plane } from "../bake/city/text.ts";

test("entrance curtains use a short description of the trade",()=>{
  assert.equal(norenWord("一番お好み焼"),"お好み焼");
  assert.equal(norenWord("都", "sushi"),"寿司");
  assert.equal(norenWord("らーめん龍"),"らーめん");
  assert.equal(norenWord("韓国料理山"),"御食事");
  assert.equal(norenWord("焼き鳥日和"),"焼鳥");
});

function plane(t:number):Plane {
  return {o:[7391,16.1,-4148],tx:Math.cos(t),tz:Math.sin(t),nx:-Math.sin(t),nz:Math.cos(t)};
}
function project(b:Builder,p:Plane,i:number) {
  const x=b.pos[i*3]+b.ox-p.o[0],z=b.pos[i*3+2]+b.oz-p.o[2];
  return {u:x*p.tx+z*p.tz-1,y:b.pos[i*3+1]-p.o[1],d:x*p.nx+z*p.nz};
}
test("printed strokes lie on the folded fabric even at oblique angles",()=>{
  for(const [k,word] of ["寿司","お好み焼","立ち飲み","らーめん","酒場","食堂","天ぷら","カレー"].entries()){
    const p=plane(k*1.3),b=new Builder(7332,-4091);
    const top=2.1+.13*(k%6);
    noren(b,p,1,top,word,undefined,0x1f2f55,k);
    const panels:{a:number;c:number;d:number;s:number}[]=[];
    const pts=Array.from({length:b.pos.length/3},(_,i)=>project(b,p,i));
    let printed=0;
    for(let i=0;i<pts.length;i++){
      const {u,y,d}=pts[i];
      assert.ok(Math.abs(u)<.60&&y>1.735&&y<top&&d>=-.211&&d<.13);
      if(b.surf[i*4]===0x1f && Math.abs(pts[i+1]?.u-u)>.032&& Math.abs(pts[i+3]?.y-y)>.18){
        const next=pts[i+1];
        panels.push({a:u,c:next.u,d,s:(next.d-d)/(next.u-u)});
      }
      if(b.surf[i*4]===255){
        const face=panels.find(m=>u>m.a-1e-6&&u<m.c+1e-6);
        assert.ok(face);
        const delta=d-(face.d+face.s*(u-face.a));
        assert.ok(delta>.0019 && delta<.0029);
        if(delta>.0025)printed++;
      }
    }
    assert.ok(printed>45);
    assert.ok(b.nor.every(Number.isFinite));
  }
});

test("entrance inserts leave lever and lock clear and respect the frame",()=>{
  for(let i=0;i<9;i++)for(const trade of ["books","salon","food","clothes"] as const){
    const p=plane(i),b=new Builder(7300,-4160),coffee=i%3===0;
    b.programs={[STOCK]:1};
    assert.ok(doorFinish(trade,coffee,i)>0);
    const top=2.1+(i%4)*.21;
    shopDoor(b,p,1,top,trade,coffee,i,false);
    for(let j=0;j<b.pos.length/3;j++){
      const {u,y,d}=project(b,p,j);
      assert.ok(Math.abs(u)<.498&&y>0&&y<top+.045&&d>-.23&&d<-.152);
      const h=(y-.04)/Math.min(1.15,top/2.12);
      assert.ok(!(u>.22&&u<.395&&h>.922&&h<1.122));
    }
  }
});
