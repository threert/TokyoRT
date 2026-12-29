import { test } from "node:test";
import assert from "node:assert/strict";
import { CASE_DECK, CASE_WAX, CASE_PLATE, CASE_WOOD, layer } from "../bake/layers.ts";
import { CASE_GLASS } from "../src/glazing.ts";
import { Builder, look, type V3 } from "../bake/city/build.ts";
import { requestCase, installCases } from "../bake/city/food-case.ts";
import { localRays } from "../bake/city/close-shade.ts";
import { stripLight, receiver } from "../bake/city/strip-light.ts";
import { plateHeight, portion } from "../bake/city/machichuka.ts";
import { frame } from "../bake/city/shop-frame.ts";
import { PlacementTrace } from "../bake/city/placement.ts";
import type { Plane } from "../bake/city/text.ts";

const ceramic=look(0xf2ede0,CASE_PLATE,.26);
const dark=look(0x303030,layer.paint,.8);
test("each browned portion has a patch on the dish, a closed shell and continuous fitted normals",()=>{
  // Check both plates in dish coordinates before the rack tilts them.
  for(const id of [0,1]) {
    const b=new Builder(0,0);
    portion(b,{o:[0,0,0],tx:1,tz:0,nx:0,nz:1},0,0,0,id,0);
    const edges=new Map<number,number[]>(),adj=new Map<number,Set<number>>();
    for(let k=0;k<b.idx.length;k+=3) {
      const face=b.idx.slice(k,k+3);
      if(b.surf[4*face[0]+3]!==CASE_WAX||b.paint[4*face[0]+3]===0)continue;
      const [a,c,d]=face.map(i=>b.pos.slice(3*i,3*i+3));
      const [x,y,z]=c.map((n,i)=>n-a[i]),[u,v,w]=d.map((n,i)=>n-a[i]);
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-11);
      for(let i=0;i<3;i++){
        const s=face[i],t=face[(i+1)%3],key=Math.min(s,t)*b.pos.length+Math.max(s,t);
        if(!edges.has(key))edges.set(key,[]);
        edges.get(key)!.push(Math.sign(t-s));
        if(!adj.has(s))adj.set(s,new Set());
        adj.get(s)!.add(t);
      }
    }
    for(const [a,c,d] of edges.values())assert.ok(a!==0&&a===-c&&d===undefined);
    let pieces=0;
    for(const start of adj.keys()){
      let contact=0,peak=0;
      const queue=new Set([start]);
      for(const i of queue){
        for(const j of adj.get(i)!)queue.add(j);
        adj.delete(i);
        const [x,y,z]=b.pos.slice(3*i,3*i+3),gap=y-plateHeight(x,z);
        if(gap<=0)contact++;
        peak=Math.max(peak,gap);
        assert.ok(gap>=-.00014 && b.paint[i*4+3]<=200);
        assert.ok(Math.abs(1-Math.hypot(...b.nor.slice(3*i,3*i+3)))<1e-6);
      }
      assert.ok(peak>.027 && peak<.048 && contact>=8);
      pieces++;
    }
    assert.equal(pieces,6);
  }
});
test("the strip direction follows the cabinet, even at a distant cell origin",()=>{
  for(const theta of [.06,-.63,1.81,2.7]){
    const {at,p,b}=display(theta);
    const i=b.vertex(...at(.38,1.263,0),0,1,0,ceramic);
    // Use a piece below as a boundary for the acceleration structure.
    b.quad(at(-.5,.7,-.2),at(.5,.7,-.2),at(.5,.7,.2),at(-.5,.7,.2),dark);
    stripLight(b,p,0,i);
    const x=b.paint[4*i+1]/127.5-1,z=b.paint[4*i+2]/127.5-1;
    assert.ok(x*p.tx+z*p.tz<-.11 && 1-Math.abs(x)-Math.abs(z)>.31);
    assert.ok(b.uv[2*i]>.12);
  }
});
function display(angle:number){
  const b=new Builder(1216,-3712),c=Math.cos(angle),s=Math.sin(angle);
  const p:Plane={o:[1217,16.15,-3709],tx:c,tz:-s,nx:s,nz:c};
  const {at}=frame(b,p);
  return {at,p,b};
}

test("two-sided local rays stop at a blocker, not its bounding volume or a surface behind the lamp",()=>{
  const b=new Builder(0,0);
  b.quad([-.03,.1,-.1],[.03,.1,-.1],[.03,.1,.1],[-.03,.1,.1],dark);
  const hit=localRays(b,0)!;
  assert.equal(hit(.01,0,0,0,1,0,.6),.1);
  assert.equal(hit(.01,0,0,0,1,0,.04),.04);
  assert.equal(hit(.04,0,0,0,1,0,.6),.6);
  assert.equal(hit(.01,.2,0,0,-1,0,.6),.1);
  assert.equal(hit(0,.1,0,0,-1,0,.25),.25);
  assert.equal(localRays(b,b.idx.length),undefined);
});

