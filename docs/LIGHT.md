# Light and the camera

What a picture should look like is not a matter of taste here. Three questions are asked one after the other, each with an answer from outside of the picture. None of them is ever answered for a single view.

## 1. Does light travel as it does in the scene?

The same scene, the same lamps, and a path for every pixel: 16 of them with four bounces, without probes or a cache. Both pictures are raw (`VIEW.picture = { raw: true }`), so the camera takes no part.

```sh
node tools/transport.mjs ours.png reference.png difference.jpg
```

The settings of the reference are `"screenProbes":false,"radianceCache":false,"diffuseSamples":16,"diffuseBounces":4,"reflectionSamples":4,"reflectionBounces":3,"aoSamples":0,"historyLength":32`.

Our streets were too **dark**, by a third of a stop in the middle. Short rays shaded what the probes had shaded already (`aoRadius` and `aoStrength` in [town.ts](../src/town.ts)), probes inside of houses counted as darkness, and gloss lost its highlights (both in ThreeRT). The occlusion maps of the materials account for 0.15 of a stop. They stand for hollows that the geometry does not have, and the reference has none, so that part is no error.

## 2. Are lamps and surfaces what they are in the world?

```sh
node tools/luminance.mjs raw.png 1.07      # the level that src/still.ts prints
```

prints cd/m² for a raw picture. One unit of the scene is about 11,600 cd/m²: noon is 85,000 lux. Shops come to 500–800 lux under their ceilings, as shops do.

Surfaces are given by how much light they give back. A road gives back 0.05 when it is new and 0.11 when it is old, near the means of the scans it is made of (0.061 clean, 0.105 worn). Leaves give back 0.17, half of it light that has gone through them. Crowns are still darker than on photographs, 24 against 30 in the middle: the light inside of a crown is an estimate.

## 3. What does a camera make of it?

One camera for the whole city, `CAMERA` in [picture.ts](../src/picture.ts). It is fitted to the lightness of 38 photographs of Tokyo streets by day, against 24 views of ours that were chosen by chance ([eyes.json](../tools/eyes.json)):

```sh
node tools/camera.mjs raw-views photographs 000,001,…      # fits it
node tools/likeness.mjs views photographs 000,001,…        # says how far it is off
```

Only the spread over many pictures says something of a camera; each place is its own. The photographs are from Wikimedia Commons and are not in the repository.

How strong the colours are is asked in the same way:

```sh
node tools/chroma.mjs views photographs 000,001,…
```

Red and yellow were a little stronger than on photographs (52.8 against 48.6, and 51.3 against 43.5), blue was not. That is no matter of the camera: signs, prints and canvas pale in the sun, red and yellow first ([fade.ts](../bake/fade.ts)).

The camera before this one lifted whatever was dark in a picture. That hid the missing light of question 1, and took the depth out of every shade. There is no such control any more.

Never change any of it to make one view look right. If a place is too dark, one of the first two questions has not been answered there.
