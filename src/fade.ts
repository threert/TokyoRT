// bake/fade.ts, for pictures: every pixel of a print has its own pigments.
import { exp, log, max, min, vec3 } from "three/tsl";
import { LOSS } from "../bake/fade.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
export function faded(colour: N, dose: N): N {
  const d: N = log(max(colour, 0.0025)).negate().toVar(), black: N = min(d.x, min(d.y, d.z)).toVar();
  return exp(black.mul(exp(dose.mul(-LOSS[3]))).add(d.sub(black).mul(exp((vec3(LOSS[0], LOSS[1], LOSS[2]) as N).mul(dose.negate())))).negate());
}
