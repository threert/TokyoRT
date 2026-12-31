import * as THREE from "three/webgpu";
import type { Net } from "../net.ts";
import type { Scene } from "./data.ts";

/** A survey drawing with real roof lines. It remains a drawing regardless of the network. */
export function skyline(scene: Scene, data: Int16Array, net: Net) {
  const [x, z] = scene.view;
  const traces: number[] = [];
  const points: number[] = [], colors: number[] = [], indices: number[] = [], lines: number[] = [];
  const edge = (a: number, b: number) => {
    for (const i of [a, b]) lines.push(points[3 * i], points[3 * i + 1], points[3 * i + 2]);
  };
  for (let at = 0; at < data.length;) {
    const n = data[at++], base = data[at++] / 10, roof = data[at++] / 10;
    if (n < 3 || at + n * 2 > data.length) throw new Error("Invalid outline");
    const path: THREE.Vector2[] = [], start = points.length / 3;
    for (let i = 0; i < n; i++) {
      const u = x + data[at++] / 10, v = z + data[at++] / 10;
      path.push(new THREE.Vector2(u, v));
      points.push(u, base - 6, v, u, roof, v);
      colors.push(0.24, 0.29, 0.35, 0.64, 0.74, 0.85);
    }
    for (let i = 0; i < n; i++) {
      const a = start + i * 2, b = start + (i + 1) % n * 2;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
      edge(a + 1, b + 1);
      const p = path[i], q = path[(i + 1) % n];
      const span = p.distanceTo(q);
      if (span > 4) edge(a, a + 1);
      if (span > 6 && Math.hypot(p.x - x, p.y - z) < 260) {
        const floors = Math.max(1, Math.round((roof - base) / 4));
        for (let j = 1; j < floors; j++) {
          const h = base + (roof - base) * j / floors;
          traces.push(p.x, h, p.y, q.x, h, q.y);
        }
        for (let j = 1, posts = Math.ceil(span / 9); j < posts; j++) {
          const u = p.x + (q.x - p.x) * j / posts, v = p.y + (q.y - p.y) * j / posts;
          traces.push(u, base, v, u, roof, v);
        }
      }
    }
    for (const face of THREE.ShapeUtils.triangulateShape(path, [])) for (const i of face) indices.push(start + 2 * i + 1);
  }
  const group = new THREE.Group(), body = new THREE.BufferGeometry(), wire = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  body.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  body.setIndex(indices);
  wire.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const fill = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const pen = new THREE.LineBasicMaterial();
  const land = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const survey = new THREE.PlaneGeometry(720, 720, 180, 180).rotateX(-Math.PI / 2).translate(x, 0, z);
  const vertex = survey.getAttribute("position");
  for (let i = 0; i < vertex.count; i++) {
    const u = vertex.getX(i), v = vertex.getZ(i);
    vertex.setY(i, net.height(u, v) - 0.4);
  }
  const ground = new THREE.Mesh(survey, land);
  const hatch = new THREE.BufferGeometry(), ink = new THREE.LineBasicMaterial();
  hatch.setAttribute("position", new THREE.Float32BufferAttribute(traces, 3));
  group.add(new THREE.LineSegments(hatch, ink));
  group.add(new THREE.Mesh(body, fill), new THREE.LineSegments(wire, pen), ground);
  return {
    group,
    update(level: number, night: number) {
      const light = (1 - 0.87 * night) / Math.max(0.001, level);
      ink.color.setRGB(0.62, 0.81, 1.05).multiplyScalar(light);
      fill.color.setRGB(0.54, 0.72, 0.92).multiplyScalar(light);
      pen.color.setRGB(1.08, 1.43, 1.81).multiplyScalar(light);
      land.color.setRGB(0.16, 0.21, 0.26).multiplyScalar(light);
    }
  };
}
