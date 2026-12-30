// Secondary skins for large, surveyed façades. This pack is independent of
// cell transitions and uses the same virtual store, sky, sun, atmosphere,
// diagnostic material and exposure as the rest of town.
import { towerFinish } from "./tower-details.ts";
import * as THREE from "three/webgpu";
import { VirtualBatch, createDecoded, cutMesh, decodeStep, type MeshRecord, type VirtualStore } from "@threert/three/virtual";
import { Fn, If, abs, attribute, cameraPosition, cameraViewMatrix, clamp, dFdx, dFdy, dot, float, floor,
  fract, int, max, min, mix, normalize, normalWorldGeometry, positionWorld, select, smoothstep, step, struct,
  texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import type { CityStream } from "./stream.ts";
import { world, virtualSurface, showing } from "./material.ts";
import type { RoofLight } from "./rooflights.ts";
import type { Shelf } from "./packed.ts";

type N=any;
const Coat:N=struct({ finish:"vec4", light:"vec4", normal:"vec4" },"TowerCoat");
const lum=(x:number)=>float(x) as N;
const ramp=(a:number,b:number,v:N):N=>smoothstep(a,b,v);
const edge=(x:N):N=>min(fract(x),(fract(x) as N).oneMinus());
// Fractional coverage instead of switching a subpixel strip on and off.
function band(d:N, half:number, footprint:N):N {
  return clamp(lum(half).sub(d).div(footprint).add(.5),0,1).mul(min(lum(half*2).div(footprint),1));
}
function random(x:N,y:N,key:N):N {
  const a:N=fract(vec3(x,y,key).mul(vec3(.1031,.1030,.0973))).toVar();
  const b:N=a.add(dot(a,a.yzx.add(33.33))).toVar();
  return fract(b.x.add(b.y).mul(b.z)).toVar();
}

function towerMaterial(rooms: THREE.DataArrayTexture, count:number) {
  const m=new THREE.MeshStandardNodeMaterial();
  m.name="Tower curtain walls";
  const s:N=attribute("surf","vec4"), f:N=varying(attribute("paint","vec4").mul(255).round(),"vTowerWall");
  const kind:N=varying(s.w.mul(255).round(),"vTowerKind");
  f.setInterpolation?.("flat","either");kind.setInterpolation?.("flat","either");
  const shade=Fn(()=>{
    const n:N=normalize(normalWorldGeometry).toVar();
    const view:N=normalize(cameraPosition.sub(positionWorld)).toVar();
    const c:N=s.rgb.pow(2.2).toVar(),T:N=vec3(n.z,0,n.x.negate());
    const a:N=(uv() as N).mul(vec2(32,16)).toVar(), ix:N=floor(a.x),iy:N=floor(a.y);
    const du:N=dFdx(a).abs().add(dFdy(a).abs()).max(.0005).toVar();
    const px:N=du.x,py:N=du.y,p:N=max(px,py.mul(2.9)).toVar();
    const night:N=world.night,sun:N=world.toSun,lamps:N=world.lamps;
    const base:N=c.toVar(),glow:N=vec3(0).toVar(),rough:N=float(.38).toVar(),metal:N=float(.38).toVar();
    const normal:N=n.toVar(), ao:N=float(.94).toVar();
    const who=(k:number):N=>abs(kind.sub(k)).lessThan(.5);
    If(who(0).or(who(7)),()=>{
      const design:N=f.x,seed:N=f.y.add(f.z.mul(.147)).toVar(),panel:N=fract(a.x).toVar(),Y:N=fract(a.y).toVar();
      const stone:N=design.equal(4).or(design.equal(6)),residence:N=design.equal(7),shaft:N=design.equal(0);
      const floorSeed:N=random(f.y,iy,design.add(19));
      const row:N=random(f.z,iy.add(251),f.y);
      const bay:N=random(ix,iy,seed);
      const span:N=select(residence,float(2),select(stone,float(4),float(5)));
      const u:N=a.x.add(floor(row.mul(span))).div(span).toVar();
      const id:N=floor(u).toVar(),rx:N=fract(u).toVar();
      const suite:N=random(id,iy,seed), choice:N=random(id.add(11),iy,seed.add(3));
      const blind:N=random(id.add(17),iy,seed.add(7)),dimmer:N=random(id,iy.add(91),seed);
      const sill:N=select(stone,float(.185),select(residence,float(.1),float(.093)));
      const height:N=select(stone,float(.565),select(design.equal(3),float(.715),float(.735)));
      const ry:N=Y.sub(sill).div(height).toVar();
      const vertical:N=max(py.div(height),.001), horizontal:N=px.div(span);
      const opening:N=clamp(min(ry,ry.oneMinus()).div(vertical).add(.5),0,1).toVar();

      // Box intersection in local room coordinates. Ray direction is from
      // the eye through the glass. Partition, ceiling and floor hits occlude
      // the back plane. Furniture is a second, separately projected plane.
      const cosine:N=dot(view,n).max(.115).toVar(),length:N=suite.mul(2.6).add(3.85);
      const ray:N=vec2(dot(view,T),view.y).negate().div(cosine).div(vec2(span.mul(1.56),height.mul(4.35))).toVar();
      const origin:N=vec2(rx,clamp(ry,0,1)).toVar();
      const meet:N=select(ray.greaterThan(vec2(0)),origin.oneMinus(),origin).div(abs(ray).max(.0001)).toVar();
      const travel:N=min(length,min(meet.x,meet.y)).toVar();
      const hit:N=origin.add(ray.mul(travel)).clamp(.001,.999).toVar();
      const frontDistance:N=suite.mul(.5).add(1.05);
      const frontAt:N=origin.add(ray.mul(frontDistance)).clamp(.001,.999);
      const which:N=int(min(floor(choice.mul(count)),count-1));
      const lod:N=max(horizontal.mul(192),vertical.mul(80)).max(1).log2().sub(.37).clamp(0,7).toVar();
      const back:N=(texture(rooms,hit) as N).depth(which).level(lod).toVar();
      const front:N=(texture(rooms,frontAt) as N).depth(which).level(lod).toVar();
      const ceiling:N=meet.y.lessThan(min(meet.x,length)).and(ray.y.greaterThan(0)), side:N=meet.x.lessThan(min(meet.y,length));
      const beams:N=travel.mul(.54).add(.18).toVar();
      const runner:N=band(edge(beams),.049,max(py.mul(2.8),.015));
      const joint:N=band(edge(hit.x.mul(7)),.026,max(horizontal.mul(7),.012));
      const tube:N=runner.mul(joint.oneMinus()).mul(.86);
      const value:N=select(ceiling,lum(.49).add(tube).sub(joint.mul(.13)),
        select(side,hit.y.mul(.32).add(.13).mul(select(fract(travel.mul(.42)).lessThan(.085),float(.44),float(1))),
          select(meet.y.lessThan(length),lum(.127).sub(hit.x.mul(.041)),back.r))).toVar();
      const visible:N=smoothstep(frontDistance.sub(.14),frontDistance.add(.14),travel);
      value.assign(value.mul(front.b.mul(visible).oneMinus()).add(front.g.mul(visible)));
      const dark:N=step(.81,blind),drop:N=clamp(blind.sub(.46).mul(1.45).add(bay.sub(.5).mul(.09)).add(dark.mul(.15)),0,.99);
      const covered:N=clamp(ry.add(drop).sub(1).div(vertical).add(.5),0,1).toVar();
      const slat:N=band(edge(Y.mul(45)),.13,max(py.mul(45),.01));
      value.assign(mix(value,ry.mul(.17).add(.12).add(bay.mul(.15)).sub(slat.mul(.06)),covered));
      // Light occupies offices in groups. Empty floors still see the city,
      // not a random white rectangle and not a perfectly black hole.
      const open:N=step(.31,floorSeed.mul(.48).add(dimmer.mul(.52)));
      const level:N=clamp(floorSeed.mul(.48).add(row.mul(.22)).add(suite.mul(.62)).sub(.35),0,1);
      const occupied:N=level.mul(level).mul(open).add(.004).toVar();
      const warmth:N=mix(vec3(1,.482,.183),vec3(.58,.855,1),clamp(row.mul(.57).add(choice.mul(.91)).add(select(residence,-.58,-.21)),0,1)).toVar();
      const zone:N=select(design.equal(4).or(design.equal(6)),vec3(1,.814,.593),vec3(1));
      const watt:N=occupied.mul(value).mul(opening).mul(lamps).mul(night.mul(.473).add(.058));
      const tint:N=warmth.mul(zone).mul(watt).add(vec3(.133,.62,.85).mul(back.a).mul(watt).mul(covered.oneMinus())).toVar();
      // Diffuse bounce on reveals and blinds is attenuated by a second
      // transit through the tinted glass. Reflections use the hybrid pass.
      // Pane-to-pane tint is faint. A whole suite behind its several
      // panes can read as a warmer blind or a cooler open office.
      const bayShade:N=bay.mul(.147).add(.919);
      const coat:N=c.mul(bayShade).mul(floorSeed.mul(.16).add(.92));
      const shade:N=lum(.96).sub(smoothstep(.78,.99,ry).mul(.22)).sub(covered.mul(.29));
      const enamel:N=coat.mul(select(stone,float(.29),select(shaft,float(.84),float(.62)))).add(vec3(.017,.021,.025));
      base.assign(mix(enamel,coat.mul(shade).add(value.mul(.075)),opening));
      base.mulAssign(mix(float(1),suite.mul(.45).add(.72),opening));
      const transmission:N=opening.mul(cosine).mul(night.oneMinus()).mul(covered.mul(.6).add(.39));
      const wall:N=mix(vec3(.63,.79,.87),vec3(1,.794,.579),choice.mul(.62).add(floorSeed.mul(.38)));
      base.addAssign(wall.mul(value).mul(transmission).mul(.37));
      rough.assign(mix(float(.244),bay.mul(.054).add(.058).add(covered.mul(.088)),opening));
      metal.assign(mix(select(shaft,float(.81),float(.64)),lum(.82).sub(covered.mul(.376)),opening));
      glow.assign(tint.mul(smoothstep(.08,.46,cosine).mul(.74).add(.26)));
      glow.addAssign(c.mul(world.skylight).mul(value).mul(opening).mul(.098));
      glow.addAssign(c.mul(night).mul(.013).mul(iy.mul(.006).add(.42)));

      // Slightly bowed insulated units. Preserve a coherent reflection at
      // long range instead of sending one independent ray in every pixel.
      const bow:N=vec2(panel.sub(.5).mul(.026),Y.sub(.5).mul(.014)).mul(lum(1).sub(ramp(.07,.74,p)));
      normal.assign(normalize(n.add(T.mul(bow.x.add(bay.sub(.5).mul(.005)))).add(vec3(0,bow.y,0))));
      const bar:N=band(edge(a.x),.025,px), lip:N=band(edge(a.y),.0165,py);
      const seal:N=max(bar,lip).toVar();
      const cap:N=band(abs(Y.sub(sill)),.013,py);
      const detail:N=mix(vec3(.035,.043,.049),vec3(.211,.23,.241),ramp(.18,.69,dot(n,sun)));
      const stop:N=max(seal,cap.mul(.74)).toVar();
      base.assign(mix(base,detail,stop));glow.mulAssign(stop.oneMinus());
      metal.assign(mix(metal,float(.44),stop));rough.assign(mix(rough,float(.36),stop));
      normal.assign(normalize((mix as N)(normal,n,stop)));
      const jointShade:N=band(edge(a.x),.092,px).mul(.2).add(band(edge(a.y),.047,py).mul(.21));
      ao.assign(lum(.98).sub(jointShade));
    }).Else(()=>{
      const slots:N=band(edge(a.y.mul(26)),.255,max(py.mul(26),.01));
      const stone:N=who(2),cut:N=who(5).or(who(6));
      const seam:N=band(edge(a.y.mul(2)),.014,max(py.mul(2),.004));
      base.mulAssign(select(stone,seam.mul(-.33).add(.92),select(cut,slots.mul(-.72).add(.96),float(1))));
      metal.assign(select(stone,float(.054),select(cut,float(.46),float(.512))));
      rough.assign(select(stone,float(.52),select(cut,float(.37),float(.304))));
      glow.assign(c.mul(night).mul(.0035).mul(ao));
      // All roof equipment uses local 0..1 coordinates. The annular
      // guard, slats and access seams have their own pixel footprints.
      If(kind.greaterThan(8.5),()=>{
        const plane:N=a.div(vec2(32,16)), fp:N=du.div(vec2(32,16)).toVar();
        const radius:N=plane.sub(.5).length().toVar(),fw:N=max(fp.x,fp.y);
        const hub:N=band(radius,.088,fw);
        const rim:N=band(abs(radius.sub(.44)),.038,fw);
        const guards:N=band(edge(radius.mul(10)),.08,max(.01,fw.mul(10)));
        const well:N=smoothstep(.407,.486,radius).mul(.75).add(.158).add(hub.mul(.42)).add(rim.mul(.33)).add(guards.mul(.13));
        const louvres:N=band(edge(plane.y.mul(18)),.165,max(.01,fp.y.mul(18)));
        const frame:N=max(band(edge(plane.x),.07,fp.x),band(edge(plane.y),.073,fp.y));
        const grille:N=max(frame,lum(.32).add(louvres.mul(.55)));
        const panelLine:N=band(edge(plane.x.mul(3)),.021,max(.01,fp.x.mul(3)));
        base.assign(select(who(9),vec3(.44,.48,.5).mul(well),c.mul(select(who(10),grille,panelLine.mul(-.52).add(.92)))));
        metal.assign(.24);rough.assign(.478);
      });
      If(who(3),()=>{base.assign(c.mul(.25));rough.assign(.67);metal.assign(.04);ao.assign(.39);glow.assign(vec3(0));});
      If(who(4),()=>{glow.assign(c.mul(lamps).mul(night.mul(.37).add(.021)));metal.assign(.15);});
      If(who(8),()=>{glow.assign(c.mul(lamps).mul(night.mul(.88).add(.28)));metal.assign(.08);});
    });
    if(showing.on)If((showing.now as N).add(showing.next).greaterThan(0),()=>{
      const scan=virtualSurface(base,float(1));
      base.assign(scan.tint);glow.assign(select(scan.is,scan.tint.mul(showing.light).mul(.12),glow));
      rough.assign(select(scan.is,float(.85),rough));metal.assign(select(scan.is,float(0),metal));
      normal.assign(select(scan.is,n,normal));
    });
    return Coat(vec4(base,ao),vec4(glow,rough),vec4(normal,metal));
  });
  const out:N=(shade as any)().toVar();
  m.colorNode=out.get("finish").rgb; m.aoNode=out.get("finish").a;
  m.emissiveNode=out.get("light").rgb; m.roughnessNode=out.get("light").a;
  m.normalNode=(cameraViewMatrix as N).transformDirection(out.get("normal").xyz);
  m.metalnessNode=out.get("normal").a;
  m.userData.threeRTDrawn=showing.on;
  return m;
}


// The district shell already represents the large, flat panes. The trimmings
// on its *outside* need their own ray geometry to shadow the glass at grazing
// sun angles. Reuse a decoded virtual cut; never send another copy to the view.
function outerFrame(r:MeshRecord, bytes:Uint8Array) {
  const d=createDecoded(r,1),step=r.steps[0];
  decodeStep(r,0,bytes.subarray(step.offset,step.offset+step.bytes),d);
  const m=cutMesh(d,step.error),n=m.position.length/3,indices:number[]=[];
  for(let j=0;j<m.index.length;j+=3){
    const kind=m.surf[4*m.index[j]+3];
    if(kind!==0 && kind!==4 && kind!==8)indices.push(m.index[j],m.index[j+1],m.index[j+2]);
  }
  const colour=new Float32Array(n*3);
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)colour[3*i+k]=(m.surf[4*i+k]/255)**2.2*.79;
  const g=new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(indices),1));
  g.setAttribute("position",new THREE.BufferAttribute(m.position,3));
  g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(n*2),2));
  g.setAttribute("color",new THREE.BufferAttribute(colour,3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

export async function loadTowers(store:VirtualStore,files:Shelf,shadows:CityStream["traced"]) {
  const [{index,read},data]=await Promise.all([files.pack("towers"),
    fetch(files.base+"/towers-rooms.bin").then(r=>{if(!r.ok)throw new Error("Missing tower interior atlas");return r.arrayBuffer()})]);
  const {version,origins,width,height,count,lights=[]}=index.user as {version:number;lights?:RoofLight[]; origins:[number,number][];width:number;height:number;count:number};
  if(version!==1||origins.length!==index.meshes.length||width*height*count*4!==data.byteLength) throw Error("Bad tower pack");
  const maps=new THREE.DataArrayTexture(new Uint8Array(data),width,height,count);
  maps.format=THREE.RGBAFormat;maps.colorSpace=THREE.NoColorSpace;
  maps.minFilter=THREE.LinearMipmapLinearFilter;maps.magFilter=THREE.LinearFilter;
  maps.generateMipmaps=true;maps.needsUpdate=true;
  const material=towerMaterial(maps,count);
  material.userData.threeRTRoom=()=>Math.max(8,index.meshes.length);
  const batch=new VirtualBatch(material,{userData:{threeRTTraced:false},sizes:[1024]});
  batch.name="Surveyed high rises";
  // Only the six largest changes to the station skyline get additional
  // ray geometry. The rest use the normal streamed city proxy.
  const stub={ position:new Float32Array(9),normal:new Float32Array(9),uv:new Float32Array(6),
    surf:new Uint8Array(12),paint:new Uint8Array(12),index:Uint32Array.from([0,1,2]) };
  const frames=new Map<number,Uint8Array>();
  const geometry=await Promise.all(index.meshes.map(async r=>{
    if(towerFinish(r.name).frames){
      const bytes=await read(r.offset,r.bytes);
      frames.set(r.offset,bytes);
      return outerFrame(r,bytes);
    }
    return undefined;
  }));
  // Consume each pre-read byte range only once. Later reloads use the pack.
  const range=(offset:number,size:number)=>{
    const cached=frames.get(offset);
    if(cached && cached.byteLength===size){frames.delete(offset);return cached;}
    return read(offset,size);
  };
  index.meshes.forEach((r,i)=>{
    const [x,z]=origins[i], casting=geometry[i];
    const at=new THREE.Matrix4().makeTranslation(x,0,z);
    if(casting)shadows.place(casting,at).met=true;
    const part=batch.place(store.geometry(r,range,stub),at);
    store.add(part);part.visible=true;
  });
  return {batch,lights};
}
