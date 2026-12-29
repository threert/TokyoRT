import {test} from "node:test";
import assert from "node:assert/strict";
import {Builder} from "../bake/city/build.ts";
import {cafe} from "../bake/city/cafe.ts";
import {cafeKind,cafePlan,type CafeKind} from "../bake/city/cafe-plan.ts";
import {tradeOf} from "../bake/city/interior.ts";
import {boardOf} from "../bake/city/stands.ts";
import {floorShade} from "../bake/city/studio-plan.ts";

const types:CafeKind[]=["coffee","kissaten"];
const widths=[.83,1.1,1.63,1.67,2.21,2.72,2.94,3.77,4.86,6.55,7.8];
const depths=[.7,1.1,1.5,1.9,2.3,2.7,3.1,3.5,3.9,4.3,5.1,6.3,7.1];
const doors=(a:number,w:number):([number,number]|undefined)[]=>[
  undefined,[a,a+1],[a+w-1,a+w],[a+w/2-.81,a+w/2+.81]
];

test("coffee signs keep a matching business without claiming internet or animal cafes",()=>{
  for(const name of ["喫茶", "月喫茶", "珈琲まるや","CAFE 88","Cafe No.9","COFFEE","コーヒー","ＣＡＦＥ","カフェ"]){
    assert.ok(cafeKind(name));
    assert.equal(tradeOf(name),"food");
    assert.equal(boardOf("food",name),"prop.aboard2",name);
  }
  for(const name of ["漫画喫茶","ネットカフェ","猫カフェ","メイドカフェ","CAFETERIA","居酒屋","焼鳥","牛丼","パスタ","BOOKS"])
    assert.equal(cafeKind(name),undefined);
});

test("window seats clear the whole entrance and leave a cross aisle before the till",()=>{
  for(const kind of types)for(const w of widths)for(const depth of depths){
    const left=1.97,right=left+w;
    for(const door of doors(left,w)){
      const plan=cafePlan({left,right,depth},kind,door);
      for(const [i,u] of plan.units.entries()){
        const a=u.x-u.width/2,c=u.x+u.width/2;
        const z=u.depth-u.length/2,Z=u.depth+u.length/2;
        assert.ok(a>=left+.07 && c<=right-.07);
        assert.ok(z>.29 && Z<depth-.039);
        if(u.kind!=="service"&&door)
          assert.ok(c<=door[0]-.07||a>=door[1]+.07);
        if(u.kind==="service")assert.ok(depth-Z>=.9 && z>=1.39);
        if(u.seats || u.kind==="case" && plan.units.some(q=>q.kind==="service"))assert.ok(plan.front-Z>.85);
        if(depth<=1.5)assert.equal(u.kind,"case");
        assert.ok(floorShade(plan.shading,u.x,u.depth)<1);
        for(const q of plan.units.slice(0,i)){
          const du=Math.abs(q.x-u.x)-(q.width+u.width)*.5;
          const dz=Math.abs(q.depth-u.depth)-(q.length+u.length)*.5;
          assert.ok(Math.max(du,dz)>.015);
        }
      }
    }
  }
});

test("shallow displays, rail seats and booths have bounded geometry and a ceiling support",()=>{
  const p={o:[0,0,0] as [number,number,number],tx:1,tz:0,nx:0,nz:1};
  for(const kind of types)for(const width of [.9,1.64,2.9,4.52,6.8])for(const depth of [.7,1.5,3.1,4.7,7.1]){
    const left=.27,right=width+left;
    for(const passage of [undefined,[left,left+1] as [number,number]]){
      const area={left,right,depth},q=cafePlan(area,kind,passage),b=new Builder(0,0);
      cafe(b,p,area,2.74,kind,q,{name:"CAFE",passage});
      assert.ok(b.pos.length && b.idx.length/3<22000);
      assert.equal(b.rooms.length,1);
      for(let i=0;i<b.pos.length;i+=3){
        const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2];
        if(!(x>=left && x<=right&&y>=-.001&&y<=2.741&&z>=-depth&&z<=-.27)){
          assert.fail(JSON.stringify({kind,width,depth,passage,x,y,z}));
        }
      }
    }
  }
});
