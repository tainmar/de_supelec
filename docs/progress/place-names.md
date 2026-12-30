---
title: The south doors are not « Extérieur »
status: ready
priority: P3
domain: bugs
gpu: no
assignee: none
files: shared/places.js, test/campus.test.mjs
---

## What the player will see

The right name under the small plan, everywhere inside the school.

## Done when

- (-662, 822, 17) is no longer « Extérieur », nor (-512, 822, 17) « Cour intérieure », nor the doors of the south entrance « Extérieur », nor the corridor and the stairs that lead to « La fosse » (2300, 3580, 237). For that one, ask Justin what people called it: the plan only says wing B.
- A test walks over the floors of the school every 100 units: none under a roof is « Extérieur ». What has no known name takes that of its wing. No name is invented.

## Where it stands

Not started. Small: a good first task. The names feed `crates/` too: run the parity test.
