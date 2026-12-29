import { lampBottom, lampStep, settingLight } from "../../src/fixtures.ts";
import { interior } from "../kit/interior.ts";
import { localRays } from "./close-shade.ts";

// A single, shared texture for all instances of these two rigid pieces.
// RGB holds visibility of the pendant disk at the low, usual and high
// mounts. Alpha measures the openness above the timber, at close range.
// This is generated once for the street installation, never per shop.
export function makeSettingLight() {
  const { size, table, counter } = settingLight;
  const rgba = new Uint8Array(size*size*4).fill(255);
  const samples = 32;
  const disk=Array.from({length:samples},(_,i)=>{
    const t=i*2.399963229728653, r=Math.sqrt((i+.5)/samples);
    return [r*Math.sin(t), r*Math.cos(t), Math.sqrt(1-r*r)];
  });
  for(const f of [table,counter]) {
    const m=interior[f.name]?.mesh?.();
    if(!m)throw new Error("Missing kit for "+f.name);
    // Ignore the slab and the chairs below it. Keep even the narrow
    // shoulder of a bottle and the flared rim of each dish.
    const idx:number[]=[];
    for(let i=0;i<m.index.length;i+=3) {
      const a=m.index[i],b=m.index[i+1],c=m.index[i+2];
      if(Math.max(m.position[3*a+1],m.position[3*b+1],m.position[3*c+1])>f.top+.0001)idx.push(a,b,c);
    }
    const cast=localRays({pos:m.position,idx,surf:m.surf!},0);
    if(!cast)throw new Error("Empty kit for "+f.name);
    const dx=f.span/(f.width-1), dz=f.depth/(f.height-1), y=f.top+.0004;
    for(let j=0;j<f.height;j++)for(let i=0;i<f.width;i++) {
      const x=f.x0+dx*i,z=f.z0+dz*j,start=4*(i+(j+f.row)*size);
      for(const [k,level] of [0,4,12].entries()) {
        const h=lampBottom+lampStep*level-y;
        let sum=0;
        for(let q=0;q<samples;q++){
          const [a,b]=disk[q],[u,v]=disk[(q*13+5)%samples];
          const X=x+dx*u*.46,Z=z+dz*v*.46;
          const U=a*.145-X,V=f.lampZ+b*.145-Z,r=Math.sqrt(U*U+V*V+h*h);
          if(cast(X,y,Z,U/r,h/r,V/r,r,true)>=r)sum++;
        }
        rgba[start+k]=Math.round(255*sum/samples);
      }
      // Integrate a short cosine hemisphere. Close occluders darken
      // indirect light near a foot even when it faces away from the lamp.
      let obscured=0;
      for(const [a,b,c] of disk){
        const d=cast(x,y,z,a,c,b,.142);
        obscured+=(1-d/.142)**2;
      }
      rgba[start+3]=Math.round(255*(1-obscured/samples));
    }
  }
  return rgba;
}
