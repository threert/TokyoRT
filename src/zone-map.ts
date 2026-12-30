// A map of production scope, independent of the current cache and camera LOD.
// The README renders the same illustration as the player's map.
import { filmCells, grid, focusSide } from "./zones.ts";
import { PLACES, streetStops } from "./places.ts";
import type { Net } from "./net.ts";

type Survey = Pick<Net["mapData"], "terrain" | "terrains" | "edges">;
export function zoneMap(data: Survey, close = false) {
  const tiles = data.terrains ?? [data.terrain];
  let west = Math.min(...tiles.map(t => t.x0)), north = Math.min(...tiles.map(t => t.z0));
  let east = Math.max(...tiles.map(t => t.x0 + (t.w - 1) * t.step)), south = Math.max(...tiles.map(t => t.z0 + (t.h - 1) * t.step));
  const side = grid.size * focusSide, left = grid.x - side / 2, top = grid.z - side / 2;
  if (close) { west = left; north = top; east = left+side; south = top+side; }
  const size = 960, scale = size / (east - west), height = Math.round((south - north) * scale);
  const X = (x: number) => Math.round((x - west) * scale), Z = (z: number) => Math.round((z - north) * scale);
  const inside = (x: number, z: number) => x >= west && x < east && z >= north && z < south;
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${height}" viewBox="0 0 ${size} ${height}" role="img" aria-label="Shibuya film area, development grid and city preview"><rect width="100%" height="100%" fill="#152a3e"/>`];
  // Full survey uses the main roads. Include lanes when zoomed into Shibuya.
  let path = "";
  for (const e of data.edges) {
    if ((!close && !e.wide) || e.up) continue;
    const p = e.pts;
    if (p.length < 6) continue;
    let x = X(p[0]), z = Z(p[2]), more = false;
    for (let i = 3; i < p.length; i += 3) {
      const a = X(p[i]), b = Z(p[i + 2]);
      if (a === x && b === z) continue;
      if (close && (Math.max(x,a)<0 || Math.min(x,a)>size || Math.max(z,b)<0 || Math.min(z,b)>height)) {
        x = a; z = b; more = false; continue;
      }
      path += (more ? "" : "M" + x + " " + z) + "L" + a + " " + b;
      x = a; z = b; more = true;
    }
  }
  svg.push(`<path fill="none" d="${path}" stroke="#36536b" stroke-width="${close ? 1.3 : 2}"/>`);
  const rect = (x: number, z: number, a: number, b: number, color: string) =>
    svg.push(`<rect x="${X(x)}" y="${Z(z)}" width="${X(a)-X(x)}" height="${Z(b)-Z(z)}" fill="${color}"/>`);
  rect(left, top, left + side, top + side, "#2ba78764");
  for (let i = 0; i <= focusSide; i++) {
    const x = X(left + i * grid.size), y = Z(top + i * grid.size);
    const out = i === 0 || i === focusSide;
    svg.push(`<path d="M${x} ${Z(top)}V${Z(top + side)}M${X(left)} ${y}H${X(left + side)}" stroke="${out ? "#64edd0" : "#7ed2c595"}" stroke-width="${out ? 3 : 1.4}"/>`);
  }
  for (const [x, z, a, b] of filmCells) rect(x * 64, z * 64, (a + 1) * 64, (b + 1) * 64, "#ffbd62");
  svg.push(`<g font-family="Arial, sans-serif" font-weight="bold" font-size="24" fill="#f3f8ff" stroke="#102131" stroke-width="6" paint-order="stroke">`);
  const occupied: number[][] = [];
  for (const p of close ? [PLACES[0], PLACES[3], ...streetStops, PLACES[1], PLACES[2]] : [PLACES[0], ...PLACES.slice(3)]) {
    if (!inside(p.x, p.z)) continue;
    const x = X(p.x), y = Z(p.z);
    const name = p.name.split(" ").slice(1).join(" "), w = name.length * 14;
    if (x + w + 32 > size || y < 24 || occupied.some(([a,b,c]) => x < c && x+w > a && Math.abs(y-b)<34)) continue;
    svg.push(`<circle cx="${x}" cy="${y}" r="5"/><text x="${x+(p === PLACES[0] ? 36 : 17)}" y="${y+7}">${name}</text>`);
    occupied.push([x,y,x+w+32]);
  }
  svg.push(`<text x="${size-60}" y="44">N ↑</text><text x="28" y="${height-45}">1 km</text></g><rect x="28" y="${height-29}" width="${Math.round(scale * 1000)}" height="4" fill="#f3f8ff"/></svg>`);
  // A separate overlay can be turned off without changing the stage map.
  const installed = (ids: Set<string>) => {
    let d = "";
    for (const id of ids) {
      const [a, b] = id.split("_").map(Number), x = a * 128, z = b * 128;
      if (close && !inside(x,z)) continue;
      d += `M${X(x)} ${Z(z)}H${X(x+128)}V${Z(z+128)}H${X(x)}Z`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${height}"><path fill="#fff" opacity=".55" d="${d}"/></svg>`;
  };
  return { svg: svg.join(""), size, height, inside, X, Z, installed };
}
