# Backlog and progress

One file per task, so that two agents never write in the same one. `docs/LOOP.md` says how to work with them; `node tools/progress.mjs` reads them all and says what to take. `test/docs.test.mjs` checks their form.

## A task

`docs/progress/<a-few-words>.md`:

```markdown
---
title: What it is about, in one line
status: ready
priority: P1
domain: gameplay
gpu: no
assignee: none
files: client/people.js, crates/server/src/people.rs
---

## What the player will see

## Done when

- something that can be checked

## Where it stands
```

| Field | Values |
|---|---|
| `status` | `ready`: anybody may take it, unless an open issue says that somebody has it. `blocked`: the file says by what. `check-utilisateur`: waits for the answer of a person. `done`: merged into `main`, so online |
| `priority` | `P1`: spoils the game today. `P2`: makes it clearly better. `P3`: when there is time |
| `domain` | `gameplay`, `story`, `graphics`, `interface`, `performance`, `bugs`, `harness` |
| `gpu` | `yes`: needs a powerful graphics card. `P1` when a friend waits for it. The file then says which asset is expected, its dimensions, its budget and its place, and what stands in for it meanwhile |
| `assignee` | `none`. Only for `blocked`, `check-utilisateur` and `done`: the GitHub login of the person who had it or must answer. Who works on a task now is said by its issue |
| `files` | what it will change, separated by commas. A folder ends with `/`. The tool does not offer a task whose files are those of one that somebody has |
| `after` | only if it has to wait: the tasks to be `done` before, by the names of their files |
| `merged` | only when `done`: the date and the time, `2026-12-31 18:05` |
| `asked` | only in the files `check-<number>`: the date and the time the person was asked. The next one is due five merged tasks later |

Required sections: **What the player will see** (for a repair or a tool: what gets better, and for whom), **Done when** (criteria one can check) and **Where it stands**, which the next agent reads to go on. A `done` task has **Proof** too: tests, pictures, measures, grades of the QA.

## Rules

- Only a collaborator, or their agent, sets a task to `ready`.
- One task, one branch, one issue opened when it starts (`docs/LOOP.md`), one pull request to `main`. Too large for that: split it into several files first.
- Small pictures only, in WebP and under 300 KB, in `docs/progress/img/`. The repository is public: no real person, no path or address of somebody's computer, no secret.
- A security flaw is not a task here: tell the person you work for, in private.
- Files stay when they are `done`: they say what was tried. The tasks whose text is in French wait for the answer of somebody who reads French.
