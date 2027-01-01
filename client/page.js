// The page itself: the way back, and the version of the game it runs.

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
