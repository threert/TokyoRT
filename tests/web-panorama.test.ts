import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { STREETS } from "../src/preview/data.ts";

const mean = (pixels: Uint8Array) => pixels.reduce((sum, y) => sum + y, 0) / pixels.length;

test("daylight panoramas keep detail in shade through a full turn", async () => {
  for (const { key, view } of STREETS) {
    if (view[4] < 9 || view[4] > 16) continue;
    const luma = (face = "") => sharp("web/play/posters/" + key + face + ".webp").resize(192).greyscale().raw().toBuffer();
    const cover = await luma();
    for (let face = 0; face < 4; face++) {
      const pixels = await luma("-" + face);
      // The cover is pitched slightly and has a narrower lens. Check the
      // overall step into the panorama, then look for crushed shadows all around.
      if (face === 0) assert.ok(Math.abs(mean(cover) - mean(pixels)) < 25, key + " exposure jump");
      const dark = pixels.filter(y => y < 10).length;
      assert.ok(dark < pixels.length * 0.05, key + " face " + face + " loses detail in shade");
    }
  }
});

test("the twelve shared edges of each panorama agree in brightness", async () => {
  for (const { key } of STREETS) {
    const faces = await Promise.all(Array.from({ length: 6 }, async (_, i) => {
      const { data, info: { width, height } } = await sharp("web/play/posters/" + key + "-" + i + ".webp")
        .greyscale().raw().toBuffer({ resolveWithObject: true });
      assert.equal(width, height);
      const column = (x: number) => mean(Uint8Array.from({ length: height }, (_, y) => data[y * width + x]));
      return { top: mean(data.subarray(0, width)), bottom: mean(data.subarray(-width)), left: column(0), right: column(width - 1) };
    }));
    // Match F, R, B, L to the sky and ground. A mean ignores edge reversal
    // and tolerates a subpixel offset or a different WebP block boundary.
    const [, , , , up, down] = faces;
    const sky = [up.bottom, up.right, up.top, up.left], ground = [down.top, down.right, down.bottom, down.left];
    for (let i = 0; i < 4; i++) {
      const { right, top, bottom } = faces[i];
      const error = Math.max(Math.abs(right - faces[(i + 1) % 4].left), Math.abs(top - sky[i]), Math.abs(bottom - ground[i]));
      assert.ok(error < 12, key + " face " + i + " seam (" + error.toFixed(1) + " grey levels)");
    }
  }
});
