// Restaurant replicas seen from the pavement. Each portion sits in a
// real dish on a separate inclined stand. Coordinates in metres relative
// to the foot of that dish. Increasing z is towards the viewer.
import { CASE_PLATE, CASE_WAX } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import type { Plane } from "./text.ts";

const glaze=(hex:number,r=.39)=>look(hex,CASE_WAX,r);
const enamel=(hex:number)=>look(hex,CASE_PLATE,.212);
const porcelain=enamel(0xf2eee2),cobalt=enamel(0x1c314b),vermilion=enamel(0xa41e13),lip=enamel(0xc1984c),
  lacquer=enamel(0x39221e),oyster=glaze(0xebe3c4),white=glaze(0xfff9d6),yolk=glaze(0xff9510),
  wheat=glaze(0xf3ba56),green=glaze(0x5b9928),lime=glaze(0xc1d75a),pink=glaze(0xf6abad),
  skin=glaze(0xefbe74),fold=glaze(0xffebac),baked=glaze(0xd47118),toast=glaze(0x8c3c0e),
  chili=glaze(0xe14314),oil=glaze(0x8c2710,.16);
const tau=Math.PI*2;
type Ring=[number,number,Look];
export const selections=[
  ["焼餃子","420"],["ねぎ餃子","520"],["水餃子","480"],
  ["中華そば","780"],["味玉そば","890"],["担々麺","950"],
  ["炒飯","680"],["天津飯","820"],["焼豚丼","760"]
] as const;

