import { test } from "node:test";
import assert from "node:assert/strict";
import { Builder, look } from "../bake/city/build.ts";
import { boardOf } from "../bake/city/stands.ts";
import { casePanels, contactPatches, floorShade, serviceOf, studioPlan, type Service } from "../bake/city/studio-plan.ts";
import { shopLining } from "../bake/city/retail-light.ts";
import { INDOOR, SIGN } from "../bake/layers.ts";
import { studio } from "../bake/city/studio.ts";

const services: Service[] = ["nails", "hair", "photo"];
type Door = [number, number] | undefined;

test("waiting seats and the register stay clear of the styling stations and door",()=>{
  let lounges=0,desks=0;
  for (const kind of services)for (const depth of [1.2,2.48,3.9,4.9,5.2,6.7,7.1])
    for (const w of [2.72,3.35,4.02,5.1,6.7])for (const a of [0,w/2-.5,w-1]){
      const {stations,lane,waiting}=studioPlan({left:0,right:w,depth},[a,a+1],kind);
      if(!waiting)continue;
      const {x,first,side,seats,desk}=waiting;
      lounges++;
      assert.ok(first-.75>.9);
      const clear=(u:number,r:number)=>{
        assert.ok(u-r>=.09 && u+r<=w-.09);
        assert.ok(u+r<=Math.min(a,lane[0])||u-r>=Math.max(a+1,lane[1]));
      };
      clear(x,.29);
      const end=first+.574*(seats-1)+.287;
      assert.ok(stations.every(s=>s.depth-s.halfDepth>=end+.85999));
      const shade=contactPatches(kind,stations,waiting);
      assert.ok(floorShade(shade,x,first)<.55);
      if(desk!==undefined){
        desks++;
        clear(desk,.481);
        assert.ok((desk-x)*side-.481-.292>1);
        assert.ok(floorShade(shade,desk,2.01)<.45);
      }
    }
  assert.ok(lounges>40 && desks>12);
});

test("service windows and pavement boards tell the same story", () => {
  for (const name of ["ネイル", "ﾈｲﾙｻﾛﾝ", "Nail salon", "NAILS"]) {
    assert.equal(serviceOf(name), "nails");
    assert.equal(boardOf("salon", name), undefined);
  }
  for (const name of ["写真館", "フォトスタジオ", "PHOTO STUDIO"]) {
    assert.equal(serviceOf(name), "photo");
    assert.equal(boardOf("salon", name), undefined);
  }
  for (const name of ["美容室", "理容", "BARBER", "HAIR SALON"]) {
    assert.equal(serviceOf(name), "hair");
    assert.equal(boardOf("salon", name), "prop.aboard4");
    assert.equal(boardOf("goods", name), undefined);
  }
  for (const name of ["大勝軒", "HI-MAWARI", "CHAIR", ""]) {
    assert.equal(serviceOf(name), undefined);
    assert.equal(boardOf("salon", name), undefined);
  }
});

test("shallow cases give their main lettering a clear pane and never repeat a print",()=>{
  const plane = {o:[0,0,0] as [number,number,number],tx:1,tz:0,nx:0,nz:1};
  for(const count of [1,2,3,4,5])for(const pitch of [1.27,1.58,1.79]){
    const left=-1.3,right=left+count*pitch+.12,area={left,right,depth:.7};
    const windows=[{start:left+.06,pitch,count}];
    const {bays,title}=casePanels(area,windows);
    const name=bays[title];
    assert.ok(name && name.width>.94);
    for(let k=0;k<=count;k++) {
      const frame=left+.06+k*pitch;
      assert.ok(Math.abs(frame-name.x)>.58);
    }
    for(const [i,bay] of bays.entries()){
      assert.ok(bay.x-bay.width/2>=left && bay.x+bay.width/2<=right);
      if(i>0)assert.ok(bay.x-bay.width/2>bays[i-1].x+bays[i-1].width/2);
    }
    const b=new Builder(0,0);
    studio(b,plane,area,2.77,"photo",undefined,0x454445,true,[],windows);
    const prints=new Map<number,number>();
    for(let i=3;i<b.surf.length;i+=4)if(b.surf[i]===SIGN){
      const layer=b.paint[i-2];
      prints.set(layer,(prints.get(layer)??0)+1);
    }
    assert.equal(prints.size,(bays.length-1)*3);
    assert.ok([...prints.values()].every(n=>n===4));
  }
});

