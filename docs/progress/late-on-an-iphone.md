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
- the list of downloads the browser keeps (250 entries unless told otherwise) is never full before the first late import, or `late()` does not depend on it

## Where it stands

`late()` trusts what `performance.getEntriesByType('resource')` lists with a `decodedBodySize` above 0. Not checked: that Safari gives that size, and what happens once the list holds 250 entries (nothing calls `setResourceTimingBufferSize`). If either fails, nothing breaks, but files the page has are fetched again, and the `when-needed` scenario stops seeing what was asked for.
