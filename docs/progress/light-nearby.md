---
title: A new room only has its own light computed
status: done
priority: P3
domain: harness
gpu: yes
assignee: JustinPar
merged: 2027-01-02 13:23
files: tools/scene/bake.mjs, tools/scene/bake.py, tools/scene/keep.py, docs/GRAPHICS.md
---

## What the player will see

Nothing. New rooms arrive sooner: the light of the whole campus takes the RTX 4090 about twenty minutes, even when one room has changed.

## Done when

- `npm run light` finds by itself what has changed since the last time, keeps the light that is far enough from it, and computes the rest. Nothing to say beforehand, so nothing to forget.
- The walls keep their light although their place in the picture has changed: they are recognised by where they stand.
- Where a change reaches further than expected, it is found, and computed too.
- The same campus computed both ways, in part and whole, looks the same.

## Where it stands

Asked by a collaborator on 31 December 2026, while the light of « la poly » was being computed. The whole light is in one picture where the faces are laid side by side: with a new building, all of them move.

Written: `tools/scene/keep.py` compares the scene with the one of the last time, kept with its light in `~/.cache/de_supelec/light/` (330 MB, one per campus). Everything within ten metres of a change is computed. So are three samples in a hundred elsewhere: where they do not agree with the light that is kept, what is around is computed too. Another sun, another version of Blender or another `scene.py`, and all of it is.

Measured on the passages of the east wing (pull request 253), whose light had been computed whole. In part, from the light of before:

| | whole | in part |
|---|---|---|
| Light computed | 100 % | 25 %, around 295 places |
| Blender on the RTX 4090 | about 11 min | 4 min |
| The whole command | 11 to 13 min | 7 min |

On the walls that kept their light, half of the samples differ by less than 0.001 stop and 99 in a hundred by less than 0.035. The worst place of 2.5 metres differs by 0.064 stop, which nobody sees. No place had to be added.

The first time on a computer computes everything. A change of a few objects in a closed room gains more than those passages, which cross a whole wing.

## Proof

- The light of the passages of the east wing, computed in part, against the one computed whole: 99 samples in a hundred differ by less than 0.035 stop, in a third of the time (table above).
- Nothing changes for the player: no picture of the light was replaced.
- Not checked: a room added at Rennes or at Metz.
