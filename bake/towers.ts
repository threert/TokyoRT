// node bake/towers.ts data/city/tiles/centre <city folder> [district.json ...]
// Standalone, rebuildable virtual pack. Enable via TownOptions.towers or
// bake the world index after this pass to advertise it to the scene.
import { readFileSync } from "node:fs";
import { survey, type District } from "./towers/survey.ts";
import { writeTowers } from "./towers/pack.ts";
const [, , dir, out, ...plans] = process.argv;
if (!dir || !out) throw new Error("expected a PLATEAU tile folder and a city output folder");
const districts: District[] = plans.flatMap(file => JSON.parse(readFileSync(file, "utf8")));
await writeTowers(survey(dir, plans.length ? districts : undefined), out);
