import { fittedCase, originalCase } from "../../src/survey/shopfronts.ts";
import type { Sign } from "./data.ts";

// The compiled survey uses different profiles for fasciae, upstairs tenants,
// direction plates and blades. Only the street tenant has an 82 cm case.
// See engine/tools/city/pipeline/signs.mjs, where floor and width are known.
export function groundFascia(s: Sign) {
  return s.style === 0 && s.text.trim() !== "" && Math.abs(s.h - 0.82) < 0.005 && s.w >= 1.89;
}

type Grade = (x: number, z: number) => number;
/** The survey gives a height above the building datum, which can be several
 * metres below the pavement at the other end of a sloping frontage. The
 * building centre and the board may belong to different streamed cells.
 * Both therefore use the same local test, independent of generation order. */
export function seatFascia(s: Sign, ground: Grade): Sign {
  if (!groundFascia(s)) return s;
  const q=originalCase(s);
  if (q) s={...s,x:s.x+s.nz*q.shift,z:s.z-s.nx*q.shift,w:q.span,color:q.colour};
  const at = (u: number) => ground(s.x + s.nz * u + s.nx * 0.28, s.z - s.nx * u + s.nz * 0.28);
  const edge = Math.max(0, s.w / 2 - 0.16);
  const grade = Math.max(at(-edge), at(0), at(edge));
  // Up to 30 cm of rise to a usable shop floor, the sill, the tallest
  // shop.pane, then room for the drip edge and the rail of the case.
  const min = grade + 0.30 + 0.075 + 2.75 + 0.085 + s.h / 2;
  return s.y < min ? { ...s, y: min } : s;
}

type Wall = { x: number; z: number; tx: number; tz: number; nx: number; nz: number };
/** Find the shop sharing the case, rather than the first sign in tile order.
 * A large board can span two bays. A sliver at the corner does not rename
 * a neighbour, nor does a perpendicular blade or an upstairs office. */
export function tenantSign(signs: readonly Sign[], f: Wall, u: number, v: number, y: number, height: number) {
  let best: Sign | undefined, score = -Infinity;
  for (const s of signs) {
    if (!groundFascia(s) || s.nx * f.nx + s.nz * f.nz < 0.97) continue;
    const dx = s.x - f.x, dz = s.z - f.z, depth = dx * f.nx + dz * f.nz;
    const foot = s.y - s.h / 2 - y;
    if (depth < -0.32 || depth > 0.78 || foot < 1.85 || foot > Math.max(3.55, height + 0.08)) continue;
    const x = dx * f.tx + dz * f.tz;
    const overlap = Math.min(v, x + s.w / 2) - Math.max(u, x - s.w / 2);
    const narrow = Math.min(v - u, s.w);
    if (overlap < Math.min(0.78, narrow * 0.36)) continue;
    const rank = overlap / narrow + overlap / (v-u) - Math.abs(x - (u+v)/2) * 0.04 - Math.abs(depth - 0.12);
    if (rank > score || (rank === score && best && s.text < best.text)) { best = s; score = rank; }
  }
  return best;
}

/** A single shop with a documented full-width display and a central
 * entrance. Keep the generic split if it would consume another tenant,
 * a covered part of the wall, or a fragment at the edge of the block. */
export function broadShop(signs:readonly Sign[], f:Wall, u:number, end:number, y:number, h:number) {
  const sign=tenantSign(signs,f,u,end,y,h);
  if (!sign) return;
  const shape=fittedCase(sign), door=shape?.doors;
  if (!door) return;
  const mid=(sign.x-f.x)*f.tx+(sign.z-f.z)*f.tz;
  const a=mid-sign.w/2, c=mid+sign.w/2;
  if (Math.abs(a-u)>.45 || c>end+.1 || c-u<door+2.2) return;
  const v=end-c<1.48 ? end-.16 : c;
  if (tenantSign(signs.filter(s=>s!==sign),f,u,v,y,h)) return;
  return {sign,v,door};
}

/** A return at the corner can otherwise use up the room behind an
 * observed shop before the signed face has been planned. Only reserve
 * space for a plausible ground case on an adjacent, transverse face.
 * A sign near the corner does not reserve the entire building. */
export function signedReturns(signs:readonly Sign[], f:Wall, adjacent:readonly (Wall & {w:number})[], y:number, h:number){
  const spaces:((x:number,z:number)=>boolean)[]=[];
  for (const wall of adjacent){
    if (wall.w<2.1 || Math.abs(f.nx*wall.nx+f.nz*wall.nz)>.64) continue;
    const s=tenantSign(signs,wall,.19,wall.w-.19,y,h);
    if(!s)continue;
    const x=(s.x-wall.x)*wall.tx+(s.z-wall.z)*wall.tz;
    const a=Math.max(.26,x-s.w/2-1.46),c=Math.min(wall.w-.26,x+s.w/2+1.46);
    if(c-a<1.4)continue;
    spaces.push((X,Z)=>{
      const dx=X-wall.x,dz=Z-wall.z,depth=-(dx*wall.nx+dz*wall.nz),u=dx*wall.tx+dz*wall.tz;
      return depth>.12 && depth<1.91 && u>a && u<c;
    });
  }
  return spaces;
}
