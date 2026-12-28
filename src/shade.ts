// The sun's shadow on hosts that trace no rays, such as a browser: the same shells that rays would meet are drawn into three
// maps round the eye. What stands still is drawn again only when the eye or the sun has moved on, so a frame pays for the
// nearest map and little more.
import * as THREE from "three/webgpu";
import { Fn, If, float, length, mix, positionWorld, shadow, smoothstep, uniform, vec4 } from "three/tsl";
import type { RayShape } from "@threert/three/streaming";

type N = any;
/** The layer of what only the sun's shadow and rays see. */
export const RAYS = 5;

/** Stands for a `RayGroup` where there are no rays: its shapes are meshes that only shadows are made of. */
export class Shells extends THREE.Group {
  private readonly material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); private readonly meshes = new Map<object, THREE.Mesh>(); /** Changes with what is there. */ changes = 0;
  constructor() { super(); this.matrixAutoUpdate = false; }
  place(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): RayShape {
    const m = new THREE.Mesh(geometry, this.material), me = this; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.visible = false; m.matrix.copy(matrix); m.matrixWorld.copy(matrix); m.castShadow = true; m.layers.set(RAYS); this.add(m);
    const s = { geometry, matrix, get met() { return m.visible; }, set met(v: boolean) { if (v !== m.visible) { m.visible = v; me.changes++; } } } as RayShape; this.meshes.set(s, m); return s;
  }
  withdraw(s: RayShape) { const m = this.meshes.get(s); if (m) { this.remove(m); this.meshes.delete(s); if (m.visible) this.changes++; } }
}

/** One map: how far it reaches, in how many frames it is drawn once while things move, and metres by which a surface is lifted out of its own shadow. */
const MAPS = [{ reach: 42, every: 1, lift: 0.1 }, { reach: 170, every: 3, lift: 0.28 }, { reach: 560, every: 40, lift: 0.8 }], SIZE = 2048, UP = new THREE.Vector3(0, 1, 0), AWAY = 1200;
type Map = { light: THREE.Object3D & { target: THREE.Object3D; shadow: THREE.DirectionalLightShadow; castShadow: boolean }; node: N; middle: N; reach: number; every: number; drawn: number; seen: number; to: THREE.Vector3 };

export class Cascades extends (THREE as N).ShadowBaseNode {
  private readonly maps: Map[]; private frame = 0; private readonly at = new THREE.Vector3(); private readonly look = new THREE.Vector3(); private readonly turn = new THREE.Matrix4(); private readonly back = new THREE.Matrix4();
  constructor(sun: THREE.DirectionalLight) {
    super(sun);
    this.maps = MAPS.map(({ reach, every, lift }) => {
      const light = Object.assign(new THREE.Object3D(), { target: new THREE.Object3D(), castShadow: true, shadow: sun.shadow.clone() as THREE.DirectionalLightShadow }), s = light.shadow, c = s.camera;
      c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = AWAY * 2; c.updateProjectionMatrix(); c.layers.set(RAYS); s.mapSize.set(SIZE, SIZE); s.normalBias = lift; s.bias = -0.00004; s.radius = 1.5; s.autoUpdate = false;
      return { light, node: (shadow as N)(light, s), middle: uniform(new THREE.Vector3(0, -1e6, 0)), reach, every, drawn: -1e9, seen: -1, to: new THREE.Vector3() };
    });
  }
  setup(builder: N) {
    this.setupShadowPosition(builder);
    return (Fn as N)(() => {
      const lit: N = vec4(1).toVar(), rest: N = float(1).toVar();
      // The nearest map that has the place; over its last metres it goes over into the next one.
      for (const { node, middle, reach } of this.maps) (If as N)(rest.greaterThan(0.001), () => { const inside: N = smoothstep(reach * 0.96, reach * 0.8, length((positionWorld as N).sub(middle))); (If as N)(inside.greaterThan(0), () => { /* Each says how much it takes away: where two share a place, a shadow that both have is whole. */ lit.addAssign((node as N).sub(1).mul(inside.mul(rest))); rest.mulAssign(inside.oneMinus()); }); });
      return lit;
    })();
  }
  /** Before the scene is rendered. `to`: to the sun. `changes`: of the shells. */
  follow(camera: THREE.Camera, to: THREE.Vector3, changes: number) {
    this.frame++; camera.getWorldDirection(this.look);
    for (const m of this.maps) {
      const { light, reach } = m, before = m.middle.value as THREE.Vector3; this.at.copy(camera.position).addScaledVector(this.look, reach * 0.55);
      const moved = this.at.distanceTo(before) > reach * 0.12 || m.to.distanceToSquared(to) > 2e-6, due = this.frame - m.drawn >= m.every, new_ = m.seen !== changes && this.frame - m.drawn >= Math.min(8, m.every);
      if (!moved && !new_ && !due) continue;
      if (moved) {
        // In steps of whole pixels of the map, or its edges would crawl.
        m.to.copy(to); this.turn.lookAt(to, new THREE.Vector3(), UP); this.back.copy(this.turn).invert(); const p = this.at.applyMatrix4(this.back), step = reach * 2 / SIZE; p.x = Math.round(p.x / step) * step; p.y = Math.round(p.y / step) * step; p.applyMatrix4(this.turn); before.copy(p);
        light.position.copy(p).addScaledVector(to, AWAY); light.target.position.copy(p); light.updateMatrixWorld(true); light.target.updateMatrixWorld(true);
      }
      m.drawn = this.frame; m.seen = changes; light.shadow.needsUpdate = true;
    }
  }
}
