// Hardware mounted to the ribs of shop.shutter. A different width moves
// the handholds, but the cylinder and a person's grip stay the same size.
import { layer } from "../layers.ts";
import { look, type Builder, type Frame } from "./build.ts";
import { frame } from "./shop-frame.ts";
import type { Plane } from "./text.ts";

const bezel = look(0x666961,layer.metal,0.44,0.51);
const nickel = look(0xbcbdb4,layer.metal,0.28,0.74);
const recess = {...look(0x1b1d1e,layer.paint,0.9),cavity:152};
const rubber = look(0x363639,layer.paint,0.86);

export function shutterFittings(b: Builder, p: Plane, u: number, sill: number, d: number,
  width: number, height: number) {
  const {box,rect} = frame(b,p);
  const at: Frame = {o:p.o,x:[p.tx,0,p.tz],y:[0,1,0],z:[p.nx,0,p.nz]};
  const rib = (i: number) => sill + (0.1375 + 0.075*i) * height/2.6;
  const lock = rib(5), grip = rib(1);
  // The projecting lip shades the key slot. The back of the stamping
  // intersects the crown of a rib, 16 mm behind the kit reference plane.
  box(u-0.111,u+0.111,lock-0.026,lock+0.026,d-0.026,d-0.007,bezel,0.003);
  box(u-0.105,u+0.105,lock-0.021,lock+0.021,d-0.008,d-0.003,nickel);
  for (const x of [u-0.09,u+0.09]) rect(x-0.004,x+0.004,lock-0.004,lock+0.004,d-0.001,rubber);
  b.plate(at,u,lock,0.04,0.04,d-0.004,d+0.008,0.019,0.002,bezel,nickel);
  rect(u-0.003,u+0.003,lock-0.011,lock+0.01,d+0.01,recess);
  // Wide doors have a pair of pulls, narrow shutters only need one.
  const pulls = width < 1.54 ? [u] : [u-width*0.185,u+width*0.185];
  for (const x of pulls) {
    box(x-0.095,x+0.095,grip-0.026,grip+0.026,d-0.024,d-0.008,bezel,0.003);
    rect(x-0.083,x+0.083,grip-0.02,grip+0.018,d-0.006,recess);
    box(x-0.084,x+0.084,grip+0.008,grip+0.023,d-0.009,d+0.009,nickel,0.002);
    box(x-0.083,x+0.083,grip-0.023,grip-0.017,d-0.008,d,nickel);
  }
  // A seal between each run of slats and its fixed guide.
  for (const side of [-1,1]) {
    const x = u + side * width * 1.246/2.6;
    box(x-0.009,x+0.009,sill+0.063,sill+height-0.01,d-0.025,d-0.007,rubber);
  }
}