test("short visibility rays agree with nearest-hit rays across tree splits in either direction",()=>{
  const b=new Builder(0,0);
  for(let i=1;i<=22;i++){
    const y=i*.04;
    b.quad([-.1,y,-.1],[.1,y,-.1],[.1,y,.1],[-.1,y,.1],dark);
  }
  const ray=localRays(b,0)!;
  for(const up of [-1,1])for(const x of [-.103,-.057,.039,.102])for(const d of [.015,.143,.72,2]){
    const y=up>0?0:1;
    const distance=ray(x,y,.021,0,up,0,d);
    const expected=Math.abs(x)>.1?d:Math.min(d,up>0?.04:.12);
    assert.ok(Math.abs(distance-expected)<1e-9);
    assert.equal(ray.face()>=0,distance<d);
    assert.equal(ray(x,y,.021,0,up,0,d,true)<d,distance<d);
  }
});

test("a strip illuminates an upward dish, leaves a penumbra and cannot pass through an opaque shelf",()=>{
  function light(angle:number,end:number){
    const {b,p,at}=display(angle);
    const pos=at(0,1.263,0);
    const i=b.vertex(...pos,0,1,0,ceramic);
    const under=b.vertex(...pos,0,-1,0,ceramic);
    const y=end<-.49?1.55:1.39;
    b.quad(at(-.51,y,-.24),at(.51,y,-.24),at(.51,y,.24),at(-.51,y,.24),dark);
    if(end<.5&&end>-.49){
      b.idx.length=0;
      b.quad(at(-.51,y,-.24),at(end,y,-.24),at(end,y,.24),at(-.51,y,.24),dark);
    }
    stripLight(b,p,0,0);
    assert.equal(b.uv[2*under],0);
    return b.uv[2*i]**2;
  }
  const full=light(0,-1),half=light(0,0);
  assert.ok(full>.029&&full<.12);
  assert.ok(half>full*.40&&half<full*.60);
  assert.equal(light(0,.51),0);
  for(const turn of [.12,-1.31,2.36,Math.PI])assert.ok(Math.abs(light(turn,0)-half)<1e-7);
});

test("subdivision preserves the surface, outward normal and winding",()=>{
  const {b,p,at}=display(.248);
  receiver(b,at(-.5,1,.1),[p.tx,0,p.tz],[0,1,0],[p.nx,0,p.nz],8,5,ceramic);
  assert.equal(b.idx.length,8*5*6);
  assert.equal(b.pos.length,9*6*3);
  for(let i=0;i<b.idx.length;i+=3){
    const [a,d,e]=b.idx.slice(i,i+3).map(j=>b.pos.slice(3*j,3*j+3));
    const u=d.map((v,k)=>v-a[k]),v=e.map((q,k)=>q-a[k]);
    const dot=(u[1]*v[2]-u[2]*v[1])*p.nx+(u[0]*v[1]-u[1]*v[0])*p.nz;
    assert.ok(Math.abs(dot-1/40)<1e-9);
  }
});

function pavement(slope:number,span:number){
  const b=new Builder(0,0),pt=(x:number,z:number):V3=>[2+x,10+slope*x,3+z];
  b.quad(pt(-span,1),pt(span,1),pt(span,-1),pt(-span,-1),dark);
  b.put("shop.case",2,10,3);
  return b;
}
test("a failed support test or a cleared stand cannot leave orphan glass or lights",()=>{
  for(const [slope,span,title,removed] of [[.16,1,"餃子",false],[0,.35,"餃子",false],
    [0,1,"食堂",false],[0,1,"餃子",true]] as const){
    const b=pavement(slope,span);
    requestCase(b,title);
    if(removed)b.placed.pop();
    installCases(b,b.idx.length);
    assert.equal(b.cases.length,0);
    assert.equal(b.placed.length,removed?0:1);
    assert.equal(b.smallShadows.length,0);
  }
});

test("a supported cabinet stays level and provides only finite transfer and three low-reflection panes",()=>{
  const b=pavement(.043,1),from=b.idx.length;
  const trace=b.trace=new PlacementTrace();
  trace.tag(b.placed,0,{stage:"building",building:101,tenant:{name:"餃子",trade:"takeaway",sign:"generated",front:"corner"}});
  requestCase(b,"手包み餃子");
  b.put("in.stool",1,10,1);
  trace.tag(b.placed,1,{stage:"building",building:102});
  installCases(b,from);
  installCases(b,from);
  assert.equal(b.cases.length,1);
  assert.ok(Math.abs(b.cases[0][2]-10-.043*.461)<1e-7);
  assert.equal(b.placed.length,4);
  for(const g of b.placed.slice(1))assert.ok(g.piece==="glass.pane" && g.tint===CASE_GLASS);
  assert.deepEqual(b.smallShadows,[[from,b.idx.length]]);
  trace.finish(b.placed);
  const report=trace.records(0,0);
  assert.ok(report.slice(1).every(p=>p.building===101&&p.tenant?.name==="餃子"&&!p.movedFrom));
  assert.equal(report[0].building,102);
  assert.equal(report[0].tenant,undefined);
  assert.ok(b.pos.every(Number.isFinite)&&b.nor.every(Number.isFinite));
  assert.ok(b.idx.every(i=>i>=0&&i<b.pos.length/3));
  for(const l of [CASE_DECK,CASE_PLATE,CASE_WOOD,CASE_WAX]){
    const at=b.uv.filter((_,i)=>b.surf[(i>>1)*4+3]===l);
    assert.ok(at.length>0&&at.every(v=>v>=0&&v<=1));
    assert.ok(at.some((v,j)=>j%2===0&&v>.1));
    assert.ok(at.some((v,j)=>j%2===0&&v<.01));
  }
});
