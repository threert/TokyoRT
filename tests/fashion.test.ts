import {test} from "node:test";
import assert from "node:assert/strict";
import {showcases,standPlacement,rackRuns,windowShade,caseShade,contact} from "../bake/city/display-light.ts";
import {adWindow,obscures,campaignCard} from "../bake/city/window-ad.ts";
import {floorShade} from "../bake/city/studio-plan.ts";
import {look} from "../bake/city/build.ts";
import {INDOOR,EMISSIVE,SIGN,GLASS} from "../bake/layers.ts";
import {collection,collectionSeed,fashionShop} from "../bake/city/fashion.ts";
import {room} from "../bake/city/interior.ts";
import {Builder} from "../bake/city/build.ts";
import {Dice} from "../bake/city/data.ts";
import type {ShopWindow} from "../bake/city/merchandise.ts";
const wall={x:0,z:0,tx:1,tz:0,nx:0,nz:1};
const plane={...wall,o:[128,0,-192] as [number,number,number]};
const names=["TAILOR 88","きもの","VINTAGE No.9","帽子屋","WEAR","ジーンズ","洋品店"];
test("Japanese stock names survive suffixes and do not turn socks into footwear",()=>{
  for(const name of ["靴","鶴亀靴","靴結"])assert.equal(collection(name),"shoes");
  for(const name of ["靴下","靴修理"])assert.notEqual(collection(name),"shoes");
  assert.deepEqual(names.map(collection),["tailor","wrap","vintage","hats","coat","denim","coat"]);
});

test("windows, side rails and bags remain inside the lease and leave room to enter",()=>{
  for(const walkLighting of [false,true])
  for(const width of [1,1.87,2.35,3.86,6.44,9.7])
  for(const depth of [.7,.95,1.5,1.85,2.7,4.3,7.1])
  for(const name of names){
    const plan={left:2.3,right:width+2.3,depth};
    const passage:[number,number]|undefined=width===1||depth<1.004?undefined:
      width<3?[plan.right-1,plan.right]:[plan.left+.24,plan.left+1.7];
    const win:ShopWindow={name,passage,tenant:name==="WEAR"?"clothes":undefined};
    const b=new Builder(128,-192);
    b.walkLighting=walkLighting;
    fashionShop(b,plane,plan,2.27,win);
    assert.equal(b.rooms.length,1);
    const tag=JSON.stringify({width,depth,name});
    assert.ok(b.idx.length/3<17500,tag+" triangles "+b.idx.length/3);
    if(!passage)assert.ok(b.pos.length>0,tag);
    for(let i=0;i<b.pos.length;i+=3){
      const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
      if(!(x>=plan.left&&x<=plan.right&&y>=-.001&&y<2.271&&z>=-depth&&z<=-.275))
        assert.fail(tag+JSON.stringify({x,y,z}));
      if(passage&&z> -1.18&&x>=passage[0]&&x<=passage[1])
        assert.fail("door "+tag+JSON.stringify({x,y,z}));
    }
  }
});

test("changing a clothing collection including shoes preserves the next shop",()=>{
  for(const [j,depth] of [.8,1.9,2.65,3.3,7.1].entries()){
    const states=new Set<number>();
    for(const name of ["鶴亀靴",...names]){
      const b=new Builder(0,0),d=new Dice(155,j),plan={left:0,right:4,depth};
      room(b,wall,plan,0,2.8,"clothes",d,[],1,{name,passage:[0,1]});
      states.add(d.next());
      assert.ok(b.placed.every(p=>!/^in\.(mannequin|rack)/.test(p.piece)));
    }
    assert.equal(states.size,1);
  }
});

test("same brand presents distinct looks without rerolling the display across a pane",()=>{
  const line:ShopWindow={name:"TAILOR",tenant:"clothes"};
  assert.equal(collectionSeed(line,73,0),collectionSeed(line,12,0));
  const set=new Set<number>();
  for(const order of [0,1])for(let item=0;item<3;item++)
    set.add(collectionSeed({...line,order},73,item));
  assert.equal(set.size,6);
});

test("sightlines cover the shoulder of the garment and the handbag while leaving space elsewhere",()=>{
  const api={left:0,right:3.13,depth:7.1};
  const win:ShopWindow={name:"WEAR",passage:[2.04,3.04],panes:[{start:.065,pitch:1.975,count:1}]};
  const ad=adWindow(api,win,plane,2.47)!;
  const views=showcases(api,win);
  assert.equal(views.length,1);
  const {form,bag}=standPlacement(views[0],true);
  assert.ok(bag!==undefined);
  assert.ok(obscures(ad,form-.673,.33,.5)&&obscures(ad,bag+.525,.33,.5));
  assert.ok(!obscures(ad,form-1.85,.33,.5));
  assert.ok(!obscures(undefined,bag,.33,.5));
  const b=new Builder(128,-192);
  assert.ok(campaignCard(b,ad,.47,"新作入荷"));
  assert.ok(!campaignCard(b,ad,5.47,"SALE"));
  assert.ok(b.idx.length>0);
  for(let i=0;i<b.pos.length;i+=3){
    const [u,y,z]=b.pos.slice(i,i+3);
    assert.ok(u>.095&&u<2&&y>1.85&&y<2.25&&z<-.245&&z>-.267);
  }
  const shade=windowShade(api,win,true,false);
  for(const p of [form,bag])assert.ok(floorShade(shade,p,.62)<.5);
  for(const u of rackRuns(api))
    assert.ok(floorShade(shade,u.x-u.side*.26,u.depth)<.6);
  assert.equal(floorShade(shade,2.49,.71),1);
  assert.equal(floorShade(caseShade(api,win),2.49,.74),1);
});

test("contact shading preserves signs, lamps, glass and geometry",()=>{
  const b=new Builder(128,-192);
  for(const i of [INDOOR,EMISSIVE,SIGN,GLASS])
    b.vertex(129,.02,-193,0,0,1,look(0xc89678,i));
  const before=[...b.surf],pos=[...b.pos];
  contact(b,0,plane,{left:0,right:3,depth:6});
  assert.ok(b.surf[0]<before[0]);
  assert.deepEqual(b.surf.slice(3),before.slice(3));
  assert.deepEqual(b.pos,pos);
});
