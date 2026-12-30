// Replay selected production cells up to the geometry hash, before mesh
// simplification. A trace costs nothing on disk in the installation.
import { existsSync } from "node:fs";
import { join } from "node:path";
import createWorker, { PLACED_BYTES } from "../city/cell-worker.ts";
import { PlacementTrace } from "../city/placement.ts";
import { CELL } from "../city/data.ts";
import { split } from "./cache.ts";
import { checkRules, inputs, installation } from "./install.ts";
import { directory, readPages } from "./pack.ts";
import { pavementItem } from "./fidelity.ts";

export async function explain(dir: string, cells: string[], piece?: string) {
  if (!cells.length || cells.some(id => !id)) throw new Error("Choose installed cells, for example --cells=-1_52,0_52");
  const config = installation(dir);
  checkRules(config);
  const selected = await Promise.all([...new Set(cells)].map(async id => {
    const [x,z] = split(id);
    const path = ["seed","cache"].map(name => join(dir,name,id+".cell")).find(p => existsSync(p));
    if (!path) throw new Error("No installed cell " + id);
    const index = await directory(path);
    if (index.source !== config.source || !index.hash || x !== index.cell.x || z !== index.cell.z)
      throw new Error("Invalid cell identity " + id);
    return { id, path, x, z, index };
  }));
  const data = inputs(dir,config);
  if (piece && piece !== "all" && !data.pieces.includes(piece)) throw new Error("Unknown kit name " + piece);
  const build = await createWorker(data);
  const result = [];
  for (const { id,path,x,z,index } of selected) {
    const trace = new PlacementTrace();
    const output = build({ x, z, was: index.hash }, trace);
    const s = index.cell.side;
    const stored = s.parts ? await readPages(path,index,s.offset+s.placed,s.parts*PLACED_BYTES) : new Uint8Array();
    if (!output.same || !output.placed || !Buffer.from(stored).equals(output.placed))
      throw new Error("Cannot attribute a different set of instances in " + id);
    const objects = trace.records(x*CELL,z*CELL);
    const visible = objects.filter(p => piece ? piece === "all" || piece === p.piece : pavementItem(p.piece));
    const byStage: Record<string,number> = {};
    for (const p of objects) byStage[p.stage!] = (byStage[p.stage!] ?? 0) + 1;
    result.push({ id, hash:index.hash, verified:objects.length, byStage, selected:visible.length, instances:visible });
  }
  return { source:config.source, rules:config.rules, cells:result };
}
