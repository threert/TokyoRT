// A window piece is built around the tailor's form. Local +z faces the
// glass, so a turn of the whole plinth changes the overlap of both lapels.
import { INDOOR,layer } from "../layers.ts";
import { type Builder,type V3,type Look,look } from "./build.ts";
import { shaded } from "./display-light.ts";
import { counter } from "./counter.ts";
import type { Plane } from "./text.ts";

const walnut=look(0x614331,layer.wood,.42),pearl=look(0xf6eddb,INDOOR,.67);
const gold=look(0xd3aa67,layer.metal,.31,.69),bronze=look(0x826242,layer.metal,.53,.56);
const piping=look(0x372b29,INDOOR,.56), wine=look(0x873430,INDOOR,.62);

type Section=[height:number,halfWidth:number,halfDepth:number,offset?:number,front?:number];
function fabric(b:Builder,p:Plane,soft=false) {
  const pieces=counter(b,p),{pt}=pieces;
  // Vary the drape at the bottom edge. Normals follow each pleat.
  function body(rings:Section[],m:Look,n=12,curl=0,lift=0){
    // A jacket takes light across the shoulder rather than on flat
    // panels. Subdivide the hem and sleeves in their own frame. The
    // anchors of the lapels, buttons and seams stay where they were.
    if(soft && curl>0){
      n=n===10?16:24;
      const length=(rings.length-1)*2,first=b.pos.length/3;
      function sample(i:number,j:number):V3{
        const row=Math.min(rings.length-2,Math.floor(j/2)),t=j/2-row;
        const value=(k:number)=> {
          const at=(u:number)=>rings[Math.max(0,Math.min(rings.length-1,row+u))][k]??0;
          const lo=at(0),hi=at(1);
          // Non-uniform intervals: keep height monotone even at the collar.
          return k===0?lo+(hi-lo)*t:
            lo+(hi-lo)*t+t*(1-t)*.32*((2*lo-at(-1)-hi)*(1-t)+(2*hi-at(2)-lo)*t);
        };
        const y=value(0),w=value(1),d=value(2),u=value(3),v=value(4);
        const a=2*Math.PI*i/n,r=j/length;
        const fold=6*a-.87+.46*Math.sin(7*r+u*11)+.42*r;
        const side=Math.pow(Math.sin(a),2),q=Math.sin(fold)*.61+.36*Math.sin(11*a-1.53*r+.54);
        const ripple=curl*q*(1-r)*1.34+.0028*Math.sin(a*19+r*9.2)*Math.sin(Math.PI*r);
        const tuck=.0036*Math.cos(r*24+Math.sin(a*4.3)*2.7)*side*Math.sin(Math.PI*r);
        return pt(u+(w+ripple+tuck)*Math.sin(a),y+ripple*(1-r)*.52,v+(d+ripple+tuck)*Math.cos(a));
      }
      for(let j=0;j<=length;j++)for(let i=0;i<n;i++) {
        const a=sample(i-1,j),c=sample(i+1,j),d=sample(i,Math.max(0,j-1)),e=sample(i,Math.min(length,j+1));
        const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2],x=e[0]-d[0],y=e[1]-d[1],z=e[2]-d[2];
        const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x,L=Math.hypot(nx,ny,nz);
        const p0=sample(i,j),wear=.966-.019*Math.cos(.71*j+2*Math.PI*i*8/n)-.12*(1-j/length)**8;
        const k=b.vertex(...p0,nx/L,ny/L,nz/L,shaded(m,wear));
        if(j){
          const l=first+j*n+(i+1)%n;
          b.tri(k-n,l-n,l);b.tri(k-n,l,k);
        }
      }
      const [h,,,x=0,z=0]=rings.at(-1)!;
      const top=b.vertex(...pt(x,h+lift,z),0,1,0,m);
      for(let i=0;i<n;i++)b.tri(top,first+length*n+i,first+length*n+(i+1)%n);
      return;
    }
    const point=(i:number,j:number):V3=>{
      const [y,w,d,x=0,z=0]=rings[j],a=2*Math.PI*i/n;
      const f=Math.sin(5*a+.68)*curl*Math.max(0,1-j*.62);
      return pt(x+(w+f)*Math.sin(a),y+(j===0?f*.39:0),z+(d+f)*Math.cos(a));
    };
    for(let j=1;j<rings.length;j++){
      const side=shaded(m,j===1&&curl===0?.891:.956);
      for(let i=0;i<n;i++){
        const fold=curl>0&&j<3?.068*(1-Math.cos(5*(i+.5)*Math.PI*2/n+.68))*(j===1?1:.39):0;
        b.quad(point(i,j-1),point(i+1,j-1),point(i+1,j),point(i,j),fold?shaded(side,1-fold):side);
      }
    }
    const k=rings.length-1,[y,,,x=0,z=0]=rings[k];
    const mid=b.vertex(...pt(x,y+lift,z),0,1,0,m);
    let a=b.vertex(...point(0,k),0,1,0,m);
    for(let i=1;i<=n;i++){
      const c=b.vertex(...point(i,k),0,1,0,m); b.tri(mid,a,c); a=c;
    }
  }
  // A narrow welt, binding or seam in the plane of the garment.
  function strip(a:V3,c:V3,w:number,m:Look){
    const dx=c[0]-a[0],dy=c[1]-a[1],s=w*.5/Math.hypot(dx,dy);
    const f=(q:V3,i:number)=>pt(q[0]+dy*s*i,q[1]-dx*s*i,q[2]);
    b.quad(f(a,1),f(c,1),f(c,-1),f(a,-1),m);
  }
  return {...pieces,body,strip};
}

