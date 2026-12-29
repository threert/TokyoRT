import {test} from "node:test";
import assert from "node:assert/strict";
import {fullStore} from "../src/survey/shopfronts.ts";
import {Builder} from "../bake/city/build.ts";
import {counter} from "../bake/city/counter.ts";
import {goodsOf} from "../bake/city/merchandise.ts";
import {tradeOf} from "../bake/city/interior.ts";
import {watchShop} from "../bake/city/watches.ts";
import {sneaker} from "../bake/city/sneaker.ts";
import {shoeShop,footwear} from "../bake/city/shoes.ts";
import type {Plane} from "../bake/city/text.ts";
import {DISPLAYS} from "../bake/display-cards.ts";
import {SPECIALTIES,labels,menuLabel,printUV,servings,switches,type PrintLabel} from "../bake/shop-cards.ts";
import {curvedSign} from "../bake/city/curved-sign.ts";
import {look} from "../bake/city/build.ts";
import {INDOOR} from "../bake/layers.ts";
const plane:Plane={o:[0,0,0],tx:1,tz:0,nx:0,nz:1};
test("a building-wide tenant requires matching evidence and location",()=>{
  const fact={x:-102.7,z:3278.4,name:"ABCマート"};
  assert.equal(fullStore(fact)?.format,"GRAND STAGE");
  assert.ok(!fullStore({...fact,x:-102.44})&&!fullStore({...fact,name:"マート"})&&!fullStore());
  for(const s of ["ＡＢＣ－ＭＡＲＴ","ABCマート","靴店","スニーカー専門店","Shoes shop"]){
    assert.ok(footwear(s));
    assert.equal(tradeOf(s),"clothes");
  }
  for(const s of ["靴下屋","マート","クリーニング","靴修理"])assert.ok(!footwear(s));
  for(const s of ["OKURA 渋谷","おお蔵","Okura","田中時計店"]){
    assert.equal(goodsOf(s),"watches");assert.equal(tradeOf(s),"goods");
  }
  for(const s of ["Hotel Okura","Okura Hotel","ホテルオークラ","OKURAYA"])assert.notEqual(goodsOf(s),"watches");
});
test("display shoes sit flat on the plinth and keep a realistic silhouette",()=>{
  for(let k=0;k<10;k++){
    const b=new Builder(0,0);
    sneaker(b,counter(b,plane),0,0,0,0,1,k,true);
    const axis=(a:number)=>b.pos.filter((_,i)=>i%3===a);
    const span=(a:number)=>Math.max(...axis(a))-Math.min(...axis(a));
    assert.ok(span(0)>.26&&span(0)<.31&&span(1)<.16&&span(1)>.105&&span(2)>.09&&span(2)<.12);
    assert.equal(Math.min(...axis(1)),0);
    assert.ok(b.nor.every(Number.isFinite) && b.idx.length/3<260);
  }
});
test("rack and jewellery case stay in the room and leave a clear approach",()=>{
  for(const depth of [.96,1.15,1.46,1.92,3.2])for(const right of [true,false])for(const maker of [watchShop,shoeShop]){
    const name=maker===shoeShop?"靴店":"OKURA", w=right?2.68:4.25;
    const b=new Builder(0,0),area={left:0,right:w,depth};
    const passage:[number,number]|undefined=depth<1.45?undefined:right?[w-1.55,w-.06]:[.06,1.55];
    if(right)b.programs={[DISPLAYS]:117,[SPECIALTIES]:118};
    maker(b,plane,area,2.7,{name,passage});
    assert.ok(b.pos.length>36&&b.nor.every(Number.isFinite));
    for(let i=0;i<b.pos.length;i+=3){
      const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
      assert.ok(x>=0&&x<=w&&y>=0&&y<=2.701&&z>=-depth&&z<-.29,[name,w,depth,x,y,z].join(" "));
      if(passage && z> -1.08)assert.ok(x<passage[0]||x>passage[1]);
    }
  }
});
test("buttons, sample labels and box inserts have separate padded UV rectangles",()=>{
  const seen=new Set<string>(),entries=Object.keys(labels) as PrintLabel[];
  assert.equal(switches.length,25);
  for(const kind of ["ramen","pasta","broil"] as const){
    for(let j=0;j<6;j++){
      const key=menuLabel(kind,j);
      assert.ok(labels[key]&&!seen.has(key));
      if(kind==="ramen")assert.ok(switches.some(name=>name===servings.ramen[j]));
      seen.add(key);
    }
  }
  assert.equal(seen.size,18);
  assert.equal(entries.length,52);
  entries.forEach((key,i)=>{
    const [x,y,w,h]=labels[key]!, [a,c,r,t]=printUV(key);
    assert.ok(x>=0&&y>=0&&x+w<=1024&&y+h<=1024);
    assert.ok(a>0&&r<1&&a<r&&c>0&&t<1&&c<t);
    for(const prev of entries.slice(0,i)){
      const [X,Y,W,H]=labels[prev]!;
      assert.ok(x+w<=X||X+W<=x||y+h<=Y||Y+H<=y);
    }
  });
});
test("splitting a fascia does not change the lettering advance or normals",()=>{
  const make=(yaw:number,widths:number[])=>{
    let x=401.75,z=-372.3;
    const b=new Builder(384,-384),edges=widths.map(w=>{
      const tx=Math.cos(yaw),tz=Math.sin(yaw),e={x,z,tx,tz,nx:-tz,nz:tx,w};
      x+=w*tx;z+=w*tz;
      return e;
    });
    curvedSign(b,edges,"COURT",11.9,4.55,.52,.179,look(0xfefefe,INDOOR,.5));
    return b;
  };
  const a=make(.73,[5.8]),b=make(.73,[1.34,.85,2.21,1.4]);
  assert.ok(a.pos.length>100);assert.equal(a.pos.length,b.pos.length);
  for(let i=0;i<a.pos.length;i++)assert.ok(Math.abs(a.pos[i]-b.pos[i])<1e-8);
  assert.deepEqual(a.nor,b.nor);
});

test("upper windows clear the shop below and require unobstructed surveyed walls",async ()=>{
  const {showFloors}=await import("../bake/city/show-floors.ts");
  const facade={x:-5,z:13,y0:3,y1:17.7,tx:.8,tz:-.6,nx:.6,nz:.8,w:1.71,street:1,covered:[],curved:true} as unknown as Parameters<typeof showFloors>[1];
  const store=fullStore({x:-102.7,z:3278.4,name:"ABCマート"})!;
  const b=new Builder(-64,0), put:string[]=[],openings=[{u0:.18,u1:1.5,y0:3.12,y1:6.27,depth:.17}];
  const fill=(f:typeof facade)=>showFloors(b,f,7.39,p=>put.push(p),openings,store);
  assert.ok(!fill({...facade,street:.1})&&!fill({...facade,y1:8.4})&&!fill({...facade,covered:[[0,1,8,11]]}));
  assert.equal(b.pos.length,0);
  assert.ok(fill(facade));
  assert.ok(!fill(facade));
  assert.equal(put.filter(v=>v==="glass.pane").length,2);
  assert.equal(openings.length,2);
  assert.ok(openings[0].y1<openings[1].y0 && openings[1].y1<facade.y1);
  assert.ok(b.nor.every(Number.isFinite));
});
