import { StreamedGeometry, type ReadRange } from "@threert/three/streaming";
import { BufferAttribute, BufferGeometry } from "three/webgpu";
import type { Focus, StreetBlock } from "./street-format.ts";

/** Keep one large shell from consuming the whole frame in the hit-table
 *  upload. All pieces share the same vertices. They become visible together
 *  once every acceleration structure is ready. Direct host geometry already
 *  carries precomputed hit records and keeps its own buffers. */
export function splitShell(g: BufferGeometry): BufferGeometry[] {
  const index = g.index, limit = 3 * 32768;
  if (!index || index.count <= limit || g instanceof StreamedGeometry) return [g];
  const parts: BufferGeometry[] = [];
  for (let start = 0; start < index.count; start += limit) {
    const part = new BufferGeometry();
    for (const [key, value] of Object.entries(g.attributes)) part.setAttribute(key, value);
    part.setIndex(new BufferAttribute(index.array.slice(start, start + limit), 1));
    part.boundingBox = g.boundingBox;
    part.boundingSphere = g.boundingSphere;
    parts.push(part);
  }
  return parts;
}

/** Keep the loopback service responsive to camera updates. A single virtual
 *  mesh pass can request hundreds of ranges during a turn. All readers share
 *  the same queue. Only the decoded, immutable bytes are eligible for reuse. */
export class StreetIO {
  private readonly waiting: (() => void)[] = [];
  private readonly recent = new Map<string, Uint8Array>();
  private readonly limit: number;
  private readonly parallel: number;
  readonly stats = { active: 0, peak: 0, bytes: 0, requests: 0, failed: 0, retained: 0, reused: 0, hits: 0 };
  constructor(memoryMiB = 0, parallel = 16) {
    if (!Number.isSafeInteger(memoryMiB) || memoryMiB < 0 || memoryMiB > 4096 ||
        !Number.isSafeInteger(parallel) || parallel < 1 || parallel > 512) throw new Error("Invalid street read budget");
    this.limit = memoryMiB * 2 ** 20;
    this.parallel = parallel;
  }
  private async load(key: string, length: number, keep: boolean) {
    const s = this.stats;
    if (s.active >= this.parallel) await new Promise<void>(start => this.waiting.push(start));
    else s.peak = Math.max(s.peak, ++s.active);
    try {
      const r = await fetch(key + "/" + length);
      if (!r.ok) throw new Error("Street read failed " + r.status);
      const b = typeof r.bytes === "function" ? await r.bytes() : new Uint8Array(await r.arrayBuffer());
      if (b.length !== length) throw new Error("Truncated street range");
      s.requests++; s.bytes += length;
      if (keep && b.buffer.byteLength <= this.limit) {
        const old = this.recent.get(key);
        if (old) { s.retained -= old.buffer.byteLength; this.recent.delete(key); }
        while (this.recent.size >= 4096 || s.retained + b.buffer.byteLength > this.limit) {
          const first = this.recent.keys().next().value!;
          s.retained -= this.recent.get(first)!.buffer.byteLength;
          this.recent.delete(first);
        }
        this.recent.set(key, b); s.retained += b.buffer.byteLength;
      }
      return b;
    } catch (error) { s.failed++; throw error; }
    finally {
      const next = this.waiting.shift();
      if (next) next(); else s.active--;
    }
  }
  range(url: string): ReadRange {
    return (offset, length) => {
      if (!length) return new Uint8Array();
      const key = url + "/" + offset, keep = length <= this.limit && length >= 8192;
      const saved = keep && this.recent.get(key);
      if (saved && saved.length >= length) {
        this.recent.delete(key); this.recent.set(key, saved);
        this.stats.reused += length; this.stats.hits++;
        return saved.length === length ? saved : saved.subarray(0, length);
      }
      return this.load(key, length, keep);
    };
  }
}

export type Candidate = { id: string; distance: number; ahead?: number; loaded: boolean; priority: number };
export type StreetOptions = { url: string; packs?: string[]; readMiB?: number; parallel?: number; /** Metres ahead in which a cache miss starts generation. */ reach?: number };
const projectionLimit = 192;
/** First 8 m interval during which the near circle can reach a block.
 *  The extra half interval includes corners between samples. Keep present
 *  demand ahead of any speculative work, including after a turn. */
export function approach(x: number, z: number, dx: number, dz: number, side: number) {
  const steps = Math.ceil(Math.hypot(dx, dz) / 8);
  if (!steps) return Infinity;
  const sx = dx / steps, sz = dz / steps, step = Math.hypot(sx, sz), r2 = (72 + step / 2) ** 2;
  for (let i = 0; i < steps; i++) {
    const u = x + sx * (i + 0.5), v = z + sz * (i + 0.5);
    const a = Math.max(-u, u - side, 0), b = Math.max(-v, v - side, 0);
    if (a * a + b * b <= r2) return i * step;
  }
  return Infinity;
}

