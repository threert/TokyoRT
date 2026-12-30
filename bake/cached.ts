// What a bake works out before its first cell, kept between bakes: as good as made anew while neither the code that makes it
// nor what it reads has changed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deserialize, serialize } from "node:v8";

const HOME = fileURLToPath(new URL("../cache/", import.meta.url));
/** A module and all of its own modules below it, by what is written in them. */
export function sources(...entries: URL[]): string {
  const seen = new Set<string>(), hash = createHash("sha1"), walk = (u: URL) => { if (seen.has(u.href)) return; seen.add(u.href); const text = readFileSync(u, "utf8"); hash.update(text); for (const [all, to] of text.matchAll(/^(?:import|export)\b[^;]*?from "(\.[^"]+)"/gm)) if (!all.startsWith("import type")) walk(new URL(to, u)); };
  entries.forEach(walk); return hash.digest("hex");
}
/** Files by their size and when they were written: those of the city's data are too large to read for this. */
export const files = (...paths: string[]) => paths.flatMap(p => statSync(p).isDirectory() ? readdirSync(p).sort().map(n => join(p, n)) : [p]).map(p => { const s = statSync(p); return `${p}:${s.size}:${s.mtimeMs}`; }).join("\n");
/** `make()`, or what it gave the last time under the same key. Arrays come back in memory that threads share. */
export function cached<T>(name: string, key: string, make: () => T): T {
  const file = join(HOME, `${name}-${createHash("sha1").update(key).digest("hex").slice(0, 16)}.bin`);
  if (existsSync(file)) return shared(deserialize(readFileSync(file)));
  const made = make(); mkdirSync(HOME, { recursive: true }); for (const f of readdirSync(HOME)) if (f.startsWith(`${name}-`) && f.endsWith(".bin")) rmSync(join(HOME, f)); writeFileSync(file, serialize(made)); return made;
}
export function shared(v: any): any {
  if (ArrayBuffer.isView(v)) { const a = v as Float32Array, to = new (a.constructor as any)(new SharedArrayBuffer(a.byteLength)); to.set(a); return to; }
  if (v instanceof Map) return new Map([...v].map(([k, o]) => [k, shared(o)]));
  if (Array.isArray(v)) return typeof v[0] === "number" ? v : v.map(shared);
  return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, o]) => [k, shared(o)])) : v;
}
