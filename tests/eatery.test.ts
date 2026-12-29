import { test } from "node:test";
import assert from "node:assert/strict";
import { menuLine,menuTicket,windowTickets } from "../bake/menu.ts";
import { room } from "../bake/city/interior.ts";
import { Dice } from "../bake/city/data.ts";
import { Builder } from "../bake/city/build.ts";
import { shopDoor,doorFinish } from "../bake/city/shop-door.ts";
import { smallKitchen } from "../bake/city/eatery.ts";
import { rail } from "@threert/sculpt";
import { fullCaption,applyRegister,type Observation } from "../bake/city/tenants.ts";
import { insideStep } from "../bake/city/stoop.ts";
import { skirtingCuts,railStation } from "../bake/city/foot.ts";
import { occludedApproach } from "../bake/city/doorway.ts";
import { cafePlan } from "../bake/city/cafe-plan.ts";
import { tavern } from "../bake/city/tavern.ts";
import { diningRoom } from "../bake/city/meal-counter.ts";

const wall={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
const plane={...wall,o:[0,0,0] as [number,number,number]};
const names=["日和カレー","定食","寿司","一番お好み焼","立ち飲み","酒場金"];
test("doors at a double skin have one opening through both skirtings",()=>{
  const a={...wall,w:3},b={...a,z:.172},c={...a,x:3.5,tx:-1,z:-.21},d={...a,z:.34};
  const g={...a,tx:0,tz:1},k={...a,x:3.01};
  const cuts=new Map<typeof a,[number,number,number,number][]>([
    [a,[[1,2,.08,2.7]]],[b,[[0,1,-.1,1.7]]],[c,[[0,1.5,0,1.3]]],
    [d,[[1.3,1.6,0,3]]],[g,[[1.3,1.6,0,3]]],[k,[[0,2,0,3]]]
  ]);
  assert.deepEqual(skirtingCuts(a,cuts),[[1,2,.08,2.7],[0,1,-.1,1.7],[2,3,0,1.3]]);
  assert.equal(cuts.get(a)?.length,1);
  assert.ok(occludedApproach(wall,1,(x,z)=>x>1.38&&z>.3));
  assert.ok(!occludedApproach(wall,1,(_,z)=>z<.45));
  assert.ok(!occludedApproach(wall,1,(x,z)=>x>1.5||z>.5));
  assert.ok(occludedApproach({...wall,tx:0,tz:1,nx:-1,nz:0},1,(x,z)=>x<-.3&&z>.3));
});

test("menu stock has consistent prices, unique slips, upright crops and no spill",()=>{
  const prices=new Map<string,number>();
  for(const [r,name] of ["焼鳥","串揚げ","酒場"].entries()){
    const seen=new Set<string>();
    for(let j=0;j<12;j++){
      const {dish,price}=menuLine(r,j);
      assert.ok(dish&&!seen.has(dish)&&price>0);
      if(prices.has(dish))assert.equal(prices.get(dish),price);
      prices.set(dish,price);seen.add(dish);
      const [u,v,U,V]=menuTicket(r,j);
      assert.ok(u>j/12 && U<(j+1)/12 && U>u && v>(2-r)/3 && V<(3-r)/3 && V>v);
    }
    for(let k=0;k<3;k++){
      const ticket=windowTickets(name,k);
      assert.equal(ticket.length,4);
      assert.equal(new Set(ticket.map(([u])=>u)).size,4);
      for(const crop of ticket)assert.deepEqual(crop,menuTicket(r,Math.floor(crop[0]*12)));
    }
  }
  for(const [r,j,k] of [[3,0,1],[0,11,2],[1,-1,1],[1,1.5,2],[1,3,0]])assert.throws(()=>menuTicket(r,j,k));
});

test("joinery by service leaves the lock, handle and swing edge clear",()=>{
  assert.equal(smallKitchen("カレー","ramen"),undefined);
  const finishes=new Set();
  for(const name of names){
    const style=smallKitchen(name);
    assert.ok(style);finishes.add(doorFinish("food",false,2,style));
    const b=new Builder(0,0);
    shopDoor(b,plane,0,2.72,"food",false,2,false,style);
    for(let i=0;i<b.pos.length;i+=3){
      const [u,y,z]=b.pos.slice(i,i+3),h=(y-.04)/1.15;
      assert.ok(Math.abs(u)<.494&&h>0&&h<=2.120001&&z>-.23&&z<-.152,JSON.stringify({u,h,z,name}));
      assert.ok(!(u>.22&&u<.395&&h>.922&&h<1.122));
    }
  }
  assert.ok(finishes.size>=4);
});

test("the same business can keep old wood, repaint or replace the door without moving its lock",()=>{
  for(const name of names){
    const style=smallKitchen(name), finishes=new Set<number>(), counts=new Set();
    for(const seed of [5,11,19,48,59,71,82,115]){
      const b=new Builder(0,0);
      shopDoor(b,plane,0,2.45,"food",false,seed,false,style);
      finishes.add(doorFinish("food",false,seed,style));
      counts.add(b.pos.length);
      for(let i=0;i<b.pos.length;i+=3){
        const u=b.pos[i],h=(b.pos[i+1]-.04)/1.15,z=b.pos[i+2];
        assert.ok(Math.abs(u)<.494&&h>0&&h<=2.120001&&z>-.23&&z<-.152);
        assert.ok(!(u>.22&&u<.395&&h>.922&&h<1.122));
      }
    }
    assert.ok(finishes.size>=2&&counts.size>=3,name);
  }
});

test("changing the service changes the stock while preserving the next shop",()=>{
  for(const [j,depth] of [.8,1.9,2.65,3.3,7.1].entries()){
    const states=new Set<number>();
    for(const name of ["川の料理",...names]){
      const b=new Builder(0,0),d=new Dice(155,j),plan={left:0,right:4,depth};
      room(b,wall,plan,0,2.8,"food",d,[],1,{name,passage:[0,1]});
      states.add(d.next());
      if(name==="立ち飲み")assert.ok(b.placed.every(p=>!/stool|table|chair/.test(p.piece)));
    }
    assert.equal(states.size,1);
  }
});

test("plates, rails and tap towers stay out of the entrance and inside the room",()=>{
  for(const [width,depth] of [[2.24,.8],[3.04,1.9],[3.9,3.1],[3.82,7.1],[5.32,6.4]])for(const name of names){
    const k=smallKitchen(name)!;
    const passage:[number,number]=[width-1,width];
    const area={left:0,right:width,depth},shop={name,passage},b=new Builder(0,0);
    const plan=cafePlan(area,k==="standing"?"coffee":"kissaten",passage);
    if(k==="standing"||k==="pub")tavern(b,plane,area,shop,2.79,plan,k==="standing");
    else diningRoom(b,plane,area,shop,2.79,k,plan);
    const check=(x:number,y:number,z:number)=> x>=-.001&&x<=width+.001&&y>=-.001&&y<=2.8&&z>=-depth-.001&&z<=-.257
      &&!(x>width-1&&-z<Math.min(plan.front,1.4,depth-.245)&&y<1.75);
    for(let i=0;i<b.pos.length;i+=3){
      const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
      if(!check(x,y,z))assert.fail(JSON.stringify({width,depth,k,x,y,z}));
    }
  }
});

test("rounded skirting is cut by the actual street position, including the closing span",()=>{
  const path=rail([[0,0],[5,0],[5,5],[0,5]],{closed:true,radius:.55});
  const along={...wall,w:5};
  for(const [i,f] of [along,{...along,x:5,tx:0,tz:1},{...along,x:5,z:5,tx:-1},{...along,z:5,tx:0,tz:-1}].entries()){
    for(const u of [.64,1.1,3.94]){
      const s=railStation(path,20,f,5*i,u);
      const hit=path.spans.some(([a,c])=>{
        const p=path.points[a],q=path.points[c];
        const w=q.at-p.at+(q.at<p.at?20:0);
        const t=(s-p.at)/w;
        if(w<=0||t<0||t>1)return false;
        return Math.hypot(p.x+t*(q.x-p.x)-f.x-u*f.tx,p.y+t*(q.y-p.y)-f.z-u*f.tz)<1e-6;
      });
      assert.ok(hit);
    }
  }
  assert.ok(insideStep(1,0,(x)=>({kind:1,height:-.226+.159*x})));
  assert.equal(insideStep(2,0,(x)=>({kind:1,height:-.15+.07*x})),undefined);
});

test("unique full shop names can be printed without changing the survey key",()=>{
  const name="Tomorrow and the day after",sign={x:0,z:1,text:name.slice(0,15)+"…",caption:""};
  const site:Observation={...sign,kind:"books",name};
  assert.equal(fullCaption(sign,"books",[site,{...site,name:name+"!",floor:"3"}]),name);
  assert.equal(fullCaption(sign,"books",[site,{...site,x:18,name:name+"!"}]),name);
  assert.equal(fullCaption(sign,"books",[site,{...site,name:name+"!"}]),undefined);
  assert.equal(fullCaption(sign,"books",[{...site,name:"No caption"}]),undefined);
  const key=sign.text;
  applyRegister([sign],[[0,key,0,10,"books",name]]);
  assert.equal(sign.caption,name);
  assert.equal(sign.text,key);
});

test("a long second skin keeps a shop opening when the shared end drifts, but not detached stonework",()=>{
  const shop={...wall,w:37},a=.009;
  const cuts=new Map<typeof shop,[number,number,number,number][]>([[shop,[[27,30,.025,2.55]]]]);
  const oblique={...shop,tx:Math.cos(a),tz:Math.sin(a),z:.018};
  const open=skirtingCuts(oblique,cuts);
  assert.equal(open.length,1);
  assert.ok(Math.abs(open[0][0]-27)<.003&&Math.abs(open[0][1]-30)<.003);
  assert.deepEqual(skirtingCuts({...oblique,z:.224},cuts),[]);
  assert.deepEqual(skirtingCuts({...oblique,tx:1,tz:0,z:.27},cuts),[]);
  const reverse={...oblique,x:oblique.tx*37,z:oblique.z+oblique.tz*37,tx:-oblique.tx,tz:-oblique.tz};
  assert.equal(skirtingCuts(reverse,cuts).length,1);
});
