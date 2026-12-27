# Raising the whole city to the reference

The reference is a picture of Shibuya, under the JR bridge towards Miyamasuzaka. It is a touchstone, not a
scene of its own: whatever it shows that we lack becomes an ability of the generators and the material that all of Tokyo uses.

Rules
- No code that knows a coordinate. What is particular to a place (the name of a station or a building, what a wall is made
  of, which way a lane turns) comes in as data; where the data is silent, a rule decides.
- Every ability is judged on the reference's view *and* on control views elsewhere (`tools/views.json`). If the controls do
  not get better too, it is not done.

Stages
0. Views and the sheet that compares them (`tools/views.mjs`).
1. Light and age: exposure and shade; rain streaks, splash, dust, rust, all worked out from the geometry.
2. Roads: worn paint, patches, cracks, tracks, coloured lanes, arrows and words.
3. Facades: ribbons, curtain walls with fins, stone podiums, balconies, corners, signs on roofs; joints and depth.
4. Infrastructure: rail bridges (louvred fascia, name, girders, lamps, abutments), hoardings, decks.
5. Street furniture and trees.
6. The whole city baked again; streaming and frame times measured.
7. One take from the reference's view out to all of Tokyo; the film.
