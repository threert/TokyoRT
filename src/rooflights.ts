/** Old and supported positions (world metres). The city-wide light animation
 * and phase stay with the original entry in the existing traffic archive. */
export type RoofLight = [number, number, number, number, number, number];

/** A few tall towers rise out of much wider station buildings. Relocate
 * only an exact match from this survey. Older cities need no new archive. */
export function siteRoofLights(data: Float32Array, squares: { beacons: [number, number] }[], lights: RoofLight[]) {
  const key=(x:number,y:number,z:number)=>Math.fround(x)+"/"+Math.fround(y)+"/"+Math.fround(z);
  const changes=new Map(lights.map(p=>[key(p[0],p[1],p[2]),p]));
  let count=0;
  for(const {beacons:[at,n]} of squares)for(let j=at;j<at+4*n;j+=4) {
    const lamp=changes.get(key(data[j],data[j+1],data[j+2]));
    if(!lamp)continue;
    data[j]=lamp[3];data[j+1]=lamp[4];data[j+2]=lamp[5];count++;
  }
  return count;
}