// Sample the first surface along the garment's local +z. A flat trim
// spanning the convex chest can otherwise disappear halfway along it.
function fittedFront(b:Builder,p:Plane,first:number) {
  const triangles:number[][]=[];
  function local(j:number){
    const k=3*b.idx[j],x=b.pos[k]+b.ox-p.o[0],z=b.pos[k+2]+b.oz-p.o[2];
    return [x*p.tx+z*p.tz,b.pos[k+1]-p.o[1],x*p.nx+z*p.nz];
  }
  for(let i=first;i<b.idx.length;i+=3){
    const a=local(i),c=local(i+1),d=local(i+2);
    const r=c.map((v,k)=>v-a[k]),s=d.map((v,k)=>v-a[k]);
    const det=r[0]*s[1]-r[1]*s[0];
    if(det>1e-9)triangles.push([...a,...r,...s,1/det]);
  }
  return (x:number,y:number)=>{
    let front=0;
    for(const [u,v,z,dx,dy,dz,ex,ey,ez,scale] of triangles){
      const j=((x-u)*ey-(y-v)*ex)*scale,k=((y-v)*dx-(x-u)*dy)*scale;
      if(j>=-1e-6&&k>=-1e-6&&j+k<=1.000001)front=Math.max(front,z+j*dz+k*ez);
    }
    return Math.max(.068,front);
  };
}

