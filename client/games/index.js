// The mini-games of the campus, and the only place that knows them all. The rest of the page speaks to this file, each game lives in
// its own folder and speaks to the `game` it is given. README.md, beside this file, says what each may expect.

// One line per game, in alphabetical order. Football was there before this folder, and stays where it is.
export const GAMES = {
  football: () => import('../football/index.js'),
  muscu: () => import('./muscu/index.js'),
  relais: () => import('./relais/index.js'),
  tennis: () => import('./tennis/index.js'),
};

const OLD = { foot: 'football' }; // /?foot and /?foot=CODE, sent to friends before /?game=

// What the address asks for: { name, code }, or null. /?game=football starts one, /?game=football&code=ABCDE joins it.
export function asked(params, names = Object.keys(GAMES)) {
  const old = Object.keys(OLD).find((k) => params.has(k));
  const name = params.get('game') ?? OLD[old];
  if (!names.includes(name)) return null;
  const code = (params.has('game') ? params.get('code') ?? '' : params.get(old)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return { name, code: code || null };
}

export class Games {
  // host: what every game is lent (README.md), with root: the element that holds what the games show, and stage(): a new
  // empty group in the scene
  constructor(host, list = GAMES) {
    Object.assign(this, { host, all: new Map(), lent: new Map(), out: new Set() }); // lent: to the games that are set up. out: those that failed
    this.ready = Promise.all(Object.entries(list).map(async ([name, load]) => {
      try { return [name, new (await load()).default()]; } catch (e) { console.error(e); return null; } // one that fails takes no other with it
    })).then((loaded) => { for (const l of loaded) if (l) this.all.set(...l); });
  }

  get(name) { return this.all.get(name); }
  // Those that are set up: the others are asked nothing but what they are and whether one plays them.
  set() { return [...this.lent.keys()].map((name) => this.all.get(name)); }

  // The game being played, if any, and the one that is opening.
  get current() { for (const [name, g] of this.all) if (this.lent.has(name) && g.playing) return g; return null; }
  get playing() { return !!this.current; }
  get busy() { return this.playing || [...this.all.values()].some((g) => g.opening); }
  // Its name, as soon as it opens: on a phone that takes seconds.
  get doing() { for (const [name, g] of this.all) if (this.lent.has(name) && (g.playing || g.opening)) return name; return null; }
  // The game has the screen and the hands: the campus shows nothing of its own, and hears no key. Not so for a game
  // that is played while walking (walks).
  get taken() { const g = this.current; return !!g && !g.walks; }
  // Is the game being played cut off from its server for the moment?
  get cut() { return !!this.current?.cut; }

  // On the campus, with its map: every game shows what is there even when nobody plays.
  init() {
    for (const [name, g] of this.all) {
      if (this.lent.has(name) || this.out.has(name)) continue;
      const root = document.createElement('div'), scene = this.host.stage(), heard = [];
      root.id = 'game-' + name;
      this.host.root.append(root);
      this.lent.set(name, { root, scene, heard });
      this.guard(name, () => g.init({
        ...this.host, name, root, scene,
        on(target, type, heed, options) { target.addEventListener(type, heed, options); heard.push([target, type, heed, options]); },
        send: (message) => this.host.send({ t: 'play', g: name, ...message }),
        enter: () => { if (!g.walks) document.documentElement.classList.add('minigame'); this.host.enter(g); },
        left: (message) => { document.documentElement.classList.remove('minigame'); this.host.left(message); },
      }));
    }
  }

  // For the games played in the room of the campus. hear: something its server tells this player only. see: what goes on in
  // each of them, by name, with every snapshot of the room.
  hear({ g: name, ...event }) { if (this.lent.has(name)) this.guard(name, () => this.all.get(name).hear(event)); }
  see(states = {}) { for (const [name, g] of this.all) if (this.lent.has(name) && g.see) this.guard(name, () => g.see(states[name] ?? null)); }

  // Every frame on the campus.
  update(dt) {
    if (this.lent.size + this.out.size < this.all.size) this.init();
    for (const [name, g] of this.all) if (this.lent.has(name)) this.guard(name, () => g.update(dt));
  }

  // Takes the player out of the game being played: they leave the campus ('away'), or the campus has another reason.
  // Whether there was one.
  end(reason) {
    const g = this.current;
    if (!g) return false;
    g.end(reason);
    document.documentElement.classList.remove('minigame');
    return true;
  }

  // The same, back to the campus.
  leave(reason = 'leave') { if (this.end(reason)) this.host.left(); }

  // Out of everything, and of what was still opening: one is expected elsewhere.
  stop() {
    this.leave('other');
    for (const g of this.set()) if (g.opening) g.end('other');
  }

  // Away from the campus: nothing of any game stays.
  dispose() {
    this.end('away');
    for (const name of [...this.lent.keys()]) this.drop(name);
    this.out.clear();
  }

  drop(name) {
    const { root, scene, heard } = this.lent.get(name);
    this.lent.delete(name);
    try { this.all.get(name).dispose(); } catch (e) { console.error(e); }
    for (const [target, type, heed, options] of heard) target.removeEventListener(type, heed, options);
    root.remove();
    if (scene.children.length) console.error(`${name} leaves ${scene.children.length} objects in the scene`);
    scene.removeFromParent();
  }

  // A game that throws is put away until one comes back to the campus: the campus goes on.
  guard(name, work) {
    try { work(); } catch (e) {
      console.error(e);
      const was = this.all.get(name).playing;
      this.out.add(name);
      this.drop(name);
      document.documentElement.classList.remove('minigame');
      if (was) this.host.left('Le jeu a planté. Retour sur le campus.');
    }
  }

  // code: of the game of a friend; without it, the one that goes on here or a new one. Only on the campus.
  async play(name, code) {
    await this.ready;
    const g = this.all.get(name);
    if (this.lent.has(name) && (g.playing || g.opening)) return; // whatever a game that has failed still says of itself
    if (g && !this.out.has(name)) {
      this.stop();
      this.init();
      if (this.lent.has(name)) { g.play(code ?? undefined); return; }
    }
    this.host.toast('Impossible de jouer pour le moment.'); // it could not be downloaded, or it has failed since one came
  }

  // The game one may start from this place of the campus, if any. None while one opens: it would open on top of it.
  near(at) { if (!this.busy) for (const [name, g] of this.all) if (this.lent.has(name) && !g.playing && g.near?.(at)) return name; return null; }
  label(name) { return this.all.get(name).label(); }

  // Somebody starts a game somewhere ({ g, code, n } from the server): what to tell, or null when it is of no use here.
  news(m) {
    const g = this.all.get(m.g);
    return !g || g.playing || g.opening ? null : g.news;
  }

  // What waits for whoever came by an invitation, before they are on the campus.
  awaits(name) { return this.all.get(name)?.awaits; }

  // Poses the body of a player in a game that is played with the bodies of the campus. Returns where it is, or null.
  poses(id, model, dt) { for (const g of this.set()) { const at = g.poses?.(id, model, dt); if (at) return at; } return null; }
  // Bodies of the campus not to draw: their owner is in a game. Places where the inhabitants must not stand meanwhile.
  hides(room, id) { for (const g of this.set()) if (g.hides?.(room, id)) return true; return false; }
  clears(pos) { for (const g of this.set()) if (g.clears?.(pos)) return true; return false; }
}
