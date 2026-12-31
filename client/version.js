// A page keeps the code it was opened with. After a deployment, the server may say things that this code cannot read: the page
// then loads itself again, once nobody is in the middle of something (connect and over in main.js).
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
