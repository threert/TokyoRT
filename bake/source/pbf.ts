// What is in a published extract of OpenStreetMap (.osm.pbf): places, ways and relations with their tags.
import { readFileSync } from "node:fs"; import { inflateSync } from "node:zlib";

/** Fields of a protocol buffer: number, kind, and the value or the bytes. */
class Reader {
  at = 0; readonly b: Uint8Array; constructor(b: Uint8Array) { this.b = b; }
  get more() { return this.at < this.b.length; }
  varint(): number { let v = 0, k = 1; for (;;) { const c = this.b[this.at++]; v += (c & 127) * k; if (c < 128) return v; k *= 128; } }
  /** Zigzag. */ signed(): number { const v = this.varint(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  bytes(): Uint8Array { const l = this.varint(), o = this.b.subarray(this.at, this.at + l); this.at += l; return o; }
  field(): [number, number] { const k = this.varint(); return [k >>> 3, k & 7]; }
  skip(kind: number) { if (kind === 0) this.varint(); else if (kind === 2) this.bytes(); else this.at += kind === 1 ? 8 : 4; }
}
const list = (b: Uint8Array, signed = false) => { const r = new Reader(b), o: number[] = []; while (r.more) o.push(signed ? r.signed() : r.varint()); return o; }, deltas = (b: Uint8Array) => { let v = 0; return list(b, true).map(d => v += d); };
export type Tags = Record<string, string>; export type Way = { id: number; refs: number[]; tags: Tags }; export type Relation = { id: number; members: { type: "node" | "way" | "relation"; ref: number; role: string }[]; tags: Tags };
export function read(file: string) {
const ids: number[] = [], lats: number[] = [], lons: number[] = [], tagged = new Map<number, Tags>(), ways = new Map<number, Way>(), relations: Relation[] = [], text = new TextDecoder(), box = readFileSync(file);
for (let at = 0; at < box.length;) {
  const size = box.readUInt32BE(at), head = new Reader(box.subarray(at + 4, at + 4 + size)); let type = "", length = 0; while (head.more) { const [f, k] = head.field(); if (f === 1) type = text.decode(head.bytes()); else if (f === 3) length = head.varint(); else head.skip(k); }
  const blob = new Reader(box.subarray(at + 4 + size, at + 4 + size + length)); at += 4 + size + length; if (type !== "OSMData") continue;
  let data: Uint8Array | undefined; while (blob.more) { const [f, k] = blob.field(); if (f === 1) data = blob.bytes(); else if (f === 3) data = inflateSync(blob.bytes()); else blob.skip(k); }
  const r = new Reader(data!), words: string[] = [], groups: Uint8Array[] = []; let grain = 100, lat0 = 0, lon0 = 0;
  while (r.more) { const [f, k] = r.field(); if (f === 1) { const q = new Reader(r.bytes()); while (q.more) { q.field(); words.push(text.decode(q.bytes())); } } else if (f === 2) groups.push(r.bytes()); else if (f === 17) grain = r.varint(); else if (f === 19) lat0 = r.varint(); else if (f === 20) lon0 = r.varint(); else r.skip(k); }
  const tags = (k: number[], v: number[]) => Object.fromEntries(k.map((q, i) => [words[q], words[v[i]]]));
  for (const g of groups) { const q = new Reader(g); while (q.more) { const [f, kind] = q.field();
    if (f === 2) { const d = new Reader(q.bytes()); let I: number[] = [], A: number[] = [], O: number[] = [], K: number[] = []; while (d.more) { const [h, k] = d.field(); if (h === 1) I = deltas(d.bytes()); else if (h === 8) A = deltas(d.bytes()); else if (h === 9) O = deltas(d.bytes()); else if (h === 10) K = list(d.bytes()); else d.skip(k); }
      let c = 0; for (let i = 0; i < I.length; i++) { ids.push(I[i]); lats.push((lat0 + grain * A[i]) * 1e-9); lons.push((lon0 + grain * O[i]) * 1e-9); if (K.length) { const o: Tags = {}; let any = false; while (K[c]) { o[words[K[c]]] = words[K[c + 1]]; c += 2; any = true; } c++; if (any) tagged.set(I[i], o); } } }
    else if (f === 3 || f === 4) { const d = new Reader(q.bytes()); let id = 0, k: number[] = [], v: number[] = [], a: number[] = [], roles: number[] = [], types: number[] = []; while (d.more) { const [h, z] = d.field(); if (h === 1) id = d.varint(); else if (h === 2) k = list(d.bytes()); else if (h === 3) v = list(d.bytes()); else if (h === 8) { const b = d.bytes(); if (f === 3) a = deltas(b); else roles = list(b); } else if (h === 9 && f === 4) a = deltas(d.bytes()); else if (h === 10 && f === 4) types = list(d.bytes()); else d.skip(z); }
      if (f === 3) ways.set(id, { id, refs: a, tags: tags(k, v) }); else relations.push({ id, tags: tags(k, v), members: a.map((ref, i) => ({ type: (["node", "way", "relation"] as const)[types[i]], ref, role: words[roles[i]] })) }); }
    else q.skip(kind); } }
}
const order = Float64Array.from(ids), find = (id: number) => { let a = 0, b = order.length - 1; while (a <= b) { const m = a + b >> 1; if (order[m] < id) a = m + 1; else if (order[m] > id) b = m - 1; else return m; } return -1; };
for (let i = 1; i < order.length; i++) if (order[i] <= order[i - 1]) throw new Error("The nodes of the extract are not in order");
return { ids, lats, lons, tagged, ways, relations, /** Where a node is in the lists, by its number. */ find };
}
