import assert from "node:assert/strict";
import { test } from "node:test";
import { atlasBytes, atlasFormat, atlasPart, atlasProgress, mobileAtlas, planParts, validAstc } from "../src/atlas.ts";

const fixture = () => ({
  span: 8 * 2 ** 20,
  sizes: { "layers-a-astc.bin": 80, "signs-astc.bin": 160 },
  source: { "layers-a-astc.bin": "a".repeat(64), "signs-astc.bin": "b".repeat(64) },
  digest: { "layers-a-astc.bin": "c".repeat(64), "signs-astc.bin": "d".repeat(64) }
});

test("a mobile texture request is opt-in, shares the BC7 layout and never selects normals", async () => {
  const requests: string[] = [], get = async (url: unknown) => {
    requests.push(String(url));
    return Response.json(fixture());
  };
  for (const [bc, astc] of [[true, true], [true, false], [false, false]])
    assert.equal(await mobileAtlas("/v", bc, astc, get), undefined);
  assert.deepEqual(requests, []);
  const layout = await mobileAtlas("/v", false, true, get);
  assert.deepEqual(requests, ["/v/astc-v1.json"]);
  assert.deepEqual(layout, fixture());
  const size = atlasBytes(8, 1, true);
  assert.equal(atlasFormat("layers-a", true, false, size, layout), "astc");
  assert.equal(atlasFormat("signs", true, false, size * 2, layout), "astc");
  assert.equal(atlasFormat("layers-b", false, false, size, layout), "rgba");
  assert.equal(atlasFormat("layers-a", true, true, size, layout), "bc7");
  assert.equal(atlasFormat("signs", true, false, size, layout), "rgba");
  assert.equal(atlasFormat("signs", true, false, size * 2), "rgba");
  assert.equal(atlasPart("signs-astc.bin", 13), "signs-astc-13.bin");
});

test("older or incompatible publications retain the raw texture path", async () => {
  const copy = fixture();
  for (const wrong of [null, {}, { ...copy, span: 0 }, { ...copy, span: 16 * 2 ** 20 },
    { ...copy, digest: {} }, { ...copy, source: null }, { ...copy, sizes: { ...copy.sizes, "/outside": 64 } },
    ...[-1, 0, 161, 160.1, 2 ** 31].map(n => ({ ...copy, sizes: { ...copy.sizes, "signs-astc.bin": n } }))]) {
    assert.equal(validAstc(wrong), false);
    assert.equal(await mobileAtlas("/v", false, true, async () => Response.json(wrong)), undefined);
  }
  assert.equal(await mobileAtlas("/v", false, true, async () => new Response("", { status: 404 })), undefined);
  assert.equal(await mobileAtlas("/v", false, true, async () => new Response("invalid")), undefined);
  assert.equal(await mobileAtlas("/v", false, true, async () => { throw new Error("offline"); }), undefined);
});

test("sequential texture uploads announce the final total before reading any block", async () => {
  const { completed, total } = atlasProgress, paths: string[] = [];
  const read = (name: string, n: number) => planParts("/v/" + name, { span: 4, sizes: { [name]: n } }, n, async url => {
    paths.push(String(url));
    return new Response(new Uint8Array(4));
  });
  const a = read("layers-a-astc.bin", 4), b = read("layers-b.bin", 8), c = read("signs-astc.bin", 4);
  assert.equal(atlasProgress.total, total + 16);
  assert.deepEqual(paths, []);
  await a();
  assert.deepEqual(paths, ["/v/layers-a-astc-0.bin"]);
  assert.equal(atlasProgress.completed, completed + 4);
  await b();
  assert.equal(atlasProgress.completed, completed + 12);
  assert.equal(paths.length, 3);
  await c();
  assert.equal(atlasProgress.completed, completed + 16);
  assert.equal(atlasProgress.total, total + 16);
});
