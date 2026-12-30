// Meter-scale parts are meshes, including the sides and undersides of the
// extrusions. Narrow glass stops, gaskets, shades and interiors are resolved in
// the material. Each piece follows the clipped outline of its own PLATEAU wall.
import { towerFinish } from "../../src/tower-details.ts";
import { equipment } from "./plant.ts";
import earcut from "earcut";
import { outlines } from "../city/text.ts";
import type { MeshData } from "@threert/three/virtual";
import type { Tower, Face } from "./survey.ts";

type Point = [number, number, number]; // along the wall, height, distance out
const ICE = 0, METAL = 1, STONE = 2, SLOT = 3, GLOW = 4, BLADES = 5, SCREEN = 6;
const silver = 0xc4cace, slate = 0x37404c, ink = 0x1a2730, ivory = 0xe5e5df, brass = 0xb99468;
const palette = [
  [0x598cba,0x98a8b4], [0x568194,0xd6d9d6], [0x597e86,0xbbc4bc],
  [0x527482,0xefeee7], [0x605d5a,0xccc3b6], [0x455569,0x898a90],
  [0x65554f,0x967769], [0x697b86,0xc3c1ba], [0x526880,0x909aab],
];
const clamp = (x:number, a:number, b:number) => Math.max(a,Math.min(x,b));
const random = (key:number) => {
  let s = (key | 0) + 97;
  return () => {
    s = (Math.imul(s, 1664525)+1013904223)|0;
    return (s>>>0)/4294967296;
  };
};
// Intersect the *whole* outline, not its bounding rectangle. This also
// returns disjoint spans at recesses and holes in a survey.
function spans(face: Face, at: number, vertical: boolean) {
  const pick = vertical ? 0 : 1, other = 1 - pick;
  const cuts: number[] = [];
  for (const p of face.panels) for (const loop of p) {
    for(let i=0;i<loop.length;i++) {
      const a=loop[i], b=loop[(i+1)%loop.length];
      if ((a[pick]>at)!==(b[pick]>at)) cuts.push(a[other]+(b[other]-a[other])*(at-a[pick])/(b[pick]-a[pick]));
    }
  }
  return cuts.sort((a,b)=>a-b);
}
export function towerMesh(tower: Tower): MeshData {
  const position:number[]=[],normal:number[]=[],uv:number[]=[],surf:number[]=[],paint:number[]=[],index:number[]=[];
  const {x,z,seed,first,floor:H,family:F,top}=tower;
  const coat=tower.cladding;
  const window=coat?.pane ?? palette[F][0], trim=coat?.wall ?? palette[F][1];
  const trimSpec = towerFinish(tower.name), hero = trimSpec.frames;
  for(const face of tower.faces) {
    const {nx,nz,width:W}=face, heights=face.panels.flat(2).map(p=>p[1]);
    const bottom=Math.min(...heights),head=Math.max(...heights),height=head-bottom;
    const roof=head>top-Math.max(6,H*2.2) && height>17;
    const plant=(height<7.8 && head>top-13)||W<2.1||bottom>top-9;
    const pitch=[1.48,1.58,1.67,1.43,1.48,1.56,1.46,1.83,1.56][F];
    const cols=Math.min(123, Math.max(1,Math.round(W/pitch))),B=W/cols;
    const D=hero?.53:.237, skin=D+.014;
    const rng=random(seed*4441+Math.round(face.x*19+face.z*23));
    const section=Math.round(rng()*255);
    const yAt=(k:number)=>first+k*H;
    const start=Math.floor((bottom-first)/H), finish=Math.ceil((head-first)/H);
    const world=([u,y,d]:Point):Point=>[face.x-x+u*nz+d*nx,y,face.z-z-u*nx+d*nz];
    const vertex=(p:Point,n:Point,colour:number,kind:number,level=1)=>{
      const i=position.length/3;
      position.push(...world(p));normal.push(...n);
      uv.push(clamp(p[0]/B/32,-3.999,3.999),clamp((p[1]-first)/H/16,-3.999,3.999));
      surf.push(Math.round((colour>>16)*level),Math.round((colour>>8&255)*level),Math.round((colour&255)*level),kind);
      paint.push(F,seed,section,cols);return i;
    };
    const quad=(a:Point,b:Point,c:Point,d:Point,colour:number,kind:number,level=1)=>{
      const A=world(a),B=world(b),C=world(c);
      const u=B[0]-A[0],v=B[1]-A[1],w=B[2]-A[2],i=C[0]-A[0],j=C[1]-A[1],k=C[2]-A[2];
      const px=v*k-w*j,py=w*i-u*k,pz=u*j-v*i,L=Math.hypot(px,py,pz);
      if (L<1e-6)return;
      const n:Point=[px/L,py/L,pz/L];
      const s=vertex(a,n,colour,kind,level);
      vertex(b,n,colour,kind,level);vertex(c,n,colour,kind,level);vertex(d,n,colour,kind,level);
      index.push(s,s+1,s+2,s,s+2,s+3);
    };
    // A channel whose face can tilt. The back stays open, seated against a wall.
    const channel=(l:number,r:number,y:number,Y:number,d:number,end:number,col:number,kind=METAL,upper=end,closed=false)=>{
      if(r-l<.008 || Y-y<.009 || Math.min(end,upper)-d<.004)return;
      const a:Point=[l,y,end],b:Point=[r,y,end],c:Point=[r,Y,upper],e:Point=[l,Y,upper];
      const a0:Point=[l,y,d],b0:Point=[r,y,d],c0:Point=[r,Y,d],e0:Point=[l,Y,d];
      quad(a,b,c,e,col,kind);
      quad(a0,a,e,e0,col,kind,.74);quad(b,b0,c0,c,col,kind,.78);
      quad(e,c,c0,e0,col,kind);quad(a0,b0,b,a,col,kind,.59);
      if(closed)quad(b0,a0,e0,c0,col,kind,.65);
    };
    // Individual curtain planes. Holes and non-rectangular return walls are
    // triangulated once, never approximated with a rectangular plate.
    for(const p of face.panels) {
      const loop=p.flat(), joints:number[]=[];
      for(let i=1,n=0;i<p.length;i++) joints.push(n+=p[i-1].length);
      const tr=earcut(loop.flat(),joints,2);
      const v=loop.map(([u,y])=>vertex([u,y,D],[nx,0,nz],plant?slate:window,plant?BLADES:ICE));
      for(let i=0;i<tr.length;i+=3){
        const a=tr[i],b=tr[i+1],c=tr[i+2],A=loop[a],B=loop[b],C=loop[c];
        const forward=(B[0]-A[0])*(C[1]-A[1])>(B[1]-A[1])*(C[0]-A[0]);
        index.push(v[a],v[forward?b:c],v[forward?c:b]);
      }
      for(const ring of p)for(let i=0;i<ring.length;i++){
        const [u,y]=ring[i],[v,h]=ring[(i+1)%ring.length];
        quad([u,y,-.04],[v,h,-.04],[v,h,D],[u,y,D],slate,METAL,.7);
      }
    }
    if (plant)continue;
    const upright=(u:number,w:number,out:number,col:number,lo=bottom,hi=head,kind=METAL,d=D-.07)=>{
      u=clamp(u,w/2,W-w/2);
      const cuts=spans(face,u,true);
      for(let i=0;i<cuts.length;i+=2)channel(u-w/2,u+w/2,Math.max(cuts[i],lo),Math.min(cuts[i+1],hi),d,D+out,col,kind);
    };
    const level=(a:number,h:number,out:number,col:number,kind=METAL,d=D-.05)=>{
      const cuts=spans(face,a,false);
      for(let i=0;i<cuts.length;i+=2)channel(cuts[i],cuts[i+1],Math.max(bottom,a-.5*h),Math.min(head,a+.5*h),d,D+out,col,kind);
    };
    // Primary members have a high-contrast reveal and projecting edge.
    const pier=(u:number,w:number,d:number,c:number)=>{
      upright(u,w+.22,d*.32,ink);
      upright(u,w,d,c,F===4?bottom+.09:bottom,head,F===4||F===6?STONE:METAL);
      if(hero && w>.48) upright(u-w*.31,.042,d+.012,slate);
    };
    const belt=(y:number,h:number,deep:number,c:number)=>{
      level(y,h+.24,.09,ink);level(y,h,deep,c,BLADES);
      level(y+h*.5+.07,.11,deep+.08,trim);
      level(y-h*.5-.075,.12,deep+.12,trim);
      if(hero&&W>10)level(y-h*.5+.072,.053,deep+.01,0xffd7a0,GLOW);
    };
    if(height<4||W<2.4){level(head-.082,.15,.14,trim);continue}
    const fine=hero&&height>12;
    // A separate, deeper extrusion on the two end mullions closes the reveal.
    for(const u of [.08,W-.08])upright(u,Math.min(.38,W*.08),.29,trim,bottom,head,METAL,-.08);
    // Station wayfinding in the project's installed OFL typeface. This is
    // live geometry, so the same letters go through the cluster diagnostic.
    const letters=(name:string,x:number,y:number,width:number,height:number,d:number,col:number)=>{
      const glyphs=[...name].map(ch=>outlines(3,ch));
      const gap=.085, n=glyphs.reduce((w,g)=>w+(g?.advance??.4)+gap,0)-gap;
      const sy=Math.min(height/.75,width/n*1.14), sx=Math.min(sy,width/n);
      let at=x-(n*sx)/2;
      for(const g of glyphs) {
        if(g) for(const shape of g.shapes){
          const rings=shape.map(r=>r.map(([u,v])=>[at+u*sx,y+(v-.365)*sy] as [number,number]));
          const flat=rings.flat(), holes:number[]=[];
          for(let i=1,k=0;i<rings.length;i++)holes.push(k+=rings[i-1].length);
          const tr=earcut(flat.flat(),holes);
          const points=flat.map(([u,y])=>vertex([u,y,d],[nx,0,nz],col,8));
          for(let i=0;i<tr.length;i+=3){
            const a=tr[i],b=tr[i+1],c=tr[i+2],A=flat[a],B=flat[b],C=flat[c];
            const ccw=(B[0]-A[0])*(C[1]-A[1])>(B[1]-A[1])*(C[0]-A[0]);
            index.push(points[a],points[ccw?b:c],points[ccw?c:b]);
          }
        }
        at+=sx*((g?.advance??.4)+gap);
      }
    };
    // A folded glass corner. Each pane reaches the continuous sloping
    // transom at both ends. A shared pitch makes even trapezoids planar.
    const skirt=(side:number)=>{
      const n=Math.round(cols*(side===1?.31:.414)), pitch=.055;
      const u=(i:number)=>side>0?i*B:W-i*B;
      const edge=(i:number)=>first+H*(.186+14.42*(1-Math.pow(i/n,.595)));
      const shift=(i:number)=>D+.124+1.035*Math.pow(1-i/n,2)+pitch*(edge(i)-first);
      for(let j=0;j<n;j++){
        const i=side>0?j:j+1, k=side>0?j+1:j;
        const l=u(i),r=u(k),a=shift(i),b=shift(k),h=edge(i),v=edge(k);
        const c=a-(h-first)*pitch,d=b-(v-first)*pitch;
        quad([l,first,a],[r,first,b],[r,v,d],[l,h,c],j%5===0?0x456882:0x527da1,7);
        quad([l,first,D],[r,first,D],[r,first,b],[l,first,a],slate,METAL,.69);
        quad([l,h,c],[r,v,d],[r,v,D],[l,h,D],0x465462,METAL);
        // The two flanges share the seam. A thin cap catches the sun even
        // where the reflection on the glass turns dark.
        const mullion=(q:number)=>{
          const lo=shift(q),z=lo-pitch*(edge(q)-first);
          channel(u(q)-.133,u(q)+.133,first,edge(q),D-.019,lo+.368,ink,METAL,z+.368);
          channel(u(q)-.054,u(q)+.054,first,edge(q),D-.039,lo+.416,0xb6c4d0,METAL,z+.416);
        };
        mullion(j);if(j===n-1)mullion(n);
        const nosing=(bottom:number,top:number,offset:number,colour:number,kind=METAL)=>{
          const p=(s:number,y:number,x:number,dy:number):Point=>[s,y+dy,x+offset-dy*pitch];
          quad(p(l,h,c,bottom),p(r,v,d,bottom),p(r,v,d,top),p(l,h,c,top),colour,kind);
        };
        nosing(-.61,.025,.424,ink);
        nosing(-.078,.039,.45,silver);
        nosing(-.508,-.417,.43,0xffecd0,GLOW);
        if(!j){
          channel(u(0)-.134,u(0)+.134,first,edge(0),-.53,shift(0)+.484,slate,METAL,
            shift(0)-pitch*(edge(0)-first)+.484,true);
        }
      }
    };
    const terrace=(l:number,r:number,y:number)=>{
      // Upper-level observation walkway, edge beam, glass windscreen and
      // an open rail. Vary the return along the span, including at the step.
      const num=Math.round((r-l)/1.35);
      for(let k=0;k<num;k++){
        const u=l+k*(r-l)/num,v=l+(k+1)*(r-l)/num;
        const bend=(p:number)=>D+.79+1.31*Math.sin(Math.PI*p/num)**2;
        const d=bend(k),e=bend(k+1);
        quad([u,y-.91,d],[v,y-.91,e],[v,y,e],[u,y,d],0x667988,METAL);
        quad([u,y,d],[v,y,e],[v,y,-.68],[u,y,-.68],0xaca9a2,STONE);
        quad([u,y-.91,-.3],[v,y-.91,-.3],[v,y-.91,e],[u,y-.91,d],0x35363b,METAL);
        quad([u,y-.123,d+.01],[v,y-.123,e+.01],[v,y-.03,e+.01],[u,y-.03,d+.01],0xffeac2,GLOW);
        for(const t of [0,1]){
          const z0=d-.3,z1=e-.3,g=.095+t*2.05;
          quad([u,y+g,z0],[v,y+g,z1],[v,y+g+.085,z1],[u,y+g+.085,z0],silver,METAL);
        }
        channel(u-.045,u+.045,y,y+2.25,d-.38,d-.235,slate,METAL,d-.235,true);
        if(k%4===0)channel(u-.19,u+.19,y-2.3,y-.72,D-.06,d-.01,slate);
      }
    };
    if (coat && coat.profile !== "glass") {
      // Set reveals behind the trim. At the two-storey plant floors
      // the sill bands give way to a deeper continuous shaded strip.
      const hotel=coat.profile==="hotel", civic=coat.profile==="civic";
      const bronze=coat.profile==="bronze", ribbon=coat.profile==="ribbon";
      const dark=coat.reveal, bright=bronze?0xd6bb8f:hotel?0xe0c6a2:0xd4d8d8;
      const interval=hotel?11:civic?13:bronze?9:12;
      const rhythm=hotel?2:civic?3:bronze?4:6;
      const corner=Math.min(W*.15,bronze?2.37:hotel?1.63:civic?1.22:.48);
      const offset=seed%3;
      for(const side of [1,-1]) {
        const x=side>0?0:W;
        const u=x+side*corner*.5;
        upright(u,corner,.444,trim,bottom,head,STONE,-.06);
        upright(x+side*corner,.117,.504,dark);
        upright(x+side*corner*.24,.059,.475,bright);
      }
      for(let j=1;j<cols;j++) {
        const u=j*B;
        if(u<corner+.28 || u>W-corner-.28)continue;
        if(j%rhythm===0) {
          const thick=hotel?.49:civic?.71:bronze?.903:.21;
          upright(u,thick+.19,.17,dark);
          upright(u,thick,bronze?.488:.341,trim,bottom,head,STONE);
          if(civic||bronze)upright(u+thick*.298,.099,bronze?.56:.413,bright);
        } else if(bronze||civic) {
          upright(u,bronze?.176:.099,.168,dark);
          if(bronze)upright(u-.034,.077,.191,trim);
        }
      }
      for(let k=start+1;k<finish;k++){
        const centre=yAt(k);
        if((k+offset)%interval===0 && centre>bottom+2 && centre<head-3.5) {
          belt(centre,civic?2.34:1.49,.478,dark);
          if((hotel||bronze)&&k>5)level(centre-.967,.063,.57,0xfac47d,GLOW);
          continue;
        }
        const deep=ribbon?.559:bronze?.231:hotel?.199:.225;
        const width=H*(ribbon?.265:hotel?.381:bronze?.416:.352);
        const y=centre-H*(ribbon?.032:.043);
        // A single folded section instead of three intersecting extrusions.
        // Its cap catches the sky. The dark underside reveals the overhang.
        const cuts=spans(face,y,false), low=Math.max(bottom,y-width*.5), high=Math.min(head,y+width*.5);
        if(high-low<.19)continue;
        const back=D-.023, front=D+deep, lip=high-.102, out=front+.058;
        for(let i=0;i<cuts.length;i+=2) {
          const l=cuts[i], r=cuts[i+1];
          if(r-l<.03)continue;
          const a:Point=[l,low,front], b:Point=[r,low,front], c:Point=[r,lip,front], d:Point=[l,lip,front];
          const e:Point=[l,high,out], f:Point=[r,high,out];
          const j:Point=[l,low,back], k:Point=[r,low,back], m:Point=[r,high,back], n:Point=[l,high,back];
          quad(a,b,c,d,trim,STONE);
          quad(d,c,f,e,bright,METAL);
          quad(e,f,m,n,trim,METAL);
          quad(j,k,b,a,dark,METAL,.69);
          // Edge returns share the same outside contour as the cap.
          quad(j,a,d,[l,lip,back],dark,METAL,.78);
          quad(b,k,[r,lip,back],c,dark,METAL,.75);
          quad([l,lip,back],d,e,n,dark,METAL,.78);
          quad(c,[r,lip,back],m,f,dark,METAL,.75);
        }
      }
      // Lift core, screened plant room, and recessed glazing are given
      // different depths. All are clipped by the measured wall outline.
      if(W>21 && height>28 && !ribbon){
        const coreAt=(seed%2===0?.24:.75)*W;
        const core=Math.min(W*.145,civic?5.7:bronze?4.21:3.81);
        const high=bronze||hotel?head-1:head-.37;
        const low=civic?bottom:Math.min(head-12,bottom+H*2);
        upright(coreAt,core,.54,dark,low,high,BLADES);
        for(const side of [-1,1]){
          const u=coreAt+side*core*.48;
          upright(u,.258,.695,trim,low-.03,high,STONE);
          upright(u+side*.124,.064,.771,bright,low-.03,high);
        }
        const slots=Math.max(2,Math.floor(core/.7));
        for(let i=1;i<slots;i++){
          const u=coreAt+core*(i/slots-.5);
          upright(u,.107,.66,bronze?0xb88d52:trim,low+.06,high-.03);
        }
        if(hotel)upright(coreAt-.38*core,.067,.648,0xffcd91,low+.09,high-.85,GLOW);
      }
      // Wrap the change from the original podium to the upper wall.
      // Keep all new work on or above the lower edge of the clipped face.
      if (bottom < first + H && W > 7) {
        level(bottom+.44,.86,.59,dark,BLADES);
        level(bottom+.82,.188,.824,trim,STONE);
        if(hotel||bronze)level(bottom+.67,.062,.771,0xf9ce98,GLOW);
      }
      // A wider, recessed lounge within a pair of offset outer eyebrows.
      // They are built on broad, uninterrupted spans only. Narrow returns
      // and equipment walls keep their existing treatment.
      if ((bronze||hotel) && W>27 && height>H*14) {
        for(let k=interval-offset;k<finish-2;k+=interval*2){
          const low=yAt(k)+H*.26, high=low+H*1.66;
          if(low<bottom+.79||high>head-2.7)continue;
          const wide=Math.min(W*.58,B*(hotel?11:13));
          const left=seed%2?corner+.13:W-corner-wide-.13,right=left+wide;
          const clear=(z:number)=>{
            const s=spans(face,z,false);
            for(let i=0;i<s.length;i+=2)if(s[i]<=left-.09&&s[i+1]>=right+.09)return true;
            return false;
          };
          if(![low-.28,low+.4,(low+high)*.5,high-.4,high+.3].every(clear))continue;
          const outer=D+.886;
          const v=uv.length;
          quad([left,low,outer],[right,low,outer],[right,high,outer],[left,high,outer],
            bronze?0x3d5262:0x5a5246,ICE);
          // One taller room behind this opening, even when it crosses a
          // normal floor line. The unit above begins at its usual height.
          if(uv.length===v+8){
            const y=(k-.148)/16, Y=(k+.774)/16;
            uv[v+1]=uv[v+3]=y;uv[v+5]=uv[v+7]=Y;
          }
          const sill=outer+.591;
          for(const u of [left,right])channel(u-.084,u+.084,low-.14,high+.18,D-.07,sill,trim,STONE);
          for(const y of [low,high]){
            channel(left-.087,right+.087,y-.21,y+.14,D-.048,sill,dark,METAL);
            channel(left-.087,right+.087,y+.056,y+.162,sill-.06,sill+.055,bright,METAL);
          }
          channel(left+.009,right-.009,high-.234,high-.171,outer+.04,sill-.018,0xffca8e,GLOW);
          const bays=Math.max(4,Math.round(wide/1.73));
          for(let i=1;i<bays;i++){
            const u=left+wide*i/bays;
            channel(u-.052,u+.052,low+.126,high-.206,outer-.027,outer+(i%3?.106:.37),i%3?dark:bright);
          }
          for(let i=0;i<6;i++){
            const u=seed%2?right-.34-i*.39:left+.34+i*.39;
            channel(u-.071,u+.071,low+.064,high-.074,sill-.23,sill+.14,bright);
          }
        }
      }
    }else if(F===0){
      // Most bays are clear between very narrow silver stops. The strong
      // vertical rhythm comes from the *interrupted* dark service slots.
      for(let j=1;j<cols;j++){
        if(j%3===0)upright(j*B,.065,.095,0x717f8d);
        if(j%2===0||j<3||j>=cols-2)continue;
        const offset=((j*7+section)%13);
        for(let k=15+(offset%4);k<finish-2;){
          const count=3+Math.floor(rng()*6), end=Math.min(finish-1.12,k+count-.09);
          const u=(j+(rng()<.15?.55:0))*B;
          const w=(j%5===0?.78:.61);
          upright(u,w+.065,.17,0x091017,yAt(k),yAt(end),SLOT);
          upright(u-w/2-.055,.093,.245,0x8597aa,yAt(k),yAt(end));
          upright(u+w/2+.026,.058,.241,0xc9d4d8,yAt(k),yAt(end));
          k+=count+1+Math.floor(rng()*4);
        }
      }
      if(fine&&W>46&&height>180){
        // Wrap two diagonally opposed corners. The hero front reads as
        // one sweep, with the flat, uninterrupted glass on its other side.
        skirt(Math.abs(nz)>.87?-1:1);
        if(trimSpec.letters?.length===2 && (nz>.48 || nx<-.87)) {
          const c=W*(nz>.48?.267:.685),a=c-9.14,b=c+9.14,y=yAt(15);
          channel(a,b,y-2.51,y+2.05,D-.025,D+.36,0x18232e,SLOT);
          channel(a,b,y-2.58,y-2.43,D+.1,D+.46,slate);
          letters(trimSpec.letters[0],c,y+.86,9.93,1.24,D+.45,0xfff6df);
          letters(trimSpec.letters[1],c,y-.91,16.68,1.26,D+.45,0xe2ebf4);
        }
        // The west and north walls both step down at the viewing deck.
        for(const r of face.panels){
          const p=r[0];for(let k=0;k<p.length;k++){
            const [x,y]=p[k],[X,Y]=p[(k+1)%p.length];
            if(Math.abs(y-Y)<.025&&Math.abs(X-x)>8&&y>head-10)terrace(Math.min(x,X),Math.max(x,X),y+.46);
          }
        }
        level(yAt(13)-.5,.414,.37,0x2f4251);
        level(yAt(13)-.72,.064,.433,0xfde2b8,GLOW);
        for(let i=0;i<5;i++)level(head-1.83-i*.22,.148,.34,0x5f6976);
      }
    }else if(F===3){
      // Staggered white ceramic strips. Each run advances a bay as it climbs.
      for(let j=1;j<cols;j++) if(fine||j%2===0)upright(j*B,.096,.12,j%4?silver:ivory);
      for(let j=1;j<cols;j+=5){
        let last=0;
        for(let k=start-1;k<finish;k+=4) {
          const move=Math.min(1,Math.max(-1,last+(rng()<.54?-1:1)));last=move;
          const u=(j+.5+move)*B;
          if(u<.25||u>W-.22)continue;
          const a=yAt(k),b=yAt(k+4);
          upright(u,B*(k<3?.86:.93),.17,k<3?ink:ivory,a,b-.05,k<3?BLADES:STONE);
          upright(u-.395*B,.081,.225,k<3?brass:silver,a,b-.05);
        }
      }
      for(let k=start+1;k<finish;k++){
        if(k===3||k===29)belt(yAt(k),1.82,.43,slate);
        else level(yAt(k),k%3===0?.61:.235,.15,k%3===0?ivory:silver);
      }
      if(trimSpec.crown && roof && W>6) {
        // The open maintenance screen at the top has sky between the rails.
        // It is deliberately permeable, even in silhouette.
        const cuts=spans(face,head-.19,false);
        for(let i=0;i<cuts.length;i+=2){
          const l=cuts[i],r=cuts[i+1]; if(r-l<3)continue;
          const count=Math.max(1,Math.round((r-l)/B)),w=(r-l)/count;
          for(let j=0;j<=count;j++){
            const m=l+w*j;
            const post=j%5===0||j===count?.305:.078;
            channel(m-post,m+post,head-.32,head+3.38,-.68,D+.15,j%5===0?ivory:slate,METAL,D+.15,true);
            if(!(j%5))channel(m-.11,m+.11,head+3.06,head+3.39,-3.44,D+.21,ivory,METAL,D+.21,true);
          }
          for(const h of [1.03,1.52,2.03,2.46,2.93,3.26])
            channel(l,r,head+h,head+h+(h>3?.169:.077),D-.68,D+.042,h>3?ivory:slate,METAL,D+.042,true);
        }
      }
      if(trimSpec.crown&&W>12&&bottom<56&&height>50){
        // Plant floors at the junction between podium and office. White
        // fins reach varying distances into the dark ventilation screen.
        level(yAt(1.65),H*2.8,.264,0x19252c,BLADES);
        for(let j=1;j<cols;j+=3){
          const u=(j+.5)*B,advance=rng(),solid=advance>.35;
          const top=yAt(2.99),low=yAt(advance*2-.17);
          upright(u,solid?B*.66:.29,.406,solid?ivory:brass,low,top);
          if(solid)upright(u-.32*B,.078,.479,0x536373,low,top);
        }
      }
    }else if(F===1){
      const gap=Math.max(8,Math.floor(cols*.53));
      if(cols>=9){
        pier(gap*B,B*1.19,.42,ink);
        for(const k of [-.72,.72])upright((gap+k)*B,.185,.52,trim);
        for(let j=start;j<finish;j++)level(yAt(j),.145,.145,silver);
      }
      for(let j=1;j<cols;j++)if(fine||j%3===0)upright(j*B,j%7===0?.19:.081,j%7===0?.37:.12,j%7===0?silver:slate);
      for(let j=1;j<cols;j+=Math.max(5,cols-2))pier(j*B,.76,.37,trim);
      for(let k=5;k<=finish;k+=13)belt(yAt(k),1.5,.42,slate);
      if(trimSpec.split && W>18 && height>118) {
        // Double-height corner lounges flanked by bronze fins. They
        // interrupt the narrow regular module on only part of the floor.
        const atRight=nx>.69,step=atRight?1:-1;
        const edge0=atRight?W-.22:.22;
        const span=Math.min(W*.71,B*14),end=edge0-step*span;
        for(const k of [11,26]){
          const y=yAt(k);
          const left=Math.min(edge0,end),right=Math.max(edge0,end);
          for(const z of [y,y+2*H]){
            channel(left,right,z-.24,z+.14,D-.045,D+.94,ink);
            channel(left,right,z-.13,z-.042,D+.85,D+1.02,0xbbc5c4);
          }
          channel(left,right,y+.15,y+.254,D+.81,D+.96,0xffd096,GLOW);
          for(let j=0;j<7;j++){
            const u=end+step*(j*.59+.31);
            upright(u,.143,.95,slate,y,y+2*H);
            upright(u,.072,1.007,0xd2a76b,y,y+2*H);
          }
        }
      }
    }else if(F===2){
      const hi=bottom>100;
      if(cols>6)pier(Math.round(cols*.23)*B,hi?B*1.26:B*.85,.47,hi?slate:trim);
      for(let j=1;j<cols;j++){
        if(j%6===0)pier(j*B,hi?.245:.385,.38,trim);
        else if(fine)upright(j*B,.071,.129,slate);
      }
      for(let k=start+1;k<finish;k++) {
        if(k===6||k===13||k===17||k===30)belt(yAt(k)-.25,k===13?3.56:1.71,.55,ink);
        else if(!hi||k%3===0) level(yAt(k),hi?.157:.316,.24,hi?slate:silver);
      }
      // Two separate cassettes, a deep shadow line above the public floor
      // and a thin silver lip on the cantilever. Stay on the two broad
      // uninterrupted elevations of the station building.
      if(trimSpec.brows && height>79 && bottom<35 && (nx<-.85&&W>48||nz>.9&&W>80)){
        const station=nx<-.85;
        const surround=(left:number,right:number,y:number,Y:number,depth:number)=>{
          const dim=0x202f3a;
          for(const z of [y,Y]){
            channel(left-.22,right+.22,z-.54,z+.54,D-.06,D+depth,dim,METAL);
            channel(left-.29,right+.29,z-.128,z+.08,D+depth-.07,D+depth+.096,0xaab6bf,METAL);
          }
          channel(left,right,y-1.54,y-.58,D-.04,D+depth-.21,slate,BLADES);
          channel(left+.32,right-.32,y-.59,y-.47,D+depth-.18,D+depth+.06,0xffe4b0,GLOW);
          for(const u of [left,right]){
            channel(u-.32,u+.32,y-.53,Y+.54,D-.06,D+depth+.027,dim);
            channel(u-.073,u+.073,y-.51,Y+.52,D+.56,D+depth+.128,trim);
          }
          // Slim ribs project out past the transoms, with a secondary ledge
          // part-way up. Their side faces are what the banking camera sees.
          for(let u=left+1.38;u<right-.24;u+=B*1.95){
            channel(u-.055,u+.055,y+.57,Y-.56,D-.01,D+depth*.697,slate);
            channel(u-.036,u+.036,y+.57,Y-.56,D-.01,D+depth*.697+.043,silver);
          }
          for(const z of [y+(Y-y)*.374,y+(Y-y)*.702]){
            channel(left,right,z-.078,z+.064,D-.03,D+depth*.76,0x53606b);
          }
        };
        surround(.62,station?W-.56:W*.74,78.01,head-.78,1.76);
        surround(station?.58:W*.087,W-.68,46.07,71.65,1.26);
        if(!station){
          const left=W*.758;
          channel(left,W-.27,78.64,head-.361,D-.06,D+.776,0xb2b5b6,SCREEN);
          for(let y=79;y<head-1;y+=.853)channel(left,W-.27,y,y+.108,D+.73,D+.908,0x828c94);
          for(const u of [left,left+.65,W-.31])upright(u,.21,1.122,ink,78.03,head-.17);
        }
      }
    }else if(F===4||F===6){
      const hotel=trimSpec.hotelWingStart!==undefined && face.x-x>trimSpec.hotelWingStart && height>40;
      const stride=F===4?5:4;
      for(let j=1;j<cols;j++){
        if(j%stride===1)pier(j*B,F===4?.49:.74,.43,trim);
        else if(fine)upright(j*B,.107,.175,F===4?slate:brass);
      }
      for(let k=start+1;k<finish;k++){
        if(k%9===0)belt(yAt(k),1.22,.54,ink);
        else{
          level(yAt(k)-.205,F===4?.734:.43,.29,trim,STONE);
          level(yAt(k)+.226,.084,.37,F===4?silver:brass);
        }
      }
      if(hotel&&W>8){
        const u=W*.237,w=clamp(W*.122,1.87,4.55);
        for(const x of [u-w*.64,u+w*.64])upright(x,.42,.78,ivory);
        upright(u,w*1.19,.59,0x1c2d39,bottom,head,BLADES);
        for(let x=u-w*.49;x<u+w*.49;x+=.72)upright(x,.075,.842,0xaeb9bf);
        upright(u+w*.85,.109,.88,0xffe2b6,bottom+2,head-3,GLOW);
        if(trimSpec.letters?.length && W>30 && nz<-.9 && head>114 && head<119){
          const m=W*.643,y=head-2.13;
          channel(m-10,m+10,y-1.97,y+1.88,D,D+.735,slate,SLOT);
          letters(trimSpec.letters[0],m,y,18.22,1.46,D+.79,0xfdf6db);
        }
      }
      if(F===6&&W>15&&height>10){
        // Warm metal bay beside the stair. Opaque, extending over several
        // floors, with a half-open screen and a strip of bounced light.
        const u=W*.731;
        upright(u,2.45,.689,0x372727,bottom,head,BLADES);
        for(let x=u-1.08;x<=u+1.1;x+=.293)upright(x,.073,.85,0xb88965);
        upright(u-1.22,.095,.798,0xffba71,bottom+.25,head-.4,GLOW);
      }
    }else{
      for(let j=1;j<cols;j++){
        if(j%(F===8?7:4)===0)pier(j*B,F===7?.56:.34,.44,trim);
        else if(j%2===0)upright(j*B,.115,.2,slate);
      }
      for(let k=start+1;k<finish;k++){
        if(F===7){level(yAt(k)+.45,.91,.43,0x5c6d75,SCREEN);level(yAt(k)+.96,.105,.62,trim);}
        else if(k%9===0)belt(yAt(k)-.31,1.55,.49,slate);
        else if(k%2===0)level(yAt(k),.234,.21,trim);
      }
    }
    level(head-.15,.287,.355,trim);
    if(roof&&W>9&&F!==0) {
      belt(head-1.76,1.65,.39,slate);
      // Return of the crown and the inside face, visible during the descent.
      const cuts=spans(face,head-.16,false);
      for(let i=0;i<cuts.length;i+=2){
        const l=cuts[i],r=cuts[i+1]; if(r-l<3)continue;
        const rise=F===3?.83:.59;
        channel(l,r,head-.18,head+rise,-.2,D+.02,slate,SCREEN,D+.02,true);
        channel(l,r,head+rise-.10,head+rise+.055,-.28,D+.13,trim,METAL,D+.13,true);
        for(let u=l+.31;u<r-.1;u+=B*1.98)channel(u-.051,u+.051,head-.04,head+rise,-.25,D+.082,silver,METAL,D+.082,true);
      }
    }
  }
  equipment(tower,{position,normal,surf,paint,index,uv});
  return { position:new Float32Array(position), normal:new Float32Array(normal), uv:new Float32Array(uv),
    surf:new Uint8Array(surf),paint:new Uint8Array(paint),index:new Uint32Array(index) };
}
