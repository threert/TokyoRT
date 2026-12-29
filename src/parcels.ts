import * as THREE from "three/webgpu";
import { RAYS } from "./shade.ts";
import { parcel,carriedMatrix,type Parcel, type Carrier } from "./carry.ts";

type P=[number,number,number];
type Kind=Parcel["kind"];

/** A folded paper bag and a zippered work bag. Their local origin is
 * the grip between the two handles. Broad panels face across the path. */
export function parcelGeometry(kind:Kind){
  const positions:number[]=[],indices:number[]=[],colours:number[]=[];
  function face(q:P[],normal:P,light:number){
    const [a,b,c]=q, start=positions.length/3;
    const u=b.map((t,i)=>t-a[i]),v=c.map((t,i)=>t-a[i]);
    const dot=(u[1]*v[2]-u[2]*v[1])*normal[0]+(u[2]*v[0]-u[0]*v[2])*normal[1]+(u[0]*v[1]-u[1]*v[0])*normal[2];
    for(const p of q) { positions.push(...p);colours.push(light,light,light); }
    for(let j=2;j<q.length;j++){
      if(dot>=0)indices.push(start,start+j-1,start+j);
      else indices.push(start,start+j,start+j-1);
    }
  }
  function box(x:number,y:number,z:number,sx:number,sy:number,sz:number,tone:number){
    const X=(k:number)=>x+k*sx*.5,Y=(k:number)=>y+k*sy*.5,Z=(k:number)=>z+k*sz*.5;
    for(const s of [-1,1]){
      const u=X(s),v=Y(s),t=Z(s);
      face([[u,Y(-1),Z(-1)],[u,Y(1),Z(-1)],[u,Y(1),Z(1)],[u,Y(-1),Z(1)]],[s,0,0],tone);
      face([[X(-1),v,Z(-1)],[X(1),v,Z(-1)],[X(1),v,Z(1)],[X(-1),v,Z(1)]],[0,s,0],tone);
      face([[X(-1),Y(-1),t],[X(1),Y(-1),t],[X(1),Y(1),t],[X(-1),Y(1),t]],[0,0,s],tone);
    }
  }
  function handle(s:number,brief:boolean) {
    const X=brief?.022:.034,H=brief?-.108:-.127;
    const path:P[]=[[s*X,H,-.077],[s*X,H+.044,-.074],[s*.014,-.017,-.052],
      [s*.01,0,-.033],[s*.01,0,.033],[s*.014,-.017,.052],[s*X,H+.044,.074],[s*X,H,.077]];
    const d=brief?.008:.004,w=brief?.011:.004;
    const sections=path.map(([x,y,z],i)=>{
      const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const l=w/Math.hypot(b[2]-a[2],b[1]-a[1]),u=(b[2]-a[2])*l,v=(a[1]-b[1])*l;
      return [[x-d,y-u,z-v],[x+d,y-u,z-v],[x+d,y+u,z+v],[x-d,y+u,z+v]] as P[];
    });
    for(let i=1;i<sections.length;i++)for(let j=0;j<4;j++){
      const a=sections[i-1],c=sections[i],k=(j+1)%4;
      const n=a[j].map((v,t)=>v+a[k][t]-2*path[i-1][t]) as P;
      face([a[j],a[k],c[k],c[j]],n,brief?.44:.19);
    }
  }
  if(kind==="paper"){
    for(const s of [-1,1]){
      const x=s*.035,z=s*.17;
      const broad:P[]=[[x,-.124,-.17],[x,-.124,.17],[s*.056,-.411,.17],[s*.056,-.411,-.17]];
      face(broad,[s,0,0],1);
      // An inward return below the lip and a pleat at each end.
      face([[x,-.124,-.17],[x,-.124,.17],[s*.048,-.31,.17],[s*.048,-.31,-.17]],[-s,0,0],.32);
      for(const e of [-1,1])face([[.035*e,-.124,z],[0,-.124,.131*s],[0,-.373,z],[.056*e,-.411,z]],[0,0,s],e>0?.71:.84);
      face([[0,-.373,z],[.056,-.411,z],[-.056,-.411,z]],[0,0,s],.56);
      for(const e of [-1,1])box(s*.035,-.139,e*.078,.005,.012,.012,.23);
      const stamp=(y:number,z:number,w:number,h:number,ink:number)=>{
        const at=(Y:number,Z:number):P=>[s*(.036+(-Y-.124)*.021/.287),Y,Z];
        face([at(y-h,z-w),at(y+h,z-w),at(y+h,z+w),at(y-h,z+w)],[s,0,0],ink);
      };
      for(let i=0;i<5;i++)stamp(-.241-Math.abs(i-2)*.004,(i-2)*.013,.0045,.019-Math.abs(i-2)*.006,.159);
      stamp(-.282,0,.052,.004,.25);
      stamp(-.295,0,.036,.002,.35);
      handle(s,false);
    }
    box(0,-.405,0,.11,.012,.34,.61);
    box(0,-.298,0,.089,.012,.318,.155);
  }else{
    box(0,-.238,0,.076,.26,.388,1);
    box(0,-.105,0,.05,.008,.371,.48);
    box(0,-.099,.132,.017,.006,.043,2.7);
    for(const s of [-1,1]){
      box(s*.041,-.267,0,.006,.178,.35,.79);
      box(s*.043,-.187,0,.003,.008,.344,.25);
      for(const e of [-1,1]){
        box(s*.039,-.155,.077*e,.005,.075,.024,.38);
        box(s*.04,-.138,.077*e,.006,.011,.012,3.2);
        box(s*.03,-.108,.077*e,.028,.015,.02,.44);
      }
      handle(s,true);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}

class Rack {
  private readonly mesh:THREE.InstancedMesh;
  private readonly slots:Int32Array;
  private readonly owners:number[]=[];
  private readonly used:Set<number>=new Set();
  private readonly colour=new THREE.Color();
  constructor(group:THREE.Group,kind:Kind,count:number){
    const material=new THREE.MeshStandardNodeMaterial();
    material.roughness=kind==="paper"?.83:.43;
    material.vertexColors=true;
    const m=this.mesh=new THREE.InstancedMesh(parcelGeometry(kind),material,count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
    m.instanceMatrix.array.fill(0);
    m.frustumCulled=m.matrixAutoUpdate=m.visible=false;
    m.receiveShadow=m.castShadow=true;
    m.layers.enable(RAYS);
    m.count=0;
    this.slots=new Int32Array(count).fill(-1);
    group.add(m);
  }
  begin(){this.used.clear();}
  place(owner:number,m:Float32Array,tint:number){
    let k=this.slots[owner];
    if(k<0){
      k=this.owners.indexOf(-1);
      if(k<0)k=this.owners.length;
      if(k>=this.slots.length)return;
      this.slots[owner]=k;this.owners[k]=owner;
    }
    this.used.add(k);
    (this.mesh.instanceMatrix.array as Float32Array).set(m,k*16);
    this.mesh.setColorAt(k,this.colour.setHex(tint));
  }
  end(){
    const m=this.mesh;
    // Keep instance IDs across frames for reprojection. A departing
    // carrier may leave a hole. Singular instances have no ray entry.
    for(let k=0;k<this.owners.length;k++){
      const i=this.owners[k];
      if(i<0 || this.used.has(k))continue;
      m.instanceMatrix.array.fill(0,k*16,(k+1)*16);
      this.owners[k]=-1;this.slots[i]=-1;
    }
    while(this.owners.at(-1)===-1)this.owners.pop();
    if(m.count || this.owners.length){
      m.count=this.owners.length;
      m.visible=!!m.count;
      m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
    }
  }
}

export class Parcels {
  private readonly racks:Record<Kind,Rack>;
  private readonly matrix=new Float32Array(16);
  private readonly assigned:(Parcel|undefined)[]=[];
  constructor(group:THREE.Group,count:number){
    this.racks={paper:new Rack(group,"paper",count),case:new Rack(group,"case",count)};
  }
  begin(){ this.racks.paper.begin();this.racks.case.begin(); }
  show(i:number,p:Carrier,model:string,fresh:boolean,d:number,m:Float32Array,hands:number[][]|undefined,k:number,left:number){
    if(fresh)this.assigned[i]=parcel(p,model);
    const item=this.assigned[i];
    if(!item || !hands?.[k] || d>=55)return;
    const transform=carriedMatrix(this.matrix,m,hands,k,left,item);
    this.racks[item.kind].place(i,transform,item.tint);
    return hands[k].length>=12 ? (item.side===1?1:2) : 0;
  }
  end(){ this.racks.paper.end();this.racks.case.end(); }
}
