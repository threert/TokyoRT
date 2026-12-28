// Every part of the kit on a shelf, to look at.  PAGE picks a screenful, ONLY a name.
import * as THREE from "three/webgpu";
import { cameraPosition, float, fract, normalWorld, normalize, positionWorld, reflect, step, vec3 } from "three/tsl";
import { HybridRenderer } from "@threert/three/hybrid";
import { VirtualStore, createDecoded, cutMesh, decodeStep, loadPack } from "@threert/three/virtual";
import { cityMaterial, folkMaterial, loadLayers, loadSigns, world } from "./material.ts";

const { PAGE = 0, ONLY = "", NIGHT = 0, ZOOM = 1, TURN = 0.45, WET = 0, base = "/city", /** "movers": what drives and walks. */ PACK = "kit", TINT = 0, /** Something to mirror: houses along the horizon, a sky over them. */ STREET = 0, /** Stripes as a body shop looks at a sheet with: they are smooth where it is. */ ZEBRA = 0 } = (globalThis as any).VIEW ?? {};
const renderer = new HybridRenderer({ antialias: false, hybrid: { proxyTolerance: 0.02 } });
document.body.appendChild(renderer.domElement); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping;
await renderer.init();
const store = new VirtualStore(renderer, { memoryMiB: 1024, pixelError: (globalThis as any).VIEW?.PIXELS ?? 0.7, installMs: 50 } as any); renderer.drawingPipeline = store.pipeline as any;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xa9bccb);
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 200);
const sun = new THREE.DirectionalLight(0xfff0dd, NIGHT ? 0.05 : 3.6); sun.position.set(-30, 50, 45); sun.castShadow = true; scene.add(sun, new THREE.HemisphereLight(0xb8d0ea, 0x6d665c, NIGHT ? 0.05 : 1.1));
if (STREET) { const W = 1024, H = 512, d = new Float32Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const up = (y / H - 0.5) * Math.PI, k = Math.floor(x / 37), roof = 0.12 + 0.5 * ((k * 0.618) % 1), wall = 0.12 + 0.5 * ((k * 0.381) % 1), v = up > roof ? 1.2 + up : up > 0 ? wall * (Math.floor(up * 40) & 1 ? 1 : 0.7) : 0.14; d.set([v, v * 1.02, v * (up > roof ? 1.25 : 0.95), 1], (y * W + x) * 4); }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; scene.environment = t; }
world.night.value = NIGHT; world.wet.value = WET;
const layers = await loadLayers(base), signs = await loadSigns(base), solid = cityMaterial(layers, { instanced: true, signs }), leafy = cityMaterial(layers, { instanced: true, leaves: true, signs });
const pack = await loadPack(`${base}/${PACK}.json`), all = pack.index.meshes.filter(m => ONLY.split(",").some((o: string) => m.name.startsWith(o))), per = ONLY ? all.length : 24, list = all.slice(PAGE * per, PAGE * per + per);
const who = pack.index.user as any, folk = PACK === "movers" ? await folkMaterial(base, who.size, who.people, who.paint) : solid, metal = PACK === "movers" ? cityMaterial(layers, { instanced: true, signs, lamps: true }) : solid;
if (ZEBRA) for (const m of [metal, solid]) { const r = reflect(normalize(positionWorld.sub(cameraPosition)), normalWorld) as any; m.emissiveNode = vec3(step(0.5, fract(r.y.mul(9).add(r.x.mul(3))))).mul(0.8) as any; m.colorNode = vec3(0) as any; m.roughnessNode = float(1) as any; m.metalnessNode = float(0) as any; m.needsUpdate = true; }
const cols = Math.min(8, list.length, Math.ceil(Math.sqrt(list.length * 2.2))), cell = 2.2, rows = Math.ceil(list.length / cols);
const tints = [0xb9bcbd, 0x5a4a3c, 0xd8d5cc, 0x2f3234, 0x8d3b2c, 0x3f6d8c];
const wait: Promise<void>[] = [];
for (const [i, r] of list.entries()) {
  const steps = r.steps.length, last = r.steps[steps - 1], bytes = await pack.read(r.offset, last.offset + last.bytes), d = createDecoded(r, steps);
  for (let k = 0; k < steps; k++) decodeStep(r, k, bytes.subarray(r.steps[k].offset, r.steps[k].offset + r.steps[k].bytes), d);
  const c = cutMesh(d, (globalThis as any).VIEW?.CUT ?? 0.002), color = new Float32Array(c.position.length); for (let v = 0; v < color.length; v++) color[v] = (c.surf[(v / 3 | 0) * 4 + v % 3] / 255) ** 2.2;
  const g = store.geometry(r, pack.read, { ...c, color }), tint = new THREE.Color(r.name.startsWith("leaf") ? 0xffffff : TINT || tints[i % tints.length]); g.setAttribute("lamps", new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
  g.setAttribute("piece", new THREE.InstancedBufferAttribute(new Float32Array([tint.r, tint.g, tint.b, (i * 0.37 + 0.1) % 1]), 4));
  const inst = new THREE.InstancedMesh(g, r.name.startsWith("leaf") ? leafy : /crown|stand|walk/.test(r.name) && PACK === "movers" ? folk : metal, 1), s = cell * 0.8 / Math.max(r.size[0], r.size[1], r.size[2] * 0.8), m = new THREE.Matrix4().makeRotationY(TURN).scale(new THREE.Vector3(s, s, s));
  m.setPosition(((i % cols) - (cols - 1) / 2) * cell, ((rows - 1) / 2 - Math.floor(i / cols)) * cell, 0);
  m.multiply(new THREE.Matrix4().makeTranslation(-r.center[0], -r.center[1], -r.center[2])); inst.setMatrixAt(0, m);
  inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst); store.add(inst); wait.push(store.ready(g));
}
const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x8f959a, roughness: 0.9 })); back.position.z = -1.3; back.receiveShadow = true; scene.add(back);
{ const far = rows * cell / 2 / Math.tan(15 * Math.PI / 180) * 1.12 / ZOOM, [tilt, x, y] = (globalThis as any).VIEW?.LOOK ?? [0, 0, 0]; camera.position.set(x, y + Math.sin(tilt) * far, Math.cos(tilt) * far); camera.lookAt(x, y, 0); } scene.updateMatrixWorld(); camera.updateMatrixWorld();
const pump = setInterval(() => store.update(camera, innerHeight, 0), 2); await Promise.all(wait); clearInterval(pump);
console.log(list.map((r, i) => `${i % cols ? "" : "\n"}${r.name}`).join("  "));
let f = 0;
renderer.setAnimationLoop(() => { store.update(camera, innerHeight, 1 / 60); renderer.render(scene, camera); if (++f % 60 === 0) console.log(`f${f} behind ${store.stats.behind} tris ${((store.pipeline as any).info.triangles / 1e6).toFixed(2)}M inst ${(renderer as any).hybridStats?.instances} ${(renderer as any).hybridStats?.rasterReason}`); });
