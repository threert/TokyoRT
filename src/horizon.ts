// The land and the sea round the city, as far as one can see: a mesh that is always there, lit by the sun and the sky, and
// half lost in the air. No ray meets it.
import * as THREE from "three/webgpu";
import { Fn, attribute, cameraPosition, dot, exp, float, length, max, min, mix, normalize, positionWorld, pow, smoothstep, vec3 } from "three/tsl";
import { airlight, world } from "./material.ts";

type N = any;
export async function horizon(base: string): Promise<THREE.Mesh | undefined> {
  const r = await fetch(`${base}/horizon.bin`).catch(() => undefined); if (!r?.ok) return undefined; const b = await r.arrayBuffer(), [n, m] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry(); let at = 8; const next = (k: number) => { const a = new Float32Array(b, at, n * k); at += n * k * 4; return a; };
  g.setAttribute("position", new THREE.BufferAttribute(next(3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(next(3), 3)); g.setAttribute("color", new THREE.BufferAttribute(next(4), 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, at, m), 1));
  const material = new THREE.MeshBasicNodeMaterial(); /* It has air of its own, up to the mountains. */ material.fog = false; material.colorNode = Fn(() => {
    const c: N = attribute("color", "vec4"), nw: N = normalize(attribute("normal", "vec3") as N), P: N = positionWorld, d: N = length(P.sub(cameraPosition)).toVar(), view: N = normalize(P.sub(cameraPosition)).toVar();
    const air: N = airlight(view).toVar();
    // Snow lies on what is higher than 2600 m, and where it is not too steep.
    const snow: N = smoothstep(1500, 2500, P.y.add(nw.y.sub(0.86).mul(1800))), land: N = mix(c.rgb.mul(1.25), vec3(0.86, 0.88, 0.92), snow), lit: N = land.div(Math.PI).mul(world.sunlight.mul(max(dot(nw, world.toSun), 0)).add(world.skylight));
    // Water mirrors the air above the horizon, and the sun in a wide path.
    const slope: N = pow(float(1).sub(max(view.y.negate(), 0)), 5).mul(0.94).add(0.03), half: N = normalize(world.toSun.sub(view)), path: N = pow(max(half.y, 0), 220).mul(world.sunlight).mul(0.5), sea: N = mix(vec3(0.008, 0.02, 0.026).mul(world.skylight.g), air, min(slope.mul(1.2), 0.9)).add(path);
    // Lamps of the plain by night.
    const lamps: N = vec3(1, 0.72, 0.45).mul(world.night).mul(world.lamps).mul(0.012).mul(smoothstep(0.16, 0.05, c.r.sub(c.g).abs().add(c.g.sub(c.b).abs()).mul(2))).mul(smoothstep(700, 60, P.y)).mul(c.g.mul(5));
    const surface: N = mix(lit.add(lamps), sea, smoothstep(0.4, 0.6, c.a));
    // The air is thick at the bottom, and thin over a kilometre: the mountains stand out of it.
    const H = 1300, h0: N = max(cameraPosition.y, 0), h1: N = max(P.y, 0), rise: N = h1.sub(h0), column: N = mix(float(1), exp(h0.div(-H)).sub(exp(h1.div(-H))).mul(H).div(rise.add(0.001)), smoothstep(20, 60, rise.abs())), way: N = min(d, 9000).add(max(d.sub(9000), 0).mul(0.34));
    const through: N = exp(way.mul(world.thick).mul(column).negate()); return mix(air, surface, through);
  })();
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.castShadow = mesh.receiveShadow = false; mesh.userData.threeRTComposite = true; mesh.userData.threeRTTraced = false; return mesh;
}