/** A mesh read needs a few frames. Building the next street can take tens
 *  of seconds. Project the observed velocity for that longer interval and
 *  discard it on jumps, including the flight between bookmarked places. */
export class StreetMotion {
  private x = 0; private z = 0; private time = -1;
  private vx = 0; private vz = 0;
  /** Two seconds of headroom for the visual handoff. A stationary first
   *  view uses the same radius as an offline bake. */
  get lead() { return Math.min(5, 2 * Math.hypot(this.vx, this.vz)); }
  project(x: number, z: number, now: number) {
    const dt = (now - this.time) / 1000, dx = x - this.x, dz = z - this.z;
    if (this.time < 0 || dt <= 0 || dt > 2 || Math.hypot(dx, dz) > Math.min(45, dt * 55)) {
      this.vx = this.vz = 0;
    } else {
      const t = 1 - Math.exp(-dt / 0.85);
      this.vx += (dx / dt - this.vx) * t;
      this.vz += (dz / dt - this.vz) * t;
    }
    this.x = x; this.z = z; this.time = now;
    const seconds = Math.min(90, projectionLimit / Math.max(0.01, Math.hypot(this.vx, this.vz)));
    return { x: x + this.vx * seconds, z: z + this.vz * seconds };
  }
}
/** Keep a street that the camera has reached ahead of speculative work
 *  during a short reversal. A 128 m block needs four cells. Dropping it
 *  after the first cell can leave several unusable partial blocks. */
export class StreetDemand {
  private recent = new Map<string, number>();
  order(sorted: Candidate[], reach: number, now: number) {
    const present: Candidate[] = [], returning: Candidate[] = [], ahead: Candidate[] = [];
    const keep = new Map<string, number>();
    for (const b of sorted) {
      if (b.distance <= reach) {
        present.push(b);
        if (reach >= 72 && b.distance <= 72) keep.set(b.id, now);
      } else if (reach >= 72) {
        const time = this.recent.get(b.id);
        if (time !== undefined && now - time <= 35_000 && b.distance <= 112) {
          returning.push(b); keep.set(b.id, time);
        } else if (b.distance <= reach + projectionLimit && Number.isFinite(b.ahead)) {
          ahead.push(b);
        }
      }
    }
    this.recent = keep;
    return [...present, ...returning, ...ahead].slice(0, 24);
  }
}

export class StreetClient {
  readonly motion = new StreetMotion();
  readonly url: string;
  readonly io: StreetIO;
  readonly reach: number;
  /** In the route benchmark, one observation per block in near range each frame. */
  observe?: (x: number, z: number, ready: boolean) => void;
  /** First request, including lookahead, and receipt of a complete block. */
  transfer?: (id: string, received: boolean) => void;
  pending = 0;
  building = 0;
  generated = 0;
  errors = 0;
  disk = 0;
  limit = 0;
  private readonly demand = new StreetDemand();
  private next = 0;
  private busy = false;
  constructor(o: StreetOptions) {
    this.url = o.url;
    this.io = new StreetIO(o.readMiB, o.parallel);
    // At a stop, leave the generators idle once the near circle is ready.
    // The velocity projection extends that circle along the walking direction.
    this.reach = o.reach ?? 72;
  }
  get due() { return !this.busy && performance.now() >= this.next; }
  cell(id: string) { return this.io.range(this.url + "/cell/" + id); }
  base(name: string) { return this.io.range(this.url + "/base/" + name); }
  async focus(list: Candidate[], install: (b: StreetBlock) => void) {
    this.busy = true;
    const cold = list.filter(b => !b.loaded).sort((a, b) => a.priority - b.priority);
    const request = this.demand.order(cold, this.reach, performance.now());
    if (this.transfer) for (const b of cold) if (b.distance <= 72 || request.includes(b)) this.transfer(b.id, false);
    const known = list.filter(b => b.loaded);
    const keys = (a: Candidate[]) => a.map(b => b.id).join(",");
    try {
      const r = await fetch(`${this.url}/focus/${keys(request)}/${keys(cold)}/${keys(known)}`);
      if (!r.ok) throw new Error("Focus failed " + r.status);
      const status = await r.json() as Focus;
      this.pending = status.pending; this.building = status.busy; this.generated = status.generated;
      this.errors = status.errors; this.disk = status.disk; this.limit = status.limit;
      for (const block of status.ready) {
        install(block);
        this.transfer?.(block.x + "_" + block.z, true);
      }
      this.next = performance.now() + (status.ready.length >= 6 ? 0 : 220);
    } catch (e) {
      if (!this.errors) console.warn(String(e));
      this.errors++; this.next = performance.now() + 1500;
    } finally { this.busy = false; }
  }
}
