// A standalone planning file. The city is read here, never in the browser.
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import sharp from "sharp";
import { zoneMap } from "../src/zone-map.ts";
import { filmCells, filmKm2, focusSide, grid, width } from "../src/zones.ts";
import { PLACES } from "../src/places.ts";
import { type StreetCache, cellsOf, split } from "../bake/streets/cache.ts";
import { block, type coverage } from "../bake/streets/coverage.ts";
import { type Install } from "../bake/streets/install.ts";
import { costs, costInputs } from "../bake/streets/priority.ts";
import { stops } from "./street-stops.ts";

export async function writeGrid(file: string, dir: string, city: ReturnType<typeof coverage>, cache: StreetCache, config: Install) {
  const { actual, estimates } = costs(costInputs(dir, city.lengths), cache);
  const cells = [];
  for (const [id, price] of estimates) {
    const [x, z] = split(id), measured = actual.get(id);
    const permanent = cellsOf(id).every(k => cache.entries.get(k)?.permanent);
    cells.push([x, z, Math.round((measured ?? price) * 1e6), measured ? permanent ? 2 : 1 : 0]);
  }
  // Keep the geographic coordinates separate from the screen projection.
  const span = grid.size * width, n = 1600, scale = n / span;
  const X = (x: number) => Math.round((x - grid.x) * scale + n / 2);
  const Z = (z: number) => Math.round((z - grid.z) * scale + n / 2);
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}"><rect width="100%" height="100%" fill="#102131"/>`];
  for (const wide of [false, true]) {
    let line = "";
    const flush = () => {
      if (line) svg.push(`<path d="${line}" stroke="${wide ? "#7293a9" : "#385668"}" stroke-width="${wide ? 2.4 : 1.2}" fill="none"/>`);
      line = "";
    };
    for (const e of city.net.edges) {
      if (e.up || !!e.wide !== wide || !e.pts.length) continue;
      const p = e.pts;
      let visible = false;
      for (let i = 0; !visible && i < p.length; i += 3)
        visible = X(p[i]) > -100 && X(p[i]) < n + 100 && Z(p[i+2]) > -100 && Z(p[i+2]) < n + 100;
      if (!visible) continue;
      for (let i = 0; i < p.length; i += 3) line += (i ? "L" : "M") + X(p[i]) + "," + Z(p[i+2]);
      if (line.length > 160000) flush();
    }
    flush();
  }
  const roadImage = await sharp(Buffer.from(svg.join("") + "</svg>")).png({ palette: true, colours: 64 }).toBuffer();
  const landmarks = [...PLACES.slice(0, 1), ...PLACES.slice(3), ...Object.values(stops)]
    .filter(p => Math.abs(p.x - grid.x) < span / 2 && Math.abs(p.z - grid.z) < span / 2)
    .map(p => [p.x, p.z, p.name.split(" ").slice(1).join(" ")]);
  const { limit, fixed, reserve, source } = config;
  // Keep a portable, shell-safe command in the file, even when a local
  // installation was addressed by an absolute path.
  const rel = relative(join(import.meta.dirname, ".."), dir).split(sep).join("/");
  const target = /^[\w.-]+(?:\/[\w.-]+)*$/.test(rel) && !rel.startsWith("..") ? rel : "";
  const data = { grid, block, focusSide, target, filmCells, landmarks, cells, limit, fixed, reserve, source, seed: cache.seed, measured: actual.size };
  const html = readFileSync(join(import.meta.dirname, "street-grid.html"), "utf8");
  writeFileSync(file, html.replace("__ROADS__", roadImage.toString("base64"))
    .replace("__GRID__", () => JSON.stringify(data).replaceAll("<", "\\u003c")));
}

/** Rebuild the player legend in the README from the same survey. */
export async function writeZoneDiagram(file: string, dir: string) {
  const net = JSON.parse(readFileSync(join(dir, "city/net.json"), "utf8"));
  const m = zoneMap(net);
  const h = Math.max(m.height, 660) + 80, y = (h-m.height)/2;
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="1480" height="${h}">
    <rect width="100%" height="100%" fill="#0b1521"/>
    <g transform="translate(32,${y})">${m.svg}</g>
    <g font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#bfd0e1">`];
  const note = (dy: number, s: string, color = "#bfd0e1", size = 23) => {
    svg.push(`<text x="1034" y="${Math.round(h / 2 + dy)}" fill="${color}" font-size="${size}">${s}</text>`);
  };
  note(-290, "Street progress", "#ffffff", 42);
  note(-198, "Film area", "#ffbf69", 30);
  note(-159, `Shibuya to Harajuku, ${filmKm2.toFixed(2)} km².`);
  note(-126, "The visual reference for the project.");
  note(-44, "In development", "#72f2cb", 30);
  note(-4, `The ${focusSide} × ${focusSide} grid around Shibuya.`);
  note(29, "Detail is being refined in stages.");
  note(111, "City preview", "#aacefb", 30);
  note(151, "A test of rendering at city scale.");
  note(184, "Street detail is still in progress.");
  note(274, "Press M to open the map.", "#ffffff", 24);
  note(333, "© OpenStreetMap contributors · PLATEAU", "#9ab0c1", 16);
  svg.push("</g></svg>");
  await sharp(Buffer.from(svg.join(""))).png({ palette: true, colours: 192 }).toFile(file);
}
