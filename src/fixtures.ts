// Geometry profiles of the kit, in bake/kit/interior.ts. Outdoor displays
// (stands, wagons and stacked cartons) still receive rain and street dust.
export const fixture = { wall: 1, liquor: 2, books: 3, gondola: 4, fridge: 5, room: 6, shutter: 7, dining: 8 } as const;
export function fixtureOf(name: string) {
  if (name === "shop.shutter") return fixture.shutter;
  if (!name.startsWith("in.")) return 0;
  const model = name.slice(3).replace(/\d+$/, "");
  switch (model) {
    case "stand": case "wagon": case "cartons": return 0;
    case "wall": case "liquor": case "books": case "gondola": case "fridge": return fixture[model];
    default: return fixture.room;
  }
}


// The two rigid kit pieces share one visibility texture. Distances are
// in the frame of the mesh, before the building rotates the instance.
export const settingLight = {
  file: "walk-setting-v1.bin", size: 256,
  table: { name:"in.table", top:.735, x0:-.35, z0:-.35, span:.70, depth:.70,
    lampZ:0, row:0, width:160, height:160 },
  counter: { name:"in.bar", top:1.03, x0:-.75, z0:-.34, span:1.50, depth:.58,
    lampZ:.10, row:160, width:256, height:96 },
} as const;

// A marked in-room instance keeps its full seed and tint. The upper
// byte identifies the fixed shade above that piece. No added attributes.
export const seatLight={ table:0,bar:1,stool:2,pendant:3 } as const;
export const lampBottom=1.48, lampStep=.095;
export function diningTint(rgb:number,kind:number,opening:number) {
  const height=Math.min(12,Math.max(0,Math.round((opening-lampBottom)/lampStep)));
  return ((rgb&0xffffff)|((128+height*4+kind)<<24))>>>0;
}
// Along a bar there are two seats per pendant. In the frame of the
// seat, the bulb is 60 cm across and 40 cm along the counter. For
// seats only, split the 13 levels into three heights by four quadrants.
// The last code is for a lamp outside that layout.
export const stoolLow=1.58,stoolPitch=.33;
export function stoolTint(rgb:number,opening:number,u:number,v:number) {
  const height=Math.max(0,Math.min(2,Math.round((opening-stoolLow)/stoolPitch)));
  const known=Math.abs(Math.abs(u)-.6)<.055&&Math.abs(Math.abs(v)-.4)<.055;
  const level=known?height*4+(u>0?1:0)+(v>0?2:0):12;
  return ((rgb&0xffffff)|((128+level*4+seatLight.stool)<<24))>>>0;
}
// In a narrow book window keep the closest ceiling panel in the local
// frame of the shelf. No extra attribute and no changes to the book atlas.
// 7 offsets, 4 depths and 2 mounting heights cover the reachable lights.
export const reading=60, firstPanel=192;
export function panelTint(rgb:number,side:number,depth:number,height:number){
  const x=Math.min(6,Math.max(0,Math.round(side/.22)+3));
  const z=Math.min(3,Math.max(0,Math.round((depth-.36)/.28)));
  const code=(height>=2.6?28:0)+7*z+x;
  return ((rgb&0xffffff)|((firstPanel+code)<<24))>>>0;
}
// In memory only. A pane has a random fraction and two glazing bits.
// Vehicles keep one flag. On other pieces the additional bits identify
// an entire instance and do not cost an attribute or a new material.
export function pieceValue(seed: number, tint: number, profile: number, pane=false) {
  if(profile===fixture.books&&(tint>>>24)>=firstPanel&&(tint>>>24)<firstPanel+56)
    return (reading+(tint>>>24)-firstPanel)*2+seed/65535.5;
  if(profile===fixture.room&&(tint>>>24)>=128&&(tint>>>24)<180)
    return (fixture.dining+((tint>>>24)-128))*2+seed/65535.5;
  return seed / 65535.5 + (tint >>> 24 & (pane?3:1)) + profile * 2;
}
