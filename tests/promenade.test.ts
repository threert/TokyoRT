import test from "node:test";
import assert from "node:assert/strict";
import { Promenades, promenadeRise, promenadeWidth, pedestrianPaths } from "../src/promenade.ts";
import { Net, SHARED, WALK } from "../src/net.ts";
import { Crowd } from "../src/crowd.ts";

test("changing the way's segmentation leaves the street level and brick direction alone", () => {
  const a = new Promenades([[0,0,0,31]]);
  const b = new Promenades([[0,0,0,2,0,4,0,12,0,12,0,30,0,31]]);
  for (let z=-10;z<=41;z+=0.25) for (const x of [-6,-4,0,5.5,6]){
    assert.ok(Math.abs(a.lift(x,z)-b.lift(x,z))<1e-7);
    if (a.lift(x,z)>0) assert.equal(a.bond(x,z),b.bond(x,z));
  }
});

test("pedestrian paving tapers into crossings and leaves the adjacent carriageway intact",()=>{
  const p = new Promenades(pedestrianPaths([{ways:[{pts:[-29,0,0,0,24,0]},{pts:[0,1,0,18]}]}]));
  assert.equal(p.lift(0,0),promenadeRise);
  assert.equal(p.lift(0,2),promenadeRise);
  assert.equal(p.lift(-20,3.7),promenadeRise);
  assert.equal(p.lift(-20,promenadeWidth),0);
  assert.equal(p.lift(-29,0),0);
  assert.equal(p.lift(23,0),0);
  assert.ok(p.lift(21,0)>0 && p.lift(21,0)<promenadeRise);
  assert.ok(p.lift(-18,5)>0 && p.lift(-18,5)<promenadeRise);
  assert.ok(p.bond(-8,0)>0);
  assert.equal(p.lift(42,-100),0);
});

test("the new level never comes above the side pavement",()=>{
  const a = new Promenades([[14,35,4,35,2,31,-4,29,-8,23,-8,4]]);
  for(let x=-20;x<20;x+=0.125) for(let z=0;z<45;z+=0.25) {
    const y = a.lift(x,z);
    assert.ok(y>=0 && y<0.15);
    assert.ok(Math.abs(y-a.lift(x+0.05,z))<0.007);
  }
});

test("positions by arclength stay on the same street through survey cuts and repeated vertices",()=>{
  const a = new Promenades([[4,0,4,100,14,100]]);
  const b = new Promenades([[4,0,4,3,4,24,4,24,4,79,4,100,11,100,14,100]]);
  const u=a.access(4,43,90)!, v=b.access(4,43,90)!;
  assert.ok(u.strength>0.85 && v.strength===u.strength);
  assert.equal(a.access(47,40,90),undefined);
  for (let i=0;i<=100;i++) {
    const p=u.point(i/100,1.1), q=v.point(i/100,1.1);
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-7);
    assert.equal(p.tx,q.tx);
    assert.equal(p.tz,q.tz);
  }
});

test("pedestrians start on the right level and new arrivals stay outside the near view",async()=>{
  const bounds={x0:5040,z0:-7020,w:240,h:240};
  const x=5160,z=-6900;
  const netData={
    nodes:[],edges:[],signals:[],promenades:[[x-110,z,x+110,z]],
    terrain:{...bounds,w:2,h:2,step:240,min:22,max:22},
    walk:bounds,tops:{...bounds,step:1}
  };
  const walk=new Uint8Array(240*240);
  for(let j=0;j<240;j++)for(let i=0;i<240;i++) {
    const d=Math.abs(j+0.5-120);
    walk[j*240+i]=d<2 ? SHARED : d<4 || d>=17&&d<23 ? WALK : 0;
  }
  const files:Record<string,Uint8Array>={"terrain.bin":new Uint8Array(8),"walk.bin":walk,"tops.bin":new Uint8Array(240*240)};
  const net=await Net.load("city",true,async path=>({
    json:async()=>netData,arrayBuffer:async()=>files[path.split("/").at(-1)!].slice().buffer
  }));
  assert.equal(net.height(x,z),22+promenadeRise);
  assert.equal(net.height(x,z+3),22);
  const people=new Crowd(net,[{speed:1.25,seconds:0.87}],160,95);
  people.update(x,z,0);
  const live=people.people.filter(p=>p.live), local=live.filter(p=>Math.abs(p.z-z)<4);
  assert.ok(local.length>12 && local.some(p=>Math.cos(p.heading)>0.8) && local.some(p=>Math.cos(p.heading)<-0.8));
  for (const p of live) {
    const floor=net.height(p.x,p.z)+(net.kind(p.x,p.z)===WALK ? .15 : 0);
    assert.ok(Math.abs(p.y-floor)<.01);
  }
  for(const p of local.slice(0,6))p.live=false;
  const away=people.people.filter(p=>!p.live);
  people.update(x,z,1/60);
  assert.ok(away.some(p=>p.live));
  for (const p of away) if(p.live)assert.ok(Math.hypot(p.x-x,p.z-z)>95*.7);
});
