---
title: A press always does something, and only what one meant
status: in-progress
priority: P2
domain: bugs
gpu: no
assignee: JustinPar
files: client/touch.js, client/guide.js, client/main.js, client/style.css, tools/check/scenarios.mjs
---

**The goal it serves:** a game that is pleasant on a phone, where a press always does something.

## What the player will see

« Rejoindre » and the cross of an announcement work while the other thumb holds the stick. Until now one had to stop walking first.

Two quick taps on « S’asseoir devant le vieux PC » or « Passer un examen » open the menu and nothing more. Until now the second one started a match, or an exam in the subject that had come under the thumb.

The way out of an exam stays at the bottom of the screen. It was under it on a phone.

## Done when

- One walks with the left thumb, and the right one closes the announcement or joins the game.
- A finger that slides off the button before it lifts presses nothing.
- Two taps in the same place, 0.06 to 0.32 s apart, stay on the campus and begin no exam.
- « Sortir de l’amphi » is whole at 667x375 and 844x390.
- Scenarios play it, with two fingers on the screen for the first one.

## Where it stands

A phone makes no click as long as another finger is down. Found with « Passer », in `first-minute-crowd`. `onTap` in `client/touch.js` is for every button that shows while one walks. The two others were found by the QA of the same task.
