// Render a separate, directly shareable shell for every published walk. No city
// index or full-city files are copied. Fail at build time for a partial export.
import { publishPreviews, validatePreviews } from "@threert/three/preview/build";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { confine } from "@threert/three/preview";
import { PREVIEW_LIMIT, type Catalogue } from "../src/preview/data.ts";

const literal = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

export function catalogue(folder: string) {
  let data: Catalogue;
  try { data = JSON.parse(readFileSync(join(folder, "catalogue.json"), "utf8")); }
  catch { throw new Error("Missing preview catalogue at " + folder + ". Run npm run preview:pack first."); }
  validateCatalogue(data);
  return data;
}

export function validateCatalogue(data: Catalogue) {
  if (data.version !== 1 || data.maps.length !== 3 || !data.scenes.length) throw new Error("Invalid preview catalogue");
  validatePreviews(data.scenes, PREVIEW_LIMIT);
  for (const map of data.maps) {
    if (![map.size, map.columns, map.layers].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error("Invalid preview texture");
  }
  for (const s of data.scenes) {
    if (confine(s.walk, s.view[0], s.view[1]).state === "blocked" || !s.view.every(Number.isFinite) ||
        ![s.triangles, s.clusters, s.vertices, s.bufferMiB].every(n => Number.isSafeInteger(n) && n > 0) ||
        s.bufferMiB * 2 ** 20 > s.budget.gpu) throw new Error("Invalid preview geometry or point of entry for " + s.key);
    if (s.resources.filter(a => !a.continuation).length !== data.maps.length + 2) throw new Error("Invalid resource list for " + s.key);
  }
}

export async function writePages(web: string, dist: string, source: string, data: Catalogue, programs: { start: string; worker: string }) {
  const html = readFileSync(join(web, "play/index.html"), "utf8");
  const css = readFileSync(join(web, "play/play.css"), "utf8");
  const scenes = await publishPreviews({
    scenes: data.scenes, limit: PREVIEW_LIMIT, root: join(dist, "play"), source, prefix: "/play/",
    async media({ key }) {
      const read = (suffix: string) => readFileSync(join(web, "play/posters", key + suffix + ".webp"));
      const poster = read("");
      return {
        poster, faces: Array.from({ length: 6 }, (_, i) => read("-" + i)),
        card: await sharp(poster).resize(1200, 630).jpeg({ quality: 84 }).toBuffer(),
        thumb: await sharp(poster).resize(144, 90).webp({ quality: 65 }).toBuffer()
      };
    },
    page(scene, selection) {
      const manifest = JSON.stringify({ ...data, scenes: selection }).replaceAll("<", "\\u003c");
      const values: Record<string, string> = {
        title: literal(scene.title), japanese: literal(scene.japanese), size: (scene.budget.transfer / 1e6).toFixed(1),
        key: scene.key, poster: scene.poster, card: scene.card, manifest,
        start: "/play/assets/" + programs.start, worker: "/play/assets/" + programs.worker
      };
      return html.replace("/* inline-play */", () => css).replace(/{{(\w+)}}/g, (_, name: string) => {
        if (!Object.hasOwn(values, name)) throw new Error("Unknown shell field " + name);
        return values[name];
      });
    }
  });
  console.log("Web walks: " + scenes.map(s => s.key + " " + (s.budget.transfer / 1e6).toFixed(1) + " MB").join(", "));
}
