import assert from "node:assert/strict";
import { test } from "node:test";
import { doorReservations, entryRoom, shopBays } from "../bake/city/doorway.ts";
import type { Rooms, ShopPlan } from "../bake/city/interior.ts";
import type { WallSurvey } from "../src/elevations.ts";
import { guideBay, showCases } from "../bake/city/exhibition.ts";
import { counterArea,menuStand } from "../bake/city/takeaway.ts";

type Pair=[number,number];
const facing=(from: Pair,width: number,angle: number,door: number):WallSurvey=>{
  const tx=Math.cos(angle),tz=Math.sin(angle);
  return {building:"Example", from,to:[from[0]+width*tx,from[1]+width*tz], width,tx,tz,
    pitch:1, base:0, door, bands:[[4.4,"lobby"]]};
};
const point=(p:WallSurvey,u:number,d:number):Pair=>[p.from[0]+u*p.tx+d*p.tz,p.from[1]+u*p.tz-d*p.tx];
function claim(w: WallSurvey,p: ShopPlan,margin=0){
  return (x:number,z:number)=>{
    const [a,c]=w.from,u=w.tx*(x-a)+w.tz*(z-c),d=w.tz*(x-a)-w.tx*(z-c);
    return u>p.left-margin && u<p.right+margin && d>0 && d<p.depth+margin;
  };
}

test("door leaves and reserved doorway use the same pane on a fitted wall",()=>{
  const front=facing([0,0],17.04,0.483,13.7),bays=shopBays(front).bays;
  const m=bays.find(b=>b.passage);
  assert.ok(m && m.passage);
  assert.equal(bays.filter(b=>b.passage).length,1);
  const [l,r]=m.passage, center=(l+r)/2;
  assert.ok(l<=13.7 && r>13.7);
  assert.ok(Math.abs(m.a+(m.index+0.5)*m.pitch-center)<1e-8);
  const keep=doorReservations([front]);
  assert.equal(keep(front).length,0);
  const [block]=keep(facing([0,0],8,0,2));
  assert.ok(block(...point(front,center,2.35)));
  assert.ok(!block(...point(front,center,-0.45)));
  assert.ok(!block(...point(front,center,2.96)));
  assert.ok(!block(...point(front,r+0.5,1.2)));
});

test("both sides of an obtuse shop corner retain doors in either order, without intersecting rooms",()=>{
  for(const turn of [0,1.52,-0.36])for(const backwards of [false,true]){
    const a=facing([1.59,-1.69],17.04,turn,13.7);
    const b=facing(a.to,19.19,turn-1.24,4.25);
    const walls=backwards?[a,b]:[b,a];
    const other=doorReservations(walls),held:Rooms=[];
    const clear: Rooms=[];
    for(const w of walls){
      const bay=shopBays(w).bays.find(b=>b.passage);
      assert.ok(bay?.passage);
      const f={x:w.from[0],z:w.from[1],tx:w.tx,tz:w.tz,nx:-w.tz,nz:w.tx};
      const plan=entryRoom(f,bay.a+0.04,bay.c-0.04,()=>true,[...held,...other(w)],bay.passage);
      assert.ok(plan && plan.depth>=1.6);
      assert.ok(plan.left<bay.passage[0]+0.049 && plan.right>bay.passage[1]-0.049);
      for(let i=0;i<=96;i++)for(let j=0;j<=44;j++){
        const xy=point(w,plan.left+(plan.right-plan.left)*i/96,plan.depth*j/44);
        assert.ok(!clear.some(r=>r(...xy)));
      }
      held.push(claim(w,plan,0.2));clear.push(claim(w,plan));
    }
  }
});

test("the accessible aisle of a gallery is free of merchandise and the counter leaves a landing",()=>{
  const plan={left:0,right:7,depth:3.5};
  const door:Pair=[2.1,3.8];
  assert.equal(showCases(plan,door).length,1);
  assert.equal(showCases(plan,undefined).length,1);
  for(const {l,r} of showCases(plan,door)){
    assert.ok(r-l<2.85 && l>=0 && r<=7 && (r<=door[0]-0.15 || l>=door[1]+0.15));
  }
  const a=counterArea(plan,door);
  assert.ok(a && a.depth>=1.29 && a.depth+0.69<plan.depth);
  assert.equal(showCases({...plan,depth:1.1},door).length,0);
  assert.equal(counterArea({...plan,depth:1.7},door),undefined);
  for (const left of [0.30,0.91,1.10,3.11]){
    const stand=menuStand({...plan,left},door);
    assert.ok(stand);
    assert.ok(stand.x-0.333>left && stand.x+0.333<plan.right);
    assert.ok(stand.x+0.333<door[0]-0.11 || stand.x-0.333>door[1]+0.11);
  }
  assert.equal(menuStand({...plan,left:1.83,right:4.12},door),undefined);
});

test("a guide occupies the spare pane without intersecting a showcase, including clipped corners",()=>{
  for(const left of [0.34,0.83,1.52,4.51])for(const right of [0.29,0.88,1.73,3.28]){
    const door:Pair=[left,left+1.77];
    const room={left:0,right:door[1]+right,depth:2.1};
    const guide=guideBay(room,door);
    if(Math.max(left,right)>0.84)assert.ok(guide);
    if(!guide)continue;
    const [a,c]=guide;
    assert.ok(a>=0 && c<=room.right && c-a>0.55);
    assert.ok(c<=door[0]-0.16 || a>=door[1]+0.16);
    for(const {l,r} of showCases(room,door))assert.ok(r<a-0.059 || l>c+0.059);
  }
});
