// node tools/swap.ts <dir> <part…>: makes parts of the kit anew and puts them into that directory's kit, in place of those of their names
// (or after all others). The rest stays as it was sculpted, whatever has changed since. For looks at a part; a full bake makes the kit.
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { packMeshes } from "../engine/packages/three/src/virtual/pack.ts"; import worker from "../bake/kit-worker.ts"; import { kit } from "../bake/kit/index.ts";
const [dir, ...some] = process.argv.slice(2), names = Object.keys(kit).filter(n => some.some(o => o.endsWith("*") ? n.startsWith(o.slice(0, -1)) : n === o)); if (!names.length) throw new Error("no such part");
const index = JSON.parse(readFileSync(join(dir, "kit.json"), "utf8")), bin = readFileSync(join(dir, "kit.bin")), all = index.meshes.map((r: any) => ({ record: r, bytes: bin.subarray(r.offset, r.offset + r.bytes) })), make = await worker();
for (const n of names) { const t = performance.now(), b = await make(n), i = all.findIndex((m: any) => m.record.name === n); if (i < 0) all.push(b); else all[i] = b; console.log(`${n}: ${b.triangles} triangles, ${(b.bytes.length / 1e6).toFixed(2)} MB, ${((performance.now() - t) / 1000).toFixed(1)} s`); }
const packed = packMeshes("kit.bin", all);
// New files: the old ones may be linked from other directories.
for (const [f, d] of [["kit.bin", Buffer.concat(packed.parts)], ["kit.json", JSON.stringify(packed.index)]] as const) { writeFileSync(join(dir, `${f}.new`), d); rmSync(join(dir, f)); renameSync(join(dir, `${f}.new`), join(dir, f)); }
