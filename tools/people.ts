// Who walks in the streets: the adults of Microsoft's Rocketbox (MIT), so many of them as `--people=` says, and whatever
// `--with=<file.glb>` names besides. Run by itself it only fetches and converts the models.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { root } from "./step.ts";

export async function pedestrians(args: string[], defaults: number) {
  const own = args.filter(a => a.startsWith("--with=")).map(a => resolve(a.slice(7)));
  for (const file of own) if (!existsSync(file)) throw new Error("Missing walker " + file);
  const counts = args.filter(a => a.startsWith("--people="));
  if (counts.length > 1 || counts.length && !/^--people=[0-8]$/.test(counts[0])) throw new Error("Use --people=0 to 8");
  const n = counts.length ? Number(counts[0].slice(9)) : own.length ? 0 : defaults;
  if (!n) return own;
  const { prepareCast } = await import("../bake/people/cast.ts");
  return [...await prepareCast(join(root, "cache"), n), ...own];
}

if (import.meta.main) await pedestrians(process.argv.slice(2), 8);
