import { test } from "node:test";
import assert from "node:assert/strict";
import { basename } from "node:path";
import { selection, sums } from "../bake/people/cast.ts";
import { joint, keepWalkPose, outfits, revision, treadmill } from "../bake/people/rocketbox.ts";
import { pedestrians } from "../tools/people.ts";

test("Rocketbox builds use a pinned subset and one copy of each shared walk", async () => {
  const all = selection(outfits.length), pair = selection(2);
  assert.equal(all.files.length, 55);
  assert.equal(pair.files.length, 15);
  assert.ok(pair.files.includes("LICENSE.md"));
  assert.equal(all.files.filter(path => path.includes("/Animations/")).length, 6);
  assert.deepEqual(all.files.map(f => basename(f)).sort(), Object.keys(sums).sort());
  assert.equal(new Set(all.cast.map(a => a[2])).size, all.cast.length);
  assert.deepEqual(selection(0).files, []);
  assert.deepEqual(await pedestrians(["--people=0"], 8), []);
  for (const n of [-1, 0.5, 9, NaN]) assert.throws(() => selection(n));
  for (const n of ["", "9", "-1", "8.0"]) await assert.rejects(pedestrians(["--people=" + n], 8));
});

test("original close poses are opt-in and scoped to the pinned Rocketbox cast", () => {
  for (const [, , name] of outfits) {
    const file = "cache/rocketbox/" + revision + "/" + name + ".glb";
    assert(keepWalkPose(file, true));
    assert(keepWalkPose("C:\\root\\" + file.replaceAll("/", "\\"), true));
    assert(!keepWalkPose(file, false));
    assert(!keepWalkPose("models/" + name + ".glb", true));
    assert(!keepWalkPose(file.replace(revision,"custom"), true));
    assert(!keepWalkPose(file.replace(name,"other"), true));
  }
});

test("the biped maps to the arm and leg joints used by phone and umbrella poses", () => {
  assert.equal(joint("Bip01_Pelvis"), "Hips");
  assert.equal(joint("Bip01_L_UpperArm"), "LeftArm");
  assert.equal(joint("Bip01_R_Forearm"), "RightForeArm");
  assert.equal(joint("Bip01_L_Thigh"), "LeftUpLeg");
  assert.equal(joint("Bip01_R_Calf"), "RightLeg");
  assert.equal(joint("Bip01_L_Toe0"), "LeftToeBase");
});

test("root travel is removed in metres per second without removing sway and lift", () => {
  const t = [0.2, 0.45, 1.2], xyz = [20, 90, -60, 26, 96, -19, 40, 90, 100];
  const out = treadmill(xyz, t);
  const exact = [0, 0.9, 0, 0.01, 0.96, 0.01, 0, 0.9, 0];
  for (const [i, x] of out.entries()) assert.ok(Math.abs(x - exact[i]) < 1e-6);
  assert.throws(() => treadmill(xyz, [0, 0, 0]));
  assert.throws(() => treadmill(xyz.slice(2), t));
});
