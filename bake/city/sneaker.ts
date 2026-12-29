// Cross sections from toe to heel in millimetres. At street distance
// the rolled toe, contrasting sole and notch at the ankle read first.
import { INDOOR,layer } from "../layers.ts";
import { look,type Builder,type V3,type Look } from "./build.ts";
import type { counter } from "./counter.ts";

const foam=look(0xf0eee6,INDOOR,.64),cream=look(0xe6dabc,INDOOR,.68);
const rubber=look(0x26272a,INDOOR,.77),gum=look(0xab774b,INDOOR,.79);
const mesh=look(0x313438,INDOOR,.86),hole=look(0x18191a,INDOOR,.96);
const laces=look(0xf8f3e9,INDOOR,.73);
const kits=[
  [0xd45b35,0x782b1d,0xe88c3e],[0x34405d,0x151d29,0x79a596],
  [0xe4e4db,0xb8b3a2,0x355ea3],[0x343639,0x17181c,0x83817e],
  [0xc5af88,0x8c653c,0x363534],[0x326453,0x23312f,0xcbb590],
  [0xacbac1,0x45516b,0xe67956],[0x8c3841,0x612622,0xe4c78b],
  [0x6490bb,0x395776,0xd9eee8],[0xe8d8ce,0xcf9d8c,0x996783]
].map(row=>row.map((c,i)=>look(c,i===2?layer.paint:INDOOR,i===2?.45:.74)));
// x, half width, contact height, top of midsole, upper, top half width.
const sections=[
  [-147, 14,20,35, 45, 9],[-138,36,10,30, 54,22],
  [-108,51, 2,26, 63,34],[ -68,55, 0,24, 70,38],
  [ -32,52, 0,26, 91,29],[   9,46, 5,32,119,28],
  [  37,43, 4,36,128,34],[  72,45, 0,37,108,39],
  [ 109,46, 0,38,118,37],[ 135,37, 2,40,131,27],
  [ 143,17, 8,41,129,13]
] as const;
export function sneaker(b:Builder,bench:ReturnType<typeof counter>,x:number,y:number,z:number,
                        turn:number,size:number,variant:number,detail:boolean){
  const [fabric,toe,patch]=kits[variant%kits.length], outsole=variant%3===1?gum:rubber;
  const sole=variant%5===4?cream:foam,lace=variant%4===2?mesh:laces;
  const k=size*.001,c=Math.cos(turn)*k,s=Math.sin(turn)*k;
  const P=(u:number,v:number,w:number)=>bench.pt(x+c*u+s*w,y+k*v,z+c*w-s*u);
  const section=([u,w,l,m,h,r]:typeof sections[number],side:number):V3[]=>[
    P(u,l,w*side),P(u,l+6,(w+1)*side),P(u,m,(w+1)*side),
    P(u,m+(h-m)*.46,(w-2)*side),P(u,h,r*side)];
  const face=(a:V3[],d:V3[],mats:Look[])=>{
    for(let j=0;j<4;j++)b.quad(a[j],d[j],d[j+1],a[j+1],mats[j]);
  };
  let left=section(sections[0],1),right=section(sections[0],-1);
  face(right,left,[outsole,sole,toe,toe]);
  for(let i=1;i<sections.length;i++){
    const row=sections[i],L=section(row,1),R=section(row,-1);
    const high=i<3?toe:i>8?patch:fabric;
    const mats=[outsole,i===8&&variant%2===0?patch:sole,i<=2||i>=8?toe:fabric,high];
    face(left,L,mats);
    face(R,right,mats);
    if(i>=7&&i<=9){
      // A recessed opening, leaving a padded lip on either side.
      const A=sections[i-1];
      const inner=(v:typeof A,t:number)=>P(v[0],v[4]-4,(v[5]-9)*t);
      const p=inner(A,1),q=inner(row,1),r=inner(row,-1),t=inner(A,-1);
      b.quad(left[4],L[4],q,p,mesh);
      b.quad(R[4],right[4],t,r,mesh);
      b.quad(p,q,r,t,hole);
      if(i===7)b.quad(right[4],left[4],p,t,fabric);
      if(i===9)b.quad(L[4],R[4],r,q,patch);
    }else b.quad(left[4],L[4],R[4],right[4],i===6?toe:high);
    right=R;left=L;
  }
  face(left,right,[outsole,sole,toe,patch]);
  if(!detail)return;
  // Contrasting eye stays, cloth laces over the tongue, heel loop.
  for(const side of [-1,1]){
    const cuff=(a:number,h:number,d:number)=>P(a,h,d*side);
    const marks=[cuff(-69,61,44),cuff(13,107,34),cuff(29,124,34),cuff(-63,74,38)];
    if(side===1)b.quad(marks[0],marks[1],marks[2],marks[3],toe);
    else b.quad(marks[3],marks[2],marks[1],marks[0],toe);
    const q=[cuff(-22,36,52),cuff(1,38,49),cuff(57,96,43),cuff(39,95,41)];
    if(side===1)b.quad(q[0],q[1],q[2],q[3],patch);
    else b.quad(q[3],q[2],q[1],q[0],patch);
  }
  const across=(u:number,v:number,w:number)=>P(u,v+.63*u+115,w);
  for(let i=0;i<4;i++){
    const a=-59+i*20,t=6,k=32-i;
    b.quad(across(a,2,k),across(a+t,2,k),across(a+t+9,2,-k),across(a+9,2,-k),lace);
  }
  b.quad(P(138,108,10),P(148,149,10),P(148,149,-10),P(138,108,-10),toe);
  b.quad(P(145,103,-10),P(151,149,-10),P(151,149,10),P(145,103,10),patch);
}
