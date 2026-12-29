// Carried goods for a pedestrian. Local +X is the walker's left,
// +Z forward. The handles and the skinned hand use the same phase.
export type Carrier = {seed:number;hardy:number;phone:boolean};
export type Parcel = {side:1|-1;kind:"paper"|"case";tint:number;scale:number};
const paper=[0xcfad7b,0xe7ded0,0xd1b085,0x3e536c,0xeae5da,0x913e39,0xb9cacb,0x395b54];
const leather=[0x413937,0x242936,0x282725,0x674736,0x27292e,0x48403a];
const fraction=(n:number)=>n-Math.floor(n);

/** Pick once per arrival. A potential phone user needs the right hand
 * when stopped, the umbrella needs the left even before a shower. */
export function parcel(p:Carrier,model:string):Parcel|undefined {
  const open=p.hardy>1;
  if(!open && p.phone)return;
  const key=p.seed*357.91+p.hardy*83.17;
  if(fraction(key)>.56)return;
  const side=open && (p.phone || fraction(key*7.27)<.62) ? 1 : -1;
  const business=/^(suit|coat)_/.test(model);
  const brief=fraction(key*5.89)<(business?.82:.12);
  const tints=brief?leather:paper;
  return {side,kind:brief?"case":"paper",tint:tints[Math.floor(fraction(key*31.73)*tints.length)],
    scale:brief?.93+.12*fraction(key*13.47):.78+.28*fraction(key*13.47)};
}

// Amount of swing: the grip goes first, the weight below it follows.
// A slight outward cant holds the flat side away from the leg. The body
// matrix already includes the stride correction and ground elevation.
export function carriedMatrix(out:Float32Array,m:ArrayLike<number>,hands:number[][],k:number,left:number,item:Parcel) {
  const n=hands.length,i=(k+n-1)%n,j=(i+n-1)%n;
  const a=hands[k],b=hands[i],c=hands[j],closed=a.length>=12&&b.length>=12&&c.length>=12;
  const h=(item.side===1?0:3)+(closed?6:0);
  const x=a[h]+(b[h]-a[h])*left,y=a[h+1]+(b[h+1]-a[h+1])*left,z=a[h+2]+(b[h+2]-a[h+2])*left;
  const dz=z-(b[h+2]+(c[h+2]-b[h+2])*left);
  const pitch=Math.max(-.218,Math.min(.218,dz*1.62-z*.41))*(item.kind==="case"?.74:1);
  const closeCase=closed && item.kind==="case";
  const roll=item.side*((closeCase?.203:closed?.189:.124)
    +Math.max(0,.242-item.side*x)*(closeCase?1.91:closed?1.38:.95));
  const ca=Math.cos(roll),sa=Math.sin(roll),cb=Math.cos(pitch),sb=Math.sin(pitch),s=item.scale;
  const X=closed?x:x+item.side*.012,Y=closed?y:y-.007;
  for(let t=0;t<3;t++){
    const r=m[t],u=m[t+4],v=m[t+8],a=u*ca-r*sa;
    out[t]=(r*ca+u*sa)*s;
    out[t+4]=(a*cb+v*sb)*s;
    out[t+8]=(v*cb-a*sb)*s;
    out[t+12]=m[t+12]+r*X+u*Y+v*z;
  }
  out[3]=out[7]=out[11]=0;out[15]=1;
  return out;
}
