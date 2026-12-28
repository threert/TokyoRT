// node bake/source/land.ts <raw dir> <elevation|streets> south west north east [columns rows]: GSI elevation tiles, or
// OpenStreetMap in the city compiler's files, asked for in small squares and merged (whole, a city is too much for one query).
// node bake/source/land.ts <dir> horizon: heights and photographs of the land as far as Mt. Fuji, for bake/horizon.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const [raw, what, s, w, n, e, cols = "4", rows = "3"] = process.argv.slice(2), south = +s, west = +w, north = +n, east = +e, pause = (ms: number) => new Promise(f => setTimeout(f, ms)), agent = { "User-Agent": "city-compiler/1.0" };
if (what === "elevation" || what === "horizon") {
  const at = (lon: number, lat: number, z: number) => { const t = 2 ** z, p = lat * Math.PI / 180; return [Math.floor((lon + 180) / 360 * t), Math.floor((1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * t)]; };
  const jobs: [string, string][] = [], ask = (from: string, f: string) => { if (!existsSync(f)) jobs.push([`https://cyberjapandata.gsi.go.jp/xyz/${from}`, f]); };
  if (what === "horizon") { mkdirSync(raw, { recursive: true }); for (let x = 905; x <= 912; x++) for (let y = 401; y <= 408; y++) { ask(`dem_png/10/${x}/${y}.png`, join(raw, `d_${x}_${y}.png`)); ask(`seamlessphoto/10/${x}/${y}.jpg`, join(raw, `p_${x}_${y}.jpg`)); } }
  else for (const [id, set, z] of [["dem5a", "dem5a_png", 15], ["dem10b", "dem_png", 14]] as const) { const [x0, y0] = at(west, north, z), [x1, y1] = at(east, south, z); mkdirSync(join(raw, "dem", id), { recursive: true });
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) ask(`${set}/${z}/${x}/${y}.png`, join(raw, "dem", id, `${z}_${x}_${y}.png`)); }
  console.log(`${jobs.length} tiles`); let got = 0, gaps = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) for (let i = 0; i < 4; i++) try { const q = await fetch(j[0], { headers: agent, signal: AbortSignal.timeout(60000) }); if (q.status === 404) { gaps++; break; } if (!q.ok) throw new Error(String(q.status)); writeFileSync(j[1], Buffer.from(await q.arrayBuffer())); got++; break; } catch (x) { if (i === 3) console.log(`failed ${j[0]} ${(x as Error).message}`); await pause(1500 * (i + 1)); } }));
  console.log(`done: ${got} tiles, ${gaps} not there (sea)`);
} else {
  const source = readFileSync(new URL("../../engine/tools/city/pipeline/fetch.mjs", import.meta.url), "utf8"), queries: Record<string, string> = {};
  for (const m of source.matchAll(/'(osm\w*\.json)': `([^`]*)`/g)) queries[m[1]!] = m[2]!;
  const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"], part = join(raw, "osm"); mkdirSync(part, { recursive: true });
  for (const [name, body] of Object.entries(queries)) { const all = new Map<string, any>();
    for (let r = 0; r < +rows; r++) for (let c = 0; c < +cols; c++) { const file = join(part, `${r}_${c}_${name}`);
      if (!existsSync(file)) { const a = (north - south) / +rows, b = (east - west) / +cols, box = [south + a * r, west + b * c, south + a * (r + 1), west + b * (c + 1)].map(v => v.toFixed(6)).join(","), filled = body.replaceAll("{bb}", box), query = `[out:json][timeout:180];\n${filled}${/\bout\b/.test(filled) ? "" : "\n(._;>;);\nout body;"}`;
        for (let i = 0; ; i++) try { const q = await fetch(hosts[i % hosts.length]!, { method: "POST", headers: { ...agent, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(query), signal: AbortSignal.timeout(200000) }); if (!q.ok) throw new Error(String(q.status)); const t = await q.text(), j = JSON.parse(t); if (j.remark) throw new Error(j.remark); writeFileSync(file, t); console.log(`${name} ${r},${c}: ${j.elements.length}`); await pause(2000); break; }
          catch (x) { console.log(`${name} ${r},${c}: ${hosts[i % hosts.length]!.split("/")[2]} ${(x as Error).message.slice(0, 80)}`); if (i > 14) process.exit(1); await pause(8000); } }
      for (const x of JSON.parse(readFileSync(file, "utf8")).elements) all.set(x.type + x.id, x); }
    writeFileSync(join(raw, name), JSON.stringify({ elements: [...all.values()] })); console.log(`${name}: ${all.size} elements`); }
  console.log("done");
}
