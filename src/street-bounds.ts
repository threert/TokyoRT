// Buildings are baked in the block containing their centre. At a station,
// arcade or department store, its frontage can occupy a different block.
// Keep the ordinary 72 m disk and give a much smaller disk to the actual
// extent of those meshes. Both tests use ground distance in survey metres.
export const frontageReach = 18;
export type Bounds = { min: { x:number; z:number }; max: { x:number; z:number } };

export function gapToBox(x:number, z:number, box:Bounds) {
  const dx=Math.max(box.min.x-x,0,x-box.max.x),dz=Math.max(box.min.z-z,0,z-box.max.z);
  return Math.sqrt(dx*dx+dz*dz);
}

export function blockDistance(x:number,z:number,x0:number,z0:number,size:number,near:number,box:Bounds) {
  const dx=Math.max(x0-x,0,x-x0-size),dz=Math.max(z0-z,0,z-z0-size);
  const grid=Math.sqrt(dx*dx+dz*dz), band=Math.max(0,near-frontageReach);
  if(grid<=band)return grid;
  // Scalar priority: the camera's own block remains first. At the exact
  // boundary of the smaller circle this has the usual near radius.
  return Math.min(grid,band+gapToBox(x,z,box));
}

/** Look ahead at extended fronts as well as the surveyed grid. Inputs
 * are in the same ground plane as blockDistance. Limit the samples for
 * the normal case to zero when the box fits inside the block margin. */
export function extendsBlock(x0:number,z0:number,side:number,near:number,box:Bounds) {
  const dx=Math.max(x0-box.min.x,0,box.max.x-x0-side),dz=Math.max(z0-box.min.z,0,box.max.z-z0-side);
  return dx*dx+dz*dz>Math.max(0,near-frontageReach)**2;
}

export function approachFrontage(x:number,z:number,dx:number,dz:number,box:Bounds) {
  const steps=Math.ceil(Math.hypot(dx,dz)/8);
  if(!steps)return Infinity;
  const step=Math.hypot(dx,dz)/steps;
  for(let i=0;i<steps;i++){
    const t=(i+0.5)/steps;
    if(gapToBox(x+t*dx,z+t*dz,box)<=frontageReach+step/2)return i*step;
  }
  return Infinity;
}
