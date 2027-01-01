# Start your agent in five minutes

For the friends of the project. No powerful graphics card is needed: a task that needs one is marked `gpu: yes`, leave it.

## What you need

- To be a collaborator of the repository: ask its owner.
- [Node](https://nodejs.org) 22.15 or later, [Rust](https://rustup.rs) (the right version installs itself), `git` and [`gh`](https://cli.github.com), signed in with `gh auth login`.
- [Claude Code](https://claude.com/claude-code), or another agent that reads `AGENTS.md`.
- Linux or a Mac. On Windows, use WSL. 4 cores and 8 GB of memory are enough.

## Once

```bash
gh repo clone tainmar/de_supelec && cd de_supelec
npm install
npx playwright-core install chromium   # the browser of the checks
npm run check                          # the first time, compiling takes a few minutes
```

Everything must be green before you change anything. If not, open `target/check/index.html`, and tell the others.

## Each time

```bash
git switch main && git pull && claude
```

Then tell your agent, for example:

> Read CLAUDE.md and docs/LOOP.md. Do one cycle: take the first ready task without gpu that nobody has, and stop once its pull request is open.

or, to choose yourself:

> Take the task docs/progress/north-thujas.md and follow docs/LOOP.md.

Remove "one cycle" and it goes on until you stop it.

`node tools/progress.mjs` lists what is free, under « To take ». A task of priority `P3` with `gpu: no` is a good first one.

## What to know

- **Pull requests go to `main`**, the only branch, which is the website: what is merged is online a few minutes later. Railway makes a version to try, with its own address, for each pull request that is ready for review.
- An [issue](https://github.com/tainmar/de_supelec/issues) assigned to you is how your agent says "I have this one". It opens it when it starts. Look at the open ones before you begin.
- The checks draw with the processor, slowly but the same way everywhere. How fluid the game is there proves nothing: open `/?bench=medium` on your phone.
- On a Mac, the played scenarios use its graphics chip, because its processor draws them too slowly for those played in real time. The eleven views are still drawn by the processor. A Mac without Metal, such as a virtual machine: `npm run check -- --cpu`.
- Cannot run `npm run light` or `npm run check:heavy`? Say so in the pull request: somebody with the machine will.
- An idea or a bug: add a file to `docs/progress/`, in the form its `README.md` gives. As a collaborator, you may set it to `ready`.
- The name of a room, a zone of the map, a gate, a position: in `places/<place>/place.js`, once, for the page and the server. `places/README.md` says how. A test refuses new names and positions of the school in the rest of the code, and tells you what to do.
- You know the school? The tasks in French wait for you, `former-students` first.
- You never have to show a photo of the school in public: tell what you see in it, the picture stays with you.
