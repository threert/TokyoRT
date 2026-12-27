// node tools/trim.ts <dir> [metres]: takes the detail nobody comes close enough to see from a kit that is already there, as `FINEST` in
// bake/kit-worker.ts does for a new one. Only the index changes. Each place of a part costs memory for every cluster it could show.
import { readFileSync, renameSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { FINEST } from "../bake/kit/finest.ts"; import { kit } from "../bake/kit/index.ts";
const [dir, least] = process.argv.slice(2), index = JSON.parse(readFileSync(join(dir, "kit.json"), "utf8")); let before = 0, after = 0;
for (const m of index.meshes) {
  before += m.steps.at(-1).clusters;
  const fine = (least ? +least : FINEST) * 1.3, k = m.steps.findIndex((s: any) => s.error <= fine);
  if (!kit[m.name]?.aggregate && k >= 0 && k < m.steps.length - 1) { m.steps.length = k + 1; m.bytes = m.steps[k].offset + m.steps[k].bytes; }
  after += m.steps.at(-1).clusters;
}
writeFileSync(join(dir, "kit.json.new"), JSON.stringify(index)); renameSync(join(dir, "kit.json.new"), join(dir, "kit.json"));
console.log(`${index.meshes.length} parts, ${before} clusters before, ${after} now`);
