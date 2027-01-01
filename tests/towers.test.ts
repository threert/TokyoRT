import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Vector3, Triangle } from "three";
import { siteRoofLights, type RoofLight } from "../src/rooflights.ts";
import { towerMesh } from "../bake/towers/model.ts";
import { survey, station, type District, type Tower } from "../bake/towers/survey.ts";
import { cladding } from "../bake/towers/cladding.ts";
import { offices } from "../bake/towers/interiors.ts";
import { writeTowers } from "../bake/towers/pack.ts";

const sample:Tower={
  x:31,z:18,base:14,top:110,floor:4,first:30,family:2,seed:19,name:"test",
  faces:[{x:30,z:17,nx:.6,nz:.8,width:24,panels:[
    [[[0,30],[24,30],[24,79],[14,79],[14,106],[0,106]],
      [[5,51],[5,58],[10,58],[10,51]]],
  ]}],
};
function validate(t:Tower) {
  const m=towerMesh(t),p=m.position,I=m.index,S=m.surf!,F=m.paint!;
  assert.equal(m.normal.length,p.length);
  assert.equal(m.uv!.length*3,p.length*2);
  assert.equal(S.length*3,p.length*4);
  assert.equal(F.length,S.length);
  assert.ok(m.uv!.every(v=>Number.isFinite(v)&&Math.abs(v)<4));
  assert.ok(p.every(Number.isFinite));
  const u=new Vector3(),v=new Vector3(),w=new Vector3(),n=new Vector3(),q=new Vector3(),tri=new Triangle();
  let glass=0,previous=-1,count=0;
  for(let i=0;i<I.length;i+=3) {
    const a=I[i],b=I[i+1],c=I[i+2],kind=S[a*4+3];
    assert.ok(kind===S[b*4+3]&&kind===S[c*4+3]);
    assert.equal(F[a*4],t.family);
    tri.set(u.fromArray(p,a*3),v.fromArray(p,b*3),w.fromArray(p,c*3));
    assert.ok(tri.getArea()>1e-7);
    assert.ok(tri.getNormal(n).dot(q.fromArray(m.normal,a*3))>.995);
    if(!kind)glass+=tri.getArea();
    if(kind!==previous)count++;
    previous=kind;
  }
  assert.ok(count>2);
  return glass;
}
test("a set-back and a hole stay open after triangulation at an oblique heading",()=>{
  assert.ok(Math.abs(validate(sample)-(24*49+14*27-5*7))<.005);
  assert.deepEqual(towerMesh(sample),towerMesh(sample));
});
test("procedural interior sheets are stable and keep a separate near layer",()=>{
  const a=offices(),b=offices();
  assert.deepEqual(a.data,b.data);
  assert.equal(a.data.length,4*a.width*a.height*a.count);
  let covered=0,lit=0;
  for(let k=0;k<a.data.length;k+=4) {
    const alpha=a.data[k+2];
    assert.ok(alpha===0||alpha===255);
    if(alpha===0)assert.equal(a.data[k+1],0);
    if(alpha)covered++;
    if(a.data[k]>180)lit++;
  }
  assert.ok(covered>a.data.length*.01 && lit>500);
});
test("a tower virtual pack has contiguous byte offsets and local centres",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"towers-"));
  try{
    const b={...sample,x:-12,name:"second",family:4};
    const pack=await writeTowers([sample,b],dir);
    assert.equal(pack.meshes[0].offset,0);
    assert.equal(pack.meshes[1].offset,pack.meshes[0].bytes);
    const meta=pack.user as {origins:number[][]};
    assert.deepEqual(meta.origins,[[31,18],[-12,18]]);
    assert.equal(readFileSync(join(dir,pack.file)).length,pack.meshes.reduce((n,m)=>n+m.bytes,0));
    assert.equal(JSON.parse(readFileSync(join(dir,"towers.json"),"utf8")).meshes[0].steps.length,1);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
const area="data/city/tiles/shibuya";
test("station survey preserves street level, face normals, gaps and raw material indices",{skip:!existsSync(join(area,"manifest.json"))},()=>{
  const plans=survey(area);
  assert.ok(plans.length>=6);
  for(const name of ["Mark","Stream","Sakura","Square","Hikarie"])assert.equal(plans.filter(t=>t.name===name).length,1);
  for(const plan of plans){
    for(const f of plan.faces){
      assert.ok(Math.abs(Math.hypot(f.nx,f.nz)-1)<.00001);
      assert.ok(f.panels.flat(2).every(([x,y])=>x>=-.001&&x<=f.width+.001&&y>=plan.base+11.998));
    }
    assert.ok(validate(plan)>1);
  }
});

test("lighting correction only relocates a measured beacon, preserving animation phase",()=>{
  const data=new Float32Array([11,12,13,.9,11,12,13,.3,11,12.01,13,.2]);
  const lights:RoofLight[]=[[11,12,13,103.5,91,56]];
  const before=data.slice();
  assert.equal(siteRoofLights(data,[{beacons:[4,2]}],lights),1);
  assert.deepEqual(data.slice(0,4),before.slice(0,4));
  assert.deepEqual(Array.from(data.slice(4,7)),[103.5,91,56]);
  assert.deepEqual(data.slice(7),before.slice(7));
  assert.equal(siteRoofLights(data,[{beacons:[4,2]}],lights),0);
});
test("roof equipment is deterministic, sits on the original units and carries a lens",()=>{
  const test:Tower={...sample,plant:[{piece:"roof.condenser",x:32,z:19,y:107,turn:.45,width:1.2,depth:.75,height:1.7}],
    beacons:[{foot:109,light:[20,112,17,33,110.85,19]}]};
  validate(test);
  const m=towerMesh(test),k=towerMesh(sample).position.length/3;
  assert.ok(m.surf!.some((tag,i)=>i%4===3&&tag===9));
  assert.ok(m.surf!.some((tag,i)=>i%4===3&&tag===10));
  let found=false;
  for(let j=k;j<m.position.length/3;j++){
    const y=m.position[j*3+1];
    assert.ok(y>=106.95&&y<=111.01);
    if(y>110.9)found=true;
  }
  assert.ok(found);assert.deepEqual(towerMesh(test),m);
});
test("each surveyed tower keeps nearby light fixtures on a roof", {skip:!existsSync(join(area,"manifest.json"))},()=>{
  const all=survey(area), lamps=all.flatMap(t=>t.beacons??[]);
  assert.ok(lamps.length>=10);
  assert.equal(new Set(lamps.map(l=>l.light.slice(0,3).join("/"))).size,lamps.length);
  for(const t of all)for(const {foot,light} of t.beacons??[]){
    assert.ok(foot>=t.top-9.001&&foot<=t.top+1);
    assert.ok(light[4]>foot&&light[4]-foot<4.32);
  }
});

test("tower schedules reject broken geometry parameters before opening the survey", () => {
  assert.throws(() => survey("", { centre: [2,3], radius: -1 }), /radius/);
  assert.throws(() => survey("", []), /district/);
  const spec = { ...station.landmarks![0], floor: 0 };
  assert.throws(() => survey("", { ...station, landmarks: [spec] }), /schedule/);
  assert.throws(() => survey("", { ...station, landmarks: [{ ...spec, floor: 4, family: 9 }] }), /schedule/);
});

test("overlapping districts emit each measured surface once and prefer a named design",
  { skip: !existsSync(join(area,"manifest.json")) }, () => {
    const main = station.landmarks![0];
    const d: District = { centre: main.centre, radius: 12 };
    const a = survey(area, [d, d, station, d]);
    const b = survey(area, station);
    assert.deepEqual(a, b);
    assert.equal(a.filter(t => t.name === main.name).length, 1);
  });

const centre = "data/city/tiles/centre";
test("a second district gets usable high-rise geometry without landmark entries",
  { skip: !existsSync(join(centre, "manifest.json")) }, () => {
    const plan: District = JSON.parse(readFileSync(new URL("../bake/towers/nishi-shinjuku.json", import.meta.url), "utf8"));
    const towers = survey(centre, plan);
    assert.ok(towers.length >= 10);
    assert.ok(new Set(towers.map(t => t.family)).size >= 3);
    assert.ok(new Set(towers.map(t => t.cladding?.profile)).size >= 3);
    const [x,z] = plan.centre;
    for (const t of towers) {
      assert.ok(t.name.startsWith("High-"));
      assert.ok(Math.hypot(t.x-x,t.z-z) <= plan.radius+.002);
      assert.ok(t.faces.every(f=>f.panels.flat(2).every(p=>p[1]>=t.base+11.998)));
      assert.ok(validate(t) > 1);
    }
  });

test("survey materials respect occupancy, warm stone and cool cladding cues", () => {
  const office = { height: 114, usage: 401, hint: 0x80bc9472 };
  assert.equal(cladding(office, 51).profile, "bronze");
  assert.equal(cladding({ ...office, usage: 403 }, 51).profile, "hotel");
  assert.equal(cladding({ ...office, usage: 421 }, 51).profile, "civic");
  assert.equal(cladding({ ...office, hint: 0x8692b9c9 }, 51).profile, "glass");
  assert.equal(cladding({ ...office, hint: 0x8297adc0 }, 51).profile, "ribbon");
  assert.deepEqual(cladding(office, 51), cladding(office, 51));
  assert.notEqual(cladding(office, 51).wall, office.hint & 0xffffff);
});
