---
title: The grenades in flight and the smoke are never drawn in a match
status: done
priority: P2
domain: bugs
gpu: no
assignee: tainmar
merged: 2027-01-02 11:10
files: client/render/utility.js, client/render/effects.js, test/grenades.test.mjs, tools/check/scenarios.mjs
---

## What the player will see

In a match, the grenade one throws, on its way and on the ground, and the grey cloud of a « Fumigène », which hides who is behind it and blinds who is inside.

Part of the goal: the match plays like CS 1.6.

## Done when

- The grenade shows in flight, then on the ground, and its smoke where it lands. Both go away when the server no longer sends them.
- Two grenades of the same kind show at the same time.
- A test says so, and failed before.
- The smoke hides what is behind it, for the eye and for the help with aiming on a phone.

## Where it stands

Issue #233. In `sync()`, a second `id`, the name of the weapon, hid the number of the grenade: it was kept under that name and removed at the end of the same call. Nothing else was wrong, though none of it had ever been played.

From inside, the cloud is no longer drawn: the veil already hides everything, and a phone would have filled its screen fifteen times.

First review: refused, the logo of the gym showed through the cloud. What floats, smoke, sparks and explosions, is now drawn after the signs and the panes of the world.

Left: at the edge of a cloud, its puffs fill the screen about ten times. Whether a phone minds is to be measured. The bottom of the cloud is cut straight by the floor.

## Proof

- `test/grenades.test.mjs`: four tests, each failed before its repair. The scenario `grenades` throws a smoke on a phone and looks at it from afar, from near, from inside, and once it has cleared.
- The `qa` agent played it with two players in low and medium: smoke, flashbang and HE, two of each at once, a round that starts again, a newcomer, somebody who leaves from inside. Help with aiming and automatic fire do not see through the cloud. Refused once, then accepted (4 everywhere). The same bottles broken on the campus: not one pixel differs.
- Not checked: a real phone, with several smokes at once.
