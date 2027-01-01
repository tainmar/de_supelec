---
title: The twelve characters, seen close up and from afar
status: in-progress
priority: P3
domain: graphics
gpu: no
assignee: tainmar
files: client/people.js, client/objects/accessories.js, client/render/players.js, crates/server/src/people.rs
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

Found by the QA of the twelve characters, which approved them. The three near the poly add 24 draws and up to 45,000 triangles: 259 draws and 242,000 triangles at worst from there, within the limits. `Labels.update` keeps bubbles in the picture before it stacks them, not after. With the processor four times slower, the longest picture was 117 ms when the pair came into sight, 67 ms without costumes.

Two of the twelve stand on a way of the passers-by, three or four units beside its line: the comment in `people.rs` says that none does.
