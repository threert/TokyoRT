// What setup, data, bake and play share: a step runs a program, says what it does and how long that took, and stops all if it fails.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, mkdirSync, openSync, renameSync, writeSync } from "node:fs";
import { dirname, resolve } from "node:path";
export const root = resolve(import.meta.dirname, "..");
type Options = { /** Megabytes of memory for JavaScript. */ heap?: number; env?: Record<string, string>; cwd?: string };
export function run(what: string, program: string, args: string[], { env, cwd = root }: Options = {}): void {
  const t = performance.now(); console.log(`\n== ${what}`);
  const r = spawnSync(program, args, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error(`\n${what}: failed (${r.error?.message ?? `exit ${r.status ?? r.signal}`}). What was done until here stays: run the same command again to go on.`); process.exit(1); }
  console.log(`== ${what}: ${((performance.now() - t) / 1000).toFixed(0)} s`);
}
export const node = (what: string, script: string, args: string[] = [], o: Options = {}) => run(what, process.execPath, [...(o.heap ? [`--max-old-space-size=${o.heap}`] : []), script, ...args], o);
/** npm, which on Windows is no program but a script: the one that runs us, or the one beside node. */
export function npm(what: string, args: string[]): void {
  const own = process.env.npm_execpath; if (own && /npm-cli\.js$/.test(own)) return run(what, process.execPath, [own, ...args]);
  if (process.platform === "win32") run(what, "cmd.exe", ["/d", "/s", "/c", ["npm", ...args].join(" ")]); else run(what, "npm", args);
}
/** Fetches a file as a whole or not at all, tells how far it is, and gives the sum of what came. */
export async function download(what: string, url: string, file: string): Promise<string> {
  const path = resolve(root, file), sum = createHash("sha256"), t = performance.now(); mkdirSync(dirname(path), { recursive: true }); console.log(`\n== ${what}: ${url}`);
  const q = await fetch(url, { headers: { "User-Agent": "city-compiler/1.0" } }); if (!q.ok || !q.body) throw new Error(`${url}: ${q.status}`);
  const all = +(q.headers.get("content-length") ?? 0), fd = openSync(`${path}.part`, "w"), mb = (n: number) => (n / 1e6).toFixed(0); let got = 0, said = t;
  for await (const b of q.body as unknown as AsyncIterable<Uint8Array>) { writeSync(fd, b); sum.update(b); got += b.length; if (performance.now() - said > 5000) { said = performance.now(); console.log(`${mb(got)}${all ? ` of ${mb(all)}` : ""} MB`); } }
  closeSync(fd); if (all && got !== all) throw new Error(`${url}: ${got} of ${all} bytes came`);
  renameSync(`${path}.part`, path); console.log(`== ${what}: ${mb(got)} MB, ${((performance.now() - t) / 1000).toFixed(0)} s`); return sum.digest("hex");
}
