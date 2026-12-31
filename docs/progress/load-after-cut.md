---
title: A body that was loading during a network cut
status: done
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
merged: 2026-12-31 01:53
files: client/render/players.js, tools/check/scenarios.mjs
---

## What the player will see

Someone whose model was downloading when the network went away has their own clothes again when it comes back.

## Done when

- Interrupt a model and its texture on purpose. Check that the download resumes, the person can be seen and nobody changes in full view.
- The reconnection check distinguishes a recovered transfer from a permanently missing file. A broken asset still fails.

## Where it stands

On `651e303` gameplay resumed but `reconnection` failed on warnings for the body and texture of eleve14. The same scenario passed again. In a separate browser test the first model request was cut and the next returned 200. The clothes loaded.

On `76d63b9` the same two warnings concerned eleve7. The checks of movement, identity and number of players had passed.

Repaired with `reconnection-leftovers`: a body or a picture that a cut stops is asked for again ten seconds later, and a network that fails is no longer told as a mistake of the page; a missing file still is. In `reconnection`, one is asked for during the cut, in vain, then comes.

## Proof

- `reconnection` asks for a body during the cut, in vain, then gets it; before, it complained now and then. The whole `npm run check` passes, 41 steps.
- Approved by the QA with `reconnection-leftovers`.
