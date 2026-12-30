// A street is useful when all the surrounding blocks are present. It can
// depend on several of them, even if there is no road in one of the blocks.
import type { Frontages } from "./frontages.ts";
import { footprint, pieces, type Segment } from "./coverage.ts";

export type StreetGroup = { ids: string[]; length: number };

/** Merge pieces with identical requirements. A piece extending beyond the
 *  buildable area cannot earn credit for complete surroundings. */
export function requirements(segments: Segment[], possible: Set<string>, fixed: Set<string>, fronts?: Frontages) {
  const groups = new Map<string, StreetGroup>();
  pieces(segments, (x, z, r, length) => {
    const ids: string[] = [];
    const inside = footprint(x, z, r, id => {
      if (!fixed.has(id)) ids.push(id);
      return possible.has(id);
    }, fronts);
    if (!inside || !ids.length) return;
    const key = ids.join(",");
    const g = groups.get(key);
    if (g) g.length += length;
    else groups.set(key, { ids, length });
  });
  return [...groups.values()];
}

/** Maximum closure for a given price per MB. Cutting a street off the source
 *  costs its length. Keeping it requires all its blocks, each charged once
 *  on the edge to the sink. The source side of a minimum cut maximizes
 *  completed metres minus price times MB over all sets of blocks. */
export function atPrice(groups: StreetGroup[], mb: Map<string, number>, price: number) {
  const ids = new Map<string, number>();
  let links = groups.length, metres = 0;
  for (const g of groups) {
    links += g.ids.length; metres += g.length;
    for (const k of g.ids) if (!ids.has(k)) ids.set(k, 2 + ids.size);
  }
  const source = 0, sink = 1, base = 2 + ids.size, n = base + groups.length;
  const head = new Int32Array(n).fill(-1), next = new Int32Array(2 * (ids.size + links));
  const to = new Int32Array(next.length), left = new Float64Array(next.length);
  let edge = 0;
  function connect(a: number, b: number, capacity: number) {
    to[edge] = b; next[edge] = head[a]; left[edge] = capacity; head[a] = edge++;
    to[edge] = a; next[edge] = head[b]; head[b] = edge++;
  }
  for (const [id, i] of ids) connect(i, sink, mb.get(id)! * price);
  groups.forEach(({ ids: blocks, length }, i) => {
    connect(source, base + i, length);
    for (const id of blocks) connect(base + i, ids.get(id)!, metres + 1);
  });
  // Dinic's algorithm. Capacities are distances in metres. Reverse edges
  // sit beside forward edges, which avoids objects for the city graph.
  const queue = new Int32Array(n), level = new Int32Array(n), cursor = new Int32Array(n);
  const epsilon = 1e-7;
  function send(a: number, amount: number): number {
    if (a === sink) return amount;
    let sent = 0;
    for (let e = cursor[a]; e >= 0; e = cursor[a] = next[e]) {
      const b = to[e];
      if (left[e] <= epsilon || level[b] !== level[a] + 1) continue;
      const v = send(b, Math.min(amount - sent, left[e]));
      left[e] -= v; left[e ^ 1] += v; sent += v;
      if (amount - sent <= epsilon) return sent;
    }
    level[a] = -1;
    return sent;
  }
  for (;;) {
    level.fill(-1); level[source] = 0; queue[0] = source;
    for (let i = 0, end = 1; i < end; i++) {
      const a = queue[i];
      if (a === sink) break;
      for (let e = head[a]; e >= 0; e = next[e]) {
        const b = to[e];
        if (left[e] <= epsilon || level[b] >= 0) continue;
        level[b] = level[a] + 1; queue[end++] = b;
      }
    }
    if (level[sink] < 0) break;
    cursor.set(head); send(source, metres + 1);
  }
  const selected = new Set<string>();
  for (const [id, i] of ids) if (level[i] >= 0) selected.add(id);
  return selected;
}

/** Pick an attainable set at a storage limit. As the price rises, optimal
 *  closures shrink. Test where taking all remaining streets ties taking
 *  none. Contract the streets that fit or remove the ones priced out.
 *  The last jump can be a whole district. Remove the blocks that lose
 *  the fewest metres per MB until the estimated cost fits. */
function solve(groups: StreetGroup[], mb: Map<string, number>, lengths: Map<string, number>, available: number) {
  const chosen = new Set<string>();
  let price = 0;
  const sum = (blocks: Set<string>) => {
    let s = 0;
    for (const id of blocks) s += mb.get(id)!;
    return s;
  };
  while (available > 0 && groups.length) {
    const all = new Set<string>();
    let benefit = 0;
    for (const g of groups) {
      benefit += g.length;
      for (const k of g.ids) all.add(k);
    }
    const cost = sum(all);
    if (cost <= available) { for (const k of all) chosen.add(k); break; }
    price = benefit / cost;
    const take = atPrice(groups, mb, price);
    if (!take.size || take.size === all.size) {
      trim(all, groups, mb, lengths, cost - available);
      for (const k of all) chosen.add(k);
      break;
    }
    const use = sum(take);
    if (use > available) {
      groups = groups.filter(g => g.ids.every(k => take.has(k)));
    } else {
      available -= use;
      for (const k of take) chosen.add(k);
      groups = groups.map(g => ({ length: g.length, ids: g.ids.filter(k => !take.has(k)) })).filter(g => g.ids.length);
    }
  }
  return { chosen, price };
}

export function select(groups: StreetGroup[], mb: Map<string, number>, lengths: Map<string, number>, available: number) {
  return solve(groups, mb, lengths, available).chosen;
}

/** A bound for a single table of MB costs. At any price p >= 0, every
 *  feasible set earns at most max(length - p * cost) + p * budget.
 *  Recompute the maximum on the original graph, before trimming or
 *  contracting anything. The estimate is conditional on unbuilt sizes. */
export function assess(groups: StreetGroup[], mb: Map<string, number>, lengths: Map<string, number>, available: number) {
  const { chosen, price } = solve(groups, mb, lengths, available);
  const best = atPrice(groups, mb, price);
  const cost = (set: Set<string>) => [...set].reduce((n, k) => n + mb.get(k)!, 0);
  const value = (set: Set<string>) => groups.reduce((m, g) => m + (g.ids.every(k => set.has(k)) ? g.length : 0), 0);
  const bound = available > 0 ? value(best) + price * (available - cost(best)) : 0;
  return { chosen, mb: cost(chosen), metres: value(chosen), bound };
}

function trim(keep: Set<string>, groups: StreetGroup[], mb: Map<string, number>, lengths: Map<string, number>, excess: number) {
  const impact = new Map<string, number>(), depends = new Map<string, StreetGroup[]>();
  const lost = new Set<StreetGroup>();
  for (const g of groups) for (const id of g.ids) {
    impact.set(id, (impact.get(id) ?? 0) + g.length);
    const a = depends.get(id);
    if (a) a.push(g); else depends.set(id, [g]);
  }
  while (excess > 0 && keep.size) {
    let remove = "", lowest = Infinity;
    for (const id of keep) {
      // Favor roads through the block and the number of blocks as tie breakers.
      const score = (impact.get(id)! + 0.04 * (lengths.get(id) ?? 0) + 8) / mb.get(id)!;
      if (score < lowest) { remove = id; lowest = score; }
    }
    keep.delete(remove); excess -= mb.get(remove)!;
    for (const g of depends.get(remove)!) if (!lost.has(g)) {
      lost.add(g);
      for (const id of g.ids) impact.set(id, impact.get(id)! - g.length);
    }
  }
}
