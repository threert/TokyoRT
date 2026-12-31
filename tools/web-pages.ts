// Render a separate, directly shareable shell for every published walk. No city
// index or full-city files are copied. Fail at build time for a partial export.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { fits, confine } from "@threert/three/preview";
import { PREVIEW_LIMIT, type Catalogue, type Scene } from "../src/preview/data.ts";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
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
  const keys = new Set<string>(), files = new Map<string, string>();
  for (const map of data.maps) {
    if (![map.size, map.columns, map.layers].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error("Invalid preview texture");
  }
  for (const s of data.scenes) {
    if (!/^[a-z0-9-]+$/.test(s.key) || keys.has(s.key) || !s.resources.length) throw new Error("Invalid preview street");
    keys.add(s.key);
    if (!fits(s.budget, PREVIEW_LIMIT)) throw new Error("Street exceeds Web budget: " + s.key);
    if (confine(s.walk, s.view[0], s.view[1]).state === "blocked" || !s.view.every(Number.isFinite) ||
        ![s.triangles, s.clusters, s.vertices, s.bufferMiB].every(n => Number.isSafeInteger(n) && n > 0) ||
        s.bufferMiB * 2 ** 20 > s.budget.gpu) throw new Error("Invalid preview geometry or point of entry for " + s.key);
    const seen = new Set<string>();
    for (const a of s.resources) {
      const id = [a.digest, a.bytes, a.raw, a.codec].join("/");
      if (!/^[a-zA-Z0-9_-]+\.vgb$/.test(a.file) || !/^[a-f0-9]{64}$/.test(a.digest) || !a.file.endsWith(a.digest.slice(0, 20) + ".vgb") ||
          ![a.bytes, a.raw].every(n => Number.isSafeInteger(n) && n > 0) || seen.has(a.file) ||
          (files.has(a.file) && files.get(a.file) !== id)) throw new Error("Invalid preview asset " + a.file);
      seen.add(a.file);
      files.set(a.file, id);
    }
    const size = s.resources.reduce((n, a) => n + a.bytes, 0);
    if (s.resources[0].continuation || s.resources.some(a => !["raw", "gzip", "zstd"].includes(a.codec)) ||
        s.resources.reduce((n, a) => n + a.raw, 0) !== s.budget.unpacked) {
      throw new Error("Rebuild this street with the current packer: " + s.key);
    }
    if (size !== s.budget.transfer || s.resources.filter(a => !a.continuation).length !== data.maps.length + 2) throw new Error("Invalid resource list for " + s.key);
  }
}

export async function writePages(web: string, dist: string, source: string, data: Catalogue, programs: { start: string; worker: string }) {
  const root = join(dist, "play"), assets = join(root, "assets"), files = new Map<string, string>();
  mkdirSync(assets, { recursive: true });
  const put = (file: string, contents: Uint8Array) => {
    writeFileSync(join(assets, file), contents);
    return "/play/assets/" + file;
  };
  const scenes = [];
  for (const scene of data.scenes) {
    for (const a of scene.resources) {
      if (!/^[a-zA-Z0-9_-]+\.vgb$/.test(a.file)) throw new Error("Invalid asset name " + a.file);
      if (files.get(a.file) === a.digest) continue;
      const b = readFileSync(join(source, a.file));
      if (files.has(a.file) || b.length !== a.bytes || sha(b) !== a.digest || !a.file.endsWith(a.digest.slice(0, 20) + ".vgb")) {
        throw new Error("Missing or corrupt preview asset " + a.file);
      }
      files.set(a.file, a.digest);
      put(a.file, b);
    }
    const poster = readFileSync(join(web, "play/posters", scene.key + ".webp"));
    const faces: string[] = [];
    let photoBytes = 0;
    for (let i = 0; i < 6; i++) {
      const path = join(web, "play/posters", scene.key + "-" + i + ".webp");
      if (!existsSync(path)) continue;
      const b = readFileSync(path);
      photoBytes += b.length;
      faces.push(put("view-" + sha(b).slice(0, 16) + ".webp", b));
    }
    if (faces.length !== 6) throw new Error("Incomplete panorama for " + scene.key);
    const card = await sharp(poster).resize(1200, 630).jpeg({ quality: 84 }).toBuffer();
    const mini = await sharp(poster).resize(144, 90).webp({ quality: 65 }).toBuffer();
    scenes.push({
      ...scene, faces, photoBytes, card: put("card-" + sha(card).slice(0, 16) + ".jpg", card), poster: put(scene.key + "-" + sha(poster).slice(0, 12) + ".webp", poster),
      thumb: put("thumb-" + sha(mini).slice(0, 12) + ".webp", mini)
    });
  }
  const html = readFileSync(join(web, "play/index.html"), "utf8");
  const css = readFileSync(join(web, "play/play.css"), "utf8");
  const manifest = JSON.stringify({ ...data, scenes }).replaceAll("<", "\\u003c");
  function publish(path: string, scene: Scene & { poster: string; card: string }) {
    const values: Record<string, string> = {
      title: literal(scene.title), japanese: literal(scene.japanese), size: (scene.budget.transfer / 1e6).toFixed(1),
      key: scene.key, poster: scene.poster, card: scene.card, manifest,
      start: "/play/assets/" + programs.start, worker: "/play/assets/" + programs.worker
    };
    const content = html.replace("/* inline-play */", () => css).replace(/{{(\w+)}}/g, (_, name: string) => {
      if (!(name in values)) throw new Error("Unknown shell field " + name);
      return values[name];
    });
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "index.html"), content);
  }
  for (const s of scenes) publish(join(root, s.key), s);
  publish(root, scenes[0]);
  console.log("Web walks: " + scenes.map(s => s.key + " " + (s.budget.transfer / 1e6).toFixed(1) + " MB").join(", "));
}
