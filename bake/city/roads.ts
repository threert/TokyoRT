/** Road indices are local to each survey. Share coincident end points across surveys, keeping bridges on their own level. */
type Road = { a: number; b: number; pts: number[]; highway: string; tunnel?: number; layer?: number; oneway: number; lanes?: number; maxspeed?: number };
type Roads = { nodes: number[][]; edges: Road[]; signals: number[] };
export function joinRoads(areas: Roads[]): Roads {
  if (areas.length === 1) return areas[0];
  const nodes: number[][] = [], edges: Road[] = [], signals = new Set<number>();
  const previous = new Map<string, number[]>(), known = new Set<string>();
  for (const area of areas) {
    const added: [string, number][] = [];
    const remap = area.nodes.map(p => {
      const key = p[0] + "," + p[2];
      const match = previous.get(key)?.find(i => Math.abs(nodes[i][1] - p[1]) < 1.5);
      if (match !== undefined) return match;
      const i = nodes.push(p) - 1; added.push([key, i]); return i;
    });
    for (const [k, i] of added) {
      const indices = previous.get(k);
      if (indices) indices.push(i); else previous.set(k, [i]);
    }
    for (const index of area.signals) signals.add(remap[index]);
    for (const e of area.edges) {
      const a = remap[e.a], b = remap[e.b];
      const key = [a, b, e.highway, e.oneway, ...e.pts.filter((_, i) => i % 3 !== 1)].join(",");
      if (!known.has(key)) { edges.push({ ...e, a, b }); known.add(key); }
    }
  }
  return { nodes, edges, signals: [...signals] };
}
