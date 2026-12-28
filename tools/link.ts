// node tools/link.ts: the packages that the city shares with the engine are the engine's own, so that there is one three.js.
// npm takes links away that it did not make: run this after every npm install (tools/setup.ts does).
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
const root = resolve(import.meta.dirname, ".."), from = join(root, "engine/node_modules"), to = join(root, "node_modules"), windows = process.platform === "win32";
/** Windows lets anybody make a junction, but a symbolic link only an administrator. */
const link = (target: string, path: string) => { rmSync(path, { recursive: true, force: true }); mkdirSync(dirname(path), { recursive: true }); symlinkSync(windows ? target : relative(dirname(path), target), path, windows ? "junction" : undefined); };
const scoped = ["@threert", "@types", "@webgpu"].flatMap(s => existsSync(join(from, s)) ? readdirSync(join(from, s)).filter(n => !n.startsWith(".")).map(n => `${s}/${n}`) : []);
for (const p of [...scoped, "earcut", "polygon-clipping", "sharp", "three", "typescript"]) {
  if (!existsSync(join(from, p))) throw new Error(`engine/node_modules/${p} is missing: npm ci --prefix engine`);
  // Each package by itself, never the folder of a scope: npm goes into that and removes the engine's packages.
  const scope = p.startsWith("@") ? join(to, p.split("/")[0]) : ""; if (scope && lstatSync(scope, { throwIfNoEntry: false })?.isSymbolicLink()) rmSync(scope);
  link(join(from, p), join(to, p));
}
if (!windows) link(join(to, "typescript/bin/tsc"), join(to, ".bin/tsc"));
