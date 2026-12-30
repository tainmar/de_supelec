---
title: A repeatable crowd for the slow arrival check
status: ready
priority: P2
domain: harness
gpu: no
assignee: none
files: tools/check/scenarios.mjs
---

## What the player will see

The check can tell a missing guide or a change of clothes from a quiet moment on the forecourt.

## Done when

- On the same slow connection the scenario sees at least four people, including the guide for more than 60 frames, on ten runs in a row.
- A disappearing person, a change of body or a missing colour still fails the check. Show the failing phone in the report.

## Where it stands

On dev at `4c1c250`, `slow-arrival` saw the guide for 734 frames but met only three people. It met four when run alone. On the regulars branch the counts were 794, three and then four. The server uses a random population. Try the seeded clock at normal speed and keep the 4G conditions.
