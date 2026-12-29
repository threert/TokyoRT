import assert from "node:assert/strict";
import { test } from "node:test";
import { Builder } from "../bake/city/build.ts";
import { Dice } from "../bake/city/data.ts";
import { careHeader, goodsOf, showroom, windowBays } from "../bake/city/merchandise.ts";
import { doorDecals, hasPrint } from "../bake/city/paper.ts";
import { departments, pharmacy } from "../bake/city/pharmacy.ts";
import { cards, paperUV, STOCK, type Card } from "../bake/retail-cards.ts";
import type { Plane } from "../bake/city/text.ts";
import { SIGN } from "../bake/layers.ts";

const wall: Plane = {o:[0,0,0],tx:1,tz:0,nx:0,nz:1};
function shop(index=189) {
  const b=new Builder(0,0);
  b.programs={[STOCK]:index};
  return b;
}

test("shelf and door images are disjoint and have UV insets on all sides",()=>{
  const all=Object.keys(cards) as Card[];
  all.forEach((k,i)=>{
    const [x,y,w,h]=cards[k], [u,v,U,V]=paperUV(k);
    assert.ok(x>=0 && y>=0 && x+w<=1024 && y+h<=1024 && w>8 && h>8);
    assert.ok(u<U && v<V && u>x/1024 && U<(x+w)/1024 && v>1-(y+h)/1024 && V<1-y/1024);
    for(const other of all.slice(i+1)) {
      const [l,t,W,H]=cards[other];
      assert.ok(l+W<=x || x+w<=l || y+h<=t || t+H<=y,k+" intersects "+other);
    }
  });
});

test("old kits without the optional sheet keep their labels and produce no invalid triangles",()=>{
  for (const b of [new Builder(0,0),shop(-1),shop(256),shop(1.25)]) {
    assert.equal(hasPrint(b),false);
    doorDecals(b,wall,1,0,-0.2);
    careHeader(b,wall,1.5,2.5,2.9,0);
    assert.equal(b.idx.length,0);
  }
});

test("arrows stay on moving leaves after a turn, change of storey height and width",()=>{
  for(const [sx,sy] of [[0.74,1],[1,0.815],[1.29,1.08]]) {
    const b=shop(137);
    doorDecals(b,{o:[13,15,16],tx:0,tz:-1,nx:1,nz:0},2.2,0.1,-0.2,sx,sy);
    assert.equal(b.mesh(false).index.length,0);
    let instructions=0;
    for(let i=0;i<b.pos.length/3;i+=4) {
      if(b.surf[i*4+3]!==SIGN) continue;
      assert.equal(b.paint[i*4+1],137);
      const x=(13.8-(b.pos[i*3+2]+b.pos[i*3+5])/2)/sx;
      const y=((b.pos[i*3+1]+b.pos[i*3+7])/2-15.1)/sy;
      if(Math.abs(y-1.25)<1e-6) {
        assert.ok(Math.abs(Math.abs(x)-0.3)<1e-6);
        const u=b.uv[i*2];
        assert.equal((u<0.25 || u>=0.5 && u<0.75),x<0);
        instructions++;
      }
      for(let j=i;j<i+4;j++){
        const a=Math.abs(13.8-b.pos[j*3+2])/sx;
        assert.ok(a>0.035 && a<0.91);
        assert.ok(Math.abs(b.pos[j*3]-12.779)<1e-6);
        assert.ok(b.nor[j*3]>0.99);
      }
    }
    assert.equal(instructions,2);
  }
});

test("display counters leave a clear passage through a signed shop",()=>{
  assert.equal(goodsOf("携帯電話"),"devices");
  assert.equal(goodsOf("くすりの店"),"care");
  assert.equal(goodsOf("青果マート"),"market");
  for(const passage of [[0,2],[1.7,3.7],[3,5]] as [number,number][]) {
    const area={left:0,right:5,depth:3.9};
    const b=shop();
    showroom(b,wall,area,2.79,{name:"家電",passage},new Dice(15));
    assert.ok(windowBays(area,passage).every(([l,r])=>r<=passage[0]-0.095 || l>=passage[1]+0.095));
    assert.ok(b.idx.length>0 && b.mesh(false).index.length===0);
    for(let i=0;i<b.pos.length;i+=3) {
      const [x,y,z]=b.pos.slice(i,i+3);
      assert.ok(x>=0 && x<=5 && y>=0 && y<=2.79 && z<0 && z>=-area.depth);
      if(y<1.90 && z>=-1.08) assert.ok(x<=passage[0] || x>=passage[1],"display inside entrance");
    }
  }
});

test("low rooms cannot grow a header through the lintel",()=>{
  const b=shop();
  careHeader(b,wall,0,2.4,2.32,0);
  assert.equal(b.pos.length,0);
  careHeader(b,wall,0,2.4,2.76,1);
  assert.ok(b.idx.length>0 && b.mesh(false).index.length===0);
  for(let i=1;i<b.pos.length;i+=3) assert.ok(b.pos[i]>=2.09 && b.pos[i]<=2.34);
});

test("the numbers over adjacent shelving never wrap or restart",()=>{
  for (const width of [0.53,0.8,1,1.2,1.81,2.68,3,4.55,5.95,7.8,10]) {
    const groups=departments(width);
    assert.ok(groups.length<=3);
    for (const [i,g] of groups.entries()) {
      assert.equal(g.index,i);
      assert.ok(g.start>0 && g.start<g.end && g.end<width && g.span>0.69);
      assert.ok(g.last>g.first);
      if (i>0) assert.equal(groups[i-1].end,g.start);
    }
  }
});

test("a tester counter fits behind the window on either side and leaves the aisle clear",()=>{
  for(const passage of [[0,2],[3.2,5.2]] as [number,number][]) {
    const b=shop();
    pharmacy(b,wall,{left:0,right:5.2,depth:3.9},2.79,{name:"くすりの店",passage});
    assert.ok(b.idx.length && b.mesh(false).index.length===0);
    assert.equal(b.placed.length,0);
    let headers=0, shelf=0;
    for(let i=0;i<b.pos.length/3;i++) {
      const x=b.pos[3*i],y=b.pos[3*i+1],z=b.pos[3*i+2];
      assert.ok(x>0 && x<5.2 && y>=0 && y<=2.79 && z< -0.26 && z>=-3.9);
      if(z>-1.08) {
        assert.ok(y<1.14 && (x<passage[0]-0.1 || x>passage[1]+0.1));
        shelf++;
      } else assert.ok(z< -3.4);
      if(b.surf[4*i+3]===SIGN && b.paint[4*i+1]===189)headers++;
    }
    assert.equal(headers,12);
    assert.ok(shelf>0);
  }
});
