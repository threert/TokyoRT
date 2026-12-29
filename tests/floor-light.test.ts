import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three/webgpu";
import { floorFields, floorGrid } from "../bake/city/floor-field.ts";
import { cycleContacts, includeCycles } from "../bake/city/cycle-light.ts";
import { Builder, look, type Placed } from "../bake/city/build.ts";
import { DINING, SIGN, layer } from "../bake/layers.ts";
import { FloorLights, axesOf, proximity, readFloors } from "../src/floor-light.ts";
import { FLOOR_LIMIT, type FloorPixels } from "../src/street-format.ts";
import { CityStream } from "../src/stream.ts";

function plane(b:Builder, width:number, height:number, turn:number, shift:number) {
  const c=Math.cos(turn),s=Math.sin(turn),m={ ...look(0x85511e,DINING), extra:128+layer.wood };
  floorGrid(b,width,height);
  for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
    const u=i/(width-1),v=j/(height-1);
    const k=b.vertex(b.ox+shift+u*c+v*s,16,b.oz+v*c-u*s,0,1,0,m,38,64,u,v);
    if(i&&j){
      b.tri(k-width-1,k-width,k);
      b.tri(k-width-1,k,k-1);
    }
  }
}
const panel=(b:Builder)=>{
  const first=b.idx.length;
  b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],look(0xffffff,SIGN));
  b.smallShadows.push([first,b.idx.length]);
};
test("only the near floor is thinned, retaining every lighting sample and both neighbouring displays",()=>{
  const b=new Builder(-64,3264);
  panel(b);b.inside(()=>plane(b,10,7,.78,12));panel(b);
  b.inside(()=>plane(b,6,9,-1.65,17));panel(b);
  const far=b.mesh(false),full=b.mesh(),ranges=structuredClone(b.smallShadows),indices=b.idx.slice();
  const {floors,detail,mesh}=floorFields(b,full);
  assert.equal(floors.length,2);
  assert.equal(mesh.index.length,6*(3+3*2+2*2));
  assert.deepEqual(b.mesh(false),far);
  assert.deepEqual(b.idx,indices);
  assert.deepEqual(b.smallShadows,ranges);
  for(const [k,[a,z]] of detail.entries()){
    const [i,j]=ranges[k];
    assert.deepEqual(mesh.index.subarray(a,z),full.index.subarray(i,j));
  }
  assert.equal(detail.at(-1)![1],mesh.index.length);
  for (const f of floors){
    const [a,b,c,d]=axesOf(f);
    const close=(p:number,q:number)=>assert.ok(Math.abs(p-q)<.00001);
    for(let j=0;j<f.rows;j++)for(let i=0;i<f.columns;i++){
      const u=i/(f.columns-1),v=j/(f.rows-1);
      const x=u*f.ux+v*f.vx,z=u*f.uz+v*f.vz;
      close(a*x+b*z,u);close(c*x+d*z,v);
      const k=4*(j*f.columns+i);
      assert.deepEqual(Array.from(f.rgba.subarray(k,k+4)),[Math.round(Math.fround(u)*255),Math.round(Math.fround(v)*255),38,64]);
    }
  }
});
test("nonuniform, unmarked and irregular grids stay on the ordinary mesh path",()=>{
  for(const mode of ['shift','finish','display']){
    const b=new Builder(0,0);plane(b,10,10,1.52,3);
    if(mode==='shift')b.pos[14*3]+=.0003;
    if(mode==='finish')b.paint[3]=33;
    if(mode==='display')b.smallShadows.push([0,3]);
    const full=b.mesh(),f=floorFields(b,full);
    assert.equal(f.mesh,full);
    assert.deepEqual(f.floors,[]);
  }
});
test("incident light and leg visibility stay sharp while reflected light is averaged in linear space",()=>{
  const b=new Builder(0,0),n=25;
  plane(b,n,n,0,0);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=n*j+i;
    b.uv[2*k]=i%2;
    b.uv[2*k+1]=i<5?0:1;
    b.paint[4*k+1]=b.paint[4*k+2]=i<5?0:255*(i%2);
  }
  const field=floorFields(b,b.mesh()).floors[0];
  const pixel=(x:number)=>field.rgba.subarray(4*(n*12+x),4*(n*12+x+1));
  for(let i=0;i<n;i++) {
    assert.equal(pixel(i)[0],(i%2)*255);
    assert.equal(pixel(i)[1],i<5?0:255);
  }
  assert.equal(pixel(4)[2],0);
  assert.equal(pixel(4)[3],0);
  // Equal parts black and white. Sky is stored linearly, return as sqrt.
  assert.ok(Math.abs(pixel(14)[2]-255*.5)<3);
  assert.ok(Math.abs(pixel(14)[3]-255*Math.SQRT1_2)<3);
});
const field=(x:number):FloorPixels=>({x,y:1,z:2,ux:2,uz:0,vx:0,vz:3,columns:6,rows:8,rgba:new Uint8Array(6*8*4).fill(x+50)});
test("bad floor pages do not displace good rooms or cause out of bounds reads",async()=>{
  const {rgba,...grid}=field(6);
  const side={placed:0,parts:1,offset:100,bytes:616,shells:[],
    floors:[-1,0,39,40,232,424,425,NaN,48.2].map(offset=>({...grid,offset}))};
  const calls:number[]=[];
  const result=await readFloors(side,40,(at,n)=>{
    calls.push(at);
    if(at===140)return rgba.subarray(0,n-1);
    if(at===332)throw Error("Unavailable");
    return rgba;
  },{x:-64,z:3264});
  assert.deepEqual(calls,[140,332,524]);
  assert.deepEqual(result,[{...grid,x:-58,z:3266,rgba}]);
  assert.notEqual(result[0].rgba.buffer,rgba.buffer);
});
test("only nearby live rooms occupy a slot, and replacing one never changes another",()=>{
  const f=new FloorLights(),eye=new Vector3(1,2.6,3);
  const a=field(0),b=field(2),c=field(4),d=field(6),e=field(12);
  assert.ok(Math.abs(proximity(a,eye)-1.6)<1e-8);
  f.update([e,d,c,b,a],eye);
  assert.deepEqual(f.slots.map(s=>s.floor),[a,b,c,d]);
  const v=f.map.version;
  f.update([c,b,d,e,a],eye);
  assert.equal(f.map.version,v);
  f.update([a,c,d,e],eye);
  assert.equal(f.map.version,v+1);
  assert.deepEqual(f.slots.map(s=>s.floor),[a,e,c,d]);
  for(const slot of f.slots){
    const rect=slot.region.value;
    assert.equal(f.data[(slot.top*2*FLOOR_LIMIT+slot.left)*4],slot.floor!.x+50);
    assert.equal(rect.x*2*FLOOR_LIMIT,slot.left+.5);
    assert.equal((rect.y+rect.w)*2*FLOOR_LIMIT,slot.top+7.5);
  }
  f.update([a],new Vector3(102,20,100));
  assert.ok(f.slots.every(s=>s.origin.value.w===0&&!s.floor));
  assert.throws(()=>f.update([{...a,rgba:new Uint8Array()}],eye),/Truncated/);
  assert.throws(()=>axesOf({...b,columns:FLOOR_LIMIT+1}),/Invalid/);
  assert.throws(()=>axesOf({...b,ux:0}),/Invalid/);
});
test("a waiting, distant or unloaded room never projects onto another shop",()=>{
  const a=field(4),near={shown:"near",side:{floors:[a]}};
  const visible=()=>[...CityStream.prototype.floors.call({around:[
    {shown:"near"}, near, {shown:"far",side:{floors:[field(3)]}}]} as unknown as CityStream)];
  assert.deepEqual(visible(),[a]);
  near.shown="none";assert.deepEqual(visible(),[]);
});

