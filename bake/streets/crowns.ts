// A 128 m block contains sparser versions of the shared trees. Recreate
// placements from the survey instead of retaining another copy of each mesh.
// The sparse templates travel with the installation, including their exact
// vertex coordinates. Reading a block does not open any survey tiles.
import { join } from "node:path";
import { BLOCK, SPRAYS, WOODS } from "../city/afar-worker.ts";
import { City, Dice } from "../city/data.ts";
import { sparse } from "../city/far.ts";
import { grown } from "../city/street.ts";
import { writeArchive } from "./archive.ts";
import { foliage, type Library } from "./foliage.ts";
import { inputs, recipeAt } from "./install.ts";
import { blocks } from "./package.ts";
import { split } from "./cache.ts";

export function crowns(dir: string) {
  const data = inputs(dir, recipeAt(dir)), city = new City(data.tiles, data.shared);
  const kit: Library = new Map(), byName = new Map<string, number>();
  const placements = new Map<string, Uint8Array>();
  function index(name: string, most: number) {
    const key = name + "/" + most;
    const known = byName.get(key);
    if (known !== undefined) return known;
    const id = data.pieces.length + byName.size;
    if (id > 65535) throw new Error("Too many tree templates");
    const mesh = sparse(data.parts.far.get(name)!, most);
    const branch = foliage(new Map([[name, mesh]]), [name]).get(0);
    if (!branch) throw new Error("Unsupported distant tree " + name);
    byName.set(key, id); kit.set(id, branch);
    return id;
  }
  blocks(dir, (id, b) => {
    if (!b.leaves) return;
    const [x, z] = split(id), x0 = x * BLOCK, z0 = z * BLOCK;
    const trees = [];
    for (const t of city.around(x0, z0, x0 + BLOCK, z0 + BLOCK)) for (const p of t.props) {
      if (p.kind !== 0 || p.x < x0 || p.x >= x0 + BLOCK || p.z < z0 || p.z >= z0 + BLOCK) continue;
      const { kind, size, turn, gone, tint } = grown(p, new Dice(p.x, p.z, p.kind));
      if (gone) continue;
      const piece = index("leaf." + kind, p.variant > 1 ? WOODS : SPRAYS);
      trees.push({ piece, x: p.x - x0, y: city.ground(p.x, p.z) - 0.03, z: p.z - z0, turn, ...size, tint });
    }
    const data = new Uint8Array(40 * trees.length), f = new Float32Array(data.buffer), u = new Uint32Array(data.buffer);
    trees.forEach((p, i) => {
      f.set([p.x, p.y, p.z, p.turn, p.sx, p.sy, p.sz], 10 * i);
      u[10 * i + 7] = p.tint; u[10 * i + 8] = p.piece;
    });
    placements.set(id, data);
  });
  writeArchive(join(dir, "crowns.zst"), kit);
  return { kit, placements };
}
