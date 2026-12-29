import {test} from "node:test";
import assert from "node:assert/strict";
import {applyRegister,matchTenant,tagTenant,tenantTrade,type Observation,type Tenant} from "../bake/city/tenants.ts";
import {Builder} from "../bake/city/build.ts";
import {emptyUnit,floorGuide} from "../bake/city/ground-lobby.ts";
import {diningRoom} from "../bake/city/meal-counter.ts";
import {florist} from "../bake/city/florist.ts";
import {giftShop} from "../bake/city/gifts.ts";
import {accessoryShop} from "../bake/city/accessories.ts";
import {boardOf} from "../bake/city/stands.ts";
import {cafeKind,cafePlan} from "../bake/city/cafe-plan.ts";
import {serviceOf} from "../bake/city/studio-plan.ts";
import {goodsOf} from "../bake/city/merchandise.ts";
import {footwear} from "../bake/city/shoes.ts";
import {cuisine} from "../bake/city/samples.ts";

test("only a matching ground business may populate the room",()=>{
  const here={x:12,z:-5},spot:Observation={x:18,z:-8,kind:"hair"};
  assert.equal(matchTenant(here,[spot]),"hair");
  for(const floor of ["0","0.0","0-2","-1;0","0;1"])
    assert.equal(matchTenant(here,[{...spot,floor}]),"hair");
  assert.equal(matchTenant(here,[{...spot,floor:"-1"}]),"basement");
  for(const floor of ["-2","2","1;2","0.5","B1","roof"])
    assert.equal(matchTenant(here,[{...spot,floor}]),undefined);
  assert.equal(matchTenant(here,[{...spot,x:28.01,z:-5}]),undefined);
  assert.equal(matchTenant(here,[spot,{...spot,x:13,kind:"coffee"}]),undefined);
  assert.equal(matchTenant(here,[spot,{...spot,floor:"2",kind:"coffee"}]),"hair");
});

test("a moved, renamed or reindexed sign never inherits the previous store",()=>{
  const a:{text:string;x:number;z:number;tenant?:Tenant}={text:"Home",x:12.123,z:-9.751};
  const b={...a,text:"Elsewhere"};
  applyRegister([a,b],[[1,"Home",121,-98,"clothes"],[0,"Home",121,-99,"coffee"],[2,"Home",121,-98,"diner"]]);
  assert.ok(!a.tenant && !b.tenant);
  applyRegister([a,b],[[0,"Home",121,-98,"hair"]]);
  assert.equal(a.tenant,"hair");
});

test("one observation chooses a trade and the corresponding fittings",()=>{
  assert.equal(tagTenant({shop:"vacant"}),"vacant");
  assert.equal(tagTenant({shop:"hairdresser",disused:"yes"}),undefined);
  assert.equal(tagTenant({shop:"toString"}),undefined);
  assert.equal(tagTenant({shop:"beauty",beauty:"nails"}),"nails");
  assert.equal(tagTenant({amenity:"restaurant",cuisine:"noodle;ramen"}),"ramen");
  const shop={name:"SKY",shop:"hairdresser"};
  const id=tagTenant(shop)!;
  assert.equal(tenantTrade(id),"salon");
  assert.equal(serviceOf(shop.name,id),"hair");
  assert.equal(boardOf("salon",shop.name,id),"prop.aboard4");
  assert.equal(cafeKind("BEANS","coffee"),"coffee");
  assert.equal(cafeKind("猫カフェ","coffee"),undefined);
  assert.equal(boardOf("food","BEANS","coffee"),"prop.aboard2");
  assert.equal(goodsOf("FAMILY","care"),"care");
  assert.ok(footwear("SPRING","shoes"));
  assert.equal(cuisine("MIRAI","ramen"),"ramen");
  assert.equal(cuisine("つけ麺","diner"),"ramen");
});

test("unlet, basement and small-item displays stay behind the glass and inside the allocated shop",()=>{
  for(const width of [1,1.87,2.35,3.86,6.44])for(const depth of [.7,1.5,2.7,4.3,7.1]){
    const area={left:0,right:width,depth};
    const p={o:[128,0,-192] as [number,number,number],tx:1,tz:0,nx:0,nz:1};
    for(const passage of [undefined,[0,1] as [number,number],[width-1,width] as [number,number]])
    for(const kind of ["jewels","optics","basement","vacant","treats","bakery","diner","burgers","sushi","flowers"] as const){
      const b=new Builder(128,-192),win={passage,name:"サンプル",tenant:kind};
      if(kind==="vacant")emptyUnit(b,p,area,2.27);
      else if(kind==="basement")floorGuide(b,p,area,2.27,win);
      else if(kind==="treats"||kind==="bakery")giftShop(b,p,area,2.27,win,kind==="bakery");
      else if(kind==="diner"||kind==="burgers"||kind==="sushi")diningRoom(b,p,area,win,2.27,kind,cafePlan(area,kind==="burgers"?"coffee":"kissaten",passage));
      else if(kind==="flowers")florist(b,p,area,2.27,win);
      else accessoryShop(b,p,area,2.27,win,kind);
      assert.equal(b.rooms.length,1);
      assert.ok(b.idx.length/3<17500);
      if(!passage)assert.ok(b.idx.length>0);
      for(let i=0;i<b.pos.length;i+=3){
        const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
        if(!(x>=-1e-6&&x<=width+1e-6&&y>=-.001&&y<2.271&&z>=-depth&&z<=-.275)){
          assert.fail(JSON.stringify({kind,width,depth,passage,x,y,z}));
        }
      }
    }
  }
});
