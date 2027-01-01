---
title: The same campus in fewer bytes: files compressed with brotli
status: done
priority: P1
domain: performance
gpu: no
assignee: JustinPar
merged: 2026-12-31 17:39
files: crates/server/src/files.rs, crates/server/src/main.rs, crates/server/Cargo.toml, Cargo.lock, crates/server/tests/files.rs, railpack.json, tools/check/index.mjs, tools/check/budgets.json
---

**The goal it serves:** one link and you are in. Keep loading short.

## What the player will see

The same campus, sooner: about 0.8 MB less out of 11, and no picture loses anything.

## Done when

- A browser that accepts `br` gets the code, the maps, the bodies and the pictures of the surfaces in brotli; the others get gzip, as now.
- Nobody waits for the compression, and the server that people play on does not spend its processor on it.
- The limit of the download comes down with what is saved.

## Where it stands

- The files are compressed when the server is built, not when it runs: `server --compress` writes them in `bin/small/`, each under the fingerprint of what it holds, so a version can never be given for another. 298 files, 18.4 MB instead of 21.6 in gzip; 17 s the first time, half a second when nothing changed.
- The server reads them when it starts. A file that has none goes out in gzip, as before: `cargo run` needs nothing more.
- The check prepares them too, and measures what a phone really downloads. Its limit goes from 10.8 to 10.5 MB.
- One more library in the server, agreed by a collaborator on 31 December 2026: `brotli` (BSD and MIT).
- The number of files does not change: up to 224 on some days for a limit of 220. That is `crowd-weight`.

## Proof

- `crates/server/tests/files.rs`: who accepts `br` gets it, who refuses it (`br;q=0`) or does not know it gets gzip, who accepts nothing gets the file itself; a proxy keeps them apart (`Vary`), and a file changed since the compression is never given in its old version.
- On a trial page at Railway, built and served as the website is: `br` arrives as it left. The map of the campus: 695 KB instead of 987. A phone that enters and stays twenty seconds: 11.30 MB instead of 12.55 on the website the same minute, 224 files in brotli, none refused.
- `npm run check` with the graphics card: 49 steps of 49. A phone that walks on the campus on the first day downloads 9.9 MB instead of 10.7, in 218 files.
- Independent review (31 December 2026): approved. Download 5, stability 4, the rest unchanged. 445 addresses compared in brotli, gzip and as they are: no difference with the disk. It found that two files with the same content could make the compression fail, and with it a deployment; that a damaged file stayed so; and `br;Q=0` misread. All three are repaired, with their tests.

**Not checked**: a real phone.
