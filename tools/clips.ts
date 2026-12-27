// node tools/clips.ts <x0> <z0> <cells across>: how often areas of the ground could not be cut out of one another in the cells from
// there on. What stays "lost" shows as two surfaces that fight in one plane.
import { City } from "../bake/city/data.ts"; import { Builder } from "../bake/city/build.ts"; import { compose } from "../bake/city/cell-worker.ts"; import { clips } from "../bake/city/cut.ts";
const city = new City(process.env.TILES ?? "data/city/tiles/centre"); city.number(); city.rasterize(1);
const [X, Z, N] = process.argv.slice(2).map(Number); let where: string[] = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const cx = Math.floor(X / 64) + i, cz = Math.floor(Z / 64) + j, was = { ...clips }; try { compose(new Builder(cx * 64, cz * 64), city, cx, cz, new Map()); } catch { /* what stands there needs the kit */ } if (clips.helped > was.helped) where.push(`${cx},${cz}: ${clips.helped - was.helped} helped${clips.lost > was.lost ? `, ${clips.lost - was.lost} lost` : ""}`); }
console.log(JSON.stringify(clips), "\n" + where.join("\n"));
