---
title: What the page asks for later costs no more on an iPhone than elsewhere
status: ready
priority: P3
domain: performance
gpu: no
assignee: none
files: client/page.js
---

## What the player will see

The first match and football come as fast on an iPhone as on Android after a network cut.

## Done when

- on Safari, `late()` asks for none of the files that the page loaded on arrival (measured on an iPhone, or in Safari)
- a cut during the last round of `late()`, when the server is asked whether the files changed, no longer leaves the module failed until a reload
- the list of downloads the browser keeps (250 entries unless told otherwise) is never full before the first late import, or `late()` does not depend on it

## Where it stands

`late()` trusts what `performance.getEntriesByType('resource')` lists with a `decodedBodySize` above 0. Not checked: that Safari gives that size, and what happens once the list holds 250 entries (nothing calls `setResourceTimingBufferSize`). If either fails, nothing breaks, but files the page has are fetched again, and the `when-needed` scenario stops seeing what was asked for.

Also left by `late()`: code is served `no-cache` (`crates/server/src/files.rs`), so after the files have come, `import` asks the server again whether each has changed. A cut in that one round still leaves the module failed for good. Files served under names that change with their content, and kept for ever (`immutable`), would need no second round: that is a change of how the server serves the page, to be asked first.
