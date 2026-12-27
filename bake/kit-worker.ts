import { buildVirtualMesh, ready } from "@threert/three/virtual/build";
import { FINEST } from "./kit/finest.ts";
import { kit } from "./kit/index.ts";
import { pieceMesh, ready as pieces } from "./kit/piece.ts";

export default async () => {
  await ready; await pieces;
  return async (name: string) => {
    const t = performance.now(), m = await (kit[name].load?.() ?? pieceMesh(kit[name])), built = buildVirtualMesh(m, { name, ...(kit[name].aggregate === undefined && { finest: FINEST }), aggregate: kit[name].aggregate, /* A car is hundreds of panels that only lie beside each other. */ sloppy: name.startsWith("car."), detail: kit[name].smooth ? 2 : 1, weights: { normal: kit[name].smooth ? 0.03 : 0.004, surf: 0.02, paint: 0.05, ...(kit[name].uv && { uv: kit[name].uv === true ? 0.05 : kit[name].uv }) }, ...(kit[name].size && { user: { size: kit[name].size } }) });
    return { ...built, triangles: m.index.length / 3, ms: performance.now() - t };
  };
};
