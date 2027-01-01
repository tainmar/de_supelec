---
title: The twelve characters, seen close up and from afar
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: test/costumes.test.mjs, test/labels.test.mjs, client/people.js, client/objects/accessories.js, client/render/players.js, crates/server/src/people.rs
---

## What the player will see

Costumes that hold together when one stands in front of them, and names that are never cut.

## Done when

- When two bubbles are stacked at the top of the screen, the name of the second is whole, at 568x320 and 844x390.
- The sleeves of the hoodie no longer come through the cuffs of Corail, nor the shirt through the armour of John, while they talk. The hair of John does not look like a hat on his own.
- From afar the costumes are lighter: about 12,000 triangles each today, at any distance.
- The first time the pair comes into sight takes no longer than a usual picture.
- The names and the lines stay as they are.

## Where it stands

- **Clothes under the costumes.** `tailor` in `client/objects/accessories.js` keeps of the body only what shows: the head, the hands, and for John the jeans. The hands of Corail were told by their distance from the body, which kept the end of her sleeves; they are told by their place in the picture of the clothes now. John kept his whole T-shirt under his armour. Nothing of the body is left under the neck: the collars close around it.
- **The hair of John.** `Person.attach` gave the pieces the width of the body, not its height: on somebody shorter than the others, the hair stood above the head. Both follow now, and John has short curls that go down to the forehead, the ears and the nape.
- **From afar**, beyond 10 metres on a phone and 20 on a computer, each piece has a second shape with fewer sides.
- **Coming into sight.** `costumeReady` cuts one piece at each picture while the body is awaited, instead of all in the one where the pair appears.
- **The names.** Since `campus-dialogues`, a bubble goes to the nearest place that nothing takes, always inside the picture: the fault was gone. `test/labels.test.mjs` keeps it so.
- The twelve stand where they stood. The comment in `people.rs` that said that none is on a way is gone; three of them are less than 15 units from the line of one, and people go round them.

## Proof

![John and Corail, before above and after below](img/costumes.webp)

| | before | after |
|---|---|---|
| Triangles of the costume of John, near | 12,468 | 10,076 |
| of Corail, near | 11,688 | 7,848 |
| of John, from afar | 12,468 | 2,148 |
| of Corail, from afar | 11,688 | 1,684 |
| Dressing Corail, then John, processor four times slower | 106 to 110 ms, 76 to 94 | 17 to 22 ms, 23 to 35 |
| A passer-by on the same walk, without a costume | 13 to 14 ms | 25 to 62 ms, the first one to be built |

`test/costumes.test.mjs` counts the triangles of sleeves left under each costume, at each level of detail: none. It also checks that the collar closes above the lowest skin of the neck.

The `qa` agent refused it once, as one saw through John from behind between his neck and his collar, then approved it: fun, legibility, graphics, fluidity and stability 4. Not checked: a real phone.

`npm run check`: 57 steps of 59. The two others do not come from here, and pass since:

- `gates` failed on `dev` too, two times out of three: the robot pressed « Rentrer au campus de Gif » at once, before the 350 ms after which `client/press.js` believes that the button was read. It reads it first now, and passes five times out of five.
- `furniture` saw 2.30 % of the cafeteria change, then 0.55 and 0.49 %: bodies that were still on their way, see [furniture-measure](furniture-measure.md).

Left, found by the QA: whoever taps the button of the gate without a pause, faster than every 350 ms, right after somebody has passed by, is not heard as long as they go on (`Offer.pressed` in `client/press.js`).
