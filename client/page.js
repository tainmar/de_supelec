// The page itself: the way back, the version of the game it runs, and what it asks for later.

// The back button of Android, and the swipe of an iPhone from the edge of the screen: they close what is in front, as Escape
// does, instead of leaving the game. The page keeps one step ahead of itself in the history for them to take back, only one
// however many menus are opened, and takes it again at once. When nothing is open, press() asks whether to leave and the
// step is not taken again: one more press leaves, and whoever goes on playing calls stay().
export class Back {
  // press(): closes what is in front. Whether to stay on the page at the next press; null when there is nothing to come back from.
  constructor(press, { history = window.history, target = window } = {}) {
    this.history = history;
    target.addEventListener('popstate', () => {
      if (this.leaving) { this.leaving(); return; }
      if (this.ahead) return; // it is the step that is taken again
      const stays = press();
      if (stays === null) history.back(); else if (stays) this.stay();
    });
  }

  get ahead() { return !!this.history.state?.ahead; }

  // Somebody arrives in the game. A page loaded again is still where it was.
  arrive() {
    if (this.arrived) this.stay(); else if (!this.ahead) this.history.pushState({ ahead: true }, '');
    this.arrived = true;
  }

  // Out of the game by its own button: go() opens another page, and the step is not left behind.
  leave(go) { if (this.ahead) { this.leaving = go; this.history.back(); } else go(); }

  stay() { if (this.arrived && !this.ahead) this.history.forward(); }
}

// The address changes, the step stays the same.
export function setAddress(path) { history.replaceState(history.state, '', path); }

// A page keeps the code it was opened with. After a deployment, the server may say things that this code cannot read: the page
// then loads itself again, once nobody is in the middle of something (connect and over in lobby.js).
const YOUNG = 20000; // ms: what the server said when the page was opened is good that long, and no page loads itself again twice in it
const PATIENCE = 3000; // ms left to the server to answer: on a bad network, one goes in anyway
const MARK = 'desupelec.updated';

const health = async () => (await (await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout?.(PATIENCE) })).json()).version;
// The version that the server wrote into the page (files.rs). A tab that the browser had put away comes back with the page and
// the code it had, without a word to the server.
const written = () => globalThis.document?.documentElement.dataset.version;

export class Version {
  // store: sessionStorage, or what stands for it in the tests.
  constructor(store = null, ask = health, now = Date.now, page = written()) {
    Object.assign(this, { store, ask, now, page, born: now() });
    this.first = this.read();
    this.renewed = null; // what the page before this one kept, if it left for this reason
    try { this.renewed = JSON.parse(store?.getItem(MARK) ?? null); store?.removeItem(MARK); } catch { /* storage unavailable */ }
  }

  read() { return this.ask().catch(() => undefined); }

  // Does the server run something else than this page? Without an answer, no.
  async old() {
    const young = this.now() - this.born < YOUNG;
    if (young && (this.renewed || !this.page)) return false;
    const [mine, its] = await Promise.all([this.page ?? this.first, young ? this.first : this.read()]);
    return !!mine && !!its && mine !== its;
  }

  // Just before the page goes: the next one says why, and finds what had been chosen.
  renew(chosen = {}) { try { this.store?.setItem(MARK, JSON.stringify(chosen)); } catch { /* storage unavailable: it says nothing */ } }
}

// What the page only asks for when it is needed: the weapons for the first match, football near the Cratère, a mini-game.
// A module that the browser could not fetch stays failed: importing it again gives the same error at once, without asking
// the network, until the page is reloaded. A phone cut off for a moment on the way would never get it. So before `import`,
// the module and what it imports are fetched as plain files, those the page does not have yet; the import only starts once
// all of them have come, and then takes them from the cache. A cut on the way leaves nothing behind: the next try asks the
// network again.

// The addresses that a module imports, in the order written: `import … from`, `export … from` and `import '…'`, over one
// line or several. Only those of a file (./, ../ or /): the others are names that the import map gives.
const FROM = /^(?:import|export)\s[^;]*?\bfrom\s*(['"])([^'"]+)\1|^import\s*(['"])([^'"]+)\3/gm;
export const imports = (text) => [...text.matchAll(FROM)].map((m) => m[2] ?? m[4]).filter((s) => /^\.{0,2}\//.test(s));

// What needs no looking at: the modules that the page loaded on arrival, before the first late import, and those of every late
// import that went well. A file fetched during a try that failed is not among them: what it imports may not have come.
let sure = null;
const loaded = () => new Set(performance.getEntriesByType('resource').filter((e) => e.decodedBodySize > 0).map((e) => e.name));

// Fetches the files of a module that the page lacks. Only a cut fails: a file that answers badly is left to `import`,
// which says what is wrong.
export async function reach(url) {
  sure ??= loaded();
  const seen = new Set();
  const walk = async (at) => {
    if (seen.has(at.href) || sure.has(at.href)) return;
    seen.add(at.href);
    const answer = await fetch(at);
    if (!answer.ok) return;
    await Promise.all(imports(await answer.text()).map((s) => walk(new URL(s, at))));
  };
  await walk(new URL(url));
  return seen;
}

// late('./render/weapons.js', import.meta.url), in place of import('./render/weapons.js').
export const late = (path, from) => {
  const url = new URL(path, from).href;
  return reach(url).then(async (seen) => {
    const module = await import(url);
    for (const at of seen) sure.add(at);
    return module;
  });
};
