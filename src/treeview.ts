// Trees by themselves, as a street shows them: a row of one kind on asphalt, under the city's own sky and through its camera.
// VIEW = { kinds: ["zelkova", …], eye: [x, up, z], look, fov, hour, cover, mist, gap }
import * as THREE from "three/webgpu";
import { HybridRenderer } from "@threert/three/hybrid";
import { VirtualStore, createDecoded, cutMesh, decodeStep, loadPack } from "@threert/three/virtual";
import { Clock } from "./clock.ts";
import { cityMaterial, loadLayers, loadSigns } from "./material.ts";
import { Picture } from "./picture.ts";

const V = { kinds: ["zelkova", "zelkova2", "zelkova3"], eye: [0, 1.6, 0], look: [6, 4.2, -14], fov: 52, hour: 13, cover: 0.3, mist: 1, gap: 8, side: 4.2, base: "/kitshelf", tone: 0xf0ebda, ...(globalThis as any).VIEW };
const renderer = new HybridRenderer({ antialias: false, hybrid: { proxyTolerance: 0.05, globalIllumination: true, reflections: true, ambientOcclusion: true, aoSamples: 4, aoRadius: 1.2 } } as any);
document.body.appendChild(renderer.domElement); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.NoToneMapping; await renderer.init();
const store = new VirtualStore(renderer as any, { memoryMiB: 3000, pixelError: 1, budgetMs: 12, uploadMiB: 64 }); (renderer as any).drawingPipeline = store.pipeline;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(V.fov, innerWidth / innerHeight, 0.05, 4000), clock = new Clock(scene, V.hour, { cover: V.cover, mist: V.mist, rain: 0 }); scene.add(clock.sun);
camera.position.set(...(V.eye as [number, number, number])); camera.lookAt(...(V.look as [number, number, number])); scene.updateMatrixWorld(); camera.updateMatrixWorld();
const layers = await loadLayers(V.base), signs = await loadSigns(V.base), solid = cityMaterial(layers, { instanced: true, signs }), leafy = cityMaterial(layers, { instanced: true, leaves: true, signs }), pack = await loadPack(`${V.base}/kit.json`), wait: Promise<void>[] = [], c = new THREE.Color(V.tone);
for (const [i, kind] of (V.kinds as string[]).entries()) for (const what of ["tree", "leaf"]) {
  const r = pack.index.meshes.find(m => m.name === `${what}.${kind}`); if (!r) throw new Error(`no ${what}.${kind}`);
  const last = r.steps.at(-1)!, bytes = await pack.read(r.offset, last.offset + last.bytes), d = createDecoded(r, r.steps.length); for (let k = 0; k < r.steps.length; k++) decodeStep(r, k, bytes.subarray(r.steps[k].offset, r.steps[k].offset + r.steps[k].bytes), d);
  const cut = cutMesh(d, 0.05), color = new Float32Array(cut.position.length); for (let v = 0; v < color.length; v++) color[v] = (cut.surf[(v / 3 | 0) * 4 + v % 3] / 255) ** 2.2;
  const g = store.geometry(r, pack.read, { ...cut, color }), places = Array.from({ length: 6 }, (_, k) => k).filter(k => k % V.kinds.length === i), inst = new THREE.InstancedMesh(g, what === "leaf" ? leafy : solid, places.length); g.setAttribute("lamps", new THREE.InstancedBufferAttribute(new Float32Array(4 * places.length), 4));
  g.setAttribute("piece", new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap(k => what === "leaf" ? [c.r, c.g, c.b, k * 0.17] : [1, 1, 1, k * 0.17])), 4));
  // Two rows, one to either side of the street.
  places.forEach((k, n) => inst.setMatrixAt(n, new THREE.Matrix4().makeRotationY(k * 2.1 + 0.6).setPosition(k % 2 ? -V.side - 9 : V.side, 0, -6 - (k >> 1) * V.gap - (k % 2) * 3)));
  inst.castShadow = inst.receiveShadow = true; inst.frustumCulled = false; scene.add(inst); store.add(inst); wait.push(store.ready(g));
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4c4d50, roughness: 0.92 })), wall = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 90), new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.9 })); wall.position.set(17, 8, -40); for (const m of [ground, wall]) { m.receiveShadow = m.castShadow = true; scene.add(m); }
const picture = new Picture(renderer as any, scene, camera), pump = setInterval(() => store.update(camera, innerHeight, 0), 2); await Promise.all(wait); clearInterval(pump);
let f = 0; renderer.setAnimationLoop(() => { clock.update(renderer as any, 1 / 30); store.update(camera, innerHeight, 1 / 30); picture.render(1 / 30, clock.level, 1, clock.night, clock.light); if (++f % 60 === 0) console.log(`f${f} tris ${((store.pipeline as any).info.triangles / 1e6).toFixed(2)}M behind ${store.stats.behind} pressure ${store.stats.pressure.toFixed(2)}`); });
