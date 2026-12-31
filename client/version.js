// A page keeps the code it was opened with. After a deployment, the server may say things that this code cannot read: the page
// then loads itself again, once nobody is in the middle of something (connect and over in main.js).
const YOUNG = 20000; // ms: a page this new is that of the server. So no page loads itself again twice in a row
const PATIENCE = 3000; // ms left to the server to answer: on a bad network, one goes in anyway
const MARK = 'desupelec.updated';

const health = async () => (await (await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout?.(PATIENCE) })).json()).version;

export class Version {
  // store: sessionStorage, or what stands for it in the tests.
  constructor(store = null, ask = health, now = Date.now) {
    Object.assign(this, { store, ask, now, born: now() });
    this.mine = this.read();
    try { this.renewed = store?.getItem(MARK) != null; store?.removeItem(MARK); } catch { this.renewed = false; }
  }

  read() { return this.ask().catch(() => undefined); }

  // Does the server run something else than what this page was opened with? Without an answer, no.
  async old() {
    if (this.now() - this.born < YOUNG) return false;
    const [mine, its] = await Promise.all([this.mine, this.read()]);
    return !!mine && !!its && mine !== its;
  }

  // Just before the page goes: the next one says why.
  renew() { try { this.store?.setItem(MARK, '1'); } catch { /* storage unavailable: it says nothing */ } }
}
