---
title: The same campus in fewer bytes: files compressed with brotli
status: in-progress
priority: P1
domain: performance
gpu: no
assignee: JustinPar
files: crates/server/src/files.rs, crates/server/src/main.rs, crates/server/Cargo.toml, Cargo.lock, crates/server/tests/files.rs, railpack.json, tools/check/index.mjs, tools/check/budgets.json
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

The same campus, sooner: about 0.8 MB less out of 11, and no picture loses anything.

## Done when

- A browser that accepts `br` gets the code, the maps, the bodies and the pictures of the surfaces in brotli; the others get gzip, as now.
- Nobody waits for the compression: it takes half a minute for the whole campus. A file goes out in gzip until its smaller version is ready.
- `days` passes under 10.8 MB, and the limit comes down with what is saved.

## Where it stands

Worked out on 31 December 2026 on what a phone downloads on day 2: 8.65 MB of files in gzip would take 7.80 in brotli at its best (the map 974 KB → 687, the code 747 → 640, the bodies 1430 → 1291, the surfaces 4915 → 4714). At a faster setting the gain falls to 0.3 MB.

Justin agreed to one more library in the server on 31 December 2026: `brotli` (BSD and MIT).
