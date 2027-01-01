// A small linear-light library made at bake time. The rear and foreground
// planes move by different amounts as the viewer passes. All windows of a
// room share the same floor, ceiling, furniture and light switch.
export function offices() {
  const width=192,height=80,count=48, data=new Uint8Array(width*height*count*4);
  let key=7723;
  const dice=() => {key=Math.imul(key,1664525)+1013904223;return (key>>>0)/4294967296};
  const uniform=(a:number,b:number)=>Math.round(a+(b-a)*dice());
  for(let floor=0;floor<count;floor++){
    // Red is back wall light, alpha is detail that has its own colour.
    // Green and blue are nearer luminance and opacity, pre-multiplied.
    const start=floor*width*height*4;
    const rect=(x:number,y:number,w:number,h:number,val:number,front=false,special=0)=>{
      const a=Math.max(0,Math.round(x)),b=Math.max(0,Math.round(y));
      const c=Math.min(width,Math.round(x+w)),d=Math.min(height,Math.round(y+h));
      for(let j=b;j<d;j++)for(let i=a;i<c;i++){
        const k=start+(j*width+i)*4;
        if(front){data[k+1]=val;data[k+2]=255}
        else{data[k]=val;data[k+3]=special}
      }
    };
    const type=floor%6,panels=uniform(3,6),tint=uniform(115,202);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++){
      const k=start+(y*width+x)*4;
      const bounce=.36+.58*y/height;
      const light=Math.sin(x/width*panels*Math.PI+.16)**2;
      data[k]=Math.min(254,(tint+uniform(-5,5))*(bounce+light*.32*(y/height)**2));
    }
    rect(0,0,width,5,36);
    rect(0,75,width,2,66);
    if(type===0||type===3){
      // Archive or design studio, with slender open shelving.
      const inset=uniform(4,58),length=uniform(76,122);
      rect(inset,1,length,60,36);
      for(let j=2;j<60;j+=12){
        for(let i=inset+2;i<inset+length-6;){
          const w=uniform(1,6);
          if(dice()<.73)rect(i,j,w,uniform(6,10),uniform(40,132),false,dice()<.16?52:0);
          i+=w+1;
        }
        rect(inset,j,length,1,138);
      }
    }else if(type===1||type===5){
      // Corridor and meeting rooms behind reeded glass.
      const at=uniform(0,55);
      for(let i=at;i<width;i+=30){
        const v=uniform(21,125);rect(i,1,29,65,v);rect(i+2,2,5,60,v+11);
        rect(i,21,29,9,v+34);rect(i,34,29,1,177);rect(i,61,29,3,uniform(128,238));
        rect(i-2,1,2,67,33);
      }
      rect(at,66,width-at,2,34);
    }else{
      const x=uniform(8,114);rect(x,27,54,33,23);
      rect(x+1,28,52,31,type===2?41:161,false,type===2?88:34);
      for(let k=0;k<4;k++)rect(x+5,33+k*6,uniform(11,37),1,117,false,46);
      for(let j=0;j<3;j++)rect(x+j*21,0,20,17,93+j*10);
    }
    if(dice()<.76) {
      const x=uniform(6,161);rect(x,0,23,66,58);rect(x+2,0,20,64,uniform(59,103));
      rect(x+4,29,2,5,142);rect(x+11,27,8,33,25);
      rect(x+5,68,13,3,88,false,137);
    }
    if(type===3||type===5||type===2) {
      for(let j=0;j<3;j++){
        const x=uniform(10,185),y=uniform(48,64);
        rect(x,y,1,80-y,30,true);rect(x-5,y-2,11,3,50,true);
        rect(x-4,y-3,9,1,250,true);
      }
    }
    if(type!==0||dice()<.66) {
      const x=uniform(-6,40),length=uniform(88,162);
      for(let i=x+3;i<x+length-15;i+=uniform(16,32)){
        rect(i+5,11,1,13,35,true);
        rect(i,22,14,9,uniform(12,37),true);
        if(dice()<.45)rect(i+1,23,12,7,uniform(67,124),true);
      }
      rect(x,17,length,2,69,true);
      for(let k=0;k<4;k++)rect(x+k*(length-3)/3,0,1,17,45,true);
      for(let i=x+10;i<x+length;i+=uniform(24,46)){
        rect(i-1,2,2,10,23,true);rect(i-4,9,10,9,uniform(18,48),true);
        rect(i-6,15,13,9,24,true);rect(i-4,24,9,2,34,true);rect(i-5,2,11,1,25,true);
      }
    }
    if(dice()<.70){
      const x=uniform(8,184),h=uniform(24,58);
      rect(x-4,0,8,9,69,true);rect(x,6,1,h-8,45,true);
      for(let j=0;j<65;j++){
        const y=uniform(11,h),side=Math.sin((y-10)/(h-10)*Math.PI)*9;
        rect(x+uniform(-side,side)-1,y,uniform(1,4),uniform(1,4),uniform(17,61),true);
      }
    }
    if(dice()<.65){
      const a=uniform(0,188);
      rect(a,0,7,80,66,true);rect(a,0,4,80,125,true);
    }
  }
  return {width,height,count,data};
}
