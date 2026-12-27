// Falling rain round the eye: streaks that stay where they are in the world but for their fall, and that are not there
// under roofs. Where each is follows from the time, on the GPU.
import * as THREE from "three/webgpu";
import { Fn, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cross, float, fract, hash, instanceIndex, max, normalize, positionGeometry, screenSize, smoothstep, step, texture, uniform, varying, vec3, vec4 } from "three/tsl";
import { ground, world } from "./material.ts";
import type { Net } from "./net.ts";

type N = any;
const COUNT = 14000, BOX = [34, 20, 34] as const, FALL = 8.5, OPEN = 1 / 45;
export function rain(net: Net): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = COUNT;
  const { data, w, h, x0, z0, step: size } = net.roofs, t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; const roofs: N = texture(t), at = uniform(new THREE.Vector4(x0, z0, w * size, h * size)) as N;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), i: N = instanceIndex, seen: N = varying(float(0), "vRain"), night: N = varying(float(0), "vRainNight");
  m.vertexNode = (Fn as N)(() => {
    const seed: N = vec3(hash(i), hash(i.add(20011)), hash(i.add(40009))), quick: N = hash(i.add(60013)).mul(0.35).add(0.83), box: N = vec3(...BOX), fall: N = vec3(0.09, -1, 0.05).mul(quick).mul(FALL), p: N = fract(seed.add(fall.mul(world.time).sub(cameraPosition).div(box))).sub(0.5).mul(box).add(cameraPosition).toVar();
    const v: N = p.sub(cameraPosition), d: N = v.length().toVar(), pixel: N = d.mul(2).div((cameraProjectionMatrix as N).element(1).y).div(screenSize.y), wide: N = max(float(0.0016), pixel.mul(0.55)), side: N = normalize(cross(v, fall));
    const g0: N = ground(p).toVar(), roof: N = roofs.sample(p.xz.sub(at.xy).div(at.zw)).level(0).r.mul(255), dry: N = step(p.y, g0.x.add(roof).sub(0.3)).mul(step(0.5, roof));
    seen.assign(float(0.0016).div(wide).mul(smoothstep(0.35, 1.4, d)).mul(smoothstep(BOX[0] * 0.5, BOX[0] * 0.3, d)).mul(step(float(i).div(COUNT), world.rain)).mul(dry.oneMinus())); night.assign(g0.y.mul(0.8).add(0.2));
    return (cameraProjectionMatrix as N).mul(cameraViewMatrix).mul(vec4(p.add(side.mul(positionGeometry.x).mul(wide)).sub(fall.mul(positionGeometry.y).mul(OPEN)), 1));
  })();
  m.colorNode = world.skylight.mul(0.42).add(vec3(1, 0.9, 0.78).mul(world.night).mul(world.lamps).mul(night).mul(0.35)); m.opacityNode = seen.mul(0.75);
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.castShadow = mesh.receiveShadow = false; mesh.userData.threeRTComposite = true; mesh.userData.threeRTTraced = false; mesh.renderOrder = 9; mesh.visible = false; return mesh;
}
