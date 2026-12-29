/** Inferred lamp centres on the walking route, in the same local metre
 * frame as plazas.ts. The union's flag placement diagram establishes the
 * alternating rhythm, not geodetic coordinates. Snapped to open pavement
 * outside stair landings, shop doors and vehicle junctions. Revisit after
 * a new survey. Each direction is the approach along the street.
 *
 * Reference: https://www.cielmonter.com/media/shibuya-centerarea.pdf
 * pp. 2–4. Arm lengths and head heights are estimates from street photos,
 * see https://shibutena.com/local_information/35523/ .
 */
export interface MarketLamp {
  x:number; z:number; nx:number; nz:number;
  height:number; flags: -1 | 0 | 1 | 2; camera:boolean;
}
export const districtName="渋谷センター街";
const points: [number,number,number,number,MarketLamp["flags"],boolean][] = [
  [-33.03,3307.26,-.6977,-.7164,2,true],
  [-30.26,3300.36,-.6977,-.7164,2,false],
  [-42.75,3297.44,-.7300,-.6834,0,false],
  [-39.98,3290.74,-.7348,-.6782,1,true],
  [-49.16,3282.27,-.7348,-.6782,2,false],
  [-57.45,3283.87,-.7348,-.6782,0,true],
  [-69.95,3271.88,-.9778,-.2095,2,false],
  [-79.68,3276.74,-.9778,-.2095,2,true],
  [-93.37,3266.83,-.9756,-.2197,0,false],
  [-101.69,3271.92,-.9755,-.2201,-1,false],
  [-119.29,3258.55,-.9117,-.4109,2,true],
  [-128.42,3261.93,-.9179,-.3967,2,false],
  [-132.29,3253.16,-.9198,-.3924,1,false],
  [-142.67,3255.85,-.9198,-.3924,0,true],
  [-158.14,3242.41,-.9199,-.3921,2,false]
];
export const marketLamps:MarketLamp[]=points.map(([x,z,a,b,flags,camera])=>{
  const len=Math.hypot(a,b);
  return {x,z,nx:a/len,nz:b/len,height:5.61,flags,camera};
});
