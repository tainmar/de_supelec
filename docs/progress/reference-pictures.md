---
title: Reference pictures made and compared by the CI
status: blocked
priority: P2
domain: harness
gpu: no
assignee: none
files: .github/workflows/, tools/check/
---

Blocked by: the owner of the repository, since it changes `.github/`.

## What the player will see

Fewer visual accidents online: a wall that turns black shows in the pull request.

## Done when

- The CI draws the ten views without a graphics card, compares them with those of `main` drawn on the same machine, with a tolerance, and attaches the pictures to its report.
- It takes under 10 minutes, on machines hosted by GitHub, without any secret, and with the rights to read only.
- Changing a reference is a decision one sees in the pull request.

## Where it stands

Everything is ready on the side of the tools: `npm run check -- --against origin/main`. Until then, agents run it themselves and put the pictures in their pull request.
