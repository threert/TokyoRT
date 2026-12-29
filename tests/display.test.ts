import assert from "node:assert/strict";
import { test } from "node:test";
import { DISPLAY_FACE, PLAIN_FACE, storefrontGlass } from "../src/glazing.ts";
import { fixtureOf, pieceValue } from "../src/fixtures.ts";
import { Builder } from "../bake/city/build.ts";
import { cornerBoard, cornerProfile } from "../bake/city/corner-board.ts";
import { EMISSIVE } from "../bake/layers.ts";
import { distinctCells } from "../bake/kit/interior.ts";
import { Dice } from "../bake/city/data.ts";
import { awningSkin } from "../bake/city/entry.ts";

test("a lined canopy retains its underside and has no coplanar duplicate triangles",()=>{
  for(const [width,angle] of [[2.2,0],[4.4,1.13],[7.1,-0.97]]) {
    const tx=Math.cos(angle),tz=Math.sin(angle),nx=-tz,nz=tx;
    const b=new Builder(-5,8);
    awningSkin(b,{o:[-5,0,8],tx,tz,nx,nz},0,width,[3.69,1.03,0x144980]);
    const faces=new Set(),area=[0,0,0,0];
    const p=(i:number)=>b.pos.slice(i*3,i*3+3).map(x=>+x.toFixed(5));
    for(let i=0;i<b.idx.length;i+=3){
      const tri=b.idx.slice(i,i+3);
      const keys=tri.map(j=>String(p(j))).sort().join(":");
      assert.ok(!faces.has(keys));
      faces.add(keys);
      const [a,r,l]=tri.map(p);
      const u=r.map((x,k)=>x-a[k]),v=l.map((x,k)=>x-a[k]);
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const proj=n[0]*nx+n[2]*nz;
      if(Math.abs(n[1])>Math.abs(proj))area[n[1]>0?0:1]+=Math.abs(n[1])/2;
      else area[proj>0?2:3]+=Math.abs(proj)/2;
    }
    assert.ok(area[0]>0.835*width && area[1]>0.835*width);
    assert.ok(area[2]>0.15*width && area[3]>0.15*width);
  }
});

test("every magazine on one rack and the nearby window has its own cover",()=>{
  for(const seed of [0,1,107,-19,17.1]){
    const next=distinctCells("covers",new Dice(seed));
    const replay=distinctCells("covers",new Dice(seed));
    for(let cycle=0;cycle<3;cycle++) {
      const titles=new Set();
      for(let k=0;k<24;k++) {
        const uv=next();
        assert.deepEqual(uv,replay());
        const [u,v,U,V]=uv;
        assert.ok(u>0 && u<U && U<1 && v>0 && v<V && V<1);
        titles.add(String(uv));
      }
      assert.equal(titles.size,24);
    }
  }
});

test("a display coating is independent of the existing pane colour and instance seed",()=>{
  assert.equal(fixtureOf("glass.pane"),0);
  for(const type of ["goods","books","clothes","lobby","cafe","office",""]) {
    const tint=storefrontGlass(type);
    assert.equal(tint&0xffffff,0xffffff);
    const treated=["goods","books","clothes"].includes(type);
    for(const seed of [0,1,32768,65534,65535]) {
      const f=Math.fround(pieceValue(seed,tint,fixtureOf("glass.pane")));
      assert.equal(Math.floor(f),treated?1:0);
      assert.ok(Math.abs(f-Math.floor(f)-seed/65535.5)<1e-7);
    }
  }
  // Two dielectric surfaces, including the internal reflection series.
  const reflectance=(base:number,angle:number)=>{
    const r=base+(1-base)*(1-Math.cos(angle*Math.PI/180))**5;
    return 2*r/(1+r);
  };
  assert.ok(DISPLAY_FACE>0 && DISPLAY_FACE<PLAIN_FACE);
  for(const angle of [0,30,60,85,89]) {
    assert.ok(reflectance(DISPLAY_FACE,angle)<reflectance(PLAIN_FACE,angle));
  }
  for(const base of [DISPLAY_FACE,PLAIN_FACE])
    assert.ok(Math.abs(1-reflectance(base,90))<1e-10);
});

test("both fascia ends meet their wall at constant depth and turn smoothly",()=>{
  for(const [r,degrees,d] of [[0.4,25,0.2],[0.95,70,0.31],[1.4,90,0.22],[1.5,135,0.4]]) {
    const {first:a,last:c,point}=cornerProfile(r,degrees,d);
    assert.ok(Math.abs(c-a-degrees*Math.PI/180*r)<1e-9);
    const left=point(a-2),right=point(c+2);
    assert.ok(Math.abs(left.z*left.tx-left.x*left.tz-d)<1e-9);
    assert.ok(Math.abs(right.z-d)<1e-9);
    for(const u of [a-1,a,a+(c-a)/2,c,c+1]){
      const p=point(u),next=point(u+1e-6),prev=point(u-1e-6), ink=point(u,0.009);
      assert.ok(Math.abs(Math.hypot(p.tx,p.tz)-1)<1e-10);
      assert.ok(Math.abs((next.x-prev.x)*5e5-p.tx)<1e-6);
      assert.ok(Math.abs((next.z-prev.z)*5e5-p.tz)<1e-6);
      assert.ok(Math.abs((ink.z-p.z)*p.tx-(ink.x-p.x)*p.tz-0.009)<1e-9);
    }
  }
  for(const [r,b,d] of [[0.3,80,0.4],[1,0,0.2],[1,160,0.2],[1,45,-0.1]])
    assert.throws(()=>cornerProfile(r,b,d));
});

test("the centre of a long printed stroke cannot sink inside a bent fascia",()=>{
  const r=0.93,d=0.39,degrees=71.4, b=new Builder(120,-83);
  const {last:c}=cornerProfile(r,degrees,d), angle=degrees*Math.PI/180;
  const ink=0x0952ab;
  cornerBoard(b,{o:[120,14,-83],tx:0,tz:-1,nx:1,nz:0},
    {text:"書店",at:[0,5],size:[5,2],depth:d,ink,wrap:{radius:r,degrees,subline:"BOOKS"}});
  let tested=0;
  for(let i=0;i<b.idx.length;i+=3){
    const tri=b.idx.slice(i,i+3);
    if(b.surf[4*tri[0]+3]!==EMISSIVE || b.surf[4*tri[0]]!==ink>>16) continue;
    for(const weights of [[1,1,1],[1,1,0],[0,1,1],[1,0,1]]) {
      const mid=(axis:number)=>tri.reduce((v,id,j)=>v+b.pos[3*id+axis]*weights[j],0)/weights.reduce((a,v)=>a+v);
      const x=c+mid(2),z=mid(0)+r-d,theta=Math.atan2(x,z);
      if(theta<=0 || theta>=angle)continue;
      const gap=Math.hypot(x,z)-r;
      assert.ok(gap>0.006 && gap<0.00901,String(gap));
      tested++;
    }
  }
  assert.ok(tested>100);
});
