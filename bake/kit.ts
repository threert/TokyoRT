// node bake/kit.ts <out dir> [names…]: sculpts the parts and packs them as virtual meshes: kit.bin, kit.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Built } from "@threert/three/virtual/build";
import { packMeshes } from "../engine/packages/three/src/virtual/pack.ts";
import { LOCAL_KIT } from "./kit-source.ts";
import { crew } from "./crew.ts";
import { kit } from "./kit/index.ts";
import { kept } from "./numbers.ts";

const [out = "city", ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true }); mkdirSync("cache/kit", { recursive: true });
const preview = existsSync(join(out, "preview-only.json"));
const here = new URL(".", import.meta.url), read = (u: string) => readFileSync(new URL(u, here), "utf8");
const base = ["field.ts", "mesh.ts", "noise.ts"].map(f => read(`../engine/packages/sculpt/src/${f}`)).join("") + read("../engine/packages/three/src/virtual/build.ts") + read("mats.ts") + read("layers.ts") + read("kit/piece.ts") + read("kit-worker.ts");
// A part is made again when the file that defines it, or anything it is built from, has changed.
const source = new Map<string, string>();
for (const f of readdirSync(new URL("kit/", here)).filter(f => f.endsWith(".ts") && !["index.ts", "piece.ts"].includes(f))) {
  const text = read(`kit/${f}`), last = [...text.matchAll(/^import (?!type).* from "(\.\.?\/.+\.ts)";/gm)].map(m => m[1]), /* More than one on a line. */ more = [...text.matchAll(/^import .*$/gm)].flatMap(l => [...l[0].matchAll(/import (?!type)[^;]*? from "(\.\.?\/[^"]+\.ts)"/g)].map(m => m[1])).filter(m => !last.includes(m) && !["../mats.ts", "../layers.ts", "./piece.ts"].includes(m)), others = [...last, ...more].map(m => read(`kit/${m}`)).join("");
  for (const part of Object.values(await import(new URL(`kit/${f}`, here).href))) if (part && typeof part === "object") for (const n of Object.keys(part)) if (kit[n] && (part as typeof kit)[n] === kit[n]) source.set(n, text + others);
}
const key = (n: string) => createHash("sha1").update(base + (source.get(n) ?? "") + n).digest("hex").slice(0, 16);
type Result = Built & { triangles: number; ms: number };
const old = join(out, "kit.json"), before: string[] = existsSync(old) ? JSON.parse(readFileSync(old, "utf8")).meshes.map((m: { name: string }) => m.name) : [];
// A few parts in place of a whole city's kit would leave its cells without the others.
if (only.length && before.length > 60) throw new Error(`${old} is the kit of a city with ${before.length} parts: leave the names away, what has not changed is not made again`);
const names = kept(Object.keys(kit).filter(n => !only.length || only.some(o => n.startsWith(o))), before), built = new Map<string, Result>();
// A local-only bake references the same parts the sculptor just wrote.
// Avoid reading, concatenating and writing a second city-sized kit on every run.
const keys = Object.fromEntries(names.map(n => [n, key(n)]));
for (const n of names) {
  const f = "cache/kit/" + n + "-" + keys[n];
  if (!existsSync(f + ".json")) continue;
  const meta = JSON.parse(readFileSync(f + ".json", "utf8"));
  if (statSync(f + ".bin", { throwIfNoEntry: false })?.size !== meta.record.bytes) continue;
  built.set(n, { ...meta, bytes: preview ? new Uint8Array() : readFileSync(f + ".bin") });
}
const t = performance.now(), missing = names.filter(n => !built.has(n));
await crew<string, Result>(new URL("kit-worker.ts", here), missing, (r, n) => {
  built.set(n, preview ? { ...r, bytes: new Uint8Array() } : r);
  writeFileSync(`cache/kit/${n}-${key(n)}.bin`, r.bytes); writeFileSync(`cache/kit/${n}-${key(n)}.json`, JSON.stringify({ record: r.record, triangles: r.triangles, ms: r.ms }));
  console.log(`${n.padEnd(20)} ${String(r.triangles).padStart(7)} triangles ${(r.bytes.length / 1e6).toFixed(2).padStart(6)} MB ${(r.ms / 1000).toFixed(1).padStart(5)} s  ${r.record.steps.map(s => `${(s.error * 1000).toFixed(1)}mm:${s.triangles}`).join(" ")}`);
});
if (preview) {
  const meshes = names.map(n => ({ ...built.get(n)!.record, offset: 0 }));
  writeFileSync(old, JSON.stringify({ version: 1, file: LOCAL_KIT, meshes, user: keys }));
  console.log(names.length + " cached parts, " + missing.length + " made. No duplicate kit.");
} else {
  const { index, parts } = packMeshes("kit.bin", names.map(n => built.get(n)!));
  writeFileSync(join(out, "kit.bin"), Buffer.concat(parts)); writeFileSync(join(out, "kit.json"), JSON.stringify(index));
  console.log(`${names.length} parts, ${missing.length} made, ${(parts.reduce((s, p) => s + p.length, 0) / 1e6).toFixed(1)} MB, ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
