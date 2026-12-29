import type { Placed } from "./build.ts";
import { panelTint } from "../../src/fixtures.ts";

/** Measure the panel in front of each bay in this room. Reject lights
 * behind a bookcase or turned across it. Ordinary interior aisles and
 * the open magazine display on the pavement keep their normal lighting. */
export function panelsOnBooks(items:Placed[]){
  const lights=items.filter(p=>p.piece==="in.panel");
  for(const rack of items){
    if(!/^in\.books\d*$/.test(rack.piece) || rack.tint>>>24)continue;
    const c=Math.cos(rack.turn),s=Math.sin(rack.turn);
    let best=Infinity,tint=rack.tint;
    for(const p of lights){
      const dx=p.x-rack.x,dz=p.z-rack.z;
      const u=dx*c-dz*s,d=dx*s+dz*c,h=p.y-.036-rack.y;
      if(d<.27||d>1.34||h<2.23||h>3.04||Math.abs(u)>.82||Math.abs(Math.cos(p.turn-rack.turn))<.91)continue;
      const dist=u*u+d*d;
      if(dist>=best)continue;
      best=dist;
      tint=panelTint(rack.tint,u,d,h);
    }
    rack.tint=tint;
  }
}
