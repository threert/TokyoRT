// npm run play [-- <city dir> <options …>]: builds the program with a window of its own and opens it. The options are those of
// `node engine/cli/threert.ts build`, as --with-dlss.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { node, root, run } from "./step.ts";
const words = process.argv.slice(2), own = words[0]?.startsWith("--") === false, city = resolve(root, own ? words[0] : "city"), out = join(root, "out/play");
if (!existsSync(join(city, "world.json"))) { console.error(`${join(city, "world.json")} is missing: npm run data, then npm run bake`); process.exit(1); }
// No --project: threert.json is for the ThreeRT app, whose files are all in web.
node("the program", "cli/threert.ts", ["build", "--renderer", "hybrid", "--entry", join(root, "src/main.ts"), "--html", join(root, "main.html"), "--assets", city, "--out", out, ...words.slice(own ? 1 : 0)], { cwd: join(root, "engine") });
const program = join(out, process.platform === "win32" ? "threert-hybrid.exe" : "threert-hybrid");
// JavaScriptCore compiles nothing in a program without this right, and runs scripts ten times slower.
if (process.platform === "darwin") run("the right to compile scripts", "codesign", ["-s", "-", "-f", "--entitlements", join(root, "tools/jit.entitlements"), program]);
run("Tokyo", program, [], { cwd: out });