export function suit(b:Builder,p:Plane,cloth:Look,edge:Look,style:"tailor"|"denim"|"wrap"|"coat",long=false) {
  const {pt,body,round,strip}=fabric(b,p,b.walkLighting&&(style==="denim"||style==="tailor"));
  const wrap=style==="wrap", denim=style==="denim", over=long||wrap;
  const hem=wrap?.13:over?.39:denim?.78:.678;
  body([[0,.144,.144],[.019,.144,.144],[.032,.12,.12]],bronze);
  body([[.031,.019,.019],[b.walkLighting?Math.max(.72,hem+.046):.72,.014,.014]],gold,8);
  body([[1.344,.081,.076],[1.526,.066,.061],[1.557,.06,.058]],pearl);
  body([[1.535,.073,.067],[1.566,.071,.067],[1.59,.052,.048]],walnut);
  body([[1.59,.032,.032],[1.606,.027,.027]],gold,8);
  const torso=b.idx.length;
  body([[hem,wrap?.198:over?.26:.232,.156],[.835,.216,.14],[1.026,.173,.12],
    [1.251,.204,.151],[1.367,.215,.119],[1.423,.178,.096],[1.468,.096,.079]],
    cloth,16,over?.014:.006);
  const front=b.walkLighting&&(denim||style==="tailor")?fittedFront(b,p,torso):undefined;
  const trim=denim?look(0xc79b67,INDOOR,.66):wrap?pearl:edge;
  for(const sign of [-1,1]){
    // Follow the outer edge of the shoulder into the hanging sleeve.
    const q=(x:number,y:number,z:number)=>pt(sign*x,y,z);
    const flap=(a:V3,c:V3,d:V3,e:V3,m:Look)=>sign>0?b.quad(a,c,d,e,m):b.quad(c,a,e,d,m);
    const arm=(y:number,w:number,d:number,x:number,z=0):Section=>[y,w,d,x*sign,z];
    const v=wrap?.626:.787;
    body([arm(v,.059,.071,.247,.056),arm(.994,.065,.085,.244,.005),
      arm(1.266,.067,.099,.203),arm(1.35,.07,.092,.185),arm(1.411,.049,.066,.162)],cloth,10,.004);
    body([arm(v-.009,.061,.074,.247,.056),arm(v+.028,.062,.076,.247,.056)],edge,10);
    if(wrap){
      flap(q(.102,1.383,.095),q(.177,1.402,.081),q(.051,1.49,.079),q(.032,1.437,.114),trim);
      continue;
    }
    for(let j=0;j<2;j++)round(sign*.252,.81+j*.022,.125,.134,.006,.005,bronze,denim?gold:piping,6);
    if(front) {
      // Two joined facings with a continuous narrow shirt edge. Sample
      // the front at every turn and leave an actual folded outer lip.
      const ribbon=(rows:number[][],m:Look,depth:number)=>{
        const at=([y,u,v]:number[],side:number)=>{
          const x=sign*(side?v:u);
          return pt(x,y,front(x,y)+depth+(side?.006:0));
        };
        for(let i=1;i<rows.length;i++)flap(at(rows[i-1],0),at(rows[i-1],1),at(rows[i],1),at(rows[i],0),m);
      };
      const line=[[1.15,.003,.012],[1.239,.026,.064],[1.302,.041,.096],[1.346,.052,.148],
        [1.372,.063,.104],[1.41,.069,.138],[1.455,.051,.071]];
      ribbon(line,edge,.008);
      ribbon(line.map(([y,x])=>[y,Math.max(0,x-.007),x]),denim?trim:pearl,.012);
      if(denim){
        ribbon([[1.121,.094,.109],[1.145,.06,.153],[1.185,.06,.156],[1.218,.062,.158]],edge,.006);
        ribbon([[1.188,.101,.112],[1.203,.059,.156],[1.23,.058,.156]],cloth,.018);
        ribbon([[1.199,.06,.153],[1.203,.06,.153]],trim,.024);
      }else ribbon([[.87,.073,.17],[.904,.073,.172]],edge,.011);
      continue;
    }
    flap(q(.006,1.131,.146),q(.169,1.347,.092),q(.104,1.38,.136),q(.063,1.354,.149),edge);
    flap(q(.051,1.336,.153),q(.136,1.411,.107),q(.062,1.474,.083),q(.029,1.397,.143),edge);
    strip([sign*.063,1.454,.101],[sign*.006,1.168,.151],.016,pearl);
    if(denim){
      flap(q(.06,1.143,.151),q(.159,1.155,.099),q(.165,1.241,.099),q(.066,1.232,.151),edge);
      strip([sign*.061,1.219,.154],[sign*.161,1.229,.107],.005,trim);
    }else{
      const h=over?.806:.884;
      flap(q(.077,h,.139),q(.184,h+.03,.084),q(.183,h+.065,.083),q(.076,h+.035,.137),edge);
    }
  }
  if(wrap){
    strip([-.09,1.429,.119],[.119,1.028,.135],.048,edge);
    strip([.099,1.44,.12],[-.125,1.025,.159],.042,pearl);
    body([[.918,.216,.153],[1.08,.20,.149]],edge,16);
    body([[.99,.215,.158],[1.007,.215,.158]],gold,16);
    for(let j=0;j<3;j++)for(let i=0;i<3;i++){
      const x=(j-.8)*.048+.028*i;
      round(x,.212+.087*i+.032*j,.105-x*x*1.4,.17-x*x*1.4,.016,.023,trim,i===j?edge:trim,6);
    }
    return;
  }
  if(front) {
    const face=(sections:number[][],m:Look,lift:number)=>{
      const q=([y,x,u=0]:number[],s:number)=>{
        const X=u+x*s;
        return pt(X,y,front(X,y)+lift);
      };
      for(let i=1;i<sections.length;i++) {
        const a=sections[i-1],c=sections[i];
        b.quad(q(a,-1),q(a,1),q(c,1),q(c,-1),m);
      }
    };
    const line=[[1.166,.003],[1.22,.014],[1.274,.029],[1.343,.046],[1.39,.059],[1.442,.052]];
    face(line,denim?shaded(cloth,.72):pearl,.010);
    if(!denim){
      face([[1.18,.011],[1.27,.019],[1.334,.014],[1.39,.012],[1.414,.026]],wine,.021);
      face([[1.249,.038,.109],[1.264,.032,.109]],pearl,.009);
    }
    face([hem+.008,.837,.93,1.026,1.087,1.145].map(h=>[h,.005,-.011]),edge,.006);
    const n=denim?5:3;
    for(let i=0;i<n;i++) {
      const y=1.122-i*(denim?.071:.108),z=front(.012,y);
      round(.012,y,z-.005,z+.009,.011,.009,bronze,denim?gold:piping,8);
    }
    return;
  }
  if(style==="coat"&&!long){
    // The two ends of the scarf lie over the binding, at different
    // heights. A doubled return round the back covers the neck seam.
    body([[1.405,.107,.123],[1.447,.132,.129],[1.486,.114,.111],[1.507,.098,.097]],wine,14,.004);
    for(const sign of [-1,1]){
      const hem=sign<0?1.081:1.186;
      const a:V3=[sign*.046,1.462,.127],c:V3=[sign*.078,1.317,.152],d:V3=[sign*.095,hem,.148];
      strip(a,c,.079,wine);strip(c,d,.076,wine);
      for(const f of [.024,.051,.062])strip([d[0]-.037,hem+f,.151],[d[0]+.037,hem+f+.006*sign,.151],.006,pearl);
      for(let i=0;i<8;i++){
        const x=d[0]+(i-3.5)*.009;
        strip([x,hem+.006,.151],[x+.003*sign,hem-.025-.004*(i%3),.152],.004,wine);
      }
    }
  }
  if(style==="tailor"){
    b.quad(pt(-.042,1.372,.15),pt(.042,1.372,.15),pt(.063,1.439,.114),pt(-.063,1.439,.114),pearl);
    strip([0,1.398,.153],[0,1.177,.158],.043,wine);
    strip([0,1.374,.162],[0,1.413,.157],.055,wine);
    strip([.072,1.234,.149],[.171,1.254,.099],.018,edge);
    strip([.084,1.251,.149],[.139,1.269,.119],.016,pearl);
  }
  const n=denim?5:over?4:3;
  for(let j=0;j<n;j++){
    const v=1.135-j*(denim?.074:.108);
    const z=v>1.06?.139:v>.93?.126:.143;
    round(.016,v,z-.014,z+.009,.012,.011,bronze,denim||long?gold:piping,8);
  }
  strip([-.013,1.14,.147],[-.013,1.02,.126],.009,edge);
  strip([-.013,1.02,.126],[-.013,.834,.146],.009,edge);
  strip([-.013,.834,.146],[-.013,hem,.163],.009,edge);
  if(denim)strip([-.118,hem+.023,.137],[.114,hem+.023,.137],.009,trim);
}

