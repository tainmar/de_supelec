---
title: A repeatable crowd for the slow arrival check
status: done
priority: P2
domain: harness
gpu: no
assignee: JustinPar
merged: 2026-12-31 10:35
files: tools/check/scenarios.mjs, tools/check/index.mjs, tools/check/inject.js
---

## What the player will see

The check can tell a missing guide or a change of clothes from a quiet moment on the forecourt.

## Done when

- On the same slow connection the scenario sees at least four people, including the guide for more than 60 frames, on ten runs in a row.
- A disappearing person, a change of body or a missing colour still fails the check. Show the failing phone in the report.

## Where it stands

On dev at `4c1c250`, `slow-arrival` saw the guide for 734 frames but met only three people. It met four when run alone. On the regulars branch the counts were 794, three and then four. The server uses a random population. Try the seeded clock at normal speed and keep the 4G conditions.

On `14ddff1` the guide was in 782 frames and only two people appeared. Sampling the second page every half second on another run, from (30, -2150, 237), found three people in sight in total, the guide among them. All three were drawn. No body was waiting at the end and none of the checks for changes or disappearances failed.

Repaired on 31 December 2026, in two steps:

- The newcomer goes in, through the doors and past the pillar, by the way visitors take, and looks around in the hall. That alone was not enough: 6 runs of 10 passed. In the others the hall was really quiet, with two or three people.
- The server of this scenario has a seeded crowd whose time passes as the clock does (`fastServer(2)`). Six other seeds gave the same number twice each, from four to six people.
- Without a graphics card it never ended: the check waited for a picture where nothing was still being looked for behind the walls, while the page went on asking. It no longer waits for that in real time, and the page then draws only the pictures one looks at.

## Proof

- Ten runs in a row with the graphics card: six people met each time. Before: 6 runs of 10 with the newcomer walking in, and about half on `dev`.
- Without a graphics card: 50 s, five people met, twice. It failed after 290 s, on `dev` too.
- It still fails when somebody vanishes for a third of a second, and when the clothes lose their colours: both were broken on purpose.
