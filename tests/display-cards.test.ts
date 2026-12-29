import assert from "node:assert/strict";
import {test} from "node:test";
import {DISPLAYS,displayCards,inset,type Insert} from "../bake/display-cards.ts";
import {SIGN} from "../bake/layers.ts";
import {Builder} from "../bake/city/build.ts";
import {tradeOf,rearAisle} from "../bake/city/interior.ts";
import {goodsOf} from "../bake/city/merchandise.ts";
import {capsuleRows,capsuleShop} from "../bake/city/capsules.ts";
import {mobiles} from "../bake/city/mobiles.ts";
import {seatFascia,broadShop} from "../bake/city/shop-signs.ts";
import type {Plane} from "../bake/city/text.ts";

test("inserts stay within the sheet and have four pixels of padding on every edge",()=>{
  const keys=Object.keys(displayCards) as Insert[];
  for (const [i,key] of keys.entries()){
    const [x,y,w,h]=displayCards[key];
    assert.ok(x>=0 && y>=0 && x+w<=1024 && y+h<=1024);
    assert.deepEqual(inset(key),[(x+4)/1024,1-(y+h-4)/1024,(x+w-4)/1024,1-(y+4)/1024]);
    for(const other of keys.slice(i+1)){
      const [l,t,a,b]=displayCards[other];
      assert.ok(x+w<=l || y+h<=t || l+a<=x || t+b<=y, key+" meets "+other);
    }
  }
});

test("stock follows the survey caption, not the original pub",()=>{
  for(const name of ["#Ｃ－ｐｌａ","カプセルトイ専門店","ガチャガチャ"]) {
    assert.equal(tradeOf(name),"goods"); assert.equal(goodsOf(name),"capsules");
  }
  for(const name of ["mineo 渋谷","楽天モバイル","ドコモショップ"]){
    assert.equal(tradeOf(name),"goods"); assert.equal(goodsOf(name),"phones");
  }
  assert.equal(goodsOf("MUSIC PLACE"),"market");
  assert.equal(goodsOf("Ｃ－ＰＬＡＺＡ"),"market");
});

test("a broad opening takes precedence only at the documented case and without competing signs",()=>{
  const sign={x:-51.66,z:3276.44,y:19.47,nx:-.69717,nz:.71691,w:2.36,h:.82,color:4,style:0,text:"C-pla"};
  const f={x:-52.64,z:3275.32,tx:sign.nz,tz:-sign.nx,nx:sign.nx,nz:sign.nz};
  const mounted=seatFascia(sign,()=>15.9);
  const fit=(others:typeof sign[],end=15.66)=>broadShop([mounted,...others],f,.31,end,15.96,3.92);
  assert.ok(fit([])?.door===2.64);
  assert.deepEqual(seatFascia(mounted,()=>15.9),mounted);
  assert.equal(fit([{...mounted,w:2.7,text:"書店"}]),undefined);
  assert.equal(fit([],7),undefined);
  assert.equal(seatFascia({...sign,x:140},()=>15.9).w,sign.w);
  assert.equal(seatFascia({...sign,text:"書店"},()=>15.9).w,sign.w);
});

const wall:Plane={o:[0,0,0],tx:1,tz:0,nx:0,nz:1};
test("two banks of machines leave an approach through the middle and room to turn",()=>{
  const area={left:0,right:10.6,depth:2.7},passage:[number,number]=[4,6.6];
  const rows=capsuleRows(area,2.85,passage);
  const front=rows.filter(r=>r.near),back=rows.find(r=>!r.near)!;
  assert.equal(front.length,2);
  assert.ok(front[0].x+front[0].pitch*front[0].count<=passage[0]-.2);
  assert.ok(front[1].x>=passage[1]+.2);
  assert.ok(front[0].face-.404-(back.face+.069)>1.30);
  assert.equal(back.levels,3);
  assert.deepEqual(capsuleRows({...area,depth:.7},2.85,passage),[]);
  assert.deepEqual(capsuleRows({...area,depth:1.7},2.85,passage).map(r=>r.near),[true,true]);
});

test("controls, demo phones and cards are inside the room, independent of sheet availability",()=>{
  for(const furnish of [capsuleShop,mobiles])for(const sheet of [50,-1,1.5,257]){
    const b=new Builder(0,0);
    b.programs={[DISPLAYS]:sheet};
    furnish(b,wall,{left:0,right:3.7,depth:2.7},2.5,{name:"",passage:[1.26,2.44]});
    let seen=0;
    for(let i=0;i<b.pos.length;i+=3){
      const [x,y,z]=b.pos.slice(i,i+3);
      assert.ok(x>=0 && x<=3.7 && z<=-.27 && z>=-2.7 && y>=0 && y<=2.5);
      if(z>=-1.06)assert.ok(x<1.26 || x>2.44);
      if(b.surf[i/3*4+3]===SIGN)seen++;
    }
    assert.ok(b.idx.length>30 && b.nor.every(Number.isFinite));
    assert.equal(seen>0,sheet===50);
  }
});

test("a recessed shop gains depth at the centre without cutting a neighbouring stair",()=>{
  const f={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
  const area={left:0,right:10.6,depth:2.7}, passage:[number,number]=[4,6.6];
  const free=(x:number,z:number)=>z> -7.9 && x>1.5 && x<8.9;
  const back=rearAisle(f,area,passage,free,[]);
  assert.ok(back && back.depth>5 && back.left<4 && back.right>6.6);
  assert.equal(rearAisle(f,area,passage,free,[(x,z)=> x>4.18 && x<4.48 && z< -3.11]),undefined);
  assert.equal(rearAisle(f,area,passage,(_,z)=>z> -4,[]),undefined);
  const b=new Builder(0,0);
  capsuleShop(b,wall,area,2.9,{name:"",passage,recess:back});
  const corners=[];
  for(let i=0;i<b.pos.length;i+=3){
    const [x,y,z]=b.pos.slice(i,i+3);
    if(z< -area.depth-.01 && (x<back.left || x>back.right))corners.push([x,y,z]);
    if(z> -back.depth+.6 && y<2.2)assert.ok(x<4 || x>6.6);
  }
  assert.deepEqual(corners,[]);
});
