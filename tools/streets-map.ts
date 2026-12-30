// npm run streets -- report --map=out/coverage.png
import sharp from "sharp";
import { block, type coverage, footprint, itinerary, pieces, routeCoverage, type Point } from "../bake/streets/coverage.ts";
import { stops } from "./street-stops.ts";
import { split } from "../bake/streets/cache.ts";

export async function writeMap(file: string, city: ReturnType<typeof coverage>, stored: Set<string>, cached: Set<string>, seed: number, overview = false) {
  const { net } = city, { path, priority } = itinerary(net,city.fronts);
  const loop = routeCoverage(path, stored,city.fronts), summary = city.measure(stored);
  const amber = "#ffb555", mint = "#63f0cb", blue = "#93c0ff", white = "#f5faff", soft = "#b0bfd0";
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="1840" height="1180" viewBox="0 0 1840 1180">
    <rect width="1840" height="1180" fill="#0b131e"/>
    <g font-family="Arial, Helvetica, sans-serif">`];
  const rect = (x: number, y: number, w: number, h: number, fill: string, opacity = 1) =>
    svg.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" opacity="${opacity}"/>`);
  const text = (x: number, y: number, s: string, size: number, color = soft, bold = false) =>
    svg.push(`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${bold ? 700 : 400}">${s}</text>`);
  text(42, 67, "TokyoRT", 44, white, true);
  text(266, 64, overview ? "Street coverage across the survey" : "Street coverage", 30);
  text(1415, 61, "NATIVE   /   HYBRID RAY TRACING", 19, mint, true);
  const xs = net.nodes.map(p => p[0]), zs = net.nodes.map(p => p[2]);
  const bounds = (a: number[]) => a.reduce(([lo, hi], n) => [Math.min(lo, n), Math.max(hi, n)], [Infinity, -Infinity]);
  const [x0, x1] = bounds(xs), [z0, z1] = bounds(zs);
  const [left, right] = path.length ? bounds(path.map(p => p[0])) : [x0, x1];
  const [top, bottom] = path.length ? bounds(path.map(p => p[1])) : [z0, z1];
  const round = (n: number) => Math.round(n * 10) / 10;
  function map(x: number, y: number, w: number, h: number, id: string, main: boolean) {
    const [mx, mz, scale] = main !== overview ?
      [(left + right) / 2, (top + bottom) / 2, Math.min(w / (right - left + 1850), h / (bottom - top + 1650))] :
      [(x0 + x1) / 2, (z0 + z1) / 2, Math.min(w / (x1 - x0 + 440), h / (z1 - z0 + 440))];
    const X = (a: number) => round(x + w / 2 + (a - mx) * scale), Z = (a: number) => round(y + h / 2 + (a - mz) * scale);
    const within = (u: number, v: number, r: number) => X(u) > x - r && X(u) < x + w + r && Z(v) > y - r && Z(v) < y + h + r;
    rect(x, y, w, h, "#101e2c");
    svg.push(`<defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#${id})">`);
    const squares = (set: Set<string>, color: string, alpha: number) => {
      const s = round(block * scale + 0.08);
      for (const key of set) {
        const [a, b] = split(key);
        if (within(a * block, b * block, s)) rect(X(a * block), Z(b * block), s, s, color, alpha);
      }
    };
    if (main) squares(priority, amber, 0.21);
    squares(cached, blue, 0.62); squares(stored, mint, main && overview ? 0.41 : main ? 0.69 : 0.9);
    for (const wide of [false, true]) {
      const color = wide ? "#547389" : "#384e64", stroke = (wide ? 1.6 : 0.82) * (main ? 1 : 0.34);
      let roads = "";
      const flush = () => {
        if (roads) svg.push(`<path fill="none" stroke="${color}" stroke-width="${stroke}" d="${roads}"/>`);
        roads = "";
      };
      for (const e of net.edges) if (!e.up && !!e.wide === wide) {
        const p = e.pts;
        if (!within(p[0], p[2], 180)) continue;
        for (let i = 0; i < p.length; i += 3) roads += (i ? "L" : "M") + X(p[i]) + "," + Z(p[i + 2]);
        if (roads.length > 160000) flush();
      }
      flush();
    }
    if (main) {
      if (overview) {
        // Draw the actual qualifying centreline pieces. A colored block can
        // extend past the last street with 72 m of clearance.
        let line = "";
        const flush = () => {
          if (line) svg.push(`<path d="${line}" stroke="#afffed" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);
          line = "";
        };
        pieces(city.segments, (a, b, r, _, dx, dz) => {
          if (!footprint(a, b, r, id => stored.has(id),city.fronts)) return;
          line += "M" + X(a - dx / 2) + "," + Z(b - dz / 2) + "L" + X(a + dx / 2) + "," + Z(b + dz / 2);
          if (line.length > 100000) flush();
        });
        flush();
      }
      if (path.length) {
        const route = path.map(([a, b]: Point) => X(a) + "," + Z(b)).join(" ");
        for (const [color, width] of [["#101e2c", 7], [amber, 3.5]]) svg.push(`<polyline points="${route}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`);
      }
      const labels: [string, number, number, number, number][] = [
        ["Shinjuku", 139.5, -447, -122, -19], ["Akihabara", 6560, -780, -118, -25], ["Tokyo Station", 5905, 935, 16, -12],
        ["Ginza", 5931, 1950, 20, 22], ["Tokyo Tower", 4300, 3640, 20, 21], ["Shibuya", 13, 3341, -116, 26],
        ["Harajuku", 490, 2290, -137, -5], ["Aoyama", 1241, 2650, 16, 36],
      ];
      if (overview) for (const p of Object.values(stops)) {
        const name = p.name.split(" ").slice(1).join(" ");
        labels.push([name, p.x, p.z, 13, -13]);
      }
      // Keep names clear of *all* station markers, including later labels.
      const occupied = labels.map(([, a, b]) => [X(a) - 8, Z(b) - 8, X(a) + 8, Z(b) + 8]);
      for (const [name, a, b, dx, dy] of labels) {
        if (!within(a, b, -9) || a < x0 || a > x1 || b < z0 || b > z1) continue;
        const u = X(a), v = Z(b), width = name.length * 11.7 + 12;
        const positions = [[dx, dy], [20, 25], [-width - 10, -15], [-width - 10, 29], [20, -19],
          [-width / 2, -25], [-width / 2, 43], [-width / 2, -54]];
        const position = positions.map(([i, j]) => [Math.max(x + 9, Math.min(x + w - width, u + i)), v + j])
          .find(([tx, ty]) => ty > y + 22 && ty < y + h - 9 && occupied.every(([l, t, r, b]) =>
            tx + width < l || tx - 9 > r || ty + 10 < t || ty - 23 > b));
        svg.push(`<circle cx="${u}" cy="${v}" r="7" fill="#fff" stroke="#091927" stroke-width="4"/>`);
        if (!position) continue;
        const [tx, ty] = position;
        occupied.push([tx - 6, ty - 20, tx + width - 6, ty + 7]);
        rect(tx - 6, ty - 20, width, 27, "#0b131e", 0.92);
        text(tx, ty, name, 19, white, true);
      }
      const metres = scale > 0.25 ? 250 : 1000;
      rect(x + 18, y + h - 60, metres * scale + 31, 47, "#0b131e", 0.92);
      rect(x + 32, y + h - 26, metres * scale, 3, white);
      text(x + 32, y + h - 34, metres === 1000 ? "1 km" : "250 m", 16, white);
      text(x + w - 62, y + 43, "N ↑", 20, white, true);
    } else if (!overview) {
      svg.push(`<rect x="${X(focus[0])}" y="${Z(focus[1])}" width="${round(focus[2] * scale)}" height="${round(focus[3] * scale)}" fill="none" stroke="#fff" stroke-width="1.8"/>`);
    }
    svg.push("</g>");
    return [mx - w / scale / 2, mz - h / scale / 2, w / scale, h / scale];
  }
  const focus = map(42, 109, 1288, 948, "core", true);
  map(1374, 109, 423, 320, "city", false);
  text(1374, 461, overview ? "Central streets along the priority walk" : "Survey extent  /  white frame at left", 20);
  rect(1374, 492, 423, 1, "#2e485c");
  text(1374, 540, "INSTALLED DETAIL", 19, mint, true);
  text(1374, 608, summary.km.toFixed(1) + " km", 56, white, true);
  text(1374, 643, "of streets in complete blocks", 21);
  text(1374, 708, summary.interiorKm.toFixed(1) + " km", 43, white, true);
  text(1374, 743, "with the full 72 m neighborhood", 21);
  text(1374, 811, (seed / 1e9).toFixed(2) + " GB", 42, white, true);
  text(1374, 846, summary.blocks.toLocaleString("en-US") + " blocks   /   " + summary.km2.toFixed(2) + " km²", 21);
  rect(1374, 882, 423, 1, "#2e485c");
  text(1374, 930, "PRIORITY WALK", 19, amber, true);
  text(1374, 991, loop.interiorKm.toFixed(1) + " / " + loop.km.toFixed(1) + " km", 43, white, true);
  text(1374, 1028, "with the full 72 m neighborhood", 21);
  for (const [a, color, label] of [[42, mint, "Installed"], [223, blue, "Local cache"], [458, amber, "Walking route"], [732, "#547389", "Surveyed roads"]] as const) {
    rect(a, 1100, 26, 15, color); text(a + 40, 1115, label, 21, white);
  }
  if (overview) {
    rect(1020, 1106, 26, 3, "#afffed");
    text(1060, 1115, "72 m coverage", 21, white);
  }
  text(42, 1157, "Ground-level centerlines and footways, counted once per segment. Block size 128 m. Storage shown for installed detail only.", 17);
  text(1374, 1157, "© OpenStreetMap contributors · PLATEAU", 16);
  svg.push("</g></svg>");
  await sharp(Buffer.from(svg.join(""))).png().toFile(file);
}