// Heights come from the same radial profile used by the porcelain mesh.
export function plateHeight(x:number,z:number){
  const r=Math.hypot(x,z/.77);
  if(r<.067)return .015;
  if(r<.087)return .015+(r-.067)*.05;
  if(r<.102)return .016+(r-.087)/15;
  return .017+Math.min(.011,(r-.102)*.44);
}
// Cross-sections of the same portions, in millimetres. A fold only
// pinches the top edge. The belly of the wrapper stays soft and rounds
// out below the seam. Separate contours for boiled and pan-browned skins.
export function foldedSkin(b:Builder,point:(x:number,y:number,z:number)=>V3,
  x:number,y:number,z:number,angle:number,k:number,boiled=false){
  const co=Math.cos(angle),si=Math.sin(angle);
  const noise=(n:number)=>Math.sin(1.7+n*16.417+k*47.78+z*27.94);
  const roll=boiled?.12*noise(18):.785+.116*noise(1),cc=Math.cos(roll),ss=Math.sin(roll);
  const count=5+((k+1)%3),steps=boiled?28:38;
  const length=boiled?37.5:39.2+1.3*noise(3),arch=boiled?13:8.1+noise(5)*2;
  const rows:{pos:V3;material:Look}[][]=[];
  let floorGap=Infinity;
  for(let i=0;i<=steps;i++){
    const r=2*i/steps-1,t=r*.67+.33*Math.sin(r*Math.PI/2);
    const q=.048+.952*Math.max(0,1-t*t)**.56, w=q*(.95+.046*noise(7)+.018*Math.sin(8*t+k));
    const shift=.89*noise(17)*Math.sin(t*4+k)+.4*Math.sin(t*11.2);
    // Unequal spacing, rounded overlapping pleats; the darker valley
    // lies under one lip instead of extending all the way round the food.
    const phase=(t*.5+.5)*tau*count+k*1.67+.45*Math.sin(t*6.7+k);
    const pinch=(.5+.5*Math.sin(phase+.52*Math.sin(phase)))**2;
    const tail=2.3*pinch+.68*Math.sin(phase+1.18);
    const crest=41+noise(9)*1.13+1.2*Math.cos(t*7+k)+tail;
    const face=17.3+1.1*noise(8)+.6*Math.sin(t*6+k);
    const wave=.62*Math.sin(t*13+k)+.38*Math.sin(t*21+4*k);
    const twist=1.22*Math.sin(3.1*t+k);
    const fold=1.82*tail+shift+twist;
    const contour:[number,number,number][]=[
      [0,7,0],[1.2,11.5,.15],[4.7,face-1.1,.57],[9.3,face,.91],
      [14.5,face+.22*wave,1],[20.6,face+.13*wave,.93],[24.8,face-1.2,.66],
      [28.5,face-4+.4*tail,.17],[32.6,9+.46*fold,0],[36.5,4.8+.69*fold,0],
      [crest-.86,2.6+fold,0],[crest,1+fold,0],[crest-1.85,-1+fold,0],
      [35.6,-1.7+.76*fold,0],[31.6,-5.4+.59*fold,0],[27,-11.1+.31*tail,0],
      [20,-15.3+.18*tail,0],[12.4,-16.42,0],[6.6,-15.4,0],[1.44,-11.6,0],[.1,-6,0]
    ];
    rows.push(contour.map(([h,d,sear],j)=>{
      const seam=j>=8&&j<=14;
      const width=d*w+(arch*t*t-2.6)+twist*q;
      const top=h*q+1.85*t*t+(boiled?-3.65*q:0);
      const along=t*length+.46*Math.sin(q*7+k)*q+(seam?pinch*1.72*q:0);
      const forward=(width*cc-top*ss+(boiled?0:5.7))*.001;
      const X=x+along*.001*co+forward*si,Z=z+forward*co-along*.001*si;
      const Y=y+.001*(top*cc+width*ss+(boiled?0:15.1*ss-3.14));
      const pos:V3=[X,Y,Z];
      if(!boiled)floorGap=Math.min(floorGap,Y-plateHeight(X,Z));
      const freckle=Math.sin(16.21*t+k*4.8+j*.79)*.23+.111*Math.cos(23*t-j*2.14)+noise(12)*.078;
      const brown=boiled?0:Math.min(1,sear*(.785+freckle)*(.53+.53*q));
      const light=(seam?1.037:1)+.022*wave-.048*pinch*(seam?1:.12);
      const cream=boiled?[236,229,199]:[239,212,160];
      const tint=cream.map((v,a)=>Math.max(0,Math.min(255,
        Math.round((v+([150,62,16][a]-v)*brown)*light)))) as V3;
      const material:Look={tint,layer:CASE_WAX,rough:Math.round(255*(boiled?.225:.328-.116*brown)),
        extra:1+Math.round(199*brown)};
      return {pos,material};
    }));
  }
  // Settle the lowest spot of each portion separately. Allow the base
  // to flatten over the bottom two millimetres and follow the actual glazed plate.
  for(const row of rows)for(const o of row) {
    const [x,y,z]=o.pos;
    const fit=boiled?y:Math.max(plateHeight(x,z)-.00013,y-floorGap-.00183);
    o.pos=point(x,fit,z);
  }
  // Normals from the fitted shell. Both sides of a crease have distinct
  // tangents and their reflections change naturally with the eye.
  const countAround=rows[0].length;
  for(let i=0;i<=steps;i++){
    const row=rows[i],base=b.pos.length/3;
    for(let j=0;j<countAround;j++){
      const a=rows[Math.max(0,i-1)][j].pos,c=rows[Math.min(steps,i+1)][j].pos;
      const e=row[(j+countAround-1)%countAround].pos,f=row[(j+1)%countAround].pos;
      const u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
      const p=f[0]-e[0],s=f[1]-e[1],l=f[2]-e[2];
      const X=v*l-w*s,Y=w*p-u*l,Z=u*s-v*p,N=Math.hypot(X,Y,Z);
      b.vertex(...row[j].pos,...(N>1e-11?[X/N,Y/N,Z/N]:[0,-1,0]) as V3,row[j].material);
    }
    for(let j=0;j<countAround;j++){
      const h=(j+1)%countAround,a=base+j,c=base+h;
      if(i){
        b.tri(a-countAround,a,c);b.tri(a-countAround,c,c-countAround);
      }
      if((!i||i===steps)&&j&&h)b.tri(base,i?c:a,i?a:c);
    }
  }
}