test("a walkable aisle connects the entrance to all service positions", () => {
  const left = -1.75, eps = 1e-7;
  for (const width of [1.45,2.2,2.9,3,4,5.1,7]) {
    const right = left + width, mid = (left + right) * .5;
    const doors: Door[] = [undefined, [left-.15,left+1.05], [mid-.8,mid+.8], [right-1,right],
      [left,right], [left-2,left-.1], [right+.2,right+1.2]];
    for (const depth of [.7,1.1,1.97,2.48,3.1,5.5,7.1]) for (const door of doors) for (const kind of services) {
      const {stations, lane, display} = studioPlan({left,right,depth},door,kind);
      assert.ok(lane[1]-lane[0] >= .9-eps && lane[0] >= left && lane[1] <= right);
      const clear = (x:number,w:number,span:[number,number]) => x+w <= span[0]+eps || x-w >= span[1]-eps;
      for (const [i,s] of stations.entries()) {
        const {x,halfDepth:d,halfWidth:w} = s;
        assert.ok(x-w >= left && x+w <= right && s.depth-d > .49 && s.depth+d <= depth);
        assert.ok(clear(x,w,lane));
        if (door && s.depth-d < 1.6) assert.ok(clear(x,w,door));
        for (const other of stations.slice(i+1)) {
          assert.ok(Math.abs(x-other.x) >= w+other.halfWidth || Math.abs(s.depth-other.depth) >= d+other.halfDepth);
        }
      }
      if (display) {
        assert.ok(display.width > .28 && clear(display.x,display.width*.5,lane));
        if (door) assert.ok(clear(display.x,display.width*.5,door));
      }
      if (depth < 2 || width < 2) assert.equal(stations.length,0);
      if (width >= 5 && depth >= 5.5) assert.ok(stations.length);
    }
  }
});

test("service furnishings stay behind the glazing and disappear with distant interiors", () => {
  const p = {o:[0,0,0] as [number,number,number],tx:1,tz:0,nx:0,nz:1};
  for (const [width,depth] of [[1.45,.7],[6.2,.7],[2.4,1.1],[3.6,2.6],[4.0,7.1],[7.0,6]]) for (const kind of services) {
    const left = -.5, right = left+width;
    const b = new Builder(0,0);
    studio(b,p,{left,right,depth},2.87,kind,[left,left+1.16],0x554433,true,[2,3,5,1]);
    assert.ok(b.idx.length);
    assert.deepEqual(b.rooms,[[0,b.idx.length]]);
    assert.ok(b.uv.every(Number.isFinite));
    if (depth===.7 && width>6 && kind!=="nails") {
      assert.ok(b.surf.some((v,i)=>i%4===3 && v===SIGN));
    }
    for (let i=0; i<b.pos.length; i+=3) {
      const [x,y,z] = b.pos.slice(i,i+3);
      if (!(x>=left && x<=right && y>=-.002 && y<=2.87 && z>=-depth && z<=-.27)) {
        assert.fail(JSON.stringify({kind,width,depth,x,y,z}));
      }
    }
  }
});

test("contact patches stay underneath real work bays on a single continuous floor",()=>{
  const area={left:.26,right:4.31,depth:7.1};
  for(const kind of services){
    const stations=studioPlan(area,[.32,2.32],kind).stations;
    const patches=contactPatches(kind,stations);
    assert.ok(patches.length);
    assert.ok(floorShade(patches,patches[0].x,patches[0].depth)<.65);
    assert.equal(floorShade(patches,1.32,1.17),1);
    const b=new Builder(0,0),finish=look(0xffffff,INDOOR,.6);
    shopLining(b,(u,d,y)=>[u,y,-d],area.left,area.right,.27,area.depth,2.8,
      {floor:finish,top:finish,back:finish,side:finish},undefined,patches);
    let metres=0;
    for(let j=0;j<b.idx.length;j+=3) {
      const [a,c,e]=b.idx.slice(j,j+3).map(i=>3*i);
      const p=b.pos;
      if([a,c,e].some(i=>p[i+1]!==0))continue;
      const area=((p[c+2]-p[a+2])*(p[e]-p[a])-(p[c]-p[a])*(p[e+2]-p[a+2]))*.5;
      assert.ok(area>0);
      metres+=area;
    }
    assert.ok(Math.abs(metres-(area.right-area.left)*(area.depth-.27))<.00001);
  }
});
