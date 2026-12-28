// npm run setup: the engine, its packages, the models of cars and the fonts, and the client for this machine.
// The survey data is a step of its own: npm run data.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { download, node, npm, root, run } from "./step.ts";
const NAME = "tokyort-assets-1.tar.xz", SHA = "c4a465348ad74b38a75025273c117545e3ef2445f9cdfdf38d049888c065b113", URL = `https://github.com/threert/TokyoRT/releases/download/assets-1/${NAME}`;
if (+process.versions.node.split(".")[0] < 24) throw new Error(`Node 24 or newer is needed, this is ${process.versions.node}`);

run("the engine", "git", ["submodule", "update", "--init", "engine"]);
npm("the engine's packages", ["ci", "--prefix", "engine", "--no-audit", "--no-fund"]);
npm("the city's packages", ["ci", "--no-audit", "--no-fund"]);
node("one three.js for both", "tools/link.ts");
if (!existsSync(join(root, "fonts")) || !readdirSync(join(root, "models")).some(f => f.endsWith(".glb"))) {
  const got = await download("car models and fonts", URL, `out/${NAME}`); if (got !== SHA) throw new Error(`${NAME} is not what was published: ${got}`);
  // By its name alone: some versions of tar take what stands before a colon, as in C:\, for another computer.
  run("unpacking them", "tar", ["-xJf", `out/${NAME}`]); rmSync(join(root, "out", NAME));
}
npm("the client for this machine", ["run", "build:hybrid", "--prefix", "engine"]);
console.log("\nReady. Next: npm run data");