test("a wheel patch follows a rotated sloping street while the other rooms keep their own light",()=>{
  const b=new Builder(0,0);
  b.quad([-.06,.013,-.023],[.06,.013,-.023],[.06,.013,.023],[-.06,.013,.023],look(0x555555,layer.paint));
  const bike:Placed={piece:"prop.bicycle4",x:1,y:1,z:2,turn:1.12,sx:.95,sy:1,sz:1.05,
    tint:0,seed:7,slope:[.12,-.045]};
  const other={...bike,piece:"in.table"};
  const mesh=b.mesh(),close=new Map([[other,mesh]]);
  includeCycles([bike,other],new Map([[bike.piece,mesh]]),close);
  assert.equal(close.size,2);
  const pages:FloorPixels[]=[];
  cycleContacts(close,pages);
  assert.equal(pages.length,1);
  const a=pages[0],{columns:w,rows:h,rgba}=a;
  assert.ok(a.grade);
  const k=4*(Math.floor(h/2)*w+Math.floor(w/2));
  assert.ok(rgba[k]<90&&rgba[k+1]<120);
  assert.equal(rgba[0],255);
  assert.equal(rgba[1],255);
  for(const [u,v] of [[.5,.5],[0,0],[1,1],[0,.7]]){
    const x=a.x+a.ux*u+a.vx*v,z=a.z+a.uz*u+a.vz*v;
    const y=bike.y+(x-bike.x)*.12-(z-bike.z)*.045;
    assert.ok(Math.abs(a.y+u*a.grade[0]+v*a.grade[1]-y)<1e-6);
    assert.ok(proximity(a,new Vector3(x,y,z))<1e-6);
  }
  const f=new FloorLights(),eye=new Vector3(1,2.6,2);
  f.update([a,field(1)],eye);
  const wheel=f.slots.find(s=>s.floor===a)!;
  assert.equal(wheel.origin.value.w,2);
  assert.deepEqual(wheel.grade.value.toArray(),a.grade);
  assert.throws(()=>axesOf({...a,grade:[NaN,0]}),/Invalid/);
  f.update([field(1)],eye);
  assert.equal(wheel.origin.value.w,0);
});
