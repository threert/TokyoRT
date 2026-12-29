/** Some venue points lie near the edge of a large ground-floor shop.
 * The retail survey uses the width of the short sign at that point.
 * The opening is estimated relative to that sign along the wall (m).
 * Retain the match only when both the anchor and the caption agree.
 * Source and date of each observation in docs/streets.md. */
type Shopfront = {
  anchor:[number,number]; caption:string; shift:number; span:number;
  colour:number; doors?:number; displayText?:string;
};
const observed:readonly Shopfront[]=[
  {anchor:[-51.66,3276.44],caption:"C-pla",shift:4.16,span:10.63,colour:3,doors:2.64},
  {anchor:[-56.06,3272.57],caption:"mineo 渋谷",shift:0,span:3.69,colour:11},
  {anchor:[-77.90,3267.43],caption:"Okura",shift:0,span:2.36,colour:3},
  {anchor:[-110.44,3279.99],caption:"ABCマート",shift:1.61,span:6.53,colour:3,displayText:"ABC-MART"},
  {anchor:[-100.94,3263.67],caption:"金伝丸",shift:0,span:2.46,colour:8},
];
type Case={text:string;x:number;z:number;nx:number;nz:number};
export function originalCase(s:Case) {
  return observed.find(q=>q.caption===s.text && Math.hypot(q.anchor[0]-s.x,q.anchor[1]-s.z)<.18);
}
export function fittedCase(s:Case) {
  return observed.find(q=>q.caption===s.text && Math.hypot(q.anchor[0]+s.nz*q.shift-s.x,q.anchor[1]-s.nx*q.shift-s.z)<.18);
}

// Ground floor occupied by one store across the rounded corner. Match
// the original building fact, never just a chain name on a nearby sign.
const continuous: readonly {
  caption:string; anchor:[number,number]; lettering:string; format:string;
  stripe:number; background:number; ink:number;
}[] = [
  {caption:"ABCマート",anchor:[-102.7,3278.4],lettering:"ABC-MART",format:"GRAND STAGE",
    stripe:0x488036,background:0x23252a,ink:0xf8f8f3},
];
export function fullStore(f?:{name?:string;x:number;z:number}){
  return f && continuous.find(c=>c.caption===f.name && Math.hypot(c.anchor[0]-f.x,c.anchor[1]-f.z)<.25);
}
