// For a textured actor diffuse colour comes from the atlas. Only on
// fingers, spend those three redundant bytes on the displacement to
// a closed grip. The coarse ray proxy uses a palm colour there.
// The unused motion alpha stores left/right and the small change in
// that displacement since the preceding pose. See folkMaterial.
const change=(d:number)=>d<-.0115?0:d<-.0025?1:d<.0025?2:d<.0115?3:4;

export function handShape(plain:Uint8Array,motion:Uint8Array,open:Float32Array,
  closed:Float32Array,last:Float32Array,held:Float32Array) {
  const surf=plain.slice();
  for(let i=0;i<open.length;i+=3){
    const v=i/3*4;
    let code=0,turn=1,diff=0;
    for(let k=0;k<3;k++){
      const delta=closed[i+k]-open[i+k],before=held[i+k]-last[i+k];
      diff=Math.max(diff,Math.abs(delta),Math.abs(before));
      code+=change(before-delta)*turn;
      turn*=5;
    }
    if(diff<.0005)continue;
    for(let k=0;k<3;k++){
      const q=Math.round((closed[i+k]-open[i+k])*127/.112);
      surf[v+k]=Math.min(255,Math.max(1,q+128));
    }
    // +X is the walker's left hand. At rest and with an occupied
    // opposite arm all moving vertices remain on their own side.
    motion[v+3]=1+code+(open[i]<0?128:0);
  }
  return surf;
}