export function portion(b:Builder,p:Plane,x0:number,y0:number,z0:number,dish:number,tilt:number){
  const c=Math.cos(tilt),s=Math.sin(tilt);
  function direction(x:number,y:number,z:number):V3{
    const u=y*s+z*c;
    return [x*p.tx+u*p.nx,y*c-z*s,x*p.tz+u*p.nz];
  }
  function point(x:number,y:number,z:number):V3{
    const v=direction(x,y,z);
    return [p.o[0]+x0*p.tx+z0*p.nx+v[0],p.o[1]+y0+v[1],p.o[2]+x0*p.tz+z0*p.nz+v[2]];
  }
  // Turn a cross-section around the axis. Flat foot, outward flare,
  // contrasting lip, inward bevel and a bottom which faces upwards.
  function turn(x:number,z:number,profile:Ring[],aspect=1,n=22,tiltX=0,tiltZ=0){
    let row:number[]=[],last=0;
    for(let j=0;j<profile.length;j++){
      const [r,y,m]=profile[j],lo=profile[Math.max(0,j-1)],hi=profile[Math.min(profile.length-1,j+1)];
      const dy=hi[1]-lo[1],dr=hi[0]-lo[0],ids:number[]=[];
      for(let i=0;i<(r?n:1);i++){
        const a=tau*i/n,u=Math.sin(a),v=Math.cos(a);
        const Y=r?-dr:Math.sign(-dr),X=(r?u*dy:0)-tiltX*Y,Z=(r?v*dy/aspect:0)-tiltZ*Y,L=Math.hypot(X,Y,Z)||1;
        const normal=direction(X/L,Y/L,Z/L);
        ids.push(b.vertex(...point(x+u*r,y+r*(u*tiltX+v*aspect*tiltZ),z+v*r*aspect),...normal,m));
      }
      if(j)for(let i=0;i<n;i++){
        const k=(i+1)%n;
        if(last)b.tri(row[i],row[k],ids[r?k:0]);
        if(r)b.tri(row[last?i:0],ids[k],ids[i]);
      }
      row=ids;last=r;
    }
  }
  function cut(x:number,z:number,y:number,r:number,h:number,m:Look,outer=m,ratio=1,n=8){
    turn(x,z,[[r*.8,y,outer],[r,y+h*.74,outer],[r*.9,y+h,m],[0,y+h,m]],ratio,n);
  }
  function plate(edge:Look){
    const surface:Ring[]=[];
    // Isolate the contact gradients to the two trays with small portions.
    // A single triangle spanning the base would wash out their shadows.
    const count=dish<2?31:6;
    for(let i=count;i>=0;i--){
      const r=.102*i/count;
      surface.push([r,plateHeight(r,0),porcelain]);
    }
    turn(0,0,[[0,.001,porcelain],[.064,0,porcelain],[.07,.006,porcelain],[.112,.011,porcelain],
      [.139,.026,edge],[.142,.03,edge],[.139,.033,porcelain],[.134,.032,porcelain],
      [.129,.029,edge],[.127,.028,porcelain],...surface],.77,dish<2?98:35);
  }
  function bowl(out:Look,soup:Look,h=.09){
    const broth=dish>=3&&dish<=5;
    if(broth)soup={...soup,rough:46,extra:236};
    const pool:Ring[]=[],n=broth?16:7;
    for(let i=n;i>=0;i--)pool.push([.108*i/n,h-.012,soup]);
    turn(0,0,[[0,.001,out],[.043,0,out],[.047,.01,out],[.065,.018,out],[.092,.042,out],
      [.112,h-.014,out],[.119,h-.008,lip],[.12,h-.002,out],[.119,h,porcelain],[.115,h,porcelain],
      [.11,h-.01,porcelain],[.109,h-.012,soup],...pool],1,broth?51:32);
  }
  // Thin scallion rounds with an open centre and a lighter cut face.
  function scallion(x:number,y:number,z:number,phase:number){
    const r=.0047+.0013*Math.cos(phase),lean=.0035*Math.sin(phase);
    const p=(a:number,s:number,h:number)=>point(x+s*Math.cos(a),y+lean*Math.cos(a)+h,z+s*Math.sin(a));
    for(let i=0;i<7;i++){
      const a=i*tau/7,c=(i+1)*tau/7;
      b.quad(p(a,r,0),p(a,r,.005),p(c,r,.005),p(c,r,0),green);
      b.quad(p(a,r,.005),p(a,r-.002,.005),p(c,r-.002,.005),p(c,r,.005),lime);
    }
  }
  function garnish(x:number,y:number,z:number,r:number,count:number){
    for(let j=0;j<count;j++){
      const a=j*2.4+1,t=r*Math.sqrt((j+.5)/count);
      const u=x+t*Math.cos(a),v=z+t*Math.sin(a),w=y+.004*(j%3);
      if(j%3===0)scallion(u,w,v,a);
      else b.beam(point(u-.005*Math.cos(a),w,v),point(u+.006*Math.cos(a),w+.005,v+.008*Math.sin(a)),
        .004,.005,j%7===0?chili:j%2?green:lime,0);
    }
  }
  function egg(x:number,z:number,y:number){
    const rim=glaze(0xd1a362,.31),gold=glaze(0xfaa420,.24),heart=glaze(0xc94a03,.18);
    const a=x>0?-.127:.146,v=x>0?-.185:-.067;
    turn(x,z,[[.004,y-.012,rim],[.022,y-.008,rim],[.028,y-.001,oyster],[.031,y+.011,white],
      [.031,y+.016,white],[.029,y+.017,white],[.024,y+.017,white],[.019,y+.0166,oyster],[0,y+.0163,oyster]],.798,37,a,v);
    turn(x,z,[[.0174,y+.016,glaze(0xed8316)],[.0161,y+.0176,gold],
      [.0137,y+.0188,gold],[.0108,y+.0194,glaze(0xef7611,.21)],
      [.007,y+.0198,heart],[.003,y+.0206,heart],[0,y+.0208,glaze(0xe4650a,.22)]],.928,27,a,v);
  }
  // A carved edge, a thin layer of fat and irregular darker muscle,
  // all on a single curved slice. The fat is flush with the meat.
  function chashu(x:number,z:number,y:number){
    const rows=18,n=44,seed=x*197+y*361.1+z*11;
    const brim=glaze(0x7b3015,.31),meat=glaze(0xbd6741,.31);
    turn(x,z,[[0,y-.004,brim],[.0355,y-.001,brim],[.037,y+.004,brim],[.0374,y+.0063,brim]],.93,n);
    const start=b.pos.length/3;
    for(let j=0;j<=rows;j++){
      const f=1-j/rows, r=.0374*f;
      for(let i=0;i<(j===rows?1:n);i++){
        const a=tau*i/n,u=Math.sin(a),v=Math.cos(a);
        const vein=.158*Math.sin(3*a+seed)*f+.074*Math.sin(17*a+seed+j*.95)*f;
        const roll=Math.cos(tau*(f*1.61+vein)+a+seed+.31*Math.sin(2*a));
        const fat=Math.min(1,Math.max(0,(roll-.61)*3.19))*(.72+.18*Math.cos(7*a))*Math.min(1,f*5);
        const fleck=Math.sin(i*13.4+j*9.47+seed)*.10*Math.min(1,3*f);
        const base=j===0?[96,38,14]:j===1?[166,83,39]:[182,97,64];
        const tint=base.map((v,k)=>Math.min(255,Math.round((v+([249,198,134][k]-v)*fat)*(1+fleck)))) as V3;
        const m={...meat,tint,rough:Math.round(87-36*fat)};
        const h=.0063+(1-f*f)*(.0023+.00069*fat+.0018*f*Math.cos(3*a+seed));
        const n0=.13*f;
        b.vertex(...point(x+u*r,y+h,z+v*r*.93),...direction(u*n0,Math.sqrt(1-n0*n0),v*n0),m);
      }
      if(j)for(let i=0;i<n;i++){
        const l=(i+1)%n,p=start+(j-1)*n;
        b.tri(p+i,p+l,p+n+(j===rows?0:l));
        if(j<rows)b.tri(p+i,p+n+l,p+n+i);
      }
    }
  }
  // A smooth strand in the inclined bowl's frame. Sweep a rounded
  // section perpendicular to the true 3D tangent, including where the
  // strand dips below the broth. It bends underneath the sliced toppings.
  function strand(i:number,hot:boolean) {
    const phase=i*2.399,angle=phase*.71,sn=Math.sin(angle),cs=Math.cos(angle);
    const a0=.065+.014*Math.cos(8.33*i),b0=.049+.017*Math.sin(4.27*i);
    const r=.00176+(i%3)*.00019,N=62,sides=5;
    const material=i%4===0?glaze(0xe9b45c,.27):i%4===1?glaze(0xf5cf7d,.29):glaze(0xffdf90,.26);
    function path(t:number):V3{
      const a=t*5.98+phase;
      const u=a0*Math.sin(a)+.0054*Math.sin(4*a+phase)+.0072*Math.sin(i*.61);
      const v=b0*Math.cos(a)+.0069*Math.cos(3*a+phase)+.0094*Math.cos(i);
      const x=.002+cs*u-sn*v,z=sn*u+cs*v;
      const lift=Math.min(1,t*8,(1-t)*8);
      let y=.072+lift*(.0077+.0049*Math.cos(4*a+.7*i)+i*.00084);
      function cover(X:number,Z:number,R:number,H:number){
        const d=(Math.hypot(x-X,z-Z)-R)/.007;
        y=Math.min(y,H+.007*Math.max(0,d+1));
      }
      if(!hot){
        cover(-.061,.002,.036,.076);
        cover(-.038,-.041,.036,.083);
      }
      if(dish===3)cover(.004,.05,.025,.087);
      if(dish===4){cover(-.024,.055,.025,.082);cover(.038,.046,.025,.082);}
      return [x,y,z];
    }
    for(let j=0;j<=N;j++){
      const [x,y,z]=path(j/N),lo=path((j-.46)/N),hi=path((j+.46)/N);
      const dx=hi[0]-lo[0],dy=hi[1]-lo[1],dz=hi[2]-lo[2],l=Math.hypot(dx,dz)||1,L=Math.hypot(dx,dy,dz)||1;
      const sx=-dz/l,sz=dx/l,ux=-sz*dy/L,uy=l/L,uz=sx*dy/L;
      const start=b.pos.length/3;
      for(let k=0;k<sides;k++){
        const co=Math.cos(k*tau/sides),si=Math.sin(k*tau/sides);
        const X=co*sx+si*ux,Y=si*uy,Z=co*sz+si*uz;
        b.vertex(...point(x+X*r,y+Y*r,z+Z*r),...direction(X,Y,Z),material);
      }
      if(j)for(let k=0;k<sides;k++){
        const a=start+k,c=start+(k+1)%sides;
        b.tri(a-sides,a,c);b.tri(a-sides,c,c-sides);
      }
    }
  }
  function driedSeaweed(){
    const m=10,n=6,first=b.pos.length/3;
    for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){
      const u=i/m,v=j/n;
      const fold=Math.sin(14*u+.72*Math.cos(4*v)),curl=Math.sin(7.5*u+.5*fold);
      const X=.004+.072*u+.009*v,Y=.077+.079*v+.002*Math.sin(26*u)*v;
      const Z=-.078+.006*u-.018*v+fold*.0015+.004*curl;
      const material=glaze(i%3===0?0x2d4622:i%3===1?0x26341e:0x18251a,.445);
      const k=b.vertex(...point(X,Y,Z),...direction(-.38*Math.cos(7.5*u),.22,.94),material);
      if(i&&j&&k>first+m){b.tri(k-m-2,k-m-1,k);b.tri(k-m-2,k,k-1);}
    }
  }
  switch(dish){
    case 0: case 1:
      plate(dish===0?cobalt:vermilion);
      for(let j=0;j<6;j++){
        const a=(j%3-1)*.047;
        foldedSkin(b,point,a+(j<3?-.012:.012),.016,j<3?-.037:.036,1.18+Math.sin(j)*.08,j);
      }
      if(dish===1)garnish(.001,.044,-.003,.041,28);
      else{
        turn(.095,-.018,[[.018,.019,cobalt],[.027,.031,porcelain],[.028,.042,cobalt],
          [.026,.042,porcelain],[.025,.037,oil],[0,.037,glaze(0x4c1c11)]],.94,15);
        for(let j=0;j<5;j++)cut(.085+j*.004,-.018+.008*Math.sin(2.2*j),.037,.002,.001,chili);
      }
      return;
    case 2:
      bowl(cobalt,glaze(0xf6cd82),.075);
      for(let i=0;i<5;i++){
        const a=i*tau/5;
        foldedSkin(b,point,Math.sin(a)*.061,.054,Math.cos(a)*.061,a,i,true);
      }
      garnish(.006,.076,-.003,.037,21);
      return;
    case 3: case 4: case 5: {
      const hot=dish===5;
      bowl(hot?vermilion:dish===3?porcelain:lacquer,hot?oil:glaze(0x996127,.22));
      for(let i=0;i<13;i++)strand(i,hot);
      if(!hot){
        chashu(-.061,.002,.081);chashu(-.038,-.041,.090);
        driedSeaweed();
        garnish(.043,.094,-.02,.041,18);
      }else{
        for(let i=0;i<20;i++){
          const a=i*2.4,r=Math.sqrt(i)*.01;
          cut(r*Math.cos(a),r*Math.sin(a),.085,.012,.017,i%2?toast:baked,toast,1,5);
        }
        garnish(-.047,.099,-.026,.047,25);
      }
      if(dish===4){egg(-.024,.055,.092);egg(.038,.046,.091);}
      if(dish===3){
        cut(.004,.05,.091,.023,.006,porcelain,white,1,11);
        cut(.004,.05,.097,.014,.003,pink);
      }
      return;
    }
    default:{
      const pork=dish===8;
      if(pork)bowl(lacquer,white,.075);
      else plate(vermilion);
      const offset=pork?.059:.017,m=dish===7?yolk:pork?white:wheat;
      turn(0,0,[[.091,offset,m],[.089,offset+.022,m],[.067,offset+.055,m],[.039,offset+.068,m],[0,offset+.072,m]],1,15);
      if(pork){
        for(let i=0;i<5;i++)chashu(.051*Math.sin(i*1.25),.051*Math.cos(i*1.25),.111+i*.002);
        garnish(0,.137,0,.03,16);
      }else if(dish===6){
        for(let i=0;i<185;i++){
          const a=i*2.4,t=Math.sqrt(i/185),q=.089*t;
          const y=.016+.072*Math.sqrt(1-t*t),x=q*Math.cos(a),z=q*Math.sin(a);
          b.beam(point(x-.005,y,z),point(x+.004,y+.004,z+.004*Math.sin(i*7)),.004,.005,[skin,baked,white,green,chili,wheat,fold,lip,skin,fold,white][i%11],0);
        }
      }else{
        cut(.003,0,.084,.038,.007,oil);
        garnish(0,.095,0,.026,12);
        for(let i=0;i<4;i++)b.beam(point(-.041+i*.015,.093,.03),point(.008+i*.011,.101,-.034),.007,.005,pink);
      }
    }
  }
}