export function satchel(b:Builder,p:Plane,m:Look,e:Look,details=true) {
  const {pt,body,panel,box,strip,round}=fabric(b,p);
  body([[0,.145,.061],[.027,.17,.076],[.182,.156,.069],[.207,.142,.05]],m,12);
  for(const z of (details?[-.046,.047]:[.05])){
    const handle=(angle:number)=>pt(.077*Math.cos(angle),.189+.127*Math.sin(angle),z);
    const lining=(angle:number)=>pt(.064*Math.cos(angle),.189+.113*Math.sin(angle),z);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/10,c=(i+1)*Math.PI/10;
      b.quad(handle(a),handle(c),lining(c),lining(a),e);
    }
  }
  b.quad(pt(-.109,.127,.072),pt(.109,.127,.072),pt(.122,.201,.056),pt(-.122,.201,.056),e);
  strip([-.108,.128,.075],[.108,.128,.075],.004,bronze);
  box(-.028,.028,.111,.143,.073,.085,gold,.002);
  panel(0,.126,.022,.007,.086,bronze);
  if(!details)return;
  for(const s of [-1,1]){
    round(s*.07,.181,.048,.069,.014,.012,bronze,gold,8);
    strip([s*.081,.191,.061],[s*.081,.148,.077],.012,m);
    strip([s*.14,.024,.049],[s*.122,.189,.042],.005,e);
  }
  strip([.077,.185,.068],[.108,.116,.081],.006,gold);
  strip([.108,.118,.082],[.117,.078,.079],.031,e);
}

export function fedora(b:Builder,p:Plane,m:Look,e:Look,near=true){
  const {body}=fabric(b,p);
  body([[0,.165,.17],[.009,.173,.181],[.018,.112,.118]],m,near?14:8);
  body([[.016,.105,.115],[.037,.109,.112],[.118,.094,.103],[.131,.076,.085],[.117,.041,.067]],m,near?12:7);
  body([[.028,.11,.116],[.064,.106,.113]],e,near?12:7);
}
